#!/usr/bin/env node
// MCP server for notry: manages loteos and lots with local images, fills drafts, and
// imports data and photos for building units (editor-deptos).
// Talks to notry-back over HTTP; runs over stdio (Claude Code starts it).
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { access, readFile } from 'node:fs/promises';
import { basename, extname } from 'node:path';
import { z } from 'zod';
import { api, apiBase, listAll } from './api.js';
import { diffBuildingUnits } from './buildingSync.js';
import {
  prepareGalleryPhoto, prepareImageWithThumbnail, uploadGalleryPhoto, uploadImageWithThumbnail,
} from './loteoImages.js';
import { nextImageUrls, planUnitImages } from './unitImages.js';
import { bbox, centroid, distance, median, polygonArea, round } from './geometry.js';

const server = new McpServer({ name: 'notry', version: '0.1.0' });

// Tool results are JSON as text: the model reads it fine and it keeps every field.
const json = data => ({ content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] });
const num = value => (value == null ? null : Number(value));

/** Real lot → what's useful to imitate it: its data plus where it sits on the plano. */
function summarizeLot(lot) {
  const coords = lot.blueprint_coordinates?.length >= 3 ? lot.blueprint_coordinates : null;
  return {
    id: lot.id,
    name: lot.name,
    status: lot.status,
    price: num(lot.price),
    area_m2: num(lot.area_m2),
    manzana: lot.manzana,
    badge_label: lot.badge_label ?? null,
    frente: num(lot.frente),
    fondo: num(lot.fondo),
    orientation: lot.orientation,
    comments: lot.comments,
    centroid: coords ? centroid(coords).map(v => round(v)) : null,
    plano_area: coords ? round(polygonArea(coords), 6) : null,
  };
}

function summarizeDraft(draft) {
  const coords = draft.blueprint_coordinates;
  const box = bbox(coords);
  return {
    id: draft.id,
    label: draft.label,
    centroid: centroid(coords).map(v => round(v)),
    bbox: Object.fromEntries(Object.entries(box).map(([k, v]) => [k, round(v)])),
    plano_area: round(polygonArea(coords), 6),
    vertices: coords.length,
  };
}

const loteoLots = async loteoId => (await listAll(`/lots?loteo_id=${loteoId}`)).map(summarizeLot);

// Creation and editing accept the same names, slugs and local image formats.
const loteoName = z.string().trim().min(1).max(255);
const loteoSlug = z.string().trim().max(255).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const loteoLocation = {
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
};
const loteoImagePaths = {
  panorama_path: z.string().min(1).optional().describe('Absolute path to the original 360 image.'),
  plano_path: z.string().min(1).optional().describe('Absolute path to the plano image.'),
};
// Match the backend limit and the platform's loading screen gallery.
const MAX_LOADING_GALLERY = 6;
const loadingGalleryInput = z.object({
  mode: z.enum(['append', 'replace']).default('append'),
  photos: z.array(z.object({
    path: z.string().min(1).describe('Absolute path to a local photo.'),
    caption: z.string().trim().max(120).optional(),
  })).max(MAX_LOADING_GALLERY),
});

/** Validate both replacements before uploading either, and stage the dimensions for the API. */
async function prepareLoteoImages(body, panoramaPath, planoPath) {
  const panorama = await prepareImageWithThumbnail(panoramaPath, 'panorama');
  const plano = await prepareImageWithThumbnail(planoPath, 'plano');
  if (panorama) {
    body.panorama_width = panorama.width;
    body.panorama_height = panorama.height;
  }
  return { panorama, plano };
}

/** Add the public URLs to the payload before the API creates or updates the loteo. */
async function addLoteoImageUrls(body, { panorama, plano }) {
  if (panorama) {
    const image = await uploadImageWithThumbnail(panorama);
    body.image_url = image.url;
    body.thumbnail_url = image.thumbnail_url;
  }
  if (plano) {
    const image = await uploadImageWithThumbnail(plano);
    body.blueprint_url = image.url;
    body.blueprint_thumbnail_url = image.thumbnail_url;
  }
}

server.registerTool('list_loteos', {
  title: 'Listar loteos',
  description: 'Loteos the account can access, with id and name. Start here to get a loteo_id.',
  annotations: { readOnlyHint: true },
}, async () => {
  const loteos = await listAll('/loteos');
  return json(loteos.map(l => ({
    id: l.id, name: l.name, slug: l.slug, has_plano: Boolean(l.blueprint_url), launched: l.launched,
  })));
});

server.registerTool('create_loteo', {
  title: 'Crear loteo',
  description: 'Creates a loteo in the active account. Optionally uploads a local 360 panorama '
    + 'and a local plano, generates thumbnails and saves the original panorama dimensions. '
    + 'With dry_run (default), checks the name, slug and images and shows what would be created.',
  inputSchema: {
    name: loteoName,
    slug: loteoSlug.optional(),
    ...loteoImagePaths,
    ...loteoLocation,
    dry_run: z.boolean().default(true),
  },
  annotations: { destructiveHint: false, idempotentHint: false },
}, async ({ panorama_path, plano_path, dry_run, ...fields }) => {
  // Mirror the back's default slug so we can catch collisions before sending files.
  const slug = fields.slug ?? fields.name.normalize('NFKD').replace(/[^\x00-\x7F]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (!slug || slug.length > 255) throw new Error('Indicá un slug válido de hasta 255 caracteres');
  const loteos = await listAll('/loteos');
  const existing = loteos.find(loteo => loteo.slug === slug
    || loteo.name.trim().toLocaleLowerCase('es') === fields.name.toLocaleLowerCase('es'));
  if (existing) {
    throw new Error(`Ya existe un loteo con ese nombre o slug: ${existing.name} (${existing.id})`);
  }

  const body = { ...fields, slug };
  const images = await prepareLoteoImages(body, panorama_path, plano_path);
  if (dry_run) {
    return json({
      dry_run, ...body, panorama: images.panorama?.filename, plano: images.plano?.filename,
    });
  }

  // Create last so a failed upload cannot leave a loteo pointing to incomplete media.
  await addLoteoImageUrls(body, images);
  return json(await api('/loteos', { method: 'POST', body }));
});

server.registerTool('update_loteo', {
  title: 'Editar loteo',
  description: 'Updates the supplied fields of an existing loteo. Can replace the panorama or '
    + 'plano and add or replace loading-screen photos from local files. Use list_loteos for '
    + 'the ID. With dry_run (default), shows the '
    + 'current values and proposed changes without uploading or saving.',
  inputSchema: {
    loteo_id: z.string().uuid(),
    name: loteoName.optional(),
    slug: loteoSlug.optional(),
    ...loteoImagePaths,
    ...loteoLocation,
    // Without this field zod drops it, so the PATCH would never carry the flag.
    launched: z.boolean().optional()
      .describe('false marks the stage as "Próximamente": shown in the visor without price or inquiries.'),
    loading_gallery: loadingGalleryInput.optional()
      .describe('Append photos by default. Use replace with an empty list to clear the loteo gallery.'),
    previous_panorama_dimensions: z.object({
      width: z.number().int().positive(),
      height: z.number().int().positive(),
    }).optional().describe('Original panorama dimensions for older loteos that lack stored dimensions.'),
    dry_run: z.boolean().default(true),
  },
  annotations: { destructiveHint: true },
}, async ({
  loteo_id, panorama_path, plano_path, loading_gallery, previous_panorama_dimensions, dry_run, ...body
}) => {
  if (!panorama_path && !plano_path && !loading_gallery && Object.keys(body).length === 0) {
    throw new Error('Indicá al menos un campo o imagen para editar');
  }
  if (previous_panorama_dimensions && !panorama_path) {
    throw new Error('Las dimensiones anteriores solo se usan al reemplazar el panorama');
  }
  const path = `/loteos/${loteo_id}`;
  const loteo = await api(path);

  // Slugs are unique per owner. Check before uploading replacements.
  if (body.slug && body.slug !== loteo.slug) {
    const loteos = await listAll('/loteos');
    if (loteos.some(item => item.lote_owner_id === loteo.lote_owner_id && item.slug === body.slug)) {
      throw new Error(`Ya existe un loteo con ese slug: ${body.slug}`);
    }
  }

  const images = await prepareLoteoImages(body, panorama_path, plano_path);
  const existingGallery = loading_gallery?.mode === 'append' ? loteo.loading_gallery ?? [] : [];
  if (loading_gallery && existingGallery.length + loading_gallery.photos.length > MAX_LOADING_GALLERY) {
    throw new Error(`La pantalla de carga admite hasta ${MAX_LOADING_GALLERY} fotos`);
  }
  // Decode every new photo before uploading any image, including panorama and plano.
  const galleryPhotos = [];
  for (const photo of loading_gallery?.photos ?? []) galleryPhotos.push(await prepareGalleryPhoto(photo));

  if (previous_panorama_dimensions) {
    // The backend uses these only when the previous dimensions were never saved.
    body.previous_panorama_width = previous_panorama_dimensions.width;
    body.previous_panorama_height = previous_panorama_dimensions.height;
  }
  if (dry_run) {
    const changes = { ...body, image_url: images.panorama?.filename, blueprint_url: images.plano?.filename };
    if (loading_gallery) {
      changes.loading_gallery = [
        ...existingGallery,
        ...galleryPhotos.map(({ filename, caption }) => ({ filename, caption })),
      ];
    }
    return json({
      dry_run, loteo_id, name: loteo.name,
      changes: Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined)
        .map(([key, after]) => [key, { before: loteo[key] ?? null, after }])),
    });
  }

  await addLoteoImageUrls(body, images);
  if (loading_gallery) {
    body.loading_gallery = [...existingGallery];
    for (const photo of galleryPhotos) body.loading_gallery.push(await uploadGalleryPhoto(photo));
  }
  return json(await api(path, { method: 'PATCH', body }));
});

server.registerTool('delete_loteo', {
  title: 'Eliminar loteo',
  description: 'Permanently deletes a loteo, its lots, drafts and points of interest. Use '
    + 'dry_run (default) to preview the target and lot count. Ask the user to confirm that '
    + 'specific deletion before setting dry_run to false and passing the exact name.',
  inputSchema: {
    loteo_id: z.string().uuid(),
    confirm_name: z.string().optional().describe('Exact current loteo name, required to delete.'),
    dry_run: z.boolean().default(true),
  },
  annotations: { destructiveHint: true },
}, async ({ loteo_id, confirm_name, dry_run }) => {
  const path = `/loteos/${loteo_id}`;
  const loteo = await api(path);
  const target = { loteo_id, name: loteo.name, slug: loteo.slug };
  if (dry_run) {
    // Request a single row because the paginated response already includes the total.
    const { total } = await api(`/lots?loteo_id=${loteo_id}&limit=1`);
    return json({ dry_run, ...target, lots_to_delete: total, also_deletes: ['drafts', 'points_of_interest'] });
  }
  if (confirm_name !== loteo.name) throw new Error('Confirmá la eliminación con el nombre exacto del loteo');

  await api(path, { method: 'DELETE' });
  return json({ deleted: true, ...target });
});

server.registerTool('list_pending_lots', {
  title: 'Listar lotes pendientes',
  description:
    'Auto-detected lot polygons of a loteo that still have no data (drafts). Positions are '
    + 'normalized to the plano image: x grows to the right, y grows downwards, both in [0, 1]. '
    + 'Sorted in reading order (top to bottom, then left to right).',
  inputSchema: { loteo_id: z.string().uuid() },
  annotations: { readOnlyHint: true },
}, async ({ loteo_id }) => {
  const drafts = (await api(`/loteos/${loteo_id}/drafts`)).map(summarizeDraft);
  // Rows of about 2% of the plano height count as the same row, so lots side by side read left to right.
  drafts.sort((a, b) => Math.round(a.centroid[1] * 50) - Math.round(b.centroid[1] * 50) || a.centroid[0] - b.centroid[0]);
  return json({ count: drafts.length, drafts });
});

server.registerTool('get_loteo_context', {
  title: 'Contexto del loteo',
  description:
    'Real lots of a loteo with their data and plano position, plus derived figures to fill '
    + 'drafts consistently: m2 per plano-area unit (to estimate area_m2 from a draft\'s '
    + 'plano_area), median USD per m2, the manzanas in use and how lots are named. '
    + 'Use it before create_lots_from_drafts.',
  inputSchema: { loteo_id: z.string().uuid() },
  annotations: { readOnlyHint: true },
}, async ({ loteo_id }) => {
  const lots = await loteoLots(loteo_id);
  const measured = lots.filter(l => l.area_m2 && l.plano_area);
  return json({
    lot_count: lots.length,
    // Same plano → same scale, so the median ratio converts a draft's plano_area to m2.
    m2_per_plano_area: round(median(measured.map(l => l.area_m2 / l.plano_area)), 2),
    usd_per_m2_median: round(median(lots.filter(l => l.area_m2).map(l => l.price / l.area_m2)), 2),
    price_median: median(lots.map(l => l.price)),
    manzanas: [...new Set(lots.map(l => l.manzana).filter(Boolean))].sort(),
    status_counts: lots.reduce((acc, l) => ({ ...acc, [l.status]: (acc[l.status] ?? 0) + 1 }), {}),
    name_examples: lots.slice(0, 15).map(l => l.name),
    lots,
  });
});

server.registerTool('get_draft_neighbors', {
  title: 'Vecinos de un pendiente',
  description:
    'For one draft, the nearest real lots on the plano with all their data and the distance '
    + 'in plano units. Neighbors usually share manzana, size and price range, and their names '
    + 'show the numbering to continue.',
  inputSchema: {
    loteo_id: z.string().uuid(),
    draft_id: z.string().uuid(),
    k: z.number().int().min(1).max(20).default(6),
  },
  annotations: { readOnlyHint: true },
}, async ({ loteo_id, draft_id, k }) => {
  const drafts = await api(`/loteos/${loteo_id}/drafts`);
  const draft = drafts.find(d => d.id === draft_id);
  if (!draft) throw new Error(`No hay un pendiente ${draft_id} en ese loteo`);
  const here = centroid(draft.blueprint_coordinates);
  const neighbors = (await loteoLots(loteo_id))
    .filter(l => l.centroid)
    .map(l => ({ ...l, distance: round(distance(here, l.centroid)) }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, k);
  return json({ draft: summarizeDraft(draft), neighbors });
});

// Creation defaults to available. Updates use the enum without a default.
const lotStatus = z.enum(['available', 'reserved', 'sold', 'unavailable']);
// Both creation paths use the same inventory fields; each supplies its own geometry.
const lotFields = z.object({
  name: z.string().min(1).max(100),
  price: z.number().positive(),
  area_m2: z.number().positive().optional(),
  manzana: z.string().max(20).optional(),
  // Same 6-char cap as lotes.badge_label in notry-back.
  badge_label: z.string().trim().min(1).max(6).optional()
    .describe('Short code on the lot chip in the visor, e.g. "D11". Leave it out to derive it from manzana + lot number.'),
  frente: z.number().positive().optional(),
  fondo: z.number().positive().optional(),
  orientation: z.string().max(30).optional(),
  status: lotStatus.default('available'),
  comments: z.string().max(2000).optional(),
});

const photoPaths = z.array(z.string().min(1))
  .describe('Absolute paths to this lot’s photos, in display order.');
const planoPolygon = z.array(z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]))
  .min(3).describe('Plano polygon with x and y normalized to [0, 1].');

const directLotInput = lotFields.extend({
  name: z.string().trim().min(1).max(100),
  // These limits match the numeric columns in notry-back.
  price: z.number().positive().max(9_999_999_999.99),
  area_m2: z.number().positive().max(99_999_999.99).optional(),
  frente: z.number().positive().max(99_999.99).optional(),
  fondo: z.number().positive().max(99_999.99).optional(),
  blueprint_coordinates: planoPolygon.optional(),
  photo_paths: photoPaths.optional(),
});

/** Check every local photo before starting uploads for a lot. */
async function prepareLotPhotos(paths, loteoId) {
  const photos = [];
  for (const path of paths) photos.push(await prepareImageWithThumbnail(path, `lotes/${loteoId}`));
  return photos;
}

/** Keep display order and reuse the same original and thumbnail as lot creation. */
async function uploadLotPhotos(photos) {
  const urls = [];
  for (const photo of photos) urls.push((await uploadImageWithThumbnail(photo)).url);
  return urls;
}

server.registerTool('create_lots', {
  title: 'Crear lotes con fotos',
  description: 'Creates up to 50 lots directly in a loteo, with optional local photos and '
    + 'optional plano polygons. Use list_loteos for the ID. Dry run is the default. '
    + 'Each lot is independent; the result says which items succeeded. Retry failed items only.',
  inputSchema: {
    loteo_id: z.string().uuid(),
    lots: z.array(directLotInput).min(1).max(50),
    dry_run: z.boolean().default(true),
  },
  annotations: { destructiveHint: false, idempotentHint: false },
}, async ({ loteo_id, lots, dry_run }) => {
  const loteo = await api(`/loteos/${loteo_id}`);
  const results = [];
  for (const [index, { photo_paths = [], ...fields }] of lots.entries()) {
    try {
      const photos = await prepareLotPhotos(photo_paths, loteo_id);
      if (dry_run) {
        results.push({ index, ok: true, ...fields, photos: photos.map(photo => photo.filename) });
        continue;
      }

      // Saving the URLs in POST keeps the new lot and its photos in the same database write.
      const body = { ...fields, loteo_id };
      if (photos.length) body.image_urls = await uploadLotPhotos(photos);
      const lot = await api('/lots', { method: 'POST', body });
      results.push({ index, ok: true, lot_id: lot.id, name: lot.name, image_urls: lot.image_urls ?? [] });
    } catch (error) {
      results.push({ index, ok: false, name: fields.name, error: error.message });
    }
  }
  const succeeded = results.filter(result => result.ok).length;
  return json({
    dry_run, loteo_id, loteo_name: loteo.name,
    ...(dry_run ? { ready: succeeded } : { created: succeeded }),
    failed: results.length - succeeded,
    results,
  });
});

server.registerTool('get_lot', {
  title: 'Ver datos de un lote',
  description: 'Reads the full lot record, including photos and all geometry. Get the lot ID from get_loteo_context.',
  inputSchema: { lot_id: z.string().uuid() },
  annotations: { readOnlyHint: true },
}, async ({ lot_id }) => json(await api(`/lots/${lot_id}`)));

// The editor stores panorama points as pixel pairs and map points as [latitude, longitude].
const pointPolygon = z.array(z.tuple([z.number().finite(), z.number().finite()])).min(3);
const clearedPolygon = z.tuple([]).nullable();
const lotUpdate = directLotInput.extend({
  slug: z.string().trim().min(1).max(255).nullable(),
  status: lotStatus,
  loteo_id: z.string().uuid(),
  area_m2: directLotInput.shape.area_m2.nullable(),
  manzana: lotFields.shape.manzana.nullable(),
  // null clears it, and the visor goes back to the derived chip.
  badge_label: lotFields.shape.badge_label.nullable(),
  frente: directLotInput.shape.frente.nullable(),
  fondo: directLotInput.shape.fondo.nullable(),
  orientation: lotFields.shape.orientation.nullable(),
  comments: lotFields.shape.comments.nullable(),
  sold_by_advisor_id: z.string().uuid().nullable(),
  coordinates_360: pointPolygon.or(clearedPolygon).describe('Panorama polygon in image pixels.'),
  blueprint_coordinates: planoPolygon.or(clearedPolygon),
  geo_coordinates: pointPolygon.or(clearedPolygon).describe('Map polygon with [latitude, longitude] points.'),
  image_urls: z.array(z.string().trim().url().startsWith('https://')).nullable()
    .describe('HTTPS URLs in display order. Send [] to clear photos. Local photo_paths are added after these URLs.'),
}).partial().extend({ lot_id: z.string().uuid() }).strict();

server.registerTool('update_lots', {
  title: 'Editar lotes y sus fotos',
  description: 'Updates one or more existing lots by ID. Use get_loteo_context to find IDs and '
    + 'get_lot for the full record. Only supplied fields are edited. Supplying photo_paths or '
    + 'image_urls replaces the photo list. Include the URLs you want to keep. Moving a lot to '
    + 'another loteo clears its plano and panorama polygons unless replacements are supplied. '
    + 'Dry run previews before/after values. With dry_run: false, each lot is saved independently.',
  inputSchema: {
    lots: z.array(lotUpdate).min(1).max(50),
    dry_run: z.boolean().default(true),
  },
  annotations: { destructiveHint: true },
}, async ({ lots, dry_run }) => {
  // A repeated ID would make the second preview depend on a write the preview never makes.
  if (new Set(lots.map(({ lot_id }) => lot_id.toLowerCase())).size !== lots.length) {
    throw new Error('Enviá cada ID de lote una sola vez por llamada');
  }

  const results = [];
  for (const { lot_id, photo_paths, ...body } of lots) {
    try {
      if (photo_paths === undefined && Object.keys(body).length === 0) {
        throw new Error('Indicá al menos un campo o foto para editar');
      }
      const path = `/lots/${lot_id}`;
      const lot = await api(path);
      const photos = await prepareLotPhotos(photo_paths ?? [], body.loteo_id ?? lot.loteo_id);

      if (dry_run) {
        // Match the API's implicit polygon reset on a move.
        const moving = body.loteo_id && body.loteo_id.toLowerCase() !== lot.loteo_id;
        const proposed = { ...(moving && { coordinates_360: null, blueprint_coordinates: null }), ...body };
        if (photo_paths !== undefined) {
          proposed.image_urls = [...(body.image_urls ?? []), ...photos.map(({ filename }) => ({ filename }))];
        }
        const changes = Object.fromEntries(Object.entries(proposed)
          .map(([key, after]) => [key, { before: lot[key] ?? null, after }]));
        results.push({ lot_id, ok: true, name: lot.name, changes });
        continue;
      }

      // Save the data and photo URLs together once every upload for this lot succeeds.
      if (photo_paths !== undefined) {
        body.image_urls = [...(body.image_urls ?? []), ...await uploadLotPhotos(photos)];
      }
      const saved = await api(path, { method: 'PATCH', body });
      const values = Object.fromEntries(Object.keys(body).map(key => [key, saved[key]]));
      results.push({ lot_id, ok: true, name: saved.name, values });
    } catch (error) {
      results.push({ lot_id, ok: false, error: error.message });
    }
  }
  const succeeded = results.filter(result => result.ok).length;
  return json({
    dry_run,
    ...(dry_run ? { ready: succeeded } : { updated: succeeded }),
    failed: results.length - succeeded,
    results,
  });
});

server.registerTool('create_lots_from_drafts', {
  title: 'Crear lotes desde pendientes',
  description:
    'Turns drafts into real lots (up to 50 per call). Each one keeps its draft polygon and the '
    + 'draft is deleted in the same transaction. Only drafts can be created here: existing lots '
    + 'are never touched. Items are independent: one failing does not stop the rest, and the '
    + 'result says which ones failed and why.',
  inputSchema: {
    loteo_id: z.string().uuid(),
    lots: z.array(lotFields.extend({ draft_id: z.string().uuid() })).min(1).max(50),
  },
  annotations: { destructiveHint: false, idempotentHint: false },
}, async ({ loteo_id, lots }) => {
  const results = [];
  // One by one on purpose: a bad item (duplicate slug, a draft already used) only fails itself.
  for (const { draft_id, ...fields } of lots) {
    try {
      const lot = await api('/lots', { method: 'POST', body: { ...fields, loteo_id, draft_id } });
      results.push({ draft_id, ok: true, lot_id: lot.id, name: lot.name });
    } catch (error) {
      results.push({ draft_id, ok: false, error: error.message });
    }
  }
  return json({ created: results.filter(r => r.ok).length, failed: results.filter(r => !r.ok).length, results });
});

server.registerTool('discard_drafts', {
  title: 'Descartar pendientes',
  description:
    'Deletes drafts that are not lots (a street, a green space, a polygon the detector got '
    + 'wrong). Cannot be undone.',
  inputSchema: { loteo_id: z.string().uuid(), draft_ids: z.array(z.string().uuid()).min(1).max(100) },
  annotations: { destructiveHint: true },
}, async ({ loteo_id, draft_ids }) => {
  const results = [];
  for (const id of draft_ids) {
    try {
      await api(`/loteos/${loteo_id}/drafts/${id}`, { method: 'DELETE' });
      results.push({ draft_id: id, ok: true });
    } catch (error) {
      results.push({ draft_id: id, ok: false, error: error.message });
    }
  }
  return json(results);
});

// ── Edificios (editor-deptos) ─────────────────────────────────

server.registerTool('list_buildings', {
  title: 'Listar edificios',
  description: 'Buildings of the account (the ones editor-deptos edits), with id and name. Start here to get a building_id.',
  annotations: { readOnlyHint: true },
}, async () => {
  const buildings = await api('/buildings');
  return json(buildings.map(b => ({ id: b.id, name: b.name, slug: b.slug, address: b.address })));
});

const unitsFileInput = {
  building_id: z.string().uuid(),
  file_path: z.string().min(1).describe(
    'Absolute path to the building JSON: { floors: [{ code, units: [{ code, status, ambientes, '
    + 'dormitorios, banos, total_m2, covered_m2, semi_m2, price_usd }] }] }. price_usd is saved as the '
    + 'unit\'s fixed USD price (pricing.amount). Keys starting with "_" are notes and are skipped.',
  ),
  code_map: z.record(z.string()).default({}).describe(
    'File code → building code, for units named differently in the editor (e.g. { "10A": "10B" }).',
  ),
};

// Read on every call, never cached: the preview and the save always see the current file and building.
async function loadUnitsDiff({ building_id, file_path, code_map }) {
  const file = JSON.parse(await readFile(file_path, 'utf8'));
  const building = await api(`/buildings/${building_id}`);
  return { building, diff: diffBuildingUnits(building, file, code_map) };
}

server.registerTool('preview_building_units', {
  title: 'Comparar unidades con un archivo',
  description:
    'Compares a building JSON file with the units saved for that building and returns what '
    + 'would change (before/after per unit, only the fields that differ), the codes found on one '
    + 'side only and the file fields that have no place in a unit (patio, for example). Saves nothing: '
    + 'show this to the user and use apply_building_units only after they agree.',
  inputSchema: unitsFileInput,
  annotations: { readOnlyHint: true },
}, async args => {
  const { building, diff } = await loadUnitsDiff(args);
  return json({ building: building.name, ...diff });
});

server.registerTool('apply_building_units', {
  title: 'Guardar unidades desde un archivo',
  description:
    'Saves the changes preview_building_units shows for the same file and code_map, one unit '
    + 'at a time. Only existing units are updated (nothing is created or deleted) and only the '
    + 'fields that differ are sent. `only_codes` limits it to some units. Run the preview first.',
  inputSchema: { ...unitsFileInput, only_codes: z.array(z.string()).optional() },
  annotations: { destructiveHint: false, idempotentHint: true },
}, async ({ only_codes, ...args }) => {
  const { diff } = await loadUnitsDiff(args);
  const wanted = only_codes && new Set(only_codes.map(c => c.toUpperCase()));
  const results = [];
  for (const change of diff.changes) {
    if (wanted && !wanted.has(change.code.toUpperCase()) && !wanted.has(change.file_code.toUpperCase())) continue;
    try {
      await api(`/buildings/units/${change.unit_id}`, { method: 'PATCH', body: change.after });
      results.push({ code: change.code, ok: true, fields: Object.keys(change.after) });
    } catch (error) {
      results.push({ code: change.code, ok: false, error: error.message });
    }
  }
  return json({
    updated: results.filter(r => r.ok).length,
    failed: results.filter(r => !r.ok).length,
    results,
    only_in_file: diff.only_in_file,
  });
});

// The back accepts these image types (upload.py); the extension decides the type sent.
const IMAGE_TYPES = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

/** Uploads one local image to the building's "units" folder in storage and returns its public URL. */
async function uploadUnitImage(buildingId, path) {
  const type = IMAGE_TYPES[extname(path).toLowerCase()];
  if (!type) throw new Error(`${path}: solo se suben jpg, png o webp`);
  const form = new FormData();
  form.append('file', new Blob([await readFile(path)], { type }), basename(path));
  form.append('purpose', 'units');
  return (await api(`/buildings/${buildingId}/images`, { method: 'POST', body: form })).url;
}

server.registerTool('set_unit_images', {
  title: 'Subir fotos a unidades',
  description:
    'Uploads local photos and sets them as the photos of a building\'s units (image_urls, the '
    + 'gallery of the unit in visor-deptos). Takes groups of files → unit codes, usually one group '
    + 'per unit type; a unit in several groups gets all of them, in order (the first one is the cover). '
    + 'Each file is uploaded once even if many units use it. With dry_run (default) nothing is '
    + 'uploaded: it returns what each unit would end up with, to show the user first. '
    + 'mode "replace" (default) leaves only the new photos, so running it again ends the same; '
    + '"append" adds them after the current ones (running it twice repeats them).',
  inputSchema: {
    building_id: z.string().uuid(),
    groups: z.array(z.object({
      unit_codes: z.array(z.string().min(1)).min(1),
      image_paths: z.array(z.string().min(1)).min(1).describe('Absolute paths to jpg/png/webp files.'),
    })).min(1),
    mode: z.enum(['replace', 'append']).default('replace'),
    dry_run: z.boolean().default(true),
  },
  annotations: { destructiveHint: true, idempotentHint: false },
}, async ({ building_id, groups, mode, dry_run }) => {
  const building = await api(`/buildings/${building_id}`);
  const plan = planUnitImages(building, groups);

  // Check every file before uploading anything, so a typo doesn't leave half the units done.
  const missing = [];
  for (const path of plan.paths) {
    try {
      await access(path);
      if (!IMAGE_TYPES[extname(path).toLowerCase()]) missing.push(`${path} (tipo no soportado)`);
    } catch {
      missing.push(path);
    }
  }
  if (missing.length) return json({ error: 'Hay archivos que no existen o no se pueden subir', missing });

  if (dry_run) {
    return json({
      dry_run: true,
      building: building.name,
      mode,
      uploads: plan.paths.length,
      unknown_codes: plan.unknown_codes,
      units: plan.units.map(u => ({
        code: u.code,
        current: u.current.length,
        after: mode === 'append' ? u.current.length + u.paths.length : u.paths.length,
        photos: u.paths.map(p => basename(p)),
      })),
    });
  }

  // Upload first, then save the units: if an upload fails no unit points at a missing photo.
  const urlByPath = new Map();
  for (const path of plan.paths) urlByPath.set(path, await uploadUnitImage(building_id, path));

  const results = [];
  for (const unit of plan.units) {
    const image_urls = nextImageUrls(unit.current, unit.paths.map(p => urlByPath.get(p)), mode);
    try {
      await api(`/buildings/units/${unit.unit_id}`, { method: 'PATCH', body: { image_urls } });
      results.push({ code: unit.code, ok: true, photos: image_urls.length });
    } catch (error) {
      results.push({ code: unit.code, ok: false, error: error.message });
    }
  }
  return json({
    uploaded: urlByPath.size,
    updated: results.filter(r => r.ok).length,
    failed: results.filter(r => !r.ok).length,
    unknown_codes: plan.unknown_codes,
    results,
  });
});

// stdout is the protocol channel: anything for humans goes to stderr.
await server.connect(new StdioServerTransport());
console.error(`notry-mcp listo, API: ${apiBase}`);
