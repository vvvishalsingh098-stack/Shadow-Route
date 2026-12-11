const EARTH_RADIUS_METERS = 6371000;

function haversineDistance(lat1, lon1, lat2, lon2) {
  // The haversine formula gives great-circle distance on the Earth's surface.
  const toRadians = (degrees) => (degrees * Math.PI) / 180;
  const latitudeDifference = toRadians(lat2 - lat1);
  const longitudeDifference = toRadians(lon2 - lon1);
  const firstLatitude = toRadians(lat1);
  const secondLatitude = toRadians(lat2);

  const a = Math.sin(latitudeDifference / 2) ** 2
    + Math.cos(firstLatitude) * Math.cos(secondLatitude) * Math.sin(longitudeDifference / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function nearestNode(graph, lat, lon) {
  // Scan graph nodes and return the one with the smallest great-circle distance.
  let nearest = null;
  let shortestDistance = Infinity;

  for (const node of graph.nodes.values()) {
    const distance = haversineDistance(lat, lon, node.lat, node.lon);
    if (distance < shortestDistance) {
      shortestDistance = distance;
      nearest = node;
    }
  }
  return nearest;
}

module.exports = { haversineDistance, nearestNode };
