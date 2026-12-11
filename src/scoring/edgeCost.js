function makeCostFn(w1, w2) {
  if (!Number.isFinite(w1) || w1 < 0 || !Number.isFinite(w2) || w2 < 0) {
    throw new RangeError('Route weights must be finite, non-negative numbers');
  }
  return (edge) => edge.distance * (1 + w1 * edge.sunPenalty + w2 * edge.floodPenalty);
}

function distanceOnly(edge) {
  return edge.distance;
}

module.exports = { makeCostFn, distanceOnly };