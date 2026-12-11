const fs = require('fs');
const path = require('path');
const Graph = require('./Graph');
const { haversineDistance } = require('../utils/geo');
const { sunPenalty } = require('../scoring/sunScore');
const { floodPenalty } = require('../scoring/floodScore');
const config = require('../../config');

// Convert each Overpass way into bidirectional graph edges between consecutive OSM nodes.
function buildGraph(overpassData, manualScoresPath = path.join(__dirname, '..', '..', 'data', 'manual_scores.json')) {
  if (!overpassData || !Array.isArray(overpassData.elements)) {
    throw new TypeError('Overpass data must contain an elements array');
  }

  let manualScores;
  try {
    manualScores = JSON.parse(fs.readFileSync(manualScoresPath, 'utf8'));
  } catch (error) {
    throw new Error(`Could not load manual scores from ${manualScoresPath}: ${error.message}`);
  }
  if (!manualScores || typeof manualScores !== 'object' || Array.isArray(manualScores)) {
    throw new TypeError('Manual scores must be a JSON object keyed by way ID');
  }

  const graph = new Graph();
  const ways = overpassData.elements.filter((element) => element.type === 'way');

  for (const way of ways) {
    if (!Array.isArray(way.geometry) || way.geometry.length < 2) continue;
    const tags = way.tags || {};
    const overrides = manualScores[String(way.id)] === undefined ? {} : manualScores[String(way.id)];
    if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) {
      throw new TypeError(`Manual scores for way ${way.id} must be an object`);
    }
    const derivedSunPenalty = sunPenalty(tags);
    const derivedFloodPenalty = floodPenalty(tags);
    const sunScore = overrides.sun === undefined ? derivedSunPenalty : overrides.sun;
    const floodScore = overrides.flood === undefined ? derivedFloodPenalty : overrides.flood;
    if (!Number.isFinite(sunScore) || sunScore < 0 || sunScore > 1
      || !Number.isFinite(floodScore) || floodScore < 0 || floodScore > 1) {
      throw new RangeError(`Manual scores for way ${way.id} must be numbers between 0 and 1`);
    }

    const nodeIds = Array.isArray(way.nodes) ? way.nodes : [];
    const pointIds = way.geometry.map((point, index) => {
      const id = nodeIds[index] !== undefined
        ? nodeIds[index]
        : `${way.id}:${index}:${point.lat}:${point.lon}`;
      graph.addNode({ id, lat: point.lat, lon: point.lon });
      return id;
    });

    for (let index = 0; index < pointIds.length - 1; index += 1) {
      const from = graph.nodes.get(pointIds[index]);
      const to = graph.nodes.get(pointIds[index + 1]);
      const distance = haversineDistance(from.lat, from.lon, to.lat, to.lon);
      graph.addEdge(from.id, to.id, {
        distance,
        wayId: way.id,
        highway: tags.highway || null,
        tags,
        sunPenalty: sunScore,
        floodPenalty: floodScore,
        cost: distance * (1 + config.w1 * sunScore + config.w2 * floodScore)
      });
    }
  }

  return graph;
}

module.exports = buildGraph;
