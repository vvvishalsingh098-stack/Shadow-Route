// Traverse every unvisited node with a queue (BFS) or stack (DFS) to collect components.
function findComponents(graph, useDepthFirstSearch = false) {
  const visited = new Set();
  const components = [];

  for (const nodeId of graph.nodes.keys()) {
    if (visited.has(nodeId)) continue;

    const component = [];
    const pending = [nodeId];
    visited.add(nodeId);

    while (pending.length > 0) {
      const current = useDepthFirstSearch ? pending.pop() : pending.shift();
      component.push(current);

      for (const edge of graph.getNeighbors(current)) {
        if (!visited.has(edge.to)) {
          visited.add(edge.to);
          pending.push(edge.to);
        }
      }
    }
    components.push(component);
  }

  return components;
}

function findComponentsBFS(graph) {
  return findComponents(graph, false);
}

function findComponentsDFS(graph) {
  return findComponents(graph, true);
}

function keepLargestComponent(graph) {
  // Keep the biggest BFS component and remove every node outside it.
  const components = findComponentsBFS(graph);
  let largest = [];
  for (const component of components) {
    if (component.length > largest.length) largest = component;
  }

  const keep = new Set(largest);
  const oldNodeCount = graph.nodes.size;
  const oldEdgeCount = graph.getEdgeCount();
  for (const nodeId of graph.nodes.keys()) {
    if (!keep.has(nodeId)) graph.removeNode(nodeId);
  }

  const removedNodes = oldNodeCount - graph.nodes.size;
  const removedEdges = oldEdgeCount - graph.getEdgeCount();
  console.log(`Connectivity: removed ${removedNodes} nodes and ${removedEdges} edges.`);
  return graph;
}

module.exports = { findComponentsBFS, findComponentsDFS, keepLargestComponent };
