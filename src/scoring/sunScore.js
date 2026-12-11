function sunPenalty(tags = {}) {
  const highway = String(tags.highway || '').toLowerCase();
  let penalty = highway === 'primary' || highway === 'secondary' ? 0.9 : 0.8;
  const isTagged = (value) => value !== undefined
    && value !== null
    && value !== false
    && !['', 'no', 'false', '0'].includes(String(value).toLowerCase());
  let stronglySheltered = false;

  // Covered streets are sheltered from direct sun.
  if (String(tags.covered || '').toLowerCase() === 'yes') stronglySheltered = true;
  // Tunnels, arcades, and colonnades provide strong shade.
  if (String(tags.tunnel || '').toLowerCase() === 'yes') stronglySheltered = true;
  if (isTagged(tags.arcade) || isTagged(tags.colonnade) || tags.building_passage === 'arcade') {
    stronglySheltered = true;
  }

  // Tree-lined streets and explicit tree coverage reduce sun exposure.
  if (isTagged(tags.tree_lined) || isTagged(tags.trees) || tags.natural === 'tree_row' || tags.natural === 'wood') {
    penalty -= 0.3;
  }

  // Elevated bridges can shade the walking surface beneath them.
  if (isTagged(tags.bridge) && Number(tags.layer) > 0) penalty -= 0.3;

  // Residential streets and narrow lanes are assigned slightly lower exposure.
  if (['residential', 'living_street'].includes(highway) || isTagged(tags.narrow) || Number(tags.width) < 3) {
    penalty -= 0.2;
  }

  // Footways within parks or forests benefit from surrounding vegetation.
  const insideGreenSpace = tags.leisure === 'park'
    || tags.landuse === 'forest'
    || tags.landuse === 'recreation_ground'
    || tags.natural === 'wood'
    || tags.natural === 'forest';
  if (highway === 'footway' && insideGreenSpace) penalty -= 0.3;

  if (stronglySheltered) penalty = Math.min(penalty, 0.1);
  return Math.max(0, Math.min(1, penalty));
}

module.exports = { sunPenalty };