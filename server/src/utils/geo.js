function toRadians(deg) {
  return (deg * Math.PI) / 180;
}

/**
 * Computes distance in meters between two WGS84 coordinates using Haversine formula.
 */
function haversineDistanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Ray-casting check for whether [lat, lng] lies inside a polygon [[lat, lng], ...].
 */
function pointInPolygon(lat, lng, polygon) {
  if (!Array.isArray(polygon) || polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i][0];
    const yi = polygon[i][1];
    const xj = polygon[j][0];
    const yj = polygon[j][1];

    const intersect =
      yi > lng !== yj > lng &&
      lat < ((xj - xi) * (lng - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Matches coordinates to an area using its geographic polygon boundary,
 * falling back to the nearest area center if outside polygons.
 */
function findAreaForLocation(areas, latitude, longitude, maxDistanceMeters = 15000) {
  if (!Array.isArray(areas) || areas.length === 0) return null;
  if (typeof latitude !== 'number' || typeof longitude !== 'number' || Number.isNaN(latitude) || Number.isNaN(longitude)) {
    return null;
  }

  for (const area of areas) {
    try {
      const boundary = typeof area.boundary === 'string' ? JSON.parse(area.boundary) : area.boundary;
      if (boundary?.type === 'Polygon' && Array.isArray(boundary.coordinates?.[0])) {
        if (pointInPolygon(latitude, longitude, boundary.coordinates[0])) {
          return area;
        }
      }
    } catch {
      // Ignore malformed boundary JSON and continue to nearest fallback
    }
  }

  let bestArea = null;
  let bestDist = Infinity;
  for (const area of areas) {
    const dist = haversineDistanceMeters(latitude, longitude, area.center_lat, area.center_lng);
    if (dist < bestDist) {
      bestDist = dist;
      bestArea = area;
    }
  }
  return bestDist <= maxDistanceMeters ? bestArea : null;
}

module.exports = {
  haversineDistanceMeters,
  pointInPolygon,
  findAreaForLocation,
};
