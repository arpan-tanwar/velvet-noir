/** Pure corner-peel deformation for a flat card plane in its local x/y. */

/**
 * Lifts the lower right corner of a `width` x `height` plane. `amount` runs 0..1.
 * Reads from `flat` (x, y, z triples) and writes into `out`, so it never drifts.
 */
export function curlCorner(
  flat: ArrayLike<number>,
  out: Float32Array,
  width: number,
  height: number,
  amount: number
): void {
  const reach = width * 0.95;
  const bend = Math.min(1, Math.max(0, amount));
  for (let i = 0; i < out.length; i += 3) {
    const x = flat[i];
    const y = flat[i + 1];
    // Distance from the corner measured along the diagonal fold.
    const d = (width / 2 - x + (y + height / 2)) / Math.SQRT2;
    const k = Math.max(0, 1 - d / reach);
    const lift = bend * k * k * width * 0.85;
    // The paper keeps its length: the tip draws inward as it rises.
    const pull = lift * 0.45;
    out[i] = x - pull * Math.SQRT1_2;
    out[i + 1] = y + pull * Math.SQRT1_2;
    out[i + 2] = flat[i + 2] + lift;
  }
}
