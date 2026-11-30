const express = require('express');
const { requireAdmin } = require('../utils/security');
const complaintService = require('../services/complaintService');
const analyticsService = require('../services/analyticsService');
const aiService = require('../services/aiService');

function createAdminRouter(db) {
  const router = express.Router();

  // All routes require admin JWT role
  router.use(requireAdmin);

  router.get('/complaints', (req, res) => {
    const complaints = complaintService.getAdminComplaints(db, req.query);
    res.json({ complaints });
  });

  router.patch('/complaints/:id/status', (req, res) => {
    try {
      const updated = complaintService.updateComplaintStatus({
        db,
        complaintId: Number(req.params.id),
        adminId: req.auth.id,
        status: req.body.status,
        note: req.body.note || '',
        progressPercent: req.body.progress_percent,
      });
      res.json({ complaint: updated });
    } catch (err) {
      res.status(err.status || 500).json({ error: err.message });
    }
  });

  router.patch('/complaints/:id/progress', (req, res) => {
    try {
      const updated = complaintService.updateComplaintProgress({
        db,
        complaintId: Number(req.params.id),
        adminId: req.auth.id,
        progressPercent: req.body.progress_percent,
        note: req.body.note || '',
      });
      res.json({ complaint: updated });
    } catch (err) {
      res.status(err.status || 500).json({ error: err.message });
    }
  });

  router.patch('/complaints/:id/assign', (req, res) => {
    try {
      const updated = complaintService.assignComplaintDepartment({
        db,
        complaintId: Number(req.params.id),
        adminId: req.auth.id,
        departmentId: req.body.department_id,
        note: req.body.note || '',
      });
      res.json({ complaint: updated });
    } catch (err) {
      res.status(err.status || 500).json({ error: err.message });
    }
  });

  router.get('/analytics', (_req, res) => {
    const analytics = analyticsService.getAdminAnalytics(db);
    res.json(analytics);
  });

  router.post('/predictions/refresh', (req, res) => {
    const predictions = aiService.generatePredictions(db);
    db.prepare(
      'INSERT INTO admin_logs (admin_id, action, target_type, target_id, details, created_at) VALUES (?, ?, ?, NULL, ?, ?)'
    ).run(
      req.auth.id,
      'PREDICTIONS_REFRESH',
      'predictions',
      JSON.stringify({ count: predictions.length }),
      new Date().toISOString()
    );
    res.json({ predictions });
  });

  router.get('/logs', (_req, res) => {
    const logs = db
      .prepare(
        `SELECT l.*, a.unique_email AS admin_email, a.name AS admin_name
         FROM admin_logs l
         JOIN admins a ON a.id = l.admin_id
         ORDER BY l.created_at DESC, l.id DESC
         LIMIT 100`
      )
      .all();
    res.json({ logs });
  });

  return router;
}

module.exports = createAdminRouter;
