/**
 * A playing card as a thin solid: rounded corners, a printed face on top, the back
 * underneath and a pale paper edge between them. Built in its local x/y with the
 * face toward +z, so a bend applied per vertex (the corner peel) carries all three.
 *
 * Group 0 (face and edge) and group 1 (back) take a material each.
 */
import * as THREE from 'three';

/** Card stock, in the same units as the card's width. */
export const CARD_THICKNESS = 0.0016;
/** Where the edge samples its colour: the card's plain outer margin. */
const EDGE_UV = [0.003, 0.5] as const;

function stops(size: number, radius: number, inner: number, corner: number): number[] {
  const half = size / 2;
  const out: number[] = [];
  for (let k = 0; k < corner; k++) out.push(-half + (radius * k) / corner);
  for (let k = 0; k <= inner; k++) out.push(-half + radius + ((size - 2 * radius) * k) / inner);
  for (let k = corner - 1; k >= 0; k--) out.push(half - (radius * k) / corner);
  return out;
}

export function cardSlabGeometry(
  width: number,
  height: number,
  { radius = width * 0.07, segX = 6, segY = 8, corner = 3, thickness = CARD_THICKNESS } = {}
): THREE.BufferGeometry {
  const xs = stops(width, radius, segX, corner);
  const ys = stops(height, radius, segY, corner);
  const nx = xs.length;
  const ny = ys.length;
  const cx = width / 2 - radius;
  const cy = height / 2 - radius;
  // Grid points, with the corner squares pulled onto quarter circles.
  const grid: Array<[number, number]> = [];
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      let x = xs[i];
      let y = ys[j];
      const dx = Math.abs(x) - cx;
      const dy = Math.abs(y) - cy;
      if (dx > 1e-9 && dy > 1e-9) {
        const k = Math.max(dx, dy) / Math.hypot(dx, dy);
        x = Math.sign(x) * (cx + dx * k);
        y = Math.sign(y) * (cy + dy * k);
      }
      grid.push([x, y]);
    }
  }
  const positions: number[] = [];
  const uvs: number[] = [];
  const top: number[] = [];
  const bottom: number[] = [];
  const rim: number[] = [];
  const at = (i: number, j: number) => j * nx + i;
  // Face (z = 0) then back (z = -thickness).
  for (const [x, y] of grid) {
    positions.push(x, y, 0);
    uvs.push(x / width + 0.5, y / height + 0.5);
  }
  const back = grid.length;
  for (const [x, y] of grid) {
    positions.push(x, y, -thickness);
    // Seen from below, so mirrored to read the right way round.
    uvs.push(0.5 - x / width, y / height + 0.5);
  }
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = at(i, j);
      const b = at(i + 1, j);
      const c = at(i, j + 1);
      const d = at(i + 1, j + 1);
      top.push(a, b, d, a, d, c);
      bottom.push(back + a, back + d, back + b, back + a, back + c, back + d);
    }
  }
  // The edge: walk the outline anticlockwise (seen from the face).
  const loop: number[] = [];
  for (let i = 0; i < nx - 1; i++) loop.push(at(i, 0));
  for (let j = 0; j < ny - 1; j++) loop.push(at(nx - 1, j));
  for (let i = nx - 1; i > 0; i--) loop.push(at(i, ny - 1));
  for (let j = ny - 1; j > 0; j--) loop.push(at(0, j));
  const rimStart = positions.length / 3;
  for (const v of loop) {
    const [x, y] = grid[v];
    positions.push(x, y, 0, x, y, -thickness);
    uvs.push(EDGE_UV[0], EDGE_UV[1], EDGE_UV[0], EDGE_UV[1]);
  }
  for (let k = 0; k < loop.length; k++) {
    const a = rimStart + k * 2;
    const b = rimStart + ((k + 1) % loop.length) * 2;
    // a/b on the face, a+1/b+1 on the back; outward facing.
    rim.push(a, a + 1, b + 1, a, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex([...top, ...rim, ...bottom]);
  g.addGroup(0, top.length + rim.length, 0);
  g.addGroup(top.length + rim.length, bottom.length, 1);
  g.computeVertexNormals();
  return g;
}
