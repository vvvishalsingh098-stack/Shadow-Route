function floodPenalty(tags = {}) {
  let penalty = 0.2;
  const layer = Number(tags.layer);
  const isTagged = (value) => value !== undefined
    && value !== null
    && value !== false
    && !['', 'no', 'false', '0'].includes(String(value).toLowerCase());

  // Tunnels and roads below ground level are strongly exposed to pooling water.
  if (String(tags.tunnel || '').toLowerCase() === 'yes' || (Number.isFinite(layer) && layer < 0)) {
    penalty = 0.9;
  }

  // Unpaved surfaces are more prone to mud and poor drainage.
  if (['unpaved', 'dirt', 'ground', 'mud'].includes(String(tags.surface || '').toLowerCase())) {
    penalty += 0.3;
  }

  // Steps are less likely to retain standing water than flat road segments.
  if (String(tags.highway || '').toLowerCase() === 'steps') penalty -= 0.2;

  // Explicit proximity or water/drain tags indicate a nearby drainage hazard.
  const nearWaterOrDrain = isTagged(tags.waterway)
    || isTagged(tags.drain)
    || isTagged(tags.near_waterway)
    || isTagged(tags.near_drain)
    || isTagged(tags['waterway:near'])
    || isTagged(tags['drain:near'])
    || isTagged(tags.adjacent_waterway)
    || isTagged(tags.adjacent_drain)
    || ['waterway', 'drain'].includes(String(tags.proximity || '').toLowerCase());
  if (nearWaterOrDrain) penalty += 0.3;

  // Connaught Place is near sea level; low tagged elevations increase flood risk.
  const elevation = Number(tags.ele);
  if (tags.ele !== undefined && tags.ele !== '' && Number.isFinite(elevation) && elevation <= 220) {
    penalty += 0.3;
  }

  return Math.max(0, Math.min(1, penalty));
}

module.exports = { floodPenalty };