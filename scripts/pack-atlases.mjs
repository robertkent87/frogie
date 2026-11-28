#!/usr/bin/env node
/**
 * Packs the raw art in public/assets/ into trimmed, downscaled texture atlases
 * in public/packed/, and writes a typed manifest to src/generated/assets.ts.
 *
 *   npm run pack
 *
 * How frames are processed:
 *  1. Every frame of an "anchor group" (e.g. all frog frames, or one car) is
 *     cropped to the union of the group's opaque bounds. The box is centred
 *     horizontally on the source canvas so flipX mirrors around the character.
 *     That box becomes the frame's `sourceSize`, so all frames of the group
 *     share one size and one origin, and animations don't jitter.
 *  2. The crop is downscaled by SCALE.
 *  3. Each downscaled frame is then trimmed to its own opaque pixels and packed.
 *     Phaser restores the trimmed offset from `spriteSourceSize`.
 *
 * Large or tiling images (backgrounds, lane strips) are only downscaled and
 * written out as single PNGs.
 *
 * Down-facing frog frames (`Down_*`) don't exist in the art; they're generated
 * from the back view with the shadow kept underneath (see lib/frog-down.mjs).
 */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MaxRectsPacker } from 'maxrects-packer';
import prettier from 'prettier';
import sharp from 'sharp';
import {
  fitShadow,
  frogBounds,
  makeDownFrame,
  spineLift,
  spineShadowEllipses,
  splitFrame,
} from './lib/frog-down.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = path.join(ROOT, 'public', 'assets');
// The art pack keeps its PNGs under Png/ (older copies had them at the top level).
const SRC = existsSync(path.join(ASSETS, 'Png')) ? path.join(ASSETS, 'Png') : ASSETS;
const SPINE_FROG = path.join(ASSETS, 'Spine', 'Frogie', 'Frogie.json');
const SPINE_FPS = 30; // the PNG frames were exported from Spine at 30 fps
const OUT = path.join(ROOT, 'public', 'packed');
const MANIFEST = path.join(ROOT, 'src', 'generated', 'assets.ts');

const SCALE = 0.5;
const MAX_PAGE = 2048; // safe max texture size on any phone
const PADDING = 2;
const ALPHA_THRESHOLD = 0; // pixels with alpha > this count as opaque

/**
 * Atlas definitions.
 * - `sequences`: folder → frames named `<name>/<nn>`, sharing the group's box.
 * - `images`: single files → one frame each, named after the file.
 * - `group`: frames with the same group name share one union box.
 */
const ATLASES = {
  frog: {
    sequences: [
      'Idle',
      'IdleToJump',
      'Jump',
      'JumpToIdle',
      'SV_Idle',
      'SV_IdleToJump',
      'SV_Jump',
      'SV_JumpToIdle',
      'Moving_Preview',
    ]
      .map((name) => ({ name, dir: `Frogie/${name}`, group: 'frog' }))
      .concat(
        // Generated down-facing frames: `down` names the Spine animation the
        // source frames were exported from (for the exact shadow and lift).
        ['Idle', 'IdleToJump', 'Jump', 'JumpToIdle'].map((name) => ({
          name: `Down_${name}`,
          dir: `Frogie/${name}`,
          group: 'frog',
          down: name,
        })),
      ),
  },
  cars: {
    sequences: ['Car01', 'Car02', 'Car03'].map((name) => ({
      name,
      dir: `Car/${name}`,
      group: name, // each car has its own box
    })),
  },
  env: {
    images: [
      'Tree',
      'Bush',
      'Building01',
      'Building02',
      'Fence',
      'Wall',
      'Wood01',
      'Wood02',
      'Wood03',
      'accs01',
      'accs02',
      'accs03',
      'accs04',
    ].map((name) => ({ name, file: `Other Assets/${name}.png` })),
  },
  ui: {
    images: [
      'Logo',
      'LogoBg',
      'Frogie',
      'BoxBtn',
      'BackBtn',
      'LeaderboardBtn',
      'MoreGameBtn',
      'LeaderboardList',
      'GoldTrophy',
      'SilverTrophy',
      'BronzeTrophy',
      'Avtr1',
      'Avtr2',
      'FacebookBtn',
      'GoogleBtn',
    ].map((name) => ({ name, file: `Ui/${name}.png` })),
  },
};

/** Standalone images: key → source file. Not trimmed (strips must tile cleanly). */
const IMAGES = {
  bg: 'Other Assets/Bg.png',
  floor: 'Other Assets/Floor.png',
  street: 'Other Assets/Street.png',
  water: 'Other Assets/Water.png',
  edge: 'Other Assets/accs05.png',
  landingBg: 'Ui/LandingScreenBg.png',
  leaderboardBg: 'Ui/LeaderboardScreen.png',
};

// ---------------------------------------------------------------------------
// Raw RGBA helpers. An image is { data: Buffer, width, height } with 4 channels.

async function loadRaw(file) {
  const { data, info } = await sharp(file)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

/** Bounding box of opaque pixels, or null if fully transparent. */
function opaqueBounds(img) {
  const { data, width, height } = img;
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y++) {
    let row = y * width * 4 + 3;
    for (let x = 0; x < width; x++, row += 4) {
      if (data[row] > ALPHA_THRESHOLD) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** Copy a rectangle out of an image; areas outside the source become transparent. */
function crop(img, x, y, w, h) {
  const out = Buffer.alloc(w * h * 4);
  for (let row = 0; row < h; row++) {
    const sy = y + row;
    if (sy < 0 || sy >= img.height) continue;
    const sx0 = Math.max(x, 0);
    const sx1 = Math.min(x + w, img.width);
    if (sx1 <= sx0) continue;
    img.data.copy(
      out,
      (row * w + (sx0 - x)) * 4,
      (sy * img.width + sx0) * 4,
      (sy * img.width + sx1) * 4,
    );
  }
  return { data: out, width: w, height: h };
}

async function downscale(img, w, h) {
  const { data, info } = await sharp(img.data, {
    raw: { width: img.width, height: img.height, channels: 4 },
  })
    .resize(w, h, { kernel: 'lanczos3', fit: 'fill' })
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

const even = (n, dir) => (n % 2 === 0 ? n : n + dir);
const mb = (bytes) => (bytes / 1024 / 1024).toFixed(1) + ' MB';

// ---------------------------------------------------------------------------

/** Collect the sources of one atlas: [{ frameName, file, group, sequence? }]. */
async function collectSources(def) {
  const sources = [];
  for (const seq of def.sequences ?? []) {
    const dir = path.join(SRC, seq.dir);
    const files = (await readdir(dir))
      .filter((f) => f.toLowerCase().endsWith('.png'))
      .sort((a, b) => frameNumber(a) - frameNumber(b));
    files.forEach((f, i) =>
      sources.push({
        frameName: `${seq.name}/${String(i).padStart(2, '0')}`,
        file: path.join(dir, f),
        group: seq.group,
        sequence: seq.name,
        down: seq.down && { anim: seq.down, index: i, count: files.length },
      }),
    );
  }
  for (const img of def.images ?? []) {
    // A single image is its own group, so its box is just its own bounds.
    sources.push({ frameName: img.name, file: path.join(SRC, img.file), group: img.name });
  }
  return sources;
}

/**
 * Shared inputs for generating down-facing frames, computed once:
 * - the Spine rig (exact shadow ellipse and lift per frame),
 * - a small constant offset between Spine and canvas coordinates, calibrated by
 *   fitting the shadow in the first Idle frame, where its rim is fully visible,
 * - the turning point: the centre of the frog's body in the Idle frames.
 */
let downContext;
function getDownContext() {
  downContext ??= (async () => {
    if (!existsSync(SPINE_FROG)) {
      throw new Error(
        `Down-facing frames need the Spine rig at ${path.relative(ROOT, SPINE_FROG)}`,
      );
    }
    const spine = JSON.parse(await readFile(SPINE_FROG, 'utf8'));
    const idleDir = path.join(SRC, 'Frogie', 'Idle');
    const idleFiles = (await readdir(idleDir))
      .filter((f) => f.toLowerCase().endsWith('.png'))
      .sort((a, b) => frameNumber(a) - frameNumber(b));

    const first = await loadRaw(path.join(idleDir, idleFiles[0]));
    const fit = fitShadow(first);
    const predicted = spineShadowEllipses(spine, 'Idle', 1, SPINE_FPS)[0];
    if (!fit) throw new Error('Could not find the shadow in the first Idle frame');
    const offset = { x: fit.cx - predicted.cx, y: fit.cy - predicted.cy };
    if (Math.hypot(offset.x, offset.y) > 3 || Math.abs(fit.rx - predicted.rx) > 2) {
      throw new Error(
        `Spine shadow doesn't match the PNGs (offset ${offset.x.toFixed(1)},${offset.y.toFixed(1)}); ` +
          'have the frames been re-exported?',
      );
    }

    // Pivot: vertical centre of the frog (shadow removed) across all Idle frames.
    let minY = Infinity;
    let maxY = -Infinity;
    for (const f of idleFiles) {
      const raw = await loadRaw(path.join(idleDir, f));
      const ellipse = shiftEllipse(spineShadowEllipses(spine, 'Idle', 1, SPINE_FPS)[0], offset);
      const b = frogBounds(splitFrame(raw, ellipse).frog);
      if (b) {
        minY = Math.min(minY, b.minY);
        maxY = Math.max(maxY, b.maxY + 1);
      }
    }
    const pivot = { x: first.width / 2, y: (minY + maxY) / 2 };
    console.log(
      `  down frames: spine offset (${offset.x.toFixed(2)}, ${offset.y.toFixed(2)}), ` +
        `pivot (${pivot.x}, ${pivot.y})`,
    );
    return { spine, offset, pivot, cache: new Map() };
  })();
  return downContext;
}

const shiftEllipse = (e, o) => ({ ...e, cx: e.cx + o.x, cy: e.cy + o.y });

/** Generate one down-facing frame from a back-view frame. */
async function downFrame(raw, { anim, index, count }) {
  const ctx = await getDownContext();
  if (!ctx.cache.has(anim)) {
    ctx.cache.set(anim, {
      ellipses: spineShadowEllipses(ctx.spine, anim, count, SPINE_FPS),
      lift: spineLift(ctx.spine, anim, count, SPINE_FPS),
    });
  }
  const { ellipses, lift } = ctx.cache.get(anim);
  const split = splitFrame(raw, shiftEllipse(ellipses[index], ctx.offset));
  // Turning about a point raised by the frame's lift keeps the hop rising after
  // the 180° turn instead of dipping toward the shadow.
  return makeDownFrame(split, { x: ctx.pivot.x, y: ctx.pivot.y - lift[index] });
}

function frameNumber(file) {
  const m = file.match(/(\d+)\.png$/i);
  return m ? Number(m[1]) : 0;
}

async function packAtlas(key, def, stats) {
  const sources = await collectSources(def);

  // Pass 1: load everything and find each group's union box.
  const groups = new Map();
  for (const s of sources) {
    s.raw = await loadRaw(s.file);
    if (s.down) s.raw = await downFrame(s.raw, s.down);
    stats.before += s.raw.width * s.raw.height * 4;
    const b = opaqueBounds(s.raw) ?? { x: 0, y: 0, w: 1, h: 1 };
    const g = groups.get(s.group);
    if (!g) {
      groups.set(s.group, { x0: b.x, y0: b.y, x1: b.x + b.w, y1: b.y + b.h, cw: s.raw.width });
    } else {
      g.x0 = Math.min(g.x0, b.x);
      g.y0 = Math.min(g.y0, b.y);
      g.x1 = Math.max(g.x1, b.x + b.w);
      g.y1 = Math.max(g.y1, b.y + b.h);
    }
  }
  for (const g of groups.values()) {
    // Centre horizontally on the canvas so flipX mirrors around the character.
    const cx = g.cw / 2;
    const half = Math.ceil(Math.max(cx - g.x0, g.x1 - cx));
    g.x0 = Math.floor(cx - half);
    g.x1 = Math.ceil(cx + half);
    // Even edges so the 50% downscale lands on whole pixels.
    g.x0 = even(g.x0, -1);
    g.y0 = even(g.y0, -1);
    g.x1 = even(g.x1, 1);
    g.y1 = even(g.y1, 1);
  }

  // The frog's anchor: its body centre (the down frames' turning point), as a
  // fraction of the group box, so the game's sprite origin follows the box.
  const anchors = {};
  const frogBox = groups.get('frog');
  if (frogBox && downContext) {
    const { pivot } = await downContext;
    anchors.frog = {
      x: +((pivot.x - frogBox.x0) / (frogBox.x1 - frogBox.x0)).toFixed(4),
      y: +((pivot.y - frogBox.y0) / (frogBox.y1 - frogBox.y0)).toFixed(4),
    };
  }

  // Pass 2: crop to the group box, downscale, trim.
  const rects = [];
  for (const s of sources) {
    const g = groups.get(s.group);
    const boxW = g.x1 - g.x0;
    const boxH = g.y1 - g.y0;
    const srcW = Math.max(1, Math.round(boxW * SCALE));
    const srcH = Math.max(1, Math.round(boxH * SCALE));
    const scaled = await downscale(crop(s.raw, g.x0, g.y0, boxW, boxH), srcW, srcH);
    const t = opaqueBounds(scaled) ?? { x: 0, y: 0, w: 1, h: 1 };
    s.raw = null; // free the full-size frame
    rects.push({
      width: t.w,
      height: t.h,
      data: {
        name: s.frameName,
        sequence: s.sequence,
        pixels: crop(scaled, t.x, t.y, t.w, t.h),
        sourceSize: { w: srcW, h: srcH },
        spriteSourceSize: { x: t.x, y: t.y, w: t.w, h: t.h },
      },
    });
  }

  // Identical frames (common in looping anims) are packed once and aliased.
  const unique = new Map();
  const aliases = [];
  for (const r of rects) {
    const { pixels, spriteSourceSize: t, sourceSize: s } = r.data;
    const hash = createHash('sha1')
      .update(`${s.w},${s.h},${t.x},${t.y},${t.w},${t.h}`)
      .update(pixels.data)
      .digest('hex');
    const original = unique.get(hash);
    if (original) aliases.push({ rect: r, original });
    else unique.set(hash, r);
  }

  // Pack. NPOT pages are fine for sprites (no mipmaps or repeat wrapping needed).
  const packer = new MaxRectsPacker(MAX_PAGE, MAX_PAGE, PADDING, {
    smart: true,
    pot: false,
    square: false,
    allowRotation: false,
    border: PADDING,
  });
  packer.addArray([...unique.values()]);

  const textures = [];
  for (const [i, bin] of packer.bins.entries()) {
    const image = packer.bins.length === 1 ? `${key}.png` : `${key}-${i}.png`;
    const composites = bin.rects.map((r) => ({
      input: r.data.pixels.data,
      raw: { width: r.width, height: r.height, channels: 4 },
      left: r.x,
      top: r.y,
    }));
    await sharp({
      create: {
        width: bin.width,
        height: bin.height,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .composite(composites)
      .png({ compressionLevel: 9, adaptiveFiltering: true })
      .toFile(path.join(OUT, image));
    stats.after += bin.width * bin.height * 4;
    stats.files.push(`${image} ${bin.width}×${bin.height}`);

    const placed = new Set(bin.rects);
    const entries = [
      ...bin.rects.map((r) => ({ name: r.data.name, data: r.data, at: r })),
      ...aliases
        .filter((a) => placed.has(a.original))
        .map((a) => ({ name: a.rect.data.name, data: a.rect.data, at: a.original })),
    ];
    textures.push({
      image,
      format: 'RGBA8888',
      size: { w: bin.width, h: bin.height },
      scale: 1,
      frames: entries
        .sort((a, b) => a.name.localeCompare(b.name))
        .map(({ name, data, at }) => ({
          filename: name,
          rotated: false,
          trimmed: true,
          sourceSize: data.sourceSize,
          spriteSourceSize: data.spriteSourceSize,
          frame: { x: at.x, y: at.y, w: at.width, h: at.height },
        })),
    });
  }

  await writeFile(
    path.join(OUT, `${key}.json`),
    JSON.stringify({ textures, meta: { app: 'scripts/pack-atlases.mjs', scale: SCALE } }),
  );

  // Frame counts per sequence, for the manifest.
  const sequences = {};
  for (const r of rects) {
    if (r.data.sequence) sequences[r.data.sequence] = (sequences[r.data.sequence] ?? 0) + 1;
  }
  const frames = rects.filter((r) => !r.data.sequence).map((r) => r.data.name);
  return { sequences, frames, anchors, pages: packer.bins.length, duplicates: aliases.length };
}

async function packImage(key, file, stats) {
  const raw = await loadRaw(path.join(SRC, file));
  stats.before += raw.width * raw.height * 4;
  const w = Math.round(raw.width * SCALE);
  const h = Math.round(raw.height * SCALE);
  const scaled = await downscale(raw, w, h);
  await sharp(scaled.data, { raw: { width: w, height: h, channels: 4 } })
    .png({ compressionLevel: 9, adaptiveFiltering: true })
    .toFile(path.join(OUT, `${key}.png`));
  stats.after += w * h * 4;
  stats.files.push(`${key}.png ${w}×${h}`);
}

async function main() {
  const t0 = Date.now();
  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });
  await mkdir(path.dirname(MANIFEST), { recursive: true });

  const stats = { before: 0, after: 0, files: [] };
  const atlasInfo = {};
  for (const [key, def] of Object.entries(ATLASES)) {
    atlasInfo[key] = await packAtlas(key, def, stats);
    const { pages, duplicates } = atlasInfo[key];
    console.log(`  atlas ${key}: ${pages} page(s), ${duplicates} duplicate frame(s) aliased`);
  }
  for (const [key, file] of Object.entries(IMAGES)) {
    await packImage(key, file, stats);
  }

  // Typed manifest for the game.
  const atlasSequences = Object.fromEntries(
    Object.entries(atlasInfo)
      .filter(([, a]) => Object.keys(a.sequences).length)
      .map(([k, a]) => [k, a.sequences]),
  );
  const atlasFrames = Object.fromEntries(
    Object.entries(atlasInfo)
      .filter(([, a]) => a.frames.length)
      .map(([k, a]) => [k, a.frames]),
  );
  const code = `// Generated by scripts/pack-atlases.mjs. Do not edit; run \`npm run pack\`.

/** Atlas key → JSON file in public/packed/ (Phaser multi-atlas format). */
export const ATLASES = ${JSON.stringify(Object.fromEntries(Object.keys(ATLASES).map((k) => [k, `${k}.json`])))} as const;
export type AtlasKey = keyof typeof ATLASES;

/** Image key → PNG file in public/packed/. */
export const IMAGES = ${JSON.stringify(Object.fromEntries(Object.keys(IMAGES).map((k) => [k, `${k}.png`])))} as const;
export type ImageKey = keyof typeof IMAGES;

/** Animation sequences per atlas: name → frame count. Frames are named \`<name>/<nn>\`. */
export const SEQUENCES = ${JSON.stringify(atlasSequences)} as const;

/** Single-image frames per atlas. */
export const FRAMES = ${JSON.stringify(atlasFrames)} as const;

/**
 * Character anchors as fractions of the frame's source box: the frog's body
 * centre. Use as the sprite origin so the frog sits centred in its tile.
 */
export const ANCHORS = ${JSON.stringify(Object.assign({}, ...Object.values(atlasInfo).map((a) => a.anchors)))} as const;

/** RGBA texture memory in bytes: raw source files vs. packed output. */
export const TEXTURE_BYTES = ${JSON.stringify({ raw: stats.before, packed: stats.after })} as const;
`;
  const options = (await prettier.resolveConfig(MANIFEST)) ?? {};
  await writeFile(MANIFEST, await prettier.format(code, { ...options, filepath: MANIFEST }));

  console.log(`  ${stats.files.join('\n  ')}`);
  console.log(
    `Texture memory: ${mb(stats.before)} raw → ${mb(stats.after)} packed ` +
      `(${((stats.after / stats.before) * 100).toFixed(1)}%), in ${((Date.now() - t0) / 1000).toFixed(1)}s`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
