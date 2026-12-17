// Art file checks. The file's first bytes must match its type, so a renamed
// script or executable is turned away even if its name ends in .png.

export const MAX_BYTES = 20 * 1024 * 1024; // Shopify's limit for files

const startsWith = (bytes, sig, offset = 0) => sig.every((b, i) => bytes[offset + i] === b);

/** Returns { ok: true, mimeType, ext } or { ok: false, error }. */
export function checkArt(bytes, name = '') {
  if (!bytes || bytes.length === 0) return { ok: false, error: 'Upload your art.' };
  if (bytes.length > MAX_BYTES) return { ok: false, error: 'Art files can be up to 20 MB.' };

  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { ok: true, mimeType: 'image/png', ext: 'png' };
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return { ok: true, mimeType: 'image/jpeg', ext: 'jpg' };
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) return { ok: true, mimeType: 'image/webp', ext: 'webp' };
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
    // Illustrator files saved with PDF compatibility start like a PDF.
    const isAi = /\.ai$/i.test(name);
    return { ok: true, mimeType: isAi ? 'application/postscript' : 'application/pdf', ext: isAi ? 'ai' : 'pdf' };
  }
  const head = new TextDecoder().decode(bytes.slice(0, 2048)).replace(/^\uFEFF/, '').trimStart();
  if ((head.startsWith('<?xml') || head.startsWith('<svg') || head.startsWith('<!--')) && /<svg[\s>]/i.test(head)) {
    return { ok: true, mimeType: 'image/svg+xml', ext: 'svg' };
  }
  return { ok: false, error: 'Use a PNG, JPG, WebP, SVG, PDF or AI file.' };
}

/** A safe file name for storage: KERN-<id>-<cleaned name>.<ext> */
export function storedName(id, original, ext) {
  const base = String(original || 'art').replace(/\.[^.]*$/, '').normalize('NFKD').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'art';
  return `KERN-${id}-${base}.${ext}`;
}
