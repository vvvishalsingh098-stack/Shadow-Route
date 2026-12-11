const fs = require('fs/promises');
const path = require('path');
const config = require('../config');

const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter'
];

function createQuery(bbox) {
  const bounds = `${bbox.south},${bbox.west},${bbox.north},${bbox.east}`;
  const highways = [
    'footway',
    'path',
    'pedestrian',
    'residential',
    'service',
    'tertiary',
    'secondary',
    'primary',
    'unclassified',
    'living_street',
    'steps',
    'cycleway'
  ].join('|');

  return `[out:json][timeout:60];\nway["highway"~"^(${highways})$"]["foot"!="no"]["access"!="private"](${bounds});\nout geom;`;
}

function getAreaFromArgs(args) {
  const argument = args.find((value) => value.startsWith('--area='));
  const areaId = argument ? argument.slice('--area='.length) : config.defaultAreaId;
  const area = config.areas.find((candidate) => candidate.id === areaId);
  if (!area) {
    throw new Error(`Unknown area "${areaId}". Available areas: ${config.areas.map(({ id }) => id).join(', ')}`);
  }
  return area;
}

async function fetchFromEndpoint(endpoint, query) {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
    body: new URLSearchParams({ data: query }),
    signal: AbortSignal.timeout(70000)
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} ${response.statusText}`);
  }

  const data = await response.json();
  if (!data || !Array.isArray(data.elements)) {
    throw new Error('The response did not contain an elements array');
  }
  return data;
}

async function main() {
  const area = getAreaFromArgs(process.argv.slice(2));
  const query = createQuery(area.bbox);
  const errors = [];

  for (const endpoint of ENDPOINTS) {
    try {
      console.log(`Fetching ${area.name} pedestrian ways from ${endpoint}...`);
      const data = await fetchFromEndpoint(endpoint, query);
      await fs.mkdir(path.dirname(area.dataPath), { recursive: true });
      await fs.writeFile(area.dataPath, `${JSON.stringify(data, null, 2)}\n`);
      console.log(`Saved ${data.elements.length} Overpass elements to ${area.dataPath}`);
      return;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      errors.push(`${endpoint}: ${message}`);
      console.error(`Overpass request failed: ${endpoint}: ${message}`);
    }
  }

  throw new Error(`Could not fetch Overpass data from either endpoint.\n${errors.join('\n')}`);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`Fetch failed: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { createQuery, fetchFromEndpoint, getAreaFromArgs };
