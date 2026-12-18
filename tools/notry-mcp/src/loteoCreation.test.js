// Exercise loteo and lot management through stdio with a local HTTP stand-in.
// The test can observe uploads and failed writes without using a customer account.
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import sharp from 'sharp';

test('previews and applies loteo and lot writes through the MCP', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'notry-loteo-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const panorama_path = join(dir, 'panorama.jpg');
  const plano_path = join(dir, 'plano.png');
  // EXIF rotates the JPEG, so the dimensions saved must match the image the visor sees.
  const create = { width: 400, height: 800, channels: 3, background: 'white' };
  await sharp({ create }).jpeg().withMetadata({ orientation: 6 }).toFile(panorama_path);
  await writeFile(plano_path, 'invalid image');

  const writes = [];
  const loteoId = 'd2f8c51b-3ed7-46f2-a2a2-35d214745bd2';
  const loteoPath = `/loteos/${loteoId}`;
  const lotId = '246483d6-04e3-4f5b-9997-060f5d11fd99';
  const lotPath = `/lots/${lotId}`;
  const destinationId = '5a19d52e-9410-4075-bcc3-3279f8eb7ac2';
  let failPlano = false;
  let failLotPhoto = false;
  let existing = [];
  let savedLot;
  const backend = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const bytes = Buffer.concat(chunks);
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const send = data => res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(data));
    if (pathname === '/auth/login') return send({ access_token: 'fake-token' });
    if (req.method === 'GET' && pathname === loteoPath) return send(existing[0]);
    if (req.method === 'GET' && pathname === '/lots') return send({ items: [], total: 3 });
    if (pathname === lotPath) {
      if (req.method === 'GET') return send(savedLot);
      writes.push({ pathname, bytes });
      savedLot = { ...savedLot, ...JSON.parse(bytes) };
      return send(savedLot);
    }
    if (pathname.startsWith('/lots/')) {
      return res.writeHead(404, { 'Content-Type': 'application/json' })
        .end(JSON.stringify({ detail: 'Lote no encontrado' }));
    }
    if (req.method === 'GET') return send({ items: existing, total: existing.length });

    writes.push({ pathname, bytes, headers: req.headers });
    if (pathname === '/upload/presign') {
      const { kind } = JSON.parse(bytes);
      const { port } = backend.address();
      return send({
        upload_url: `http://127.0.0.1:${port}/storage/${kind}`,
        public_url: `https://storage.example/${kind}${kind.startsWith('lotes/') ? `/${writes.length}` : ''}`,
      });
    }
    if (pathname === '/storage/plano' && failPlano) return res.writeHead(503).end();
    if (pathname.startsWith('/storage/lotes/') && failLotPhoto) return res.writeHead(503).end();
    if (pathname.startsWith('/storage/')) return res.writeHead(200).end();
    if (pathname === '/upload/thumbnail') {
      return send({ thumbnail_url: `https://storage.example/thumb-${writes.length}` });
    }
    if (req.method === 'DELETE' && pathname === loteoPath) return res.writeHead(204).end();
    if (req.method === 'PATCH' && pathname === loteoPath) {
      existing[0] = { ...existing[0], ...JSON.parse(bytes) };
      return send(existing[0]);
    }
    return send({ id: loteoId, ...JSON.parse(bytes) });
  });
  await new Promise(resolve => backend.listen(0, '127.0.0.1', resolve));
  t.after(() => backend.close());

  const client = new Client({ name: 'loteo-test', version: '1.0.0' });
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: [fileURLToPath(new URL('./server.js', import.meta.url))],
    env: {
      NOTRY_API_BASE: `http://127.0.0.1:${backend.address().port}`,
      NOTRY_EMAIL: 'test@example.com',
      NOTRY_PASSWORD: 'fake-password',
    },
    stderr: 'pipe',
  }));
  t.after(() => client.close());

  const call = options => client.callTool({
    name: 'create_loteo',
    arguments: { name: 'Mirador del Río', panorama_path, plano_path, ...options },
  });
  assert.equal((await call({ dry_run: false })).isError, true);
  assert.deepEqual(writes, []);

  await sharp({ create }).png().toFile(plano_path);
  const preview = await call();
  assert.deepEqual(JSON.parse(preview.content[0].text), {
    dry_run: true,
    name: 'Mirador del Río',
    slug: 'mirador-del-rio',
    panorama_width: 800,
    panorama_height: 400,
    panorama: 'panorama.jpg',
    plano: 'plano.png',
  });
  assert.deepEqual(writes, []);

  failPlano = true;
  assert.match((await call({ dry_run: false })).content[0].text, /503/);
  assert.ok(!writes.some(write => write.pathname === '/loteos'));
  failPlano = false;
  writes.length = 0;

  const result = await call({ dry_run: false });
  assert.deepEqual(JSON.parse(result.content[0].text), {
    id: loteoId,
    name: 'Mirador del Río',
    slug: 'mirador-del-rio',
    panorama_width: 800,
    panorama_height: 400,
    image_url: 'https://storage.example/panorama',
    thumbnail_url: 'https://storage.example/thumb-3',
    blueprint_url: 'https://storage.example/plano',
    blueprint_thumbnail_url: 'https://storage.example/thumb-6',
  });
  assert.deepEqual(writes.map(write => write.pathname), [
    '/upload/presign', '/storage/panorama', '/upload/thumbnail',
    '/upload/presign', '/storage/plano', '/upload/thumbnail', '/loteos',
  ]);
  assert.equal(writes[1].headers.authorization, undefined);
  assert.match(writes[2].bytes.toString(), /name="kind"\r\n\r\npanorama/);
  assert.match(writes[5].bytes.toString(), /name="kind"\r\n\r\nplano/);

  // A retry after a successful creation should stop before uploading anything again.
  existing = [JSON.parse(result.content[0].text)];
  writes.length = 0;
  assert.match((await call({ dry_run: false })).content[0].text, /Ya existe/);
  assert.deepEqual(writes, []);

  const manage = (name, options = {}) => client.callTool({
    name,
    arguments: { loteo_id: loteoId, ...options },
  });
  const update = options => manage('update_loteo', options);
  const editPreview = await update({ name: 'Mirador Norte', panorama_path });
  assert.deepEqual(JSON.parse(editPreview.content[0].text).changes.name, {
    before: 'Mirador del Río', after: 'Mirador Norte',
  });
  assert.deepEqual(writes, []);

  // Even with a valid replacement panorama, a failed plano upload must block the PATCH.
  failPlano = true;
  assert.match((await update({ panorama_path, plano_path, dry_run: false })).content[0].text, /503/);
  assert.ok(!writes.some(write => write.pathname === loteoPath));
  failPlano = false;
  writes.length = 0;

  // Appending gallery photos in the same request as a panorama keeps the existing gallery.
  const oldPhoto = { url: 'https://storage.example/arrival.webp', caption: 'Entrada' };
  existing[0].loading_gallery = [oldPhoto];
  const loading_gallery = { photos: [{ path: plano_path, caption: 'Vista general' }] };
  const galleryPreview = await update({ panorama_path, loading_gallery });
  assert.deepEqual(JSON.parse(galleryPreview.content[0].text).changes.loading_gallery, {
    before: [oldPhoto], after: [oldPhoto, { filename: 'plano.png', caption: 'Vista general' }],
  });
  assert.equal((await update({
    loading_gallery: { photos: Array(6).fill({ path: plano_path }) }, dry_run: false,
  })).isError, true);
  assert.equal((await update({
    panorama_path, loading_gallery: { photos: [{ path: dir }] }, dry_run: false,
  })).isError, true);
  assert.deepEqual(writes, []);

  const edited = await update({ name: 'Mirador Norte', panorama_path, loading_gallery, dry_run: false });
  assert.equal(JSON.parse(edited.content[0].text).blueprint_url, 'https://storage.example/plano');
  assert.equal(writes.at(-1).pathname, loteoPath);
  assert.deepEqual(JSON.parse(writes.at(-1).bytes), {
    name: 'Mirador Norte', panorama_width: 800, panorama_height: 400,
    image_url: 'https://storage.example/panorama', thumbnail_url: 'https://storage.example/thumb-3',
    loading_gallery: [oldPhoto, { url: 'https://storage.example/galeria', caption: 'Vista general' }],
  });
  const galleryUpload = writes.find(write => write.pathname === '/storage/galeria');
  assert.equal(galleryUpload.headers['content-type'], 'image/webp');
  assert.equal((await sharp(galleryUpload.bytes).metadata()).format, 'webp');
  writes.length = 0;

  // false is the value that matters here: it must survive both the preview and the PATCH.
  existing[0].launched = true;
  const launchPreview = await update({ launched: false });
  assert.deepEqual(JSON.parse(launchPreview.content[0].text).changes, {
    launched: { before: true, after: false },
  });
  await update({ launched: false, dry_run: false });
  assert.deepEqual(JSON.parse(writes.at(-1).bytes), { launched: false });
  writes.length = 0;

  const cleared = await update({ loading_gallery: { mode: 'replace', photos: [] }, dry_run: false });
  assert.deepEqual(JSON.parse(cleared.content[0].text).loading_gallery, []);
  assert.deepEqual(writes.map(write => write.pathname), [loteoPath]);
  writes.length = 0;

  const photos = [plano_path, panorama_path];
  const lot = {
    name: 'Lote 12', price: 45000, photo_paths: photos,
    blueprint_coordinates: [[0.1, 0.2], [0.2, 0.2], [0.2, 0.3]],
  };
  const lots = [
    lot,
    { name: 'Lote 13', price: 46000, photo_paths: [plano_path, dir] },
    { name: 'Lote 14', price: 47000 },
  ];
  const lotPreview = JSON.parse((await manage('create_lots', { lots })).content[0].text);
  assert.equal(lotPreview.ready, 2);
  assert.deepEqual(lotPreview.results[0].photos, ['plano.png', 'panorama.jpg']);
  assert.deepEqual(writes, []);

  // A storage failure must leave the affected lot uncreated.
  failLotPhoto = true;
  const failedLot = await manage('create_lots', { lots: [lot], dry_run: false });
  assert.equal(JSON.parse(failedLot.content[0].text).failed, 1);
  assert.ok(!writes.some(write => write.pathname === '/lots'));
  failLotPhoto = false;
  writes.length = 0;

  const createdLots = JSON.parse((await manage('create_lots', { lots, dry_run: false })).content[0].text);
  assert.equal(createdLots.created, 2);
  assert.equal(createdLots.failed, 1);
  const firstLot = JSON.parse(writes.find(write => write.pathname === '/lots').bytes);
  const kind = `lotes/${loteoId}`;
  assert.deepEqual(firstLot, {
    loteo_id: loteoId, name: lot.name, price: lot.price, status: 'available',
    blueprint_coordinates: lot.blueprint_coordinates,
    image_urls: [`https://storage.example/${kind}/1`, `https://storage.example/${kind}/4`],
  });
  assert.deepEqual(createdLots.results[0].image_urls, firstLot.image_urls);
  assert.equal(writes.filter(write => write.pathname === '/upload/presign').length, 2);
  assert.equal(writes.filter(write => write.pathname === '/lots').length, 2);
  writes.length = 0;

  savedLot = { ...firstLot, id: lotId, status: 'reserved', comments: 'Nota anterior' };
  const updateLots = (items, dry_run) => client.callTool({
    name: 'update_lots',
    arguments: { lots: items, dry_run },
  });
  const getLot = await client.callTool({ name: 'get_lot', arguments: { lot_id: lotId } });
  assert.deepEqual(JSON.parse(getLot.content[0].text), savedLot);

  const lotChange = {
    lot_id: lotId, price: 47000, comments: null,
    image_urls: [firstLot.image_urls[0]], photo_paths: [panorama_path],
  };
  const lotEditPreview = JSON.parse((await updateLots([lotChange])).content[0].text);
  assert.deepEqual(lotEditPreview.results[0].changes, {
    price: { before: firstLot.price, after: 47000 },
    comments: { before: 'Nota anterior', after: null },
    image_urls: {
      before: firstLot.image_urls,
      after: [firstLot.image_urls[0], { filename: 'panorama.jpg' }],
    },
  });
  assert.deepEqual(writes, []);

  // A bad local file or failed upload must leave the saved lot and its photos intact.
  const invalid = await updateLots([{ ...lotChange, photo_paths: [panorama_path, dir] }], false);
  assert.equal(JSON.parse(invalid.content[0].text).failed, 1);
  assert.deepEqual(writes, []);
  failLotPhoto = true;
  const failedEdit = await updateLots([lotChange], false);
  assert.match(JSON.parse(failedEdit.content[0].text).results[0].error, /503/);
  assert.ok(!writes.some(write => write.pathname === lotPath));
  failLotPhoto = false;
  writes.length = 0;

  const missingId = '37132cc6-bcc2-4a5f-aeba-8e0788862f41';
  const editedLots = JSON.parse((await updateLots([
    { lot_id: missingId, status: 'unavailable' }, lotChange,
  ], false)).content[0].text);
  assert.equal(editedLots.updated, 1);
  assert.equal(editedLots.failed, 1);
  assert.match(editedLots.results[0].error, /404/);
  assert.deepEqual(writes.map(write => write.pathname), [
    '/upload/presign', `/storage/${kind}`, '/upload/thumbnail', lotPath,
  ]);
  assert.deepEqual(JSON.parse(writes.at(-1).bytes), {
    price: 47000, comments: null,
    image_urls: [firstLot.image_urls[0], `https://storage.example/${kind}/1`],
  });
  assert.equal(savedLot.status, 'reserved');

  // Omitting photos leaves them alone. An empty list clears them without an upload.
  writes.length = 0;
  const statusEdit = await updateLots([{ lot_id: lotId, status: 'unavailable' }], false);
  assert.equal(JSON.parse(statusEdit.content[0].text).updated, 1);
  assert.deepEqual(JSON.parse(writes[0].bytes), { status: 'unavailable' });
  const clearedPhotos = await updateLots([{ lot_id: lotId, image_urls: [] }], false);
  assert.deepEqual(JSON.parse(clearedPhotos.content[0].text).results[0].values, { image_urls: [] });
  assert.deepEqual(writes.map(write => write.pathname), [lotPath, lotPath]);
  writes.length = 0;

  // The chip label reaches the PATCH trimmed, null clears it, and one longer than the column never leaves the MCP.
  await updateLots([{ lot_id: lotId, badge_label: ' D11 ' }], false);
  await updateLots([{ lot_id: lotId, badge_label: null }], false);
  assert.deepEqual(writes.map(write => JSON.parse(write.bytes)), [{ badge_label: 'D11' }, { badge_label: null }]);
  assert.equal((await updateLots([{ lot_id: lotId, badge_label: 'MZ-D-11' }], false)).isError, true);
  assert.equal(writes.length, 2);
  writes.length = 0;

  // A move preserves explicitly supplied geometry and previews the implicit plano reset.
  const move = {
    lot_id: lotId, loteo_id: destinationId, name: 'Lote 12 bis', slug: 'lote-12-bis',
    manzana: 'D', area_m2: 450, frente: 15, fondo: 30, orientation: 'Norte',
    sold_by_advisor_id: null, coordinates_360: [[1, 1], [2, 2], [3, 1]],
    geo_coordinates: [[-34, -58], [-34.01, -58.01], [-34.02, -58]],
  };
  const movePreview = JSON.parse((await updateLots([move])).content[0].text).results[0];
  assert.deepEqual(movePreview.changes.blueprint_coordinates, {
    before: firstLot.blueprint_coordinates, after: null,
  });
  assert.deepEqual(movePreview.changes.coordinates_360.after, move.coordinates_360);
  const moved = JSON.parse((await updateLots([move], false)).content[0].text);
  assert.equal(moved.updated, 1);
  const { lot_id: _lotId, ...moveFields } = move;
  assert.deepEqual(JSON.parse(writes[0].bytes), moveFields);
  writes.length = 0;

  // The delete preview and an incorrect confirmation cannot remove the loteo.
  const deletePreview = await manage('delete_loteo');
  assert.equal(JSON.parse(deletePreview.content[0].text).lots_to_delete, 3);
  assert.equal((await manage('delete_loteo', { confirm_name: 'Mirador del Río', dry_run: false })).isError, true);
  assert.deepEqual(writes, []);
  const deleted = await manage('delete_loteo', { confirm_name: 'Mirador Norte', dry_run: false });
  assert.equal(JSON.parse(deleted.content[0].text).deleted, true);
  assert.deepEqual(writes.map(write => write.pathname), [loteoPath]);
});
