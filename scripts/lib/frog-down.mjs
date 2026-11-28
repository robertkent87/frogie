/**
 * Builds down-facing frog frames from the back-view art.
 *
 * The art has no front view, and rotating a whole back-view frame 180° puts
 * its baked-in shadow above the frog. Instead, for each frame we:
 *   1. fit the shadow ellipse (the shadow is a flat, upright ellipse; the Spine
 *      rig only translates and scales it),
 *   2. un-composite the shadow, leaving just the frog,
 *   3. rotate the frog 180° about a fixed pivot (an exact pixel remap),
 *   4. draw the same ellipse back underneath, unrotated.
 *
 * Images are { data: Buffer (RGBA, straight alpha), width, height }.
 */

/** Shadow colour and opacity, as used by the art (and Spine's Shade.png). */
export const SHADOW_RGB = [26, 30, 28];
export const SHADOW_ALPHA = 82 / 255;

const isShadowColour = (d, i) =>
  Math.abs(d[i] - SHADOW_RGB[0]) <= 3 &&
  Math.abs(d[i + 1] - SHADOW_RGB[1]) <= 3 &&
  Math.abs(d[i + 2] - SHADOW_RGB[2]) <= 3;

/**
 * Fit the shadow ellipse in a frame. Returns { cx, cy, rx, ry } in pixels
 * (centre-of-pixel coordinates), or null if no shadow is found.
 *
 * Only edge pixels that border fully transparent pixels are used, so parts of
 * the ellipse hidden under the frog don't bias the fit.
 */
export function fitShadow(img) {
  const { data, width: w, height: h } = img;
  const at = (x, y) => (y * w + x) * 4;

  // Flat shadow interior: shadow colour at the shadow's own opacity.
  const interior = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = at(x, y);
      if (data[i + 3] >= 76 && data[i + 3] <= 88 && isShadowColour(data, i))
        interior[y * w + x] = 1;
    }
  }
  // Erode once so thin anti-aliased outline fringes (same colour/alpha) drop out,
  // then keep the largest connected blob: the visible part of the shadow.
  const eroded = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      if (interior[p] && interior[p - 1] && interior[p + 1] && interior[p - w] && interior[p + w])
        eroded[p] = 1;
    }
  }
  const blob = largestComponent(eroded, w, h);
  if (!blob) return null;

  // Search box around the blob for edge points.
  const pad = 4;
  const x0 = Math.max(1, blob.minX - pad);
  const x1 = Math.min(w - 2, blob.maxX + pad);
  const y0 = Math.max(1, blob.minY - pad);
  const y1 = Math.min(h - 2, blob.maxY + pad);
  const points = [];
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = at(x, y);
      const a = data[i + 3];
      if (a === 0 || a > 88 || !isShadowColour(data, i)) continue;
      // Must touch empty space (a real ellipse edge, not one hidden by the frog).
      let empty = false;
      for (let dy = -1; dy <= 1 && !empty; dy++)
        for (let dx = -1; dx <= 1 && !empty; dx++)
          if (data[at(x + dx, y + dy) + 3] === 0) empty = true;
      if (!empty) continue;
      // The anti-aliased edge sits where coverage ≈ 50%; weight by closeness to that.
      const coverage = a / 82;
      points.push({
        x: x + 0.5,
        y: y + 0.5,
        wt: 1 - Math.min(1, Math.abs(coverage - 0.5) * 2) + 0.05,
      });
    }
  }
  if (points.length < 12) return null;

  let fit = fitAxisEllipse(points);
  // One refinement pass: drop outliers (> 1.5 px off) and refit.
  if (fit) {
    const kept = points.filter((p) => Math.abs(ellipseDistance(fit, p.x, p.y)) <= 1.5);
    if (kept.length >= 12) fit = fitAxisEllipse(kept) ?? fit;
  }
  return fit;
}

/** Coverage (0–1) of an upright ellipse over a pixel, by 4×4 supersampling near the edge. */
function coverage(e, px, py) {
  const n = 4;
  let inside = 0;
  for (let sy = 0; sy < n; sy++) {
    for (let sx = 0; sx < n; sx++) {
      const x = (px + (sx + 0.5) / n - e.cx) / e.rx;
      const y = (py + (sy + 0.5) / n - e.cy) / e.ry;
      if (x * x + y * y <= 1) inside++;
    }
  }
  return inside / (n * n);
}

/** Per-pixel shadow opacity (0–SHADOW_ALPHA) for an ellipse on a w×h canvas. */
export function shadowAlphaMap(e, w, h) {
  const map = new Float32Array(w * h);
  const xa = Math.max(0, Math.floor(e.cx - e.rx - 1));
  const xb = Math.min(w - 1, Math.ceil(e.cx + e.rx + 1));
  const ya = Math.max(0, Math.floor(e.cy - e.ry - 1));
  const yb = Math.min(h - 1, Math.ceil(e.cy + e.ry + 1));
  for (let y = ya; y <= yb; y++) {
    for (let x = xa; x <= xb; x++) map[y * w + x] = SHADOW_ALPHA * coverage(e, x, y);
  }
  return map;
}

/**
 * Remove a known shadow from a frame (the frog was drawn over it). Solves the
 * "over" operator for the frog layer: a = af + as(1−af), c·a = cf·af + C·as(1−af).
 */
export function removeShadow(img, shadow) {
  const { data, width: w, height: h } = img;
  const out = Buffer.from(data);
  for (let p = 0; p < w * h; p++) {
    const as = shadow[p];
    if (as === 0) continue;
    const i = p * 4;
    const ar = data[i + 3] / 255;
    let af = (ar - as) / (1 - as);
    // Faint leftovers from tiny fitting errors at the shadow's rim: drop them.
    if (af < 0.06) {
      out[i] = out[i + 1] = out[i + 2] = out[i + 3] = 0;
      continue;
    }
    af = Math.min(1, af);
    for (let c = 0; c < 3; c++) {
      const v = (data[i + c] * ar - SHADOW_RGB[c] * as * (1 - af)) / af;
      out[i + c] = Math.max(0, Math.min(255, Math.round(v)));
    }
    out[i + 3] = Math.round(af * 255);
  }
  return { data: out, width: w, height: h };
}

/**
 * Rotate 180° about (px, py). With 2·px and 2·py whole numbers this is an exact
 * pixel remap (no resampling): pixel (x, y) ← (2px − 1 − x, 2py − 1 − y).
 */
export function rotate180(img, px, py) {
  const { data, width: w, height: h } = img;
  const out = Buffer.alloc(data.length);
  const mx = Math.round(2 * px) - 1;
  const my = Math.round(2 * py) - 1;
  for (let y = 0; y < h; y++) {
    const sy = my - y;
    if (sy < 0 || sy >= h) continue;
    for (let x = 0; x < w; x++) {
      const sx = mx - x;
      if (sx < 0 || sx >= w) continue;
      data.copy(out, (y * w + x) * 4, (sy * w + sx) * 4, (sy * w + sx) * 4 + 4);
    }
  }
  return { data: out, width: w, height: h };
}

/** Draw the frog layer over a shadow (opacity map) and return the composite. */
export function overShadow(frog, shadow) {
  const { data, width: w, height: h } = frog;
  const out = Buffer.alloc(data.length);
  for (let p = 0; p < w * h; p++) {
    const i = p * 4;
    const af = data[i + 3] / 255;
    const as = shadow[p];
    const a = af + as * (1 - af);
    if (a <= 0) continue;
    for (let c = 0; c < 3; c++) {
      out[i + c] = Math.round((data[i + c] * af + SHADOW_RGB[c] * as * (1 - af)) / a);
    }
    out[i + 3] = Math.round(a * 255);
  }
  return { data: out, width: w, height: h };
}

/** Opaque bounds of a frame's frog-only layer (alpha ≥ 50%). */
export function frogBounds(img) {
  const { data, width: w, height: h } = img;
  let minY = h,
    maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] >= 128) {
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return maxY < 0 ? null : { minY, maxY };
}

/**
 * Separate a back-view frame into { frog, ellipse }. Pass the frame's shadow
 * ellipse (e.g. from spineShadowEllipses); without one it's fitted from pixels,
 * which only works when enough of the shadow's rim is visible.
 */
export function splitFrame(img, ellipse = fitShadow(img)) {
  if (!ellipse) return { frog: img, ellipse: null };
  return { frog: removeShadow(img, shadowAlphaMap(ellipse, img.width, img.height)), ellipse };
}

/**
 * Exact shadow ellipse for each exported frame of a Spine animation, in canvas
 * pixels. Evaluates the two bones that place the shadow (Allbone → Shade) and
 * the Shade attachment. Spine 3.8 JSON; translate/scale timelines with linear
 * or stepped keys (all this rig uses; no rotation or shear on these bones).
 *
 * Frames are assumed exported at `fps` from t = 0, and the canvas to match the
 * skeleton's bounds (Spine is y-up, the canvas y-down).
 */
export function spineShadowEllipses(spine, animName, frameCount, fps = 30) {
  const bone = (name) => spine.bones.find((b) => b.name === name);
  const allSetup = bone('Allbone');
  const shadeSetup = bone('Shade');
  const att = spine.skins[0].attachments.Shade.Shade;
  const tl = spine.animations[animName]?.bones ?? {};
  const { x: skelX, y: skelY, height: skelH } = spine.skeleton;

  const out = [];
  for (let i = 0; i < frameCount; i++) {
    const t = i / fps;
    const at = sampleTimeline(tl.Allbone?.translate, t, 0);
    const as = sampleTimeline(tl.Allbone?.scale, t, 1);
    const st = sampleTimeline(tl.Shade?.translate, t, 0);
    const ss = sampleTimeline(tl.Shade?.scale, t, 1);

    const aPos = { x: (allSetup.x ?? 0) + at.x, y: (allSetup.y ?? 0) + at.y };
    const aScale = { x: (allSetup.scaleX ?? 1) * as.x, y: (allSetup.scaleY ?? 1) * as.y };
    const sPos = { x: (shadeSetup.x ?? 0) + st.x, y: (shadeSetup.y ?? 0) + st.y };
    const sScale = { x: (shadeSetup.scaleX ?? 1) * ss.x, y: (shadeSetup.scaleY ?? 1) * ss.y };

    // Attachment centre in Shade-bone space → Allbone space → skeleton space.
    const localX = sPos.x + sScale.x * (att.x ?? 0);
    const localY = sPos.y + sScale.y * (att.y ?? 0);
    const wx = aPos.x + aScale.x * localX;
    const wy = aPos.y + aScale.y * localY;
    out.push({
      cx: wx - skelX,
      cy: skelY + skelH - wy,
      rx: (att.width / 2) * Math.abs(sScale.x * aScale.x),
      ry: (att.height / 2) * Math.abs(sScale.y * aScale.y),
    });
  }
  return out;
}

/**
 * Upward lift (canvas px) of the whole frog for each exported frame, from the
 * Allbone translate timeline. Used to keep the hop rising after a 180° turn,
 * which would otherwise turn the lift into a dip.
 */
export function spineLift(spine, animName, frameCount, fps = 30) {
  const tl = spine.animations[animName]?.bones?.Allbone?.translate;
  return Array.from({ length: frameCount }, (_, i) => sampleTimeline(tl, i / fps, 0).y);
}

/** Value of a Spine 3.8 translate/scale timeline at time t (missing x/y = `def`). */
function sampleTimeline(keys, t, def) {
  const val = (k) => ({ x: k.x ?? def, y: k.y ?? def });
  if (!keys || keys.length === 0) return { x: def, y: def };
  const time = (k) => k.time ?? 0;
  if (t <= time(keys[0])) return val(keys[0]);
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    if (t < time(b)) {
      if (a.curve === 'stepped') return val(a);
      if (a.curve !== undefined && a.curve !== 'linear') {
        throw new Error('Bezier Spine curves are not supported by spineShadowEllipses');
      }
      const f = (t - time(a)) / (time(b) - time(a));
      const va = val(a);
      const vb = val(b);
      return { x: va.x + (vb.x - va.x) * f, y: va.y + (vb.y - va.y) * f };
    }
  }
  return val(keys[keys.length - 1]);
}

/** Build one down-facing frame: rotated frog over the original, unrotated shadow. */
export function makeDownFrame(split, pivot) {
  const { frog, ellipse } = split;
  const turned = rotate180(frog, pivot.x, pivot.y);
  if (!ellipse) return turned;
  return overShadow(turned, shadowAlphaMap(ellipse, frog.width, frog.height));
}

// --- maths -------------------------------------------------------------------

function largestComponent(mask, w, h) {
  const seen = new Uint8Array(w * h);
  let best = null;
  const stack = [];
  for (let start = 0; start < w * h; start++) {
    if (!mask[start] || seen[start]) continue;
    let n = 0,
      minX = w,
      maxX = -1,
      minY = h,
      maxY = -1;
    stack.push(start);
    seen[start] = 1;
    while (stack.length) {
      const p = stack.pop();
      const x = p % w,
        y = (p / w) | 0;
      n++;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      for (const q of [p - 1, p + 1, p - w, p + w]) {
        if (q >= 0 && q < w * h && mask[q] && !seen[q]) {
          seen[q] = 1;
          stack.push(q);
        }
      }
    }
    if (!best || n > best.n) best = { n, minX, maxX, minY, maxY };
  }
  return best;
}

/** Weighted least squares for A·x² + B·y² + C·x + D·y = 1 (upright conic). */
function fitAxisEllipse(points) {
  // Centre coordinates for numerical stability.
  const mx = points.reduce((s, p) => s + p.x, 0) / points.length;
  const my = points.reduce((s, p) => s + p.y, 0) / points.length;
  const M = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
  const v = [0, 0, 0, 0];
  for (const p of points) {
    const x = p.x - mx,
      y = p.y - my;
    const row = [x * x, y * y, x, y];
    for (let r = 0; r < 4; r++) {
      v[r] += p.wt * row[r];
      for (let c = 0; c < 4; c++) M[r][c] += p.wt * row[r] * row[c];
    }
  }
  const s = solve4(M, v);
  if (!s) return null;
  const [A, B, C, D] = s;
  if (A <= 0 || B <= 0) return null;
  const cx = -C / (2 * A),
    cy = -D / (2 * B);
  const k = 1 + A * cx * cx + B * cy * cy;
  if (k <= 0) return null;
  return { cx: cx + mx, cy: cy + my, rx: Math.sqrt(k / A), ry: Math.sqrt(k / B) };
}

/** Approximate signed distance (px) from a point to the ellipse boundary. */
function ellipseDistance(e, x, y) {
  const nx = (x - e.cx) / e.rx,
    ny = (y - e.cy) / e.ry;
  const r = Math.hypot(nx, ny);
  return (r - 1) * Math.min(e.rx, e.ry);
}

function solve4(M, v) {
  const a = M.map((row, i) => [...row, v[i]]);
  for (let col = 0; col < 4; col++) {
    let piv = col;
    for (let r = col + 1; r < 4; r++) if (Math.abs(a[r][col]) > Math.abs(a[piv][col])) piv = r;
    if (Math.abs(a[piv][col]) < 1e-12) return null;
    [a[col], a[piv]] = [a[piv], a[col]];
    for (let r = 0; r < 4; r++) {
      if (r === col) continue;
      const f = a[r][col] / a[col][col];
      for (let c = col; c < 5; c++) a[r][c] -= f * a[col][c];
    }
  }
  return a.map((row, i) => row[4] / row[i]);
}
