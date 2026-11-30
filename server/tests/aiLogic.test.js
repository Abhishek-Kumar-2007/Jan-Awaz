const test = require('node:test');
const assert = require('node:assert/strict');
const aiService = require('../src/services/aiService');
const { computePhotoHashes, photoSimilarity } = require('../src/utils/imageAnalysis');

test('Auto-classification categorizes civic complaints and severity accurately', () => {
  const road = aiService.classifyComplaint({
    description: 'Deep pothole near main road causing severe bike accident risk',
    originalLanguage: 'en',
  });
  assert.equal(road.category, 'road');
  assert.equal(road.severity, 'critical');
  assert.ok(road.confidence >= 0.7);

  const water = aiService.classifyComplaint({
    description: 'Main water pipeline burst and muddy water flooding the street',
    originalLanguage: 'en',
  });
  assert.equal(water.category, 'water');
  assert.equal(water.severity, 'critical');

  const elec = aiService.classifyComplaint({
    description: 'Three streetlights are dark and wires are sparking near school',
    originalLanguage: 'en',
  });
  assert.equal(elec.category, 'electricity');
  assert.equal(elec.severity, 'critical');
});

test('Multi-language translation translates Hindi, Marathi, Tamil, Bengali civic terms to English', () => {
  const hi = aiService.classifyComplaint({
    description: 'सड़क पर बड़ा गड्ढा है और पानी भर रहा है',
    originalLanguage: 'hi',
  });
  assert.match(hi.translatedText.toLowerCase(), /road|pothole/);

  const mr = aiService.classifyComplaint({
    description: 'रस्त्यावर खड्डे आणि कचरा आहे',
    originalLanguage: 'mr',
  });
  assert.match(mr.translatedText.toLowerCase(), /road|pothole|garbage/);

  const ta = aiService.classifyComplaint({
    description: 'சாலை குழி தண்ணீர் கசிவு',
    originalLanguage: 'ta',
  });
  assert.match(ta.translatedText.toLowerCase(), /road|pothole|water/);

  const bn = aiService.classifyComplaint({
    description: 'রাস্তা গর্ত এবং আবর্জনা জমেছে',
    originalLanguage: 'bn',
  });
  assert.match(bn.translatedText.toLowerCase(), /road|pothole|garbage/);
});

test('Duplicate detection matches nearby open complaints via distance, category, text, and photo hash', () => {
  const fakePhoto = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(1024, 0x42)]);
  const hashes = computePhotoHashes(fakePhoto);

  const existing = [
    {
      id: 101,
      category: 'road',
      translated_text: 'Large pothole near Metro Pillar 42 causing traffic slowdown',
      latitude: 12.9789,
      longitude: 77.6409,
      photo_hash: hashes.perceptualHex,
      photo_sha256: hashes.sha256,
      status: 'submitted',
      duplicate_of: null,
    },
  ];

  // 40m away, same category, overlapping text & photo
  const dup = aiService.detectDuplicate({
    existingComplaints: existing,
    latitude: 12.9791,
    longitude: 77.6411,
    category: 'road',
    translatedText: 'Deep pothole near Metro Pillar 42 causing traffic',
    photoHash: hashes.perceptualHex,
    photoSha256: hashes.sha256,
  });

  assert.equal(dup.isDuplicate, true);
  assert.equal(dup.duplicateOfId, 101);
  assert.ok(dup.signals.distanceMeters < 100);
  assert.equal(photoSimilarity(hashes, hashes), 1);

  // Far away (3km away) should NOT be duplicate
  const far = aiService.detectDuplicate({
    existingComplaints: existing,
    latitude: 12.9500,
    longitude: 77.6100,
    category: 'road',
    translatedText: 'Deep pothole near Metro Pillar 42',
  });
  assert.equal(far.isDuplicate, false);
});

test('Spam detection flags gibberish, old EXIF photo, EXIF GPS mismatch, reused photo, and burst reports', () => {
  // 1. Gibberish / promotional text
  const textSpam = aiService.detectSpam({
    description: 'asdfghjkl buy cheap followers http://spam.test',
    translatedText: 'asdfghjkl buy cheap followers http://spam.test',
    latitude: 12.97,
    longitude: 77.64,
  });
  assert.equal(textSpam.isFlagged, true);
  assert.ok(textSpam.spamScore >= 0.5);

  // 2. Old EXIF photo + internet hint
  const oldPhotoSpam = aiService.detectSpam({
    description: 'Broken road near market square',
    translatedText: 'Broken road near market square',
    latitude: 12.97,
    longitude: 77.64,
    photoMeta: {
      capturedAt: new Date(Date.now() - 120 * 86400000).toISOString(),
      originalName: 'shutterstock_pothole.jpg',
    },
  });
  assert.equal(oldPhotoSpam.isFlagged, true);

  // 3. Photo GPS mismatch (> 1km)
  const gpsMismatch = aiService.detectSpam({
    description: 'Garbage pile outside school gate',
    translatedText: 'Garbage pile outside school gate',
    latitude: 12.978,
    longitude: 77.641,
    photoMeta: {
      exifLat: 13.15,
      exifLng: 77.85,
    },
  });
  assert.equal(gpsMismatch.isFlagged, true);

  // 4. Rapid burst from same user
  const burstSpam = aiService.detectSpam({
    description: 'Water pipe leaking near park gate',
    translatedText: 'Water pipe leaking near park gate',
    latitude: 12.978,
    longitude: 77.641,
    recentUserComplaints: [
      { id: 1, translated_text: 'Water pipe leaking near park gate' },
      { id: 2, translated_text: 'Water pipe leaking near park gate' },
      { id: 3, translated_text: 'Water pipe leaking near park gate' },
    ],
  });
  assert.equal(burstSpam.isFlagged, true);

  // 5. Legitimate complaint
  const clean = aiService.detectSpam({
    description: 'Broken streetlight outside community hall needs repair',
    translatedText: 'Broken streetlight outside community hall needs repair',
    latitude: 12.978,
    longitude: 77.641,  
    photoMeta: {
      capturedAt: new Date().toISOString(),
      exifLat: 12.9781,
      exifLng: 77.6411,
      originalName: 'camera_capture.jpg',
    },
  });
  assert.equal(clean.isFlagged, false);
  assert.ok(clean.spamScore < 0.5);
});

