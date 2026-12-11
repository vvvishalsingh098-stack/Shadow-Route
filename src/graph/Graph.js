class Graph {
  constructor() {
    this.nodes = new Map();
    this.adjacency = new Map();
  }

  addNode(node) {
    if (!node || node.id === undefined || !Number.isFinite(node.lat) || !Number.isFinite(node.lon)) {
      throw new TypeError('A graph node must have an id and finite lat/lon coordinates');
    }

    if (!this.nodes.has(node.id)) {
      this.nodes.set(node.id, { id: node.id, lat: node.lat, lon: node.lon });
      this.adjacency.set(node.id, []);
    }
    return this.nodes.get(node.id);
  }

  addEdge(fromId, toId, edge = {}) {
    if (fromId === toId) return;
    if (!this.nodes.has(fromId) || !this.nodes.has(toId)) {
      throw new Error('Both endpoint nodes must exist before adding an edge');
    }
    if (!Number.isFinite(edge.distance) || edge.distance < 0) {
      throw new TypeError('An edge must have a finite, non-negative distance');
    }

    const properties = {
      distance: edge.distance,
      wayId: edge.wayId ?? null,
      highway: edge.highway ?? null,
      tags: edge.tags ?? {},
      sunPenalty: edge.sunPenalty ?? 0,
      floodPenalty: edge.floodPenalty ?? 0,
      cost: edge.cost ?? edge.distance
    };

    this.adjacency.get(fromId).push({ to: toId, ...properties });
    this.adjacency.get(toId).push({ to: fromId, ...properties });
  }

  getNeighbors(nodeId) {
    return this.adjacency.get(nodeId) || [];
  }

  removeNode(nodeId) {
    if (!this.nodes.has(nodeId)) return;
    this.nodes.delete(nodeId);
    this.adjacency.delete(nodeId);
    for (const edges of this.adjacency.values()) {
      for (let index = edges.length - 1; index >= 0; index -= 1) {
        if (edges[index].to === nodeId) edges.splice(index, 1);
      }
    }
  }

  getEdgeCount() {
    let directedEdges = 0;
    for (const edges of this.adjacency.values()) directedEdges += edges.length;
    return directedEdges / 2;
  }
}

module.exports = Graph;
