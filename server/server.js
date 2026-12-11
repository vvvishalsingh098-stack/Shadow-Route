const fs = require('fs');
const path = require('path');
const express = require('express');
const config = require('../config');
const buildGraph = require('../src/graph/buildGraph');
const createRoutes = require('./routes');

function createGraphLoader() {
  const graphs = new Map();
  return (areaId) => {
    if (graphs.has(areaId)) return graphs.get(areaId);
    const area = config.areas.find((candidate) => candidate.id === areaId);
    if (!area || !fs.existsSync(area.dataPath)) return null;

    const overpassData = JSON.parse(fs.readFileSync(area.dataPath, 'utf8'));
    const graph = buildGraph(overpassData);
    graphs.set(areaId, graph);
    return graph;
  };
}

function createApp(getGraph) {
  const app = express();
  app.use(express.static(path.join(__dirname, '..', 'public')));
  app.use('/api', createRoutes(getGraph));
  app.use((error, request, response, next) => {
    console.error('Server error:', error);
    if (response.headersSent) {
      next(error);
      return;
    }
    response.status(500).json({ error: 'Internal server error' });
  });
  return app;
}

function startServer() {
  try {
    const getGraph = createGraphLoader();
    if (!getGraph(config.defaultAreaId)) {
      console.error(`Missing default area data. Run npm run fetch-data -- --area=${config.defaultAreaId} first.`);
      process.exitCode = 1;
      return null;
    }
    const app = createApp(getGraph);
    return app.listen(config.port, () => {
      console.log(`ShadowRoute server listening at http://localhost:${config.port}`);
    });
  } catch (error) {
    console.error(`Server startup failed: ${error.message}`);
    process.exitCode = 1;
    return null;
  }
}

if (require.main === module) startServer();

module.exports = { createApp, createGraphLoader, startServer };