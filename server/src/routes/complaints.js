const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const config = require('../config');
const { requireAuth, requireUser } = require('../utils/security');
const { findAreaForLocation } = require('../utils/geo');
const { detectImageType } = require('../utils/imageAnalysis');
const aiService = require('../services/aiService');
const complaintService = require('../services/complaintService');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
});

function createComplaintsRouter(db, uploadDir = config.UPLOAD_DIR) {
  const router = express.Router();

  // Live pre-submission AI preview: classification, translation, detected area, potential duplicate
  router.post('/analyze', requireAuth, (req, res) => {
    try {
      const description = String(req.body.description || '');
      const originalLanguage = String(req.body.language || req.body.original_language || 'en');
      const latitude = Number(req.body.latitude);
      const longitude = Number(req.body.longitude);

      const classification = aiService.classifyComplaint({
        description,
        originalLanguage,
        photoName: String(req.body.photoName || ''),
      });

      const areas = db.prepare('SELECT * FROM areas').all();
      const area =
        !Number.isNaN(latitude) && !Number.isNaN(longitude)
          ? findAreaForLocation(areas, latitude, longitude)
          : null;

      let duplicatePreview = { isDuplicate: false };
      if (!Number.isNaN(latitude) && !Number.isNaN(longitude) && description.trim().length > 4) {
        const openComplaints = db
          .prepare(
            `SELECT id, category, translated_text, latitude, longitude, photo_hash, photo_sha256, status, duplicate_of
             FROM complaints WHERE duplicate_of IS NULL AND status IN ('submitted', 'in_progress')`
          )
          .all();
        duplicatePreview = aiService.detectDuplicate({
          existingComplaints: openComplaints,
          latitude,
          longitude,
          category: classification.category,
          translatedText: classification.translatedText,
        });
      }

      const departments = db.prepare('SELECT * FROM departments').all();
      const suggestedDepartment = aiService.autoRouteDepartment(departments, classification.category);

      return res.json({
        classification,
        detectedArea: area ? { id: area.id, name: area.name, city: area.city } : null,
        suggestedDepartment: suggestedDepartment
          ? { id: suggestedDepartment.id, name: suggestedDepartment.name }
          : null,
        duplicatePreview,
      });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  });

  // Submit complaint (citizen only)
  router.post('/', requireUser, upload.single('photo'), (req, res) => {
    try {
      let photoUrl = null;
      let photoBuffer = null;
      let photoOriginalName = '';

      if (req.file && req.file.buffer && req.file.buffer.length > 0) {
        photoBuffer = req.file.buffer;
        photoOriginalName = req.file.originalname || 'capture.jpg';
        const detectedType = detectImageType(photoBuffer);
        const ext = detectedType === 'png' ? '.png' : detectedType === 'webp' ? '.webp' : '.jpg';
        fs.mkdirSync(uploadDir, { recursive: true });
        const filename = `issue-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
        fs.writeFileSync(path.join(uploadDir, filename), photoBuffer);
        photoUrl = `/uploads/${filename}`;
      }

      const result = complaintService.submitComplaint({
        db,
        userId: req.auth.id,
        description: req.body.description,
        originalLanguage: req.body.original_language || req.body.language || 'en',
        latitude: req.body.latitude,
        longitude: req.body.longitude,
        areaName: req.body.area_name || '',
        userCategory: req.body.category || null,
        userSeverity: req.body.severity || null,
        photoBuffer,
        photoOriginalName,
        photoUrl,
      });

      return res.status(201).json(result);
    } catch (err) {
      return res.status(err.status || 500).json({ error: err.message });
    }
  });

  router.get('/my', requireUser, (req, res) => {
    const complaints = complaintService.getUserComplaints(db, req.auth.id);
    return res.json({ complaints });
  });

  router.get('/notifications', requireAuth, (req, res) => {
    if (req.auth.role !== 'user') {
      return res.json({ notifications: [] });
    }
    const notifications = db
      .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 30')
      .all(req.auth.id);
    return res.json({ notifications });
  });

  router.post('/notifications/:id/read', requireUser, (req, res) => {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(
      Number(req.params.id),
      req.auth.id
    );
    return res.json({ ok: true });
  });

  router.get('/:id', requireAuth, (req, res) => {
    const complaint = complaintService.getComplaintById(db, Number(req.params.id));
    if (!complaint) return res.status(404).json({ error: 'Complaint not found' });
    if (req.auth.role !== 'admin' && complaint.user_id !== req.auth.id) {
      return res.status(403).json({ error: 'Access denied' });
    }
    const updates = db
      .prepare(
        `SELECT cu.*, a.name AS admin_name
         FROM complaint_updates cu
         LEFT JOIN admins a ON a.id = cu.admin_id
         WHERE cu.complaint_id = ?
         ORDER BY cu.created_at ASC, cu.id ASC`
      )
      .all(complaint.duplicate_of || complaint.id);

    return res.json({ complaint, updates });
  });

  router.get('/:id/updates', requireAuth, (req, res) => {
    const complaint = complaintService.getComplaintById(db, Number(req.params.id));
    if (!complaint) return res.status(404).json({ error: 'Complaint not found' });
    if (req.auth.role !== 'admin' && complaint.user_id !== req.auth.id) {
      return res.status(403).json({ error: 'Access denied' });
    }
    const updates = db
      .prepare(
        `SELECT cu.*, a.name AS admin_name
         FROM complaint_updates cu
         LEFT JOIN admins a ON a.id = cu.admin_id
         WHERE cu.complaint_id = ?
         ORDER BY cu.created_at ASC, cu.id ASC`
      )
      .all(complaint.duplicate_of || complaint.id);
    return res.json({ updates });
  });

  return router;
}

module.exports = createComplaintsRouter;
