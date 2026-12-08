// Prepares local images for loteos and lots using the apps' upload endpoints.
// Panoramas keep their original bytes and loading photos use a smaller WebP.
import fs from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { basename, isAbsolute } from 'node:path';
import sharp from 'sharp';
import { api } from './api.js';

const CONTENT_TYPES = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' };

/** Decode a resized copy during preflight so invalid files fail before any upload. */
async function prepareImage(path, kind, maxSize, quality) {
  try {
    if (!isAbsolute(path) || !(await stat(path)).isFile()) {
      throw new Error('Se necesita la ruta absoluta de un archivo');
    }
    const image = sharp(path);
    const { format, autoOrient } = await image.metadata();
    const type = CONTENT_TYPES[format];
    if (!type) throw new Error('Solo se aceptan JPG, PNG, WebP o GIF');

    // Match the browser's orientation, especially for rotated JPEGs.
    const resized = await image.autoOrient()
      .resize(maxSize, maxSize, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality }).toBuffer();
    return {
      kind,
      filename: basename(path),
      ...autoOrient,
      path,
      type,
      resized: new Blob([resized], { type: 'image/webp' }),
    };
  } catch (error) {
    throw new Error(`${kind} (${path}): ${error.message}`, { cause: error });
  }
}

/** Match the editor thumbnail. An omitted path means the image is unchanged. */
export async function prepareImageWithThumbnail(path, kind) {
  if (!path) return undefined;
  return prepareImage(path, kind, 800, 85);
}

/** Match plataforma-web's loading gallery size so the photos load quickly. */
export async function prepareGalleryPhoto({ path, caption }) {
  const { kind, filename, resized } = await prepareImage(path, 'galeria', 1600, 82);
  return { kind, filename, caption: caption || null, resized };
}

const webpName = filename => `${filename.replace(/\.[^.]+$/, '')}.webp`;

/** Send one image directly to storage using the upload URL issued by Notry. */
async function putImage(kind, filename, file) {
  const { upload_url, public_url } = await api('/upload/presign', {
    method: 'POST',
    body: { filename, content_type: file.type, kind },
  });
  // The signed URL authorizes this PUT. The Notry session stays with the API client.
  const response = await fetch(upload_url, {
    method: 'PUT',
    headers: { 'Content-Type': file.type },
    body: file,
  });
  if (!response.ok) throw new Error(`No se pudo subir ${kind} (${filename}): HTTP ${response.status}`);
  return public_url;
}

/** Return public URLs only after both versions are available in storage. */
export async function uploadImageWithThumbnail({ kind, filename, path, type, resized }) {
  // Stream on current Node versions, with a Blob fallback for Node 18.
  const original = fs.openAsBlob
    ? await fs.openAsBlob(path, { type })
    : new Blob([await readFile(path)], { type });
  const url = await putImage(kind, filename, original);

  const form = new FormData();
  form.append('file', resized, webpName(filename));
  form.append('kind', kind);
  const { thumbnail_url } = await api('/upload/thumbnail', { method: 'POST', body: form });
  return { url, thumbnail_url };
}

/** Save the compressed image as the gallery source, with its optional caption. */
export async function uploadGalleryPhoto({ kind, filename, resized, caption }) {
  const url = await putImage(kind, webpName(filename), resized);
  return { url, caption };
}
