/**
 * Validates file signatures (magic bytes) and strips EXIF/APP/metadata chunks
 * purely in TypeScript/Buffer without fragile native binary dependencies.
 */

export type DetectedImageType = 'jpeg' | 'png' | 'webp' | null;

export function detectImageMagicBytes(buf: Buffer): DetectedImageType {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'png';
  }
  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

/**
 * Strips JPEG APP1-APP15 (EXIF/GPS/XMP/IPTC) and COM comment segments while keeping
 * APP0 (JFIF) and all image scan data intact.
 */
export function stripJpegMetadata(buf: Buffer): Buffer {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return buf;
  const chunks: Buffer[] = [buf.subarray(0, 2)];
  let offset = 2;

  while (offset + 4 <= buf.length) {
    if (buf[offset] !== 0xff) break;
    const marker = buf[offset + 1];
    // Start of scan: copy remainder verbatim
    if (marker === 0xda) {
      chunks.push(buf.subarray(offset));
      return Buffer.concat(chunks);
    }
    // Standalone markers without length
    if (marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      chunks.push(buf.subarray(offset, offset + 2));
      offset += 2;
      continue;
    }
    const segLen = buf.readUInt16BE(offset + 2);
    const segEnd = offset + 2 + segLen;
    if (segEnd > buf.length) break;

    const isMetadataSegment = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
    if (!isMetadataSegment) {
      chunks.push(buf.subarray(offset, segEnd));
    }
    offset = segEnd;
  }

  return chunks.length > 1 ? Buffer.concat(chunks) : buf;
}

/**
 * Strips PNG metadata chunks (tEXt, iTXt, zTXt, eXIf, tIME) leaving critical image chunks intact.
 */
export function stripPngMetadata(buf: Buffer): Buffer {
  if (buf.length < 8) return buf;
  const strippedTypes = new Set(['tEXt', 'iTXt', 'zTXt', 'eXIf', 'tIME']);
  const chunks: Buffer[] = [buf.subarray(0, 8)];
  let offset = 8;

  while (offset + 8 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
    const chunkEnd = offset + 12 + length;
    if (chunkEnd > buf.length) break;
    if (!strippedTypes.has(type)) {
      chunks.push(buf.subarray(offset, chunkEnd));
    }
    offset = chunkEnd;
  }

  return Buffer.concat(chunks);
}

export function sanitizeImageBuffer(
  buf: Buffer
): { ok: true; type: 'jpeg' | 'png' | 'webp'; ext: string; mime: string; cleanBuffer: Buffer; metadataStripped: boolean } | { ok: false; error: string } {
  const type = detectImageMagicBytes(buf);
  if (!type) {
    return { ok: false, error: 'Invalid image file signature. Only JPEG, PNG, and WebP images are permitted.' };
  }
  if (type === 'jpeg') {
    return {
      ok: true,
      type,
      ext: 'jpg',
      mime: 'image/jpeg',
      cleanBuffer: stripJpegMetadata(buf),
      metadataStripped: true,
    };
  }
  if (type === 'png') {
    return {
      ok: true,
      type,
      ext: 'png',
      mime: 'image/png',
      cleanBuffer: stripPngMetadata(buf),
      metadataStripped: true,
    };
  }
  return {
    ok: true,
    type: 'webp',
    ext: 'webp',
    mime: 'image/webp',
    cleanBuffer: buf,
    metadataStripped: false,
  };
}
