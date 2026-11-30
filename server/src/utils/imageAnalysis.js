const crypto = require('crypto');
const exifParser = require('exif-parser');

function detectImageType(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return 'unknown';
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpeg';
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'png';
  }
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return 'unknown';
}

/**
 * Computes a 64-bit hex signature by dividing the payload into 64 slices
 * and comparing each slice's mean byte intensity against the overall mean.
 * Also stores exact SHA-256 for exact reuse detection.
 */
function computePhotoHashes(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return { sha256: null, perceptualHex: null };
  }
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');

  // Skip header bytes where possible so slight metadata edits still match closely
  const start = Math.min(Math.floor(buffer.length * 0.1), 512);
  const payload = buffer.length > start + 64 ? buffer.subarray(start) : buffer;
  const bins = 64;
  const sliceLen = Math.max(1, Math.floor(payload.length / bins));
  const means = new Array(bins).fill(0);
  let totalMean = 0;

  for (let i = 0; i < bins; i++) {
    const offset = Math.min(payload.length - 1, i * sliceLen);
    const end = Math.min(payload.length, offset + sliceLen);
    let sum = 0;
    const count = Math.max(1, end - offset);
    for (let j = offset; j < end; j++) {
      sum += payload[j];
    }
    means[i] = sum / count;
    totalMean += means[i];
  }
  totalMean /= bins;

  let bits = '';
  for (let i = 0; i < bins; i++) {
    bits += means[i] >= totalMean ? '1' : '0';
  }
  let hex = '';
  for (let i = 0; i < 64; i += 4) {
    hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
  }

  return { sha256, perceptualHex: hex };
}

function photoSimilarity(hashA, hashB) {
  if (!hashA || !hashB) return 0;
  if (hashA.sha256 && hashB.sha256 && hashA.sha256 === hashB.sha256) return 1.0;
  const pA = hashA.perceptualHex || hashA;
  const pB = hashB.perceptualHex || hashB;
  if (typeof pA !== 'string' || typeof pB !== 'string' || pA.length !== pB.length) return 0;

  let matchingBits = 0;
  const totalBits = pA.length * 4;
  for (let i = 0; i < pA.length; i++) {
    const xor = parseInt(pA[i], 16) ^ parseInt(pB[i], 16);
    // Count zero bits in 4-bit nibble
    const setBits = ((xor >> 3) & 1) + ((xor >> 2) & 1) + ((xor >> 1) & 1) + (xor & 1);
    matchingBits += 4 - setBits;
  }
  return matchingBits / totalBits;
}

function extractExifMetadata(buffer, originalName = '') {
  const type = detectImageType(buffer);
  const meta = {
    imageType: type,
    originalName,
    sizeBytes: buffer ? buffer.length : 0,
    hasCameraExif: false,
    cameraMake: null,
    cameraModel: null,
    software: null,
    capturedAt: null,
    exifLat: null,
    exifLng: null,
  };

  if (!Buffer.isBuffer(buffer) || type !== 'jpeg') {
    return meta;
  }

  try {
    const parser = exifParser.create(buffer);
    const result = parser.parse();
    const tags = result.tags || {};
    if (tags.Make || tags.Model) {
      meta.hasCameraExif = true;
      meta.cameraMake = tags.Make || null;
      meta.cameraModel = tags.Model || null;
    }
    if (tags.Software) {
      meta.software = String(tags.Software);
    }
    const ts = tags.DateTimeOriginal || tags.CreateDate || tags.ModifyDate;
    if (typeof ts === 'number' && ts > 0) {
      meta.capturedAt = new Date(ts * 1000).toISOString();
    }
    if (typeof tags.GPSLatitude === 'number' && typeof tags.GPSLongitude === 'number') {
      meta.exifLat = tags.GPSLatitude;
      meta.exifLng = tags.GPSLongitude;
    }
  } catch {
    // Non-EXIF or truncated JPEG headers are handled gracefully
  }

  return meta;
}

function analyzeImageBuffer(buffer, originalName = '') {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return {
      hashes: { sha256: null, perceptualHex: null },
      meta: { imageType: 'none', originalName, sizeBytes: 0, hasCameraExif: false },
    };
  }
  const hashes = computePhotoHashes(buffer);
  const meta = extractExifMetadata(buffer, originalName);
  return { hashes, meta };
}

module.exports = {
  detectImageType,
  computePhotoHashes,
  photoSimilarity,
  extractExifMetadata,
  analyzeImageBuffer,
};
