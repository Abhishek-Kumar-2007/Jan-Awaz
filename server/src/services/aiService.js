const config = require('../config');
const { haversineDistanceMeters } = require('../utils/geo');
const { photoSimilarity } = require('../utils/imageAnalysis');

const STOP_WORDS = new Set([
  'the', 'is', 'at', 'which', 'on', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'for',
  'with', 'near', 'by', 'from', 'this', 'that', 'it', 'are', 'was', 'has', 'have',
  'been', 'there', 'here', 'very', 'please', 'help', 'not', 'no', 'my', 'our', 'front',
]);

// Multi-language civic phrase/word glossary -> English
const MULTILANG_GLOSSARY = [
  // Hindi (Devanagari & common Hinglish)
  ['गड्ढा', 'pothole'],
  ['गड्ढे', 'potholes'],
  ['सड़क', 'road'],
  ['रास्ता', 'road'],
  ['फुटपाथ', 'footpath'],
  ['टूटी', 'broken'],
  ['टूटा', 'broken'],
  ['कचरा', 'garbage'],
  ['कूड़ा', 'garbage'],
  ['गंदगी', 'filth garbage'],
  ['ढेर', 'pile'],
  ['डस्टबिन', 'dustbin'],
  ['सफाई', 'cleaning sanitation'],
  ['नाली', 'drain'],
  ['नाला', 'drain'],
  ['सीवर', 'sewer'],
  ['बदबू', 'foul smell'],
  ['पानी', 'water'],
  ['लीक', 'leak'],
  ['रिसाव', 'leakage'],
  ['पाइप', 'pipe'],
  ['पाइपलाइन', 'pipeline'],
  ['नल', 'tap'],
  ['जलभराव', 'waterlogging'],
  ['भर रहा है', 'is overflowing'],
  ['बिजली', 'electricity'],
  ['स्ट्रीट लाइट', 'streetlight'],
  ['खंभा', 'pole'],
  ['तार', 'wire'],
  ['अंधेरा', 'darkness'],
  ['बंद है', 'is not working'],
  ['खराब', 'broken faulty'],
  ['शौचालय', 'public toilet'],
  ['तुरंत', 'urgent'],
  ['खतरनाक', 'dangerous'],
  ['घर के सामने', 'in front of house'],
  ['दिन से', 'days'],
  ['उठाया नहीं गया', 'not picked up'],
  ['sadak', 'road'],
  ['gaddha', 'pothole'],
  ['kachra', 'garbage'],
  ['paani', 'water'],
  ['naali', 'drain'],
  ['bijli', 'electricity'],

  // Marathi
  ['खड्डा', 'pothole'],
  ['खड्डे', 'potholes'],
  ['रस्ता', 'road'],
  ['कचरा', 'garbage'],
  ['गटार', 'drain sewer'],
  ['पाणी', 'water'],
  ['गळती', 'leakage'],
  ['वीज', 'electricity'],
  ['दिवे', 'streetlights'],
  ['बंद आहेत', 'are off'],
  ['स्वच्छता', 'sanitation'],

  // Tamil
  ['சாலை', 'road'],
  ['குழி', 'pothole'],
  ['குப்பை', 'garbage'],
  ['தண்ணீர்', 'water'],
  ['கசிவு', 'leakage'],
  ['கழிவுநீர்', 'sewage drain'],
  ['தெருவிளக்கு', 'streetlight'],
  ['மின்சாரம்', 'electricity'],
  ['உடைந்துள்ளது', 'broken'],

  // Bengali
  ['রাস্তা', 'road'],
  ['গর্ত', 'pothole'],
  ['আবর্জনা', 'garbage'],
  ['ময়লা', 'garbage filth'],
  ['জল', 'water'],
  ['পানি', 'water'],
  ['নর্দমা', 'drain'],
  ['বিদ্যুৎ', 'electricity'],
  ['রাস্তার আলো', 'streetlight'],
  ['ভাঙা', 'broken'],
];

const CATEGORY_KEYWORDS = {
  road: [
    'pothole', 'potholes', 'road', 'asphalt', 'highway', 'street', 'footpath', 'sidewalk',
    'pavement', 'crater', 'manhole', 'traffic', 'bump', 'speedbreaker', 'divider', 'bridge',
    'tar', 'collapsed', 'uneven', 'crack', 'skid',
  ],
  garbage: [
    'garbage', 'trash', 'waste', 'dump', 'dumpster', 'litter', 'rubbish', 'dustbin', 'bin',
    'plastic', 'compost', 'debris', 'pile', 'stink', 'smell', 'dead animal', 'sweeping',
  ],
  water: [
    'water', 'pipe', 'pipeline', 'leak', 'leakage', 'tap', 'supply', 'burst', 'valve',
    'flood', 'waterlogging', 'muddy', 'contaminated', 'drinking', 'borewell', 'tanker',
  ],
  electricity: [
    'electricity', 'streetlight', 'streetlights', 'light', 'lamp', 'pole', 'wire', 'wires',
    'cable', 'transformer', 'power', 'outage', 'blackout', 'dark', 'sparking', 'short circuit',
    'flickering', 'junction box', 'shock',
  ],
  sanitation: [
    'sanitation', 'drain', 'drainage', 'sewer', 'sewage', 'toilet', 'restroom', 'urinal',
    'clogged', 'overflow', 'overflowing', 'mosquito', 'hygiene', 'sludge', 'stormwater',
  ],
  other: [
    'tree', 'park', 'encroachment', 'stray', 'noise', 'signboard', 'graffiti', 'bench',
  ],
};

const CRITICAL_KEYWORDS = [
  'burst', 'live wire', 'sparking', 'electrocution', 'collapsed', 'accident', 'severe',
  'flood', 'contaminated', 'toxic', 'hospital', 'school', 'emergency', 'dangerous', 'critical',
];

const HIGH_KEYWORDS = [
  'deep', 'overflowing', 'dark', 'blocked', 'broken', 'gridlock', 'urgent', 'days',
  'hazard', 'leaking', 'outage', 'huge', 'large', 'high',
];

const LOW_KEYWORDS = [
  'minor', 'small', 'paint', 'cosmetic', 'trim', 'flickering', 'bench', 'signboard',
];

function translateToEnglish(text, sourceLang = 'en') {
  if (!text) return '';
  const cleaned = String(text).trim();
  if (sourceLang === 'en' && /^[\x00-\x7F\s.,!?'"()\-:/0-9]+$/.test(cleaned)) {
    return cleaned;
  }

  let translated = cleaned;
  let replacedAny = false;
  for (const [nativeTerm, englishTerm] of MULTILANG_GLOSSARY) {
    if (translated.toLowerCase().includes(nativeTerm.toLowerCase())) {
      const escaped = nativeTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      translated = translated.replace(new RegExp(escaped, 'gi'), ` ${englishTerm} `);
      replacedAny = true;
    }
  }

  translated = translated.replace(/\s+/g, ' ').trim();
  if (replacedAny && sourceLang !== 'en') {
    // Strip remaining non-ASCII fragments only if enough English tokens were extracted
    const asciiTokens = translated
      .split(/\s+/)
      .filter((t) => /^[a-zA-Z0-9.,!?\-/:']+$/.test(t));
    if (asciiTokens.length >= 2) {
      return `${asciiTokens.join(' ')} [Translated from ${sourceLang.toUpperCase()}]`;
    }
  }

  return sourceLang === 'en' ? cleaned : `${translated} [${sourceLang.toUpperCase()}]`;
}

function classifyComplaint({ description = '', originalLanguage = 'en', photoName = '' }) {
  const translatedText = translateToEnglish(description, originalLanguage);
  const combined = `${translatedText} ${description} ${photoName}`.toLowerCase();

  const scores = {};
  for (const cat of config.CATEGORIES) {
    scores[cat] = 0;
  }

  for (const [category, words] of Object.entries(CATEGORY_KEYWORDS)) {
    for (const kw of words) {
      if (combined.includes(kw)) {
        // Multi-word or exact token bonus
        const regex = new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
        scores[category] += regex.test(combined) ? 2 : 1;
      }
    }
  }

  let bestCategory = 'other';
  let bestScore = 0;
  for (const [cat, score] of Object.entries(scores)) {
    if (score > bestScore) {
      bestScore = score;
      bestCategory = cat;
    }
  }

  // Severity detection
  let severity = 'medium';
  if (CRITICAL_KEYWORDS.some((kw) => combined.includes(kw))) {
    severity = 'critical';
  } else if (HIGH_KEYWORDS.some((kw) => combined.includes(kw))) {
    severity = 'high';
  } else if (LOW_KEYWORDS.some((kw) => combined.includes(kw))) {
    severity = 'low';
  }

  const totalMatches = Object.values(scores).reduce((acc, s) => acc + s, 0);
  const confidence =
    bestScore === 0
      ? 0.45
      : Number(Math.min(0.97, 0.62 + (bestScore / Math.max(1, totalMatches)) * 0.25 + Math.min(bestScore, 4) * 0.03).toFixed(2));

  return {
    category: bestCategory,
    severity,
    confidence,
    translatedText,
    scores,
  };
}

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/\[translated from [a-z]+\]/gi, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));
}

function computeTextSimilarity(textA, textB) {
  const tokensA = new Set(tokenize(textA));
  const tokensB = new Set(tokenize(textB));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;

  let intersection = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) intersection++;
  }
  const union = tokensA.size + tokensB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function detectDuplicate({
  existingComplaints,
  latitude,
  longitude,
  category,
  translatedText,
  photoHash,
  photoSha256,
}) {
  let bestMatch = null;
  let bestScore = 0;
  let bestSignals = null;

  for (const existing of existingComplaints) {
    if (existing.duplicate_of || existing.status === 'resolved' || existing.status === 'rejected') {
      continue;
    }

    const distanceMeters = haversineDistanceMeters(
      latitude,
      longitude,
      existing.latitude,
      existing.longitude
    );
    const sameCategory = existing.category === category;
    const textSim = computeTextSimilarity(translatedText, existing.translated_text);
    const imgSim =
      photoHash || photoSha256
        ? photoSimilarity(
            { sha256: photoSha256, perceptualHex: photoHash },
            { sha256: existing.photo_sha256, perceptualHex: existing.photo_hash }
          )
        : 0;

    // Composite duplicate score
    const distScore = distanceMeters <= config.DUPLICATE_DISTANCE_METERS
      ? 1 - distanceMeters / (config.DUPLICATE_DISTANCE_METERS * 1.25)
      : distanceMeters <= 450
      ? 0.25
      : 0;

    const score =
      distScore * 0.4 +
      (sameCategory ? 0.25 : 0) +
      textSim * 0.2 +
      imgSim * 0.35;

    const isGeoAndContentMatch =
      distanceMeters <= config.DUPLICATE_DISTANCE_METERS &&
      sameCategory &&
      (textSim >= 0.28 || imgSim >= 0.85);
    const isExactPhotoNearby = imgSim >= 0.92 && distanceMeters <= 500;

    if ((isGeoAndContentMatch || isExactPhotoNearby || score >= 0.72) && score > bestScore) {
      bestScore = score;
      bestMatch = existing;
      bestSignals = {
        distanceMeters: Math.round(distanceMeters),
        sameCategory,
        textSimilarity: Number(textSim.toFixed(2)),
        photoSimilarity: Number(imgSim.toFixed(2)),
      };
    }
  }

  if (!bestMatch) {
    return { isDuplicate: false, duplicateOfId: null, matchScore: 0, signals: null };
  }

  return {
    isDuplicate: true,
    duplicateOfId: bestMatch.id,
    matchScore: Number(Math.min(0.99, bestScore).toFixed(2)),
    signals: bestSignals,
  };
}

const SPAM_PHRASES = [
  'buy cheap', 'followers', 'http://', 'https://', 'promo link', 'casino',
  'crypto', 'loan offer', 'asdf', 'qwerty', 'zxcv', 'test123', 'lorem ipsum',
  'free money', 'click here', 'subscribe',
];

const ABUSIVE_WORDS = ['idiot', 'stupid', 'scam', 'fakegovt', 'moron'];

function detectSpam({
  description,
  translatedText,
  latitude,
  longitude,
  photoMeta = {},
  photoSha256 = null,
  recentUserComplaints = [],
  existingPhotoMatches = [],
}) {
  let score = 0;
  const reasons = [];
  const raw = String(description || '').trim();
  const lower = `${raw} ${translatedText || ''}`.toLowerCase();

  // 1. Meaningless, repetitive, promotional, or abusive text
  const alphaChars = raw.replace(/[^a-zA-Z\u0900-\u0DFF]/g, '');
  const hasLongRepeat = /(.)\1{5,}/.test(raw);
  const hasSpamPhrase = SPAM_PHRASES.some((p) => lower.includes(p));
  const hasAbuse = ABUSIVE_WORDS.some((w) => lower.includes(w));

  if (raw.length < 8 || alphaChars.length < 5 || hasLongRepeat || hasSpamPhrase || hasAbuse) {
    score += 0.65;
    reasons.push('Meaningless, promotional, abusive, or non-civic text detected');
  }

  // 2. Photo old, reused, or taken from internet
  if (photoMeta.capturedAt) {
    const capturedMs = Date.parse(photoMeta.capturedAt);
    if (!Number.isNaN(capturedMs)) {
      const ageDays = (Date.now() - capturedMs) / 86400000;
      if (ageDays > 30) {
        score += 0.45;
        reasons.push(`Photo metadata is ${Math.round(ageDays)} days old (>30 days)`);
      }
    }
  }

  const origName = String(photoMeta.originalName || '').toLowerCase();
  const software = String(photoMeta.software || '').toLowerCase();
  const internetHints = ['shutterstock', 'istock', 'getty', 'unsplash', 'pexels', 'stock', 'downloaded', 'screenshot'];
  const editorHints = ['photoshop', 'canva', 'gimp', 'midjourney'];
  if (
    internetHints.some((h) => origName.includes(h)) ||
    editorHints.some((h) => software.includes(h))
  ) {
    score += 0.45;
    reasons.push('Photo appears sourced from the internet or edited software');
  }

  if (photoSha256 && existingPhotoMatches.length > 0) {
    // Reused exact photo far away (> 500m) from original complaint
    const farReuse = existingPhotoMatches.some(
      (m) => haversineDistanceMeters(latitude, longitude, m.latitude, m.longitude) > 500
    );
    if (farReuse) {
      score += 0.55;
      reasons.push('Exact photo was previously uploaded at a different location');
    }
  }

  // 3. Photo GPS location does not match reported GPS location
  if (typeof photoMeta.exifLat === 'number' && typeof photoMeta.exifLng === 'number') {
    const exifDist = haversineDistanceMeters(latitude, longitude, photoMeta.exifLat, photoMeta.exifLng);
    if (exifDist > 1000) {
      score += 0.5;
      reasons.push(`Photo EXIF location is ${(exifDist / 1000).toFixed(1)} km away from reported location`);
    }
  }

  // 4. Same user posting many similar reports in a short time (last 30 mins)
  if (recentUserComplaints.length >= 3) {
    score += 0.55;
    reasons.push('High volume of reports from the same account in a short time');
  } else if (recentUserComplaints.length >= 1) {
    const similarRecent = recentUserComplaints.filter(
      (c) => computeTextSimilarity(translatedText, c.translated_text) >= 0.7
    );
    if (similarRecent.length >= 2) {
      score += 0.55;
      reasons.push('Repeated near-identical reports submitted in quick succession');
    }
  }

  const finalScore = Number(Math.min(1.0, score).toFixed(2));
  return {
    spamScore: finalScore,
    isFlagged: finalScore >= config.SPAM_FLAG_THRESHOLD,
    reasons,
  };
}

function autoRouteDepartment(departments, category) {
  for (const dept of departments) {
    try {
      const handled = JSON.parse(dept.handled_categories);
      if (Array.isArray(handled) && handled.includes(category)) {
        return dept;
      }
    } catch {
      // ignore
    }
  }
  return departments[departments.length - 1] || null;
}

function generatePredictions(db) {
  const areas = db.prepare('SELECT id, name FROM areas').all();
  const month = new Date().getMonth() + 1; // 1-12
  const isMonsoonOrPreMonsoon = month >= 5 && month <= 10;
  const isWinter = month >= 11 || month <= 2;

  const seasonalBoost = {
    water: isMonsoonOrPreMonsoon ? 1.45 : 1.05,
    sanitation: isMonsoonOrPreMonsoon ? 1.4 : 1.0,
    road: isMonsoonOrPreMonsoon ? 1.35 : 1.1,
    electricity: isWinter ? 1.3 : 1.1,
    garbage: 1.15,
    other: 1.0,
  };

  const rows = db
    .prepare(
      `SELECT area_id, category,
              COUNT(*) AS total,
              SUM(CASE WHEN severity IN ('high','critical') THEN 1 ELSE 0 END) AS severe_count,
              SUM(CASE WHEN status IN ('submitted','in_progress') THEN 1 ELSE 0 END) AS open_count
       FROM complaints
       WHERE duplicate_of IS NULL AND status != 'rejected'
       GROUP BY area_id, category`
    )
    .all();

  db.prepare('DELETE FROM predictions').run();
  if (rows.length === 0) {
    return [];
  }

  const statsMap = new Map();
  for (const r of rows) {
    statsMap.set(`${r.area_id}:${r.category}`, r);
  }

  const predictions = [];
  for (const area of areas) {
    let bestCat = 'water';
    let bestRisk = -1;
    let bestRow = null;

    for (const cat of ['water', 'road', 'garbage', 'electricity', 'sanitation']) {
      const r = statsMap.get(`${area.id}:${cat}`) || { total: 0, severe_count: 0, open_count: 0 };
      const risk = (r.total * 1.2 + r.severe_count * 1.5 + r.open_count * 1.8) * (seasonalBoost[cat] || 1);
      if (risk > bestRisk) {
        bestRisk = risk;
        bestCat = cat;
        bestRow = r;
      }
    }

    const level = bestRisk >= 7 ? 'high' : bestRisk >= 3.5 ? 'elevated' : 'moderate';
    const seasonNote =
      bestCat === 'water' || bestCat === 'sanitation' || bestCat === 'road'
        ? 'Seasonal rainfall & drainage load expected to amplify incidents'
        : bestCat === 'electricity'
        ? 'Evening peak load & early sunset window increases lighting strain'
        : 'Historical density & open backlog indicate rising volume';

    const reason = `${area.name} logged ${bestRow?.total || 0} ${bestCat} reports (${bestRow?.open_count || 0} open). ${seasonNote}.`;
    const confidence = Number(Math.min(0.94, 0.68 + Math.min(bestRisk, 10) * 0.025).toFixed(2));

    predictions.push({
      area_id: area.id,
      area_name: area.name,
      category: bestCat,
      predicted_level: level,
      period: 'Next 30 Days',
      reason,
      confidence,
      generated_at: new Date().toISOString(),
    });
  }

  db.prepare('DELETE FROM predictions').run();
  const insert = db.prepare(
    'INSERT INTO predictions (area_id, category, predicted_level, period, reason, confidence, generated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  for (const p of predictions) {
    insert.run(p.area_id, p.category, p.predicted_level, p.period, p.reason, p.confidence, p.generated_at);
  }

  return predictions;
}

const ASSISTANT_LOCALIZED = {
  en: {
    greeting:
      'Hello! I am the JanAwaz AI Assistant. Describe your civic problem (e.g., pothole, water leak, garbage, streetlight) and I will help draft it, pick the right category, or check complaint status (#ID).',
    draftHelp: (cat, sev, draft) =>
      `I suggest categorizing this under **${cat.toUpperCase()}** (Severity: **${sev}**).\n\nSuggested clear report:\n"${draft}"\n\nTip: Capture a clear photo at the spot so GPS coordinates attach automatically.`,
    privacyInfo:
      'Your privacy is protected: camera and GPS are only accessed with your permission, and the public Area Leaderboard only shows area names and solved counts—never personal details.',
    duplicateInfo:
      'If a complaint already exists nearby for the same issue, JanAwaz automatically links your report to it and increments its "Reported By" count so crews prioritize high-impact spots.',
  },
  hi: {
    greeting:
      'नमस्ते! मैं जनआवाज़ AI सहायक हूँ। अपनी समस्या बताएं (जैसे गड्ढा, पानी रिसाव, कचरा, स्ट्रीटलाइट) — मैं सही श्रेणी चुनने, शिकायत लिखने या #ID से स्थिति जांचने में मदद करूँगा।',
    draftHelp: (cat, sev, draft) =>
      `सुझाई गई श्रेणी: **${cat.toUpperCase()}** (गंभीरता: **${sev}**).\n\nसुझाया गया विवरण:\n"${draft}"\n\nसुझाव: स्थान पर स्पष्ट फ़ोटो लें ताकि GPS अपने आप जुड़ जाए।`,
    privacyInfo:
      'आपकी गोपनीयता सुरक्षित है: कैमरा और GPS केवल आपकी अनुमति से उपयोग होते हैं, और एरिया लीडरबोर्ड में केवल क्षेत्र का नाम और हल समस्याओं की संख्या दिखती है।',
    duplicateInfo:
      'यदि पास में पहले से वही समस्या दर्ज है, तो आपकी रिपोर्ट उससे जुड़ जाती है और "Reported By" संख्या बढ़ जाती है ताकि विभाग उसे प्राथमिकता दे सके।',
  },
  mr: {
    greeting:
      'नमस्कार! मी जनआवाज AI सहाय्यक आहे. तुमची नागरी समस्या सांगा — मी योग्य श्रेणी निवडण्यात, तक्रार लिहिण्यात किंवा #ID द्वारे स्थिती तपासण्यात मदत करेन.',
    draftHelp: (cat, sev, draft) =>
      `सुचवलेली श्रेणी: **${cat.toUpperCase()}** (तीव्रता: **${sev}**).\n\nसुचवलेला मसुदा:\n"${draft}"`,
    privacyInfo:
      'तुमची गोपनीयता सुरक्षित आहे: कॅमेरा आणि GPS फक्त तुमच्या परवानगीने वापरले जातात आणि लीडरबोर्डवर फक्त विभागाचे नाव दिसते.',
    duplicateInfo:
      'जवळच तीच तक्रार आधीच नोंदवली असल्यास, तुमची तक्रार त्याशी जोडली जाते आणि प्राधान्य वाढते.',
  },
  ta: {
    greeting:
      'வணக்கம்! நான் ஜனஆவாஸ் AI உதவியாளர். உங்கள் பகுதி பிரச்சனையை கூறுங்கள் — சரியான பிரிவைத் தேர்ந்தெடுக்கவும், புகாரை எழுதவும், #ID மூலம் நிலையை அறியவும் உதவுவேன்.',
    draftHelp: (cat, sev, draft) =>
      `பரிந்துரைக்கப்பட்ட பிரிவு: **${cat.toUpperCase()}** (தீவிரம்: **${sev}**).\n\nபரிந்துரைக்கப்பட்ட புகார்:\n"${draft}"`,
    privacyInfo:
      'உங்கள் தனியுரிமை பாதுகாக்கப்படுகிறது: கேமரா மற்றும் GPS உங்கள் அனுமதியுடன் மட்டுமே பயன்படுத்தப்படும்.',
    duplicateInfo:
      'அருகில் இதே புகார் ஏற்கனவே இருந்தால், உங்கள் புகார் அதனுடன் இணைக்கப்பட்டு முன்னுரிமை உயர்த்தப்படும்.',
  },
  bn: {
    greeting:
      'নমস্কার! আমি জনআওয়াজ AI সহায়ক। আপনার এলাকার সমস্যাটি বলুন — সঠিক বিভাগ বেছে নিতে, অভিযোগ লিখতে বা #ID দিয়ে অবস্থা জানতে সাহায্য করব।',
    draftHelp: (cat, sev, draft) =>
      `প্রস্তাবিত বিভাগ: **${cat.toUpperCase()}** (গুরুত্ব: **${sev}**).\n\nপ্রস্তাবিত বিবরণ:\n"${draft}"`,
    privacyInfo:
      'আপনার গোপনীয়তা সুরক্ষিত: ক্যামেরা ও GPS কেবল আপনার অনুমতিতেই ব্যবহৃত হয় এবং লিডারবোর্ডে শুধু এলাকার নাম দেখানো হয়।',
    duplicateInfo:
      'কাছাকাছি একই সমস্যা আগে থেকেই নথিভুক্ত থাকলে, আপনার রিপোর্টটি তার সাথে যুক্ত হবে এবং অগ্রাধিকার বাড়বে।',
  },
};

function runAssistant({ message = '', language = 'en', db = null, userId = null }) {
  const lang = ASSISTANT_LOCALIZED[language] ? language : 'en';
  const copy = ASSISTANT_LOCALIZED[lang];
  const text = String(message || '').trim();
  const lower = text.toLowerCase();

  if (!text || /^(hi|hello|help|namaste|hey)$/i.test(text)) {
    return { reply: copy.greeting, suggestedCategory: null, suggestedSeverity: null };
  }

  // Status inquiry by complaint #ID
  const idMatch = text.match(/#?(\d+)/);
  if (
    db &&
    (lower.includes('status') || lower.includes('track') || lower.includes('स्थिति') || idMatch)
  ) {
    if (idMatch) {
      const id = Number(idMatch[1]);
      const row = db
        .prepare(
          `SELECT c.id, c.category, c.status, c.severity, a.name AS area_name, d.name AS department_name
           FROM complaints c
           LEFT JOIN areas a ON a.id = c.area_id
           LEFT JOIN departments d ON d.id = c.department_id
           WHERE c.id = ?`
        )
        .get(id);
      if (row) {
        return {
          reply: `Complaint #${row.id} (${row.category.toUpperCase()} in ${row.area_name || 'City'}) is currently **${row.status.replace('_', ' ').toUpperCase()}**, assigned to **${row.department_name || 'Pending Review'}**.`,
          suggestedCategory: row.category,
          suggestedSeverity: row.severity,
        };
      }
    } else if (userId) {
      const latest = db
        .prepare(
          `SELECT c.id, c.category, c.status, d.name AS department_name
           FROM complaints c LEFT JOIN departments d ON d.id = c.department_id
           WHERE c.user_id = ? ORDER BY c.id DESC LIMIT 1`
        )
        .get(userId);
      if (latest) {
        return {
          reply: `Your latest complaint #${latest.id} (${latest.category.toUpperCase()}) is currently **${latest.status.replace('_', ' ').toUpperCase()}** with **${latest.department_name || 'Admin Review'}**.`,
          suggestedCategory: latest.category,
          suggestedSeverity: null,
        };
      }
    }
  }

  if (lower.includes('privacy') || lower.includes('camera') || lower.includes('leaderboard') || lower.includes('गोपनीयता')) {
    return { reply: copy.privacyInfo, suggestedCategory: null, suggestedSeverity: null };
  }

  if (lower.includes('duplicate') || lower.includes('same issue') || lower.includes('already')) {
    return { reply: copy.duplicateInfo, suggestedCategory: null, suggestedSeverity: null };
  }

  const analysis = classifyComplaint({ description: text, originalLanguage: lang });
  const refinedDraft =
    analysis.translatedText.length > 15
      ? `${analysis.translatedText.replace(/\[Translated from [A-Z]+\]/g, '').trim()} — Needs ${analysis.severity} priority attention by the ${analysis.category} department.`
      : `${text} — Civic ${analysis.category} issue requiring ${analysis.severity} priority inspection.`;

  return {
    reply: copy.draftHelp(analysis.category, analysis.severity, refinedDraft),
    suggestedCategory: analysis.category,
    suggestedSeverity: analysis.severity,
    suggestedDraft: refinedDraft,
  };
}

module.exports = {
  translateToEnglish,
  classifyComplaint,
  computeTextSimilarity,
  detectDuplicate,
  detectSpam,
  autoRouteDepartment,
  generatePredictions,
  runAssistant,
};
