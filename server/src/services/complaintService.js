const config = require('../config');
const { findAreaForLocation } = require('../utils/geo');
const { analyzeImageBuffer } = require('../utils/imageAnalysis');
const aiService = require('./aiService');
const emailService = require('./emailService');

function notifyUserEmail(db, userId, complaintId, subject, message) {
  try {
    const user = db.prepare('SELECT name, email FROM users WHERE id = ?').get(userId);
    if (user && user.email) {
      emailService
        .sendComplaintNotificationEmail({
          db,
          email: user.email,
          name: user.name,
          complaintId,
          subject,
          message,
        })
        .catch(() => {});
    }
  } catch {
    // non-fatal
  }
}

function formatComplaintRow(row) {
  if (!row) return null;
  let spamReasons = [];
  let photoMeta = {};
  try {
    spamReasons = JSON.parse(row.spam_reasons || '[]');
  } catch {
    spamReasons = [];
  }
  try {
    photoMeta = JSON.parse(row.photo_meta || '{}');
  } catch {
    photoMeta = {};
  }
  return {
    ...row,
    spam_reasons: spamReasons,
    photo_meta: photoMeta,
  };
}

function resolveOrCreateArea(db, lat, lng, areaNameHint = '') {
  const areas = db.prepare('SELECT * FROM areas').all();
  const matched = findAreaForLocation(areas, lat, lng);
  if (matched) return matched;

  const cleanName =
    String(areaNameHint || '').trim() || `Area (${lat.toFixed(2)}, ${lng.toFixed(2)})`;
  const existingByName = db.prepare('SELECT * FROM areas WHERE lower(name) = ?').get(cleanName.toLowerCase());
  if (existingByName) return existingByName;

  const boundary = JSON.stringify({
    type: 'Polygon',
    coordinates: [
      [
        [lat - 0.02, lng - 0.02],
        [lat + 0.02, lng - 0.02],
        [lat + 0.02, lng + 0.02],
        [lat - 0.02, lng + 0.02],
      ],
    ],
  });
  const res = db
    .prepare('INSERT INTO areas (name, boundary, city, center_lat, center_lng) VALUES (?, ?, ?, ?, ?)')
    .run(cleanName, boundary, 'Local', lat, lng);
  return db.prepare('SELECT * FROM areas WHERE id = ?').get(Number(res.lastInsertRowid));
}

function submitComplaint({
  db,
  userId,
  description,
  originalLanguage = 'en',
  latitude,
  longitude,
  areaName = '',
  userCategory = null,
  userSeverity = null,
  photoBuffer = null,
  photoOriginalName = '',
  photoUrl = null,
}) {
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (Number.isNaN(lat) || Number.isNaN(lng)) {
    const err = new Error('Valid GPS latitude and longitude are required');
    err.status = 400;
    throw err;
  }

  const desc = String(description || '').trim();
  if (!desc) {
    const err = new Error('Complaint description is required');
    err.status = 400;
    throw err;
  }

  const lang = config.SUPPORTED_LANGUAGES.includes(originalLanguage) ? originalLanguage : 'en';
  const matchedArea = resolveOrCreateArea(db, lat, lng, areaName);
  const departments = db.prepare('SELECT * FROM departments').all();

  const imageAnalysis = analyzeImageBuffer(photoBuffer, photoOriginalName);
  const classification = aiService.classifyComplaint({
    description: desc,
    originalLanguage: lang,
    photoName: photoOriginalName,
  });

  const finalCategory = config.CATEGORIES.includes(userCategory)
    ? userCategory
    : classification.category;
  const finalSeverity = config.SEVERITIES.includes(userSeverity)
    ? userSeverity
    : classification.severity;

  // Fetch recent complaints by this user (last 30 minutes)
  const thirtyMinsAgo = new Date(Date.now() - 30 * 60000).toISOString();
  const recentUserComplaints = db
    .prepare('SELECT id, translated_text, created_at FROM complaints WHERE user_id = ? AND created_at >= ?')
    .all(userId, thirtyMinsAgo);

  const existingPhotoMatches = imageAnalysis.hashes.sha256
    ? db
        .prepare('SELECT id, latitude, longitude, user_id FROM complaints WHERE photo_sha256 = ?')
        .all(imageAnalysis.hashes.sha256)
    : [];

  const spamResult = aiService.detectSpam({
    description: desc,
    translatedText: classification.translatedText,
    latitude: lat,
    longitude: lng,
    photoMeta: imageAnalysis.meta,
    photoSha256: imageAnalysis.hashes.sha256,
    recentUserComplaints,
    existingPhotoMatches,
  });

  // Only check duplicates if not flagged as spam
  let duplicateResult = { isDuplicate: false, duplicateOfId: null, matchScore: 0, signals: null };
  if (!spamResult.isFlagged) {
    const openComplaints = db
      .prepare(
        `SELECT id, category, translated_text, latitude, longitude, photo_hash, photo_sha256, status, duplicate_of
         FROM complaints
         WHERE duplicate_of IS NULL AND status IN ('submitted', 'in_progress')`
      )
      .all();

    duplicateResult = aiService.detectDuplicate({
      existingComplaints: openComplaints,
      latitude: lat,
      longitude: lng,
      category: finalCategory,
      translatedText: classification.translatedText,
      photoHash: imageAnalysis.hashes.perceptualHex,
      photoSha256: imageAnalysis.hashes.sha256,
    });
  }

  const nowIso = new Date().toISOString();

  if (duplicateResult.isDuplicate) {
    const original = db.prepare('SELECT * FROM complaints WHERE id = ?').get(duplicateResult.duplicateOfId);
    const insertLinked = db.prepare(`
      INSERT INTO complaints (
        user_id, area_id, category, severity, description, original_language,
        translated_text, photo_url, photo_hash, photo_sha256, photo_meta,
        latitude, longitude, status, spam_score, spam_reasons, duplicate_of,
        reported_by_count, department_id, ai_confidence, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const result = insertLinked.run(
      userId,
      matchedArea?.id || original.area_id,
      finalCategory,
      finalSeverity,
      desc,
      lang,
      classification.translatedText,
      photoUrl,
      imageAnalysis.hashes.perceptualHex,
      imageAnalysis.hashes.sha256,
      JSON.stringify(imageAnalysis.meta),
      lat,
      lng,
      original.status,
      spamResult.spamScore,
      JSON.stringify(spamResult.reasons),
      original.id,
      1,
      original.department_id,
      classification.confidence,
      nowIso
    );

    db.prepare('UPDATE complaints SET reported_by_count = reported_by_count + 1 WHERE id = ?').run(original.id);

    const newId = Number(result.lastInsertRowid);
    db.prepare(
      'INSERT INTO complaint_updates (complaint_id, admin_id, status, note, created_at) VALUES (?, NULL, ?, ?, ?)'
    ).run(
      original.id,
      original.status,
      `Duplicate report #${newId} linked nearby (${duplicateResult.signals.distanceMeters}m away). Total reporters increased.`,
      nowIso
    );

    db.prepare(
      'INSERT INTO notifications (user_id, complaint_id, message, channel, created_at) VALUES (?, ?, ?, ?, ?)'
    ).run(
      userId,
      original.id,
      `Your report matched existing issue #${original.id} in ${matchedArea?.name || 'your area'} and increased its priority count.`,
      'in_app',
      nowIso
    );

    notifyUserEmail(
      db,
      userId,
      original.id,
      `JanAwaz: Report linked to existing issue #${original.id}`,
      `Your report matched an existing open issue #${original.id} in ${matchedArea?.name || 'your area'} (${duplicateResult.signals.distanceMeters}m away) and boosted its priority count.`
    );

    const created = getComplaintById(db, newId);
    const updatedOriginal = getComplaintById(db, original.id);
    return {
      outcome: 'duplicate_linked',
      complaint: created,
      originalComplaint: updatedOriginal,
      duplicateSignals: duplicateResult.signals,
      classification,
      spam: spamResult,
    };
  }

  const department = aiService.autoRouteDepartment(departments, finalCategory);
  const status = spamResult.isFlagged ? 'flagged_review' : 'submitted';

  const insert = db.prepare(`
    INSERT INTO complaints (
      user_id, area_id, category, severity, description, original_language,
      translated_text, photo_url, photo_hash, photo_sha256, photo_meta,
      latitude, longitude, status, spam_score, spam_reasons, duplicate_of,
      reported_by_count, department_id, ai_confidence, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 1, ?, ?, ?)
  `);

  const res = insert.run(
    userId,
    matchedArea?.id || null,
    finalCategory,
    finalSeverity,
    desc,
    lang,
    classification.translatedText,
    photoUrl,
    imageAnalysis.hashes.perceptualHex,
    imageAnalysis.hashes.sha256,
    JSON.stringify(imageAnalysis.meta),
    lat,
    lng,
    status,
    spamResult.spamScore,
    JSON.stringify(spamResult.reasons),
    department?.id || null,
    classification.confidence,
    nowIso
  );

  const complaintId = Number(res.lastInsertRowid);
  const initialNote = spamResult.isFlagged
    ? `Flagged for admin review (spam score ${spamResult.spamScore}): ${spamResult.reasons.join('; ')}`
    : `Auto-routed to ${department?.name || 'General Civic Grievances'} in ${matchedArea?.name || 'City'}.`;

  db.prepare(
    'INSERT INTO complaint_updates (complaint_id, admin_id, status, note, created_at) VALUES (?, NULL, ?, ?, ?)'
  ).run(complaintId, status, initialNote, nowIso);

  const notifMsg = spamResult.isFlagged
    ? `Complaint #${complaintId} was placed in the Admin Review Queue for verification.`
    : `Complaint #${complaintId} (${finalCategory}) submitted and routed to ${department?.name || 'Department'}.`;

  db.prepare(
    'INSERT INTO notifications (user_id, complaint_id, message, channel, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(userId, complaintId, notifMsg, 'in_app', nowIso);

  notifyUserEmail(
    db,
    userId,
    complaintId,
    `JanAwaz: Complaint #${complaintId} (${finalCategory.toUpperCase()})`,
    notifMsg
  );

  return {
    outcome: spamResult.isFlagged ? 'flagged_for_review' : 'created',
    complaint: getComplaintById(db, complaintId),
    classification,
    spam: spamResult,
  };
}

function getComplaintById(db, complaintId) {
  const row = db
    .prepare(
      `SELECT c.*, a.name AS area_name, d.name AS department_name, u.name AS reporter_name
       FROM complaints c
       LEFT JOIN areas a ON a.id = c.area_id
       LEFT JOIN departments d ON d.id = c.department_id
       LEFT JOIN users u ON u.id = c.user_id
       WHERE c.id = ?`
    )
    .get(complaintId);
  return formatComplaintRow(row);
}

function getUserComplaints(db, userId) {
  const rows = db
    .prepare(
      `SELECT c.*, a.name AS area_name, d.name AS department_name,
              orig.status AS original_status,
              orig.progress_percent AS original_progress_percent,
              orig.reported_by_count AS original_reported_by_count
       FROM complaints c
       LEFT JOIN areas a ON a.id = c.area_id
       LEFT JOIN departments d ON d.id = c.department_id
       LEFT JOIN complaints orig ON orig.id = c.duplicate_of
       WHERE c.user_id = ?
       ORDER BY c.created_at DESC, c.id DESC`
    )
    .all(userId);
  return rows.map(formatComplaintRow);
}

function getAdminComplaints(db, filters = {}) {
  const where = [];
  const params = [];

  if (filters.status && filters.status !== 'all') {
    where.push('c.status = ?');
    params.push(filters.status);
  }
  if (filters.category && filters.category !== 'all') {
    where.push('c.category = ?');
    params.push(filters.category);
  }
  if (filters.areaId && filters.areaId !== 'all') {
    where.push('c.area_id = ?');
    params.push(Number(filters.areaId));
  }
  if (filters.departmentId && filters.departmentId !== 'all') {
    where.push('c.department_id = ?');
    params.push(Number(filters.departmentId));
  }
  if (filters.severity && filters.severity !== 'all') {
    where.push('c.severity = ?');
    params.push(filters.severity);
  }
  if (filters.includeDuplicates !== 'true') {
    where.push('c.duplicate_of IS NULL');
  }

  const sql = `
    SELECT c.*, a.name AS area_name, d.name AS department_name,
           u.name AS reporter_name, u.email AS reporter_email
    FROM complaints c
    LEFT JOIN areas a ON a.id = c.area_id
    LEFT JOIN departments d ON d.id = c.department_id
    LEFT JOIN users u ON u.id = c.user_id
    ${where.length > 0 ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY
      CASE c.status WHEN 'flagged_review' THEN 0 WHEN 'submitted' THEN 1 WHEN 'in_progress' THEN 2 ELSE 3 END,
      CASE c.severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END,
      c.created_at DESC
  `;
  return db.prepare(sql).all(...params).map(formatComplaintRow);
}

function updateComplaintStatus({ db, complaintId, adminId, status, note = '', progressPercent = null }) {
  if (!config.STATUSES.includes(status)) {
    const err = new Error('Invalid status');
    err.status = 400;
    throw err;
  }

  const complaint = db.prepare('SELECT * FROM complaints WHERE id = ?').get(complaintId);
  if (!complaint) {
    const err = new Error('Complaint not found');
    err.status = 404;
    throw err;
  }

  const nowIso = new Date().toISOString();
  const resolvedAt = status === 'resolved' ? nowIso : null;

  let nextProgress = Number(complaint.progress_percent || 0);
  if (progressPercent !== null && progressPercent !== undefined && !Number.isNaN(Number(progressPercent))) {
    nextProgress = Math.max(0, Math.min(100, Math.round(Number(progressPercent))));
  } else if (status === 'resolved') {
    nextProgress = 100;
  } else if (status === 'in_progress' && nextProgress === 0) {
    nextProgress = 50;
  } else if (status === 'submitted' || status === 'flagged_review' || status === 'rejected') {
    nextProgress = 0;
  }

  db.prepare('UPDATE complaints SET status = ?, progress_percent = ?, resolved_at = ? WHERE id = ?').run(
    status,
    nextProgress,
    resolvedAt,
    complaintId
  );
  // Propagate status & progress to linked duplicates
  db.prepare('UPDATE complaints SET status = ?, progress_percent = ?, resolved_at = ? WHERE duplicate_of = ?').run(
    status,
    nextProgress,
    resolvedAt,
    complaintId
  );

  const updateNote =
    note.trim() ||
    (status === 'resolved'
      ? 'Work completed (100%). Complaint solved!'
      : `Status updated to ${status.replace('_', ' ')} (${nextProgress}%)`);
  db.prepare(
    'INSERT INTO complaint_updates (complaint_id, admin_id, status, progress_percent, note, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(complaintId, adminId, status, nextProgress, updateNote, nowIso);

  db.prepare(
    'INSERT INTO admin_logs (admin_id, action, target_type, target_id, details, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(
    adminId,
    'STATUS_UPDATE',
    'complaint',
    complaintId,
    JSON.stringify({ status, progress_percent: nextProgress, note: updateNote }),
    nowIso
  );

  // Notify primary user and any linked duplicate reporters
  const linkedReporters = db
    .prepare('SELECT DISTINCT user_id FROM complaints WHERE id = ? OR duplicate_of = ?')
    .all(complaintId, complaintId);

  const insertNotif = db.prepare(
    'INSERT INTO notifications (user_id, complaint_id, message, channel, created_at) VALUES (?, ?, ?, ?, ?)'
  );
  for (const r of linkedReporters) {
    const statusMsg =
      status === 'resolved'
        ? `Great news! Complaint #${complaintId} (${complaint.category}) is SOLVED (100%): ${updateNote}`
        : `Complaint #${complaintId} (${complaint.category}) is ${status.replace('_', ' ').toUpperCase()} (${nextProgress}% progress): ${updateNote}`;
    insertNotif.run(
      r.user_id,
      complaintId,
      statusMsg,
      'in_app',
      nowIso
    );
    notifyUserEmail(
      db,
      r.user_id,
      complaintId,
      status === 'resolved'
        ? `JanAwaz: Your Complaint #${complaintId} is SOLVED!`
        : `JanAwaz Progress (${nextProgress}%): Complaint #${complaintId}`,
      statusMsg
    );
  }

  return getComplaintById(db, complaintId);
}

function updateComplaintProgress({ db, complaintId, adminId, progressPercent, note = '' }) {
  const pct = Number(progressPercent);
  if (Number.isNaN(pct) || pct < 0 || pct > 100) {
    const err = new Error('Progress must be between 0 and 100');
    err.status = 400;
    throw err;
  }
  const rounded = Math.round(pct);
  const derivedStatus = rounded === 100 ? 'resolved' : rounded > 0 ? 'in_progress' : 'submitted';
  return updateComplaintStatus({
    db,
    complaintId,
    adminId,
    status: derivedStatus,
    progressPercent: rounded,
    note: note.trim() || `Work progress updated to ${rounded}%`,
  });
}

function assignComplaintDepartment({ db, complaintId, adminId, departmentId, note = '' }) {
  const complaint = db.prepare('SELECT * FROM complaints WHERE id = ?').get(complaintId);
  if (!complaint) {
    const err = new Error('Complaint not found');
    err.status = 404;
    throw err;
  }

  const dept = db.prepare('SELECT * FROM departments WHERE id = ?').get(Number(departmentId));
  if (!dept) {
    const err = new Error('Department not found');
    err.status = 404;
    throw err;
  }

  const nowIso = new Date().toISOString();
  db.prepare('UPDATE complaints SET department_id = ? WHERE id = ?').run(dept.id, complaintId);

  const updateNote = note.trim() || `Re-assigned to ${dept.name}`;
  db.prepare(
    'INSERT INTO complaint_updates (complaint_id, admin_id, status, note, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(complaintId, adminId, complaint.status, updateNote, nowIso);

  db.prepare(
    'INSERT INTO admin_logs (admin_id, action, target_type, target_id, details, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(
    adminId,
    'DEPARTMENT_ASSIGN',
    'complaint',
    complaintId,
    JSON.stringify({ departmentId: dept.id, departmentName: dept.name, note: updateNote }),
    nowIso
  );

  db.prepare(
    'INSERT INTO notifications (user_id, complaint_id, message, channel, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(
    complaint.user_id,
    complaintId,
    `Complaint #${complaintId} was assigned to ${dept.name}.`,
    'in_app',
    nowIso
  );

  notifyUserEmail(
    db,
    complaint.user_id,
    complaintId,
    `JanAwaz: Complaint #${complaintId} Assigned to ${dept.name}`,
    `Your complaint #${complaintId} has been assigned to ${dept.name}. Note: ${updateNote}`
  );

  return getComplaintById(db, complaintId);
}

module.exports = {
  submitComplaint,
  getComplaintById,
  getUserComplaints,
  getAdminComplaints,
  updateComplaintStatus,
  updateComplaintProgress,
  assignComplaintDepartment,
};
