const express = require('express');
const fs = require('fs');
const config = require('../config');
const dijkstra = require('../src/algorithms/dijkstra');
const astar = require('../src/algorithms/astar');
const { distanceOnly, makeCostFn } = require('../src/scoring/edgeCost');
const { nearestNode } = require('../src/utils/geo');

class InputError extends Error {}

function parseNumber(query, key, fallback) {
  const raw = query[key];
  if (raw === undefined && fallback !== undefined) return fallback;
  if (typeof raw !== 'string' || raw.trim() === '') {
    throw new InputError(`Query parameter "${key}" is required and must be a number`);
  }
  const value = Number(raw);
  if (!Number.isFinite(value)) throw new InputError(`Query parameter "${key}" must be a finite number`);
  return value;
}

function validateCoordinate(value, name, minimum, maximum) {
  if (value < minimum || value > maximum) {
    throw new InputError(`Query parameter "${name}" must be between ${minimum} and ${maximum}`);
  }
}

function summarizePath(graph, result, edgeCostFn) {
  const coordinates = result.path.map((nodeId) => {
    const node = graph.nodes.get(nodeId);
    return [node.lat, node.lon];
  });
  let distance = 0;
  let weightedSun = 0;
  let weightedFlood = 0;
  let cost = 0;

  for (let index = 0; index < result.path.length - 1; index += 1) {
    const from = result.path[index];
    const to = result.path[index + 1];
    const matchingEdges = graph.getNeighbors(from).filter((edge) => edge.to === to);
    const edge = matchingEdges.reduce((best, candidate) => (
      !best || edgeCostFn(candidate) < edgeCostFn(best) ? candidate : best
    ), null);
    if (!edge) throw new Error(`Route contains a missing edge between ${from} and ${to}`);

    distance += edge.distance;
    weightedSun += edge.distance * edge.sunPenalty;
    weightedFlood += edge.distance * edge.floodPenalty;
    cost += edgeCostFn(edge);
  }

  return {
    coordinates,
    distance,
    avgSun: distance === 0 ? 0 : weightedSun / distance,
    avgFlood: distance === 0 ? 0 : weightedFlood / distance,
    cost
  };
}

function createRoutes(getGraph) {
  const router = express.Router();

  function resolveArea(request, response) {
    const areaId = request.query.area === undefined ? config.defaultAreaId : request.query.area;
    const area = config.areas.find((candidate) => candidate.id === areaId);
    if (!area) {
      response.status(400).json({ error: `Unknown area "${areaId}"` });
      return null;
    }

    const graph = getGraph(area.id);
    if (!graph) {
      response.status(404).json({
        error: `Road data for ${area.name} is not downloaded yet. Run npm run fetch-data -- --area=${area.id}.`
      });
      return null;
    }
    return { area, graph };
  }

  router.get('/areas', (request, response) => {
    response.json({
      indiaBbox: config.indiaBbox,
      areas: config.areas.map((area) => ({
        id: area.id,
        name: area.name,
        available: fs.existsSync(area.dataPath)
      }))
    });
  });

  router.get('/graph-info', (request, response) => {
    const resolved = resolveArea(request, response);
    if (!resolved) return;
    const { area, graph } = resolved;
    response.json({
      nodeCount: graph.nodes.size,
      edgeCount: graph.getEdgeCount(),
      area: { id: area.id, name: area.name },
      bbox: area.bbox,
      defaultWeights: { w1: config.w1, w2: config.w2 }
    });
  });

  router.get('/network', (request, response) => {
    const resolved = resolveArea(request, response);
    if (!resolved) return;
    const { graph } = resolved;
    const limit = 500;
    const edges = [];
    let totalEdges = 0;

    for (const [fromId, neighbors] of graph.adjacency) {
      for (const edge of neighbors) {
        if (String(fromId).localeCompare(String(edge.to)) >= 0) continue;
        totalEdges += 1;
        if (edges.length >= limit) continue;
        const from = graph.nodes.get(fromId);
        const to = graph.nodes.get(edge.to);
        edges.push({
          coordinates: [[from.lat, from.lon], [to.lat, to.lon]],
          sunPenalty: edge.sunPenalty,
          floodPenalty: edge.floodPenalty
        });
      }
    }

    response.json({ edges, truncated: totalEdges > limit });
  });

  router.get('/route', (request, response, next) => {
    try {
      const resolved = resolveArea(request, response);
      if (!resolved) return;
      const { graph } = resolved;
      const fromLat = parseNumber(request.query, 'fromLat');
      const fromLon = parseNumber(request.query, 'fromLon');
      const toLat = parseNumber(request.query, 'toLat');
      const toLon = parseNumber(request.query, 'toLon');
      const w1 = parseNumber(request.query, 'w1', config.w1);
      const w2 = parseNumber(request.query, 'w2', config.w2);
      const algo = request.query.algo === undefined ? 'astar' : request.query.algo;

      validateCoordinate(fromLat, 'fromLat', -90, 90);
      validateCoordinate(toLat, 'toLat', -90, 90);
      validateCoordinate(fromLon, 'fromLon', -180, 180);
      validateCoordinate(toLon, 'toLon', -180, 180);
      if (w1 < 0 || w2 < 0) throw new InputError('Weights w1 and w2 must be non-negative');
      if (algo !== 'dijkstra' && algo !== 'astar') {
        throw new InputError('Query parameter "algo" must be "dijkstra" or "astar"');
      }

      const source = nearestNode(graph, fromLat, fromLon);
      const target = nearestNode(graph, toLat, toLon);
      if (!source || !target) {
        response.status(404).json({ error: 'No route found: the graph has no available nodes' });
        return;
      }

      const weightedCost = makeCostFn(w1, w2);
      const shortestResult = dijkstra(graph, source.id, target.id, distanceOnly);
      const dijkstraResult = dijkstra(graph, source.id, target.id, weightedCost);
      const astarResult = astar(graph, source.id, target.id, weightedCost);
      if (shortestResult.path.length === 0 || dijkstraResult.path.length === 0 || astarResult.path.length === 0) {
        response.status(404).json({ error: 'No path found between the selected points' });
        return;
      }

      const shadowResult = algo === 'dijkstra' ? dijkstraResult : astarResult;
      response.json({
        shortest: summarizePath(graph, shortestResult, distanceOnly),
        shadow: summarizePath(graph, shadowResult, weightedCost),
        stats: {
          dijkstra: { nodesExplored: dijkstraResult.nodesExplored, timeMs: dijkstraResult.timeMs },
          astar: { nodesExplored: astarResult.nodesExplored, timeMs: astarResult.timeMs }
        }
      });
    } catch (error) {
      if (error instanceof InputError) {
        response.status(400).json({ error: error.message });
        return;
      }
      next(error);
    }
  });

  router.get('/drive-route', async (request, response, next) => {
    try {
      const fromLat = parseNumber(request.query, 'fromLat');
      const fromLon = parseNumber(request.query, 'fromLon');
      const toLat = parseNumber(request.query, 'toLat');
      const toLon = parseNumber(request.query, 'toLon');
      const { south, west, north, east } = config.indiaBbox;

      validateCoordinate(fromLat, 'fromLat', south, north);
      validateCoordinate(toLat, 'toLat', south, north);
      validateCoordinate(fromLon, 'fromLon', west, east);
      validateCoordinate(toLon, 'toLon', west, east);

      const coordinates = `${fromLon},${fromLat};${toLon},${toLat}`;
      const url = `https://router.project-osrm.org/route/v1/driving/${coordinates}?overview=full&geometries=geojson`;
      const upstream = await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (!upstream.ok) throw new Error(`Driving service returned HTTP ${upstream.status}`);
      const data = await upstream.json();
      if (data.code !== 'Ok' || !Array.isArray(data.routes) || !data.routes[0]) {
        response.status(404).json({ error: 'No driving route found between those points.' });
        return;
      }

      const route = data.routes[0];
      response.json({
        coordinates: route.geometry.coordinates.map(([lon, lat]) => [lat, lon]),
        distance: route.distance,
        duration: route.duration
      });
    } catch (error) {
      if (error instanceof InputError) {
        response.status(400).json({ error: error.message });
        return;
      }
      next(error);
    }
  });

  return router;
}

module.exports = createRoutes;