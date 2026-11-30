const express = require('express');
const analyticsService = require('../services/analyticsService');
const { findAreaForLocation } = require('../utils/geo');

function createPublicRouter(db) {
  const router = express.Router();

  router.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'JanAwaz' });
  });

  router.get('/areas', (_req, res) => {
    const areas = db.prepare('SELECT id, name, city, center_lat, center_lng, boundary FROM areas ORDER BY name ASC').all();
    res.json({
      areas: areas.map((a) => ({
        ...a,
        boundary: JSON.parse(a.boundary),
      })),
    });
  });

  router.get('/areas/locate', (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (Number.isNaN(lat) || Number.isNaN(lng)) {
      return res.status(400).json({ error: 'Valid lat and lng query parameters are required' });
    }
    const areas = db.prepare('SELECT id, name, city, center_lat, center_lng, boundary FROM areas').all();
    const matched = findAreaForLocation(areas, lat, lng);
    return res.json({
      area: matched ? { id: matched.id, name: matched.name, city: matched.city } : null,
    });
  });

  router.get('/departments', (_req, res) => {
    const departments = db.prepare('SELECT id, name, handled_categories FROM departments ORDER BY id ASC').all();
    res.json({
      departments: departments.map((d) => ({
        ...d,
        handled_categories: JSON.parse(d.handled_categories),
      })),
    });
  });

  router.get('/leaderboard', (_req, res) => {
    // Strictly returns only area_name, city, rank, solved_count
    const leaderboard = analyticsService.getPublicLeaderboard(db);
    res.json({ leaderboard });
  });

  return router;
}

module.exports = createPublicRouter;
