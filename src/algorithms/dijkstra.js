const MinHeap = require('../structures/MinHeap');

function dijkstra(graph, sourceId, targetId, costFn) {
  const startedAt = performance.now();
  if (typeof costFn !== 'function') throw new TypeError('costFn must be a function');
  if (!graph.nodes.has(sourceId) || !graph.nodes.has(targetId)) {
    return { path: [], totalCost: Infinity, totalDistance: Infinity, nodesExplored: 0, timeMs: performance.now() - startedAt };
  }

  // Dijkstra finalizes the least-cost unvisited node and relaxes each outgoing edge.
  const distances = new Map([[sourceId, 0]]);
  const distanceSoFar = new Map([[sourceId, 0]]);
  const cameFrom = new Map();
  const closed = new Set();
  const queue = new MinHeap((a, b) => a.priority - b.priority);
  queue.push({ id: sourceId, priority: 0 });
  let nodesExplored = 0;

  while (!queue.isEmpty()) {
    const current = queue.pop();
    if (closed.has(current.id)) continue;
    if (current.priority !== distances.get(current.id)) continue;
    closed.add(current.id);
    nodesExplored += 1;

    if (current.id === targetId) break;

    for (const edge of graph.getNeighbors(current.id)) {
      if (closed.has(edge.to)) continue;
      const edgeCost = costFn(edge);
      if (!Number.isFinite(edgeCost) || edgeCost < 0) {
        throw new RangeError('Dijkstra edge costs must be finite and non-negative');
      }

      const candidate = current.priority + edgeCost;
      if (candidate < (distances.get(edge.to) ?? Infinity)) {
        distances.set(edge.to, candidate);
        distanceSoFar.set(edge.to, distanceSoFar.get(current.id) + edge.distance);
        cameFrom.set(edge.to, current.id);
        queue.push({ id: edge.to, priority: candidate });
      }
    }
  }

  const path = reconstructPath(cameFrom, sourceId, targetId, closed.has(targetId));
  return {
    path,
    totalCost: distances.get(targetId) ?? Infinity,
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

module.exports = dijkstra;
