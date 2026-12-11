const MinHeap = require('../structures/MinHeap');
const { haversineDistance } = require('../utils/geo');

function astar(graph, sourceId, targetId, costFn) {
  const startedAt = performance.now();
  if (typeof costFn !== 'function') throw new TypeError('costFn must be a function');
  if (!graph.nodes.has(sourceId) || !graph.nodes.has(targetId)) {
    return { path: [], totalCost: Infinity, totalDistance: Infinity, nodesExplored: 0, timeMs: performance.now() - startedAt };
  }

  // A* orders work by known route cost plus straight-line distance to the destination.
  const gScore = new Map([[sourceId, 0]]);
  const distanceSoFar = new Map([[sourceId, 0]]);
  const cameFrom = new Map();
  const closed = new Set();
  const target = graph.nodes.get(targetId);
  const heuristic = (nodeId) => {
    const node = graph.nodes.get(nodeId);
    return haversineDistance(node.lat, node.lon, target.lat, target.lon);
  };
  const openSet = new MinHeap((a, b) => a.priority - b.priority);
  openSet.push({ id: sourceId, priority: heuristic(sourceId) });
  let nodesExplored = 0;

  while (!openSet.isEmpty()) {
    const current = openSet.pop();
    if (closed.has(current.id)) continue;
    const currentCost = gScore.get(current.id);
    if (current.priority !== currentCost + heuristic(current.id)) continue;
    closed.add(current.id);
    nodesExplored += 1;

    if (current.id === targetId) break;

    for (const edge of graph.getNeighbors(current.id)) {
      if (closed.has(edge.to)) continue;
      const edgeCost = costFn(edge);
      if (!Number.isFinite(edgeCost) || edgeCost < 0) {
        throw new RangeError('A* edge costs must be finite and non-negative');
      }

      const tentativeGScore = currentCost + edgeCost;
      if (tentativeGScore < (gScore.get(edge.to) ?? Infinity)) {
        gScore.set(edge.to, tentativeGScore);
        distanceSoFar.set(edge.to, distanceSoFar.get(current.id) + edge.distance);
        cameFrom.set(edge.to, current.id);
        openSet.push({ id: edge.to, priority: tentativeGScore + heuristic(edge.to) });
      }
    }
  }

  const path = reconstructPath(cameFrom, sourceId, targetId, closed.has(targetId));
  return {
    path,
    totalCost: gScore.get(targetId) ?? Infinity,
    totalDistance: distanceSoFar.get(targetId) ?? Infinity,
    nodesExplored,
    timeMs: performance.now() - startedAt
  };
}

function reconstructPath(cameFrom, sourceId, targetId, reached) {
  if (!reached) return [];
  const path = [targetId];
  let current = targetId;
  while (current !== sourceId) {
    current = cameFrom.get(current);
    if (current === undefined) return [];
    path.push(current);
  }
  return path.reverse();
}

module.exports = astar;
