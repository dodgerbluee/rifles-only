/**
 * Wharf radar is east-up: world +X is the top of the map, world +Z is left.
 * The chevron is drawn pointing canvas-up (negative Y), then rotated.
 */
export function radarHeading(yaw: number) {
  return yaw + Math.PI / 2;
}

export function worldToRadar(
  x: number,
  z: number,
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
  mapW: number,
  mapH: number,
) {
  const worldW = bounds.maxZ - bounds.minZ;
  const worldH = bounds.maxX - bounds.minX;
  const scale = Math.min(mapW / worldW, mapH / worldH);
  const ox = (mapW - worldW * scale) / 2;
  const oy = (mapH - worldH * scale) / 2;
  return {
    x: ox + (bounds.maxZ - z) * scale,
    y: oy + (bounds.maxX - x) * scale,
    scale,
  };
}

/** Largest map size inside the box with the world's own proportions, so nothing is letterboxed. */
export function radarSize(
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
  boxW: number,
  boxH: number,
) {
  const worldW = Math.max(1, bounds.maxZ - bounds.minZ);
  const worldH = Math.max(1, bounds.maxX - bounds.minX);
  const scale = Math.min(boxW / worldW, boxH / worldH);
  return { w: Math.round(worldW * scale), h: Math.round(worldH * scale) };
}

/** Canvas-space look vector after rotating a north-pointing chevron. */
export function radarLook(yaw: number) {
  const a = radarHeading(yaw);
  return { x: Math.sin(a), y: -Math.cos(a) };
}
