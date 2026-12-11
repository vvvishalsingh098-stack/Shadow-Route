const assert = require('node:assert/strict');
const MinHeap = require('../src/structures/MinHeap');
const Graph = require('../src/graph/Graph');
const dijkstra = require('../src/algorithms/dijkstra');
const astar = require('../src/algorithms/astar');
const { findComponentsBFS, findComponentsDFS, keepLargestComponent } = require('../src/graph/connectivity');
const { haversineDistance } = require('../src/utils/geo');
const { distanceOnly, makeCostFn } = require('../src/scoring/edgeCost');
const config = require('../config');
const { createQuery, getAreaFromArgs } = require('../scripts/fetchOverpass');

const tests = [];

function test(name, run) {
  tests.push({ name, run });
}

function addNode(graph, id, lat, lon) {
  graph.addNode({ id, lat, lon });
}

function addMeasuredEdge(graph, fromId, toId, scores = {}) {
  const from = graph.nodes.get(fromId);
  const to = graph.nodes.get(toId);
  graph.addEdge(fromId, toId, {
    distance: haversineDistance(from.lat, from.lon, to.lat, to.lon),
    sunPenalty: scores.sunPenalty ?? 0,
    floodPenalty: scores.floodPenalty ?? 0,
    wayId: `${fromId}-${toId}`,
    highway: 'footway',
    tags: {}
  });
}

test('Overpass data can be selected for each configured city area', () => {
  const mumbai = getAreaFromArgs(['--area=mumbai']);
  const query = createQuery(mumbai.bbox);

  assert.equal(mumbai.name, 'Mumbai');
  assert.ok(query.includes('(18.91,72.79,19.08,72.98)'));
  assert.equal(getAreaFromArgs([]).id, config.defaultAreaId);
  assert.throws(() => getAreaFromArgs(['--area=not-a-city']), /Unknown area/);
});

test('MinHeap returns values in ascending order', () => {
  const heap = new MinHeap();
  [7, 2, 9, 1, 5, 2].forEach((value) => heap.push(value));

  assert.equal(heap.size(), 6);
  assert.equal(heap.peek(), 1);
  assert.deepEqual(
    [heap.pop(), heap.pop(), heap.pop(), heap.pop(), heap.pop(), heap.pop()],
    [1, 2, 2, 5, 7, 9]
  );
  assert.equal(heap.isEmpty(), true);
  assert.equal(heap.pop(), undefined);
});

test('Cost-aware routing can differ from shortest-distance routing', () => {
  const graph = new Graph();
  addNode(graph, 'start', 28.6300, 77.2100);
  addNode(graph, 'end', 28.6300, 77.2110);
  addNode(graph, 'detour', 28.6307, 77.2105);

  addMeasuredEdge(graph, 'start', 'end', { sunPenalty: 1, floodPenalty: 1 });
  addMeasuredEdge(graph, 'start', 'detour');
  addMeasuredEdge(graph, 'detour', 'end');

  const shortest = dijkstra(graph, 'start', 'end', distanceOnly);
  const comfortAware = dijkstra(graph, 'start', 'end', makeCostFn(5, 5));

  assert.deepEqual(shortest.path, ['start', 'end']);
  assert.deepEqual(comfortAware.path, ['start', 'detour', 'end']);
  assert.ok(comfortAware.totalCost > 0);
});

test('Dijkstra and A* agree on random connected-graph queries', () => {
  const graph = new Graph();
  const nodes = [];
  for (let row = 0; row < 4; row += 1) {
    for (let column = 0; column < 4; column += 1) {
      const id = `${row}-${column}`;
      const node = {
        id,
        lat: 28.63 + row * 0.0007,
        lon: 77.21 + column * 0.0007
      };
      graph.addNode(node);
      nodes.push(node);
    }
  }

  for (let row = 0; row < 4; row += 1) {
    for (let column = 0; column < 4; column += 1) {
      const current = `${row}-${column}`;
      if (row < 3) addMeasuredEdge(graph, current, `${row + 1}-${column}`, {
        sunPenalty: ((row * 3 + column) % 4) / 4,
        floodPenalty: ((row + column * 2) % 5) / 5
      });
      if (column < 3) addMeasuredEdge(graph, current, `${row}-${column + 1}`, {
        sunPenalty: ((row + column) % 3) / 3,
        floodPenalty: ((row * 2 + column) % 4) / 4
      });
    }
  }

  const weightedCost = makeCostFn(2.4, 3.1);
  let seed = 20261113;
  const randomIndex = (maximum) => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed % maximum;
  };

  for (let query = 0; query < 30; query += 1) {
    const source = nodes[randomIndex(nodes.length)].id;
    const target = nodes[randomIndex(nodes.length)].id;
    const dijkstraResult = dijkstra(graph, source, target, weightedCost);
    const astarResult = astar(graph, source, target, weightedCost);

    assert.ok(dijkstraResult.path.length > 0, `Dijkstra should find query ${query}`);
    assert.deepEqual(astarResult.path.length > 0, true, `A* should find query ${query}`);
    assert.ok(
      Math.abs(dijkstraResult.totalCost - astarResult.totalCost) < 1e-8,
      `Route costs should match for ${source} to ${target}: ${dijkstraResult.totalCost} vs ${astarResult.totalCost}`
    );
  }
});

test('BFS/DFS find components and pruning keeps only the largest', () => {
  const graph = new Graph();
  for (let id = 1; id <= 6; id += 1) addNode(graph, id, 28.63 + id * 0.0001, 77.21);
  addMeasuredEdge(graph, 1, 2);
  addMeasuredEdge(graph, 2, 3);
  addMeasuredEdge(graph, 3, 4);
  addMeasuredEdge(graph, 5, 6);

  const componentSizes = (components) => components.map((component) => component.length).sort((a, b) => a - b);
  assert.deepEqual(componentSizes(findComponentsBFS(graph)), [2, 4]);
  assert.deepEqual(componentSizes(findComponentsDFS(graph)), [2, 4]);

  const originalLog = console.log;
  try {
    console.log = () => {};
    keepLargestComponent(graph);
  } finally {
    console.log = originalLog;
  }
  assert.equal(graph.nodes.size, 4);
  assert.equal(graph.getEdgeCount(), 3);
  assert.deepEqual(componentSizes(findComponentsBFS(graph)), [4]);
});

let failures = 0;
for (const { name, run } of tests) {
  try {
    run();
    console.log(`PASS ${name}`);
  } catch (error) {
    failures += 1;
    console.error(`FAIL ${name}`);
    console.error(error);
  }
}

console.log(`\n${tests.length - failures}/${tests.length} tests passed.`);
if (failures > 0) process.exitCode = 1;
