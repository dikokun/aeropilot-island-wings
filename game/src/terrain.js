// Ground queries: given a world (x, z), what surface is underneath, how
// high is it, and is the aircraft over a runway? Airport islands are tested
// in their own rotated frame; scenic islands fall off with distance from
// their centre; everything else is open ocean at height 0.

function getSurfaceInfo(x, z) {
  for (const ap of airports) {
    const dx = x - ap.cx;
    const dz = z - ap.cz;
    const cosH = Math.cos(-ap.headingRad);
    const sinH = Math.sin(-ap.headingRad);
    const lx = dx * cosH - dz * sinH;
    const lz = dx * sinH + dz * cosH;

    const onRunway = Math.abs(lx) <= ap.rwyW * 0.62 && Math.abs(lz) <= ap.rwyL * 0.54;
    const onAirportGround = Math.abs(lx) <= ap.islandW * 0.52 && Math.abs(lz) <= ap.islandL * 0.52;
    if (onAirportGround) {
      return { height: ap.groundY, isWater: false, onRunway, airportName: ap.name };
    }
  }

  for (const isl of islandsData) {
    const dist = Math.hypot(x - isl.x, z - isl.z);
    if (dist < isl.radius) {
      const ratio = 1 - dist / isl.radius;
      return { height: Math.max(4, ratio * isl.height), isWater: false, onRunway: false, airportName: null };
    }
  }

  return { height: 0, isWater: true, onRunway: false, airportName: null };
}
