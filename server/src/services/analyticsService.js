const aiService = require('./aiService');

/**
 * Public Area Leaderboard: strictly exposes ONLY area name, city, rank, and solved count.
 * Zero personal details are ever queried or returned.
 */
function getPublicLeaderboard(db) {
  const rows = db
    .prepare(
      `SELECT a.id AS area_id,
              a.name AS area_name,
              a.city AS city,
              SUM(CASE WHEN c.status = 'resolved' AND c.duplicate_of IS NULL THEN 1 ELSE 0 END) AS solved_count,
              SUM(CASE WHEN c.status IN ('submitted', 'in_progress') AND c.duplicate_of IS NULL THEN 1 ELSE 0 END) AS open_count
       FROM areas a
       LEFT JOIN complaints c ON c.area_id = a.id
       GROUP BY a.id, a.name, a.city
       ORDER BY solved_count DESC, open_count ASC, a.name ASC`
    )
    .all();

  return rows.map((row, idx) => ({
    rank: idx + 1,
    area_name: row.area_name,
    city: row.city,
    solved_count: row.solved_count || 0,
  }));
}

function getAdminAnalytics(db) {
  const summary = db
    .prepare(
      `SELECT
        COUNT(*) AS total_complaints,
        SUM(CASE WHEN status = 'submitted' THEN 1 ELSE 0 END) AS submitted_count,
        SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) AS in_progress_count,
        SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) AS resolved_count,
        SUM(CASE WHEN status = 'flagged_review' THEN 1 ELSE 0 END) AS flagged_count,
        SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) AS rejected_count,
        ROUND(AVG(CASE WHEN resolved_at IS NOT NULL THEN (julianday(resolved_at) - julianday(created_at)) * 24.0 END), 1) AS avg_resolution_hours
       FROM complaints
       WHERE duplicate_of IS NULL`
    )
    .get();

  const areaBreakdownRaw = db
    .prepare(
      `SELECT a.id AS area_id, a.name AS area_name, a.center_lat, a.center_lng,
              c.category, c.status,
              COUNT(c.id) AS count
       FROM areas a
       LEFT JOIN complaints c ON c.area_id = a.id AND c.duplicate_of IS NULL AND c.status != 'rejected'
       GROUP BY a.id, a.name, c.category, c.status`
    )
    .all();

  const areaMap = new Map();
  for (const row of areaBreakdownRaw) {
    if (!areaMap.has(row.area_id)) {
      areaMap.set(row.area_id, {
        area_id: row.area_id,
        area_name: row.area_name,
        center_lat: row.center_lat,
        center_lng: row.center_lng,
        total: 0,
        open: 0,
        resolved: 0,
        by_category: { road: 0, garbage: 0, water: 0, electricity: 0, sanitation: 0, other: 0 },
      });
    }
    const entry = areaMap.get(row.area_id);
    if (row.category) {
      entry.total += row.count;
      entry.by_category[row.category] = (entry.by_category[row.category] || 0) + row.count;
      if (row.status === 'resolved') entry.resolved += row.count;
      if (row.status === 'submitted' || row.status === 'in_progress') entry.open += row.count;
    }
  }

  const areaResolutionTimes = db
    .prepare(
      `SELECT a.id AS area_id, a.name AS area_name,
              COUNT(c.id) AS resolved_count,
              ROUND(AVG((julianday(c.resolved_at) - julianday(c.created_at)) * 24.0), 1) AS avg_hours
       FROM areas a
       LEFT JOIN complaints c ON c.area_id = a.id AND c.status = 'resolved' AND c.resolved_at IS NOT NULL AND c.duplicate_of IS NULL
       GROUP BY a.id, a.name
       ORDER BY avg_hours ASC`
    )
    .all();

  const departmentResolutionTimes = db
    .prepare(
      `SELECT d.id AS department_id, d.name AS department_name,
              COUNT(CASE WHEN c.status = 'resolved' THEN 1 END) AS resolved_count,
              COUNT(CASE WHEN c.status IN ('submitted', 'in_progress') THEN 1 END) AS active_count,
              ROUND(AVG(CASE WHEN c.resolved_at IS NOT NULL THEN (julianday(c.resolved_at) - julianday(c.created_at)) * 24.0 END), 1) AS avg_hours
       FROM departments d
       LEFT JOIN complaints c ON c.department_id = d.id AND c.duplicate_of IS NULL AND c.status != 'rejected'
       GROUP BY d.id, d.name
       ORDER BY active_count DESC`
    )
    .all();

  const categoryTrends = db
    .prepare(
      `SELECT category,
              COUNT(*) AS total,
              SUM(CASE WHEN status IN ('submitted', 'in_progress') THEN 1 ELSE 0 END) AS open_count,
              SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) AS resolved_count
       FROM complaints
       WHERE duplicate_of IS NULL AND status != 'rejected'
       GROUP BY category
       ORDER BY total DESC`
    )
    .all();

  const heatmapPoints = db
    .prepare(
      `SELECT c.id, c.latitude, c.longitude, c.category, c.severity, c.status, c.reported_by_count, a.name AS area_name
       FROM complaints c
       LEFT JOIN areas a ON a.id = c.area_id
       WHERE c.duplicate_of IS NULL AND c.status != 'rejected'`
    )
    .all()
    .map((p) => {
      const sevWeight =
        p.severity === 'critical' ? 1.0 : p.severity === 'high' ? 0.75 : p.severity === 'medium' ? 0.5 : 0.3;
      const statusWeight = p.status === 'resolved' ? 0.35 : 1.0;
      return {
        ...p,
        intensity: Number(Math.min(1.0, sevWeight * statusWeight + Math.min(p.reported_by_count - 1, 4) * 0.1).toFixed(2)),
      };
    });

  let predictions = db
    .prepare(
      `SELECT p.*, a.name AS area_name
       FROM predictions p
       JOIN areas a ON a.id = p.area_id
       ORDER BY CASE p.predicted_level WHEN 'high' THEN 0 WHEN 'elevated' THEN 1 ELSE 2 END, p.confidence DESC`
    )
    .all();

  if (predictions.length === 0) {
    predictions = aiService.generatePredictions(db);
  }

  return {
    summary,
    areaBreakdown: Array.from(areaMap.values()).sort((a, b) => b.open - a.open || b.total - a.total),
    areaResolutionTimes,
    departmentResolutionTimes,
    categoryTrends,
    heatmapPoints,
    predictions,
  };
}

module.exports = {
  getPublicLeaderboard,
  getAdminAnalytics,
};
