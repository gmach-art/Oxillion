// The pixel street: dreaming spires behind, a student in a commoner's gown on a
// red e-scooter in front. Everything is drawn in code on a small canvas that CSS
// scales up with crisp edges.

const P = {
  star: '#fff4d6', sun: '#ffd977', moon: '#f4f1de',
  stone: ['#e3bd7f', '#d3a768', '#c79a5e'], stoneDark: '#9c7444', stoneLight: '#f4d9a2',
  window: '#4a4f78', windowLit: '#ffe08a', door: ['#1d3f72', '#7a1f2b', '#235c43'], roof: '#6b5a6b',
  pavement: '#b3a8a2', kerb: '#d8cdc2', road: '#4a4759', roadDark: '#3b3849', yellow: '#f5c542',
  lamp: '#1c1a2b', red: '#e0202f', redDark: '#9f1220', redLight: '#ff6a5e', tyre: '#17151f', metal: '#c9ccd6',
  gown: '#15131d', gownLight: '#3a3652', shirt: '#ffffff', trousers: '#262338', skin: '#eab38a', skinDark: '#c98b64',
  hair: '#5b3420', shoe: '#0d0c12',
};

// The light changes along the ride: morning at the start, night by the finish.
const LIGHT = [
  { at: 0, sky: ['#6db9e8', '#86c8ee', '#a3d7f3', '#c0e5f7', '#daf0fa', '#eef8fb'], far: '#b4c9e2', near: '#8ba3c9', cloud: '#ffffff', tint: [255, 255, 255, 0], glow: 0, stars: 0 },
  { at: 2300, sky: ['#5a8fd0', '#8aa9d8', '#c3b9cf', '#f0bf9f', '#fbcf8c', '#ffe3a3'], far: '#c79aa0', near: '#9a7596', cloud: '#ffe9d6', tint: [255, 140, 70, 0.12], glow: 0.35, stars: 0 },
  { at: 4300, sky: ['#33205c', '#5b2f73', '#93437a', '#cf6272', '#f2946b', '#fcc57c'], far: '#7d4a80', near: '#4a2c62', cloud: '#e58a86', tint: [45, 15, 75, 0.3], glow: 0.9, stars: 0.5 },
  { at: 6400, sky: ['#070a1c', '#0b1030', '#121743', '#1c2156', '#2a2c68', '#3c3877'], far: '#2a2c5c', near: '#191b40', cloud: '#2e3167', tint: [8, 10, 42, 0.52], glow: 1, stars: 1 },
];

const ART_HEIGHT = 180; // the street art is drawn on a 180-pixel-tall sheet
const ROAD_TOP = 148;
const PAVEMENT_TOP = 138;
const SKYLINE_BASE = PAVEMENT_TOP - 26;
export const PIXELS_PER_METRE = 1.2;

const hex = (colour) => [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const mixHex = (a, b, t) => `rgb(${mix(hex(a), hex(b), t).map(Math.round).join(',')})`;

function layer(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(painter(canvas.getContext('2d')), width, height);
  return canvas;
}

/** Integer-pixel drawing helpers. */
function painter(ctx) {
  const rect = (x, y, w, h, colour) => {
    ctx.fillStyle = colour;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };
  return {
    ctx,
    rect,
    /** A centred stack of rows, e.g. a spire or dome: widths listed top to bottom. */
    stack(cx, y, widths, colour, rowHeight = 1) {
      widths.forEach((w, i) => rect(cx - Math.floor(w / 2), y + i * rowHeight, w, rowHeight, colour));
    },
    line(x0, y0, x1, y1, colour, thickness = 1) {
      const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
      for (let i = 0; i <= steps; i++) {
        rect(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps, thickness, thickness, colour);
      }
    },
    disc(cx, cy, r, colour) {
      for (let dy = -r; dy <= r; dy++) {
        const half = Math.floor(Math.sqrt(r * r - dy * dy + r * 0.6));
        rect(cx - half, cy + dy, half * 2 + 1, 1, colour);
      }
    },
  };
}

const range = (from, to, step = 1) => {
  const out = [];
  for (let v = from; step > 0 ? v <= to : v >= to; v += step) out.push(v);
  return out;
};

/* ---- Skyline ------------------------------------------------------------- */

const taper = (height, base) => range(0, height - 1).map((i) => 1 + Math.floor((i / height) * base));

const WINDOW_HOLE = '#ffe9b0';

const SKYLINE = {
  stMarys(p, x, ground, c) { // University Church: tall spire on a pinnacled tower
    p.stack(x, ground - 88, taper(46, 11), c);
    for (const dx of [-7, 6]) { p.rect(x + dx, ground - 52, 2, 12, c); p.rect(x + dx, ground - 55, 1, 3, c); }
    for (const dx of [-4, 4]) p.rect(x + dx, ground - 47, 1, 6, c);
    p.rect(x - 8, ground - 42, 16, 42, c);
    p.rect(x - 2, ground - 36, 4, 10, WINDOW_HOLE);
    p.rect(x - 26, ground - 18, 60, 18, c);
    for (let i = -26; i < 34; i += 6) p.rect(x + i, ground - 21, 2, 3, c);
  },
  radcliffeCamera(p, x, ground, c) { // drum, dome and lantern
    p.rect(x, ground - 62, 1, 5, c);
    p.stack(x, ground - 57, [3, 5, 5, 5, 5, 7], c);
    p.stack(x, ground - 51, [11, 17, 21, 25, 27, 29, 31, 33, 33, 35, 35, 35, 37], c);
    p.rect(x - 21, ground - 38, 42, 3, c);
    p.rect(x - 19, ground - 35, 38, 35, c);
    p.rect(x - 23, ground - 12, 46, 12, c);
    for (let i = -16; i <= 14; i += 6) p.rect(x + i, ground - 31, 2, 9, WINDOW_HOLE);
  },
  tomTower(p, x, ground, c) { // Christ Church: ogee cap over the gate
    p.rect(x, ground - 66, 1, 6, c);
    p.stack(x, ground - 60, [1, 3, 3, 5, 7, 9, 13, 15, 17, 17, 19, 19, 17], c);
    p.rect(x - 9, ground - 47, 18, 14, c);
    p.rect(x - 2, ground - 44, 4, 7, WINDOW_HOLE);
    p.rect(x - 12, ground - 33, 24, 33, c);
    for (const dx of [-15, 11]) { p.rect(x + dx, ground - 38, 5, 38, c); p.stack(x + dx + 2, ground - 42, [1, 3, 3, 5], c); }
    p.rect(x - 46, ground - 16, 92, 16, c);
  },
  magdalenTower(p, x, ground, c) { // square bell tower with eight pinnacles
    p.rect(x - 9, ground - 62, 19, 62, c);
    for (const dx of [-10, -4, 2, 8]) { p.rect(x + dx, ground - 70, 2, 8, c); p.rect(x + dx, ground - 73, 1, 3, c); }
    for (const dx of [-5, 3]) p.rect(x + dx, ground - 56, 3, 12, WINDOW_HOLE);
  },
  allSouls(p, x, ground, c) { // Hawksmoor's twin towers
    for (const side of [-11, 11]) {
      const cx = x + side;
      p.rect(cx, ground - 66, 1, 6, c);
      p.stack(cx, ground - 60, [3, 3, 5, 5], c);
      p.rect(cx - 3, ground - 56, 7, 12, c);
      for (const dx of [-5, 5]) p.rect(cx + dx, ground - 52, 1, 8, c);
      p.rect(cx - 5, ground - 44, 11, 44, c);
      p.rect(cx, ground - 40, 1, 8, WINDOW_HOLE);
    }
    p.rect(x - 34, ground - 18, 68, 18, c);
    for (let i = -34; i < 34; i += 5) p.rect(x + i, ground - 21, 2, 3, c);
  },
  fleche(p, x, ground, c) { // Exeter chapel
    p.stack(x, ground - 56, taper(24, 5), c);
    p.stack(x, ground - 32, taper(14, 30), c);
    p.rect(x - 15, ground - 18, 30, 18, c);
  },
  cathedral(p, x, ground, c) {
    p.stack(x, ground - 52, taper(22, 11), c);
    p.rect(x - 7, ground - 30, 14, 30, c);
    p.rect(x - 24, ground - 14, 48, 14, c);
  },
  rooftops(p, x, ground, c) {
    for (const [dx, w, h] of [[-26, 16, 12], [-10, 20, 17], [10, 14, 10]]) {
      p.rect(x + dx, ground - h, w, h, c);
      p.stack(x + dx + w / 2, ground - h - 5, [3, 7, 11, 13, w], c);
      p.rect(x + dx + 3, ground - h - 7, 2, 6, c);
    }
  },
};

const skylineLayer = (order, spacing, colour) => layer(order.length * spacing, ART_HEIGHT, (p, w) => {
  p.rect(0, SKYLINE_BASE, w, 50, colour);
  order.forEach((name, i) => SKYLINE[name](p, Math.round(spacing * (i + 0.5)), SKYLINE_BASE, colour));
});

/* ---- Street -------------------------------------------------------------- */

function building(p, lights, x, w, kind, seed) {
  const h = 34 + ((seed * 7) % 4) * 5;
  const top = PAVEMENT_TOP - h;
  const stone = P.stone[seed % P.stone.length];
  p.rect(x, top, w, h, stone);
  p.rect(x, top, w, 2, P.stoneLight);
  p.rect(x + w - 1, top, 1, h, P.stoneDark);
  if (kind === 'college') { // battlements, gothic windows, gate
    for (let i = 0; i < w - 3; i += 7) p.rect(x + i, top - 4, 4, 4, stone);
    for (let i = 7; i < w - 10; i += 13) {
      p.rect(x + i, top + 9, 5, 11, P.stoneDark);
      p.rect(x + i + 1, top + 8, 3, 11, P.window);
      p.rect(x + i + 2, top + 8, 1, 11, P.stoneDark);
      if ((seed + i) % 3) for (const dx of [1, 3]) lights.rect(x + i + dx, top + 8, 1, 11, P.windowLit);
    }
    const gate = x + Math.floor(w / 2) - 7;
    p.stack(gate + 7, PAVEMENT_TOP - 17, [6, 10, 12, 14], P.stoneDark);
    p.rect(gate, PAVEMENT_TOP - 13, 14, 13, P.stoneDark);
    p.rect(gate + 2, PAVEMENT_TOP - 13, 10, 13, P.door[seed % 3]);
    p.rect(gate + 7, PAVEMENT_TOP - 13, 1, 13, P.stoneDark);
  } else { // town house or shop
    p.stack(x + w / 2, top - 8, range(w - 14, w, 2), P.roof);
    p.rect(x + 5, top - 13, 4, 8, P.stoneDark);
    for (let i = 5; i < w - 7; i += 11) {
      p.rect(x + i, top + 6, 7, 8, P.stoneLight);
      p.rect(x + i + 1, top + 7, 5, 6, P.window);
      if ((seed * 3 + i) % 4) lights.rect(x + i + 1, top + 7, 5, 6, P.windowLit);
    }
    const front = P.door[(seed + 1) % 3];
    p.rect(x + 3, PAVEMENT_TOP - 16, w - 6, 16, front);
    p.rect(x + 5, PAVEMENT_TOP - 11, w - 21, 8, '#cfe6ee');
    lights.rect(x + 5, PAVEMENT_TOP - 11, w - 21, 8, P.windowLit);
    p.rect(x + w - 13, PAVEMENT_TOP - 12, 7, 12, P.stoneDark);
  }
}

function streetLayers() {
  const widths = [70, 48, 90, 44, 56, 78, 46, 72, 56];
  const total = widths.reduce((sum, w) => sum + w, 0);
  let lightsPainter;
  const lights = layer(total, ART_HEIGHT, (p) => { lightsPainter = p; });
  const street = layer(total, ART_HEIGHT, (p, w) => {
    let x = 0;
    widths.forEach((bw, i) => {
      building(p, lightsPainter, x, bw, i % 2 === 0 ? 'college' : 'house', i + 1);
      x += bw;
    });
    p.rect(0, PAVEMENT_TOP, w, ROAD_TOP - PAVEMENT_TOP, P.pavement);
    for (let i = 0; i < w; i += 14) p.rect(i, PAVEMENT_TOP, 1, ROAD_TOP - PAVEMENT_TOP - 2, `${P.stoneDark}66`);
    p.rect(0, ROAD_TOP - 2, w, 2, P.kerb);
    for (let i = 40; i < w; i += 140) { // lamp posts
      p.rect(i, PAVEMENT_TOP - 40, 2, 46, P.lamp);
      p.rect(i - 2, PAVEMENT_TOP + 4, 6, 3, P.lamp);
      p.rect(i - 3, PAVEMENT_TOP - 47, 8, 7, '#e9edf2');
      p.rect(i - 4, PAVEMENT_TOP - 49, 10, 2, P.lamp);
      lightsPainter.rect(i - 3, PAVEMENT_TOP - 47, 8, 7, P.windowLit);
      lightsPainter.disc(i + 1, PAVEMENT_TOP - 43, 11, 'rgba(255,224,138,.16)');
    }
    for (const bx of [92, 104, 372]) bicycle(p, bx, PAVEMENT_TOP + 6);
  });
  return { street, lights };
}

function bicycle(p, x, ground) {
  for (const dx of [0, 13]) { p.disc(x + dx, ground - 4, 4, P.lamp); p.disc(x + dx, ground - 4, 2, P.pavement); }
  p.line(x, ground - 4, x + 5, ground - 10, P.metal);
  p.line(x + 5, ground - 10, x + 11, ground - 10, P.metal);
  p.line(x + 5, ground - 4, x + 11, ground - 10, P.metal);
  p.line(x + 13, ground - 4, x + 11, ground - 12, P.metal);
  p.rect(x + 3, ground - 12, 4, 1, P.lamp);
}

const roadLayer = () => layer(96, ART_HEIGHT - ROAD_TOP, (p, w, h) => {
  p.rect(0, 0, w, h, P.road);
  p.rect(0, 2, w, 1, P.yellow); // double yellows, naturally
  p.rect(0, 5, w, 1, P.yellow);
  for (const [x, y] of [[8, 11], [30, 26], [51, 9], [70, 22], [88, 14]]) p.rect(x, y, 3, 1, P.roadDark);
  p.rect(10, 24, 26, 2, P.kerb);
  p.rect(58, 24, 26, 2, P.kerb);
});

const FOREGROUND_HEIGHT = 130;

/** The near side of the street: kerb, pavement, then meadow down to the bottom edge. */
const vergeLayer = () => layer(210, FOREGROUND_HEIGHT, (p, w, h) => {
  p.rect(0, 0, w, 2, P.kerb);
  p.rect(0, 2, w, 9, P.pavement);
  for (let i = 0; i < w; i += 15) p.rect(i, 2, 1, 9, `${P.stoneDark}66`);
  p.rect(0, 11, w, h, '#4f8a4a');
  p.rect(0, 11, w, 2, '#6fab5c');
  for (let i = 0; i < 130; i++) {
    const x = (i * 47) % w;
    const y = 15 + ((i * 31) % (h - 18));
    p.rect(x, y, 2, 1, '#6fab5c');
    p.rect(x + 1, y + 1, 1, 2, '#3c6e3d');
  }
  for (let i = 0; i < 26; i++) {
    const x = (i * 67 + 9) % w;
    const y = 18 + ((i * 43) % (h - 24));
    p.rect(x - 1, y, 3, 1, i % 3 ? '#ffffff' : '#ffd94a');
    p.rect(x, y - 1, 1, 3, i % 3 ? '#ffffff' : '#ffd94a');
    p.rect(x, y, 1, 1, '#f5b82e');
  }
});

/** Cow parsley swaying past in the extreme foreground. */
const parsleyLayer = () => layer(260, FOREGROUND_HEIGHT, (p) => {
  for (const [x, height] of [[14, 58], [22, 44], [96, 66], [104, 50], [168, 40], [214, 60], [226, 48]]) {
    const top = FOREGROUND_HEIGHT - height;
    p.rect(x, top, 1, height, '#2f5a35');
    for (const [dx, dy] of [[-5, 6], [5, 9]]) p.line(x, top + dy + 4, x + dx, top + dy, '#2f5a35');
    for (const [dx, dy] of [[0, 0], [-5, 5], [5, 8]]) {
      p.rect(x + dx - 3, top + dy, 7, 2, '#f3f5ea');
      p.rect(x + dx - 2, top + dy - 1, 5, 1, '#ffffff');
    }
  }
});

/* ---- Rider --------------------------------------------------------------- */

/** Draws the student with the back wheel's contact point at (x, ground). */
export function drawRider(ctx, x, ground, time, { speed = 1, mortarboard = false } = {}) {
  const p = painter(ctx);
  const t = time / 1000;
  const bob = speed > 0.05 ? Math.round(Math.sin(t * 14) * 0.6) : 0;
  const wind = 0.25 + Math.min(speed, 1.6) * 0.75;
  const by = ground - 9 + bob; // deck height

  ctx.fillStyle = 'rgba(0,0,0,.28)';
  ctx.fillRect(Math.round(x - 5), ground, 42, 2);

  // Gown streamers and tail, blown back behind the rider.
  for (const [i, offsetY] of [[0, 0], [1, 5]]) {
    for (let s = 0; s < 15; s++) {
      const sway = Math.sin(t * 11 - s * 0.55 + i * 1.7) * (s / 6) * wind;
      const drop = s * (1.1 - Math.min(wind, 1) * 0.85);
      p.rect(x + 8 - s * Math.min(wind, 1) * 1.05, by - 27 + offsetY + drop + sway, 2, 2, i ? P.gownLight : P.gown);
    }
  }
  for (let row = 0; row < 17; row++) {
    const billow = (row / 17) * 9 * Math.min(wind, 1.2) + Math.sin(t * 9 - row * 0.5) * (row / 9) * wind;
    p.rect(x + 11 - billow, by - 29 + row, 9 + billow, 1, P.gown);
    if (row > 4 && row % 3 === 0) p.rect(x + 11 - billow * 0.6, by - 29 + row, 3, 1, P.gownLight);
  }

  // Legs and shoes.
  p.rect(x + 12, by - 14, 4, 12, P.trousers);
  p.rect(x + 17, by - 14, 4, 12, P.trousers);
  p.rect(x + 16, by - 14, 1, 11, P.gown);
  p.rect(x + 11, by - 2, 6, 2, P.shoe);
  p.rect(x + 17, by - 2, 6, 2, P.shoe);

  // White shirt and bow tie at the front, gown yoke over the shoulders.
  p.rect(x + 15, by - 28, 6, 14, P.shirt);
  p.rect(x + 11, by - 29, 6, 15, P.gown);
  p.rect(x + 16, by - 29, 2, 13, P.gownLight);
  p.rect(x + 18, by - 28, 3, 2, P.gown);

  // Scooter.
  p.rect(x + 3, by, 26, 2, P.red);
  p.rect(x + 3, by + 2, 26, 1, P.redDark);
  p.line(x + 31, by + 2, x + 27, by - 21, P.red, 2);
  p.line(x + 32, by + 2, x + 28, by - 20, P.redLight);
  p.rect(x + 23, by - 23, 8, 2, P.tyre);
  p.rect(x + 29, by - 19, 3, 3, P.windowLit);
  p.rect(x - 2, by + 1, 7, 1, P.redDark);
  for (const wx of [x + 1, x + 32]) {
    p.disc(wx, ground - 4, 4, P.tyre);
    p.disc(wx, ground - 4, 2, P.metal);
    const spin = Math.floor(t * 16 * speed) % 2;
    if (spin) p.rect(wx - 2, ground - 4, 5, 1, P.tyre); else p.rect(wx, ground - 6, 1, 5, P.tyre);
  }

  // Arm to the handlebar.
  p.line(x + 15, by - 26, x + 20, by - 21, P.gown, 3);
  p.line(x + 19, by - 21, x + 23, by - 23, P.shirt, 2);
  p.rect(x + 23, by - 24, 3, 3, P.skin);

  // Head, facing right.
  p.rect(x + 16, by - 31, 4, 3, P.skinDark);
  p.rect(x + 14, by - 40, 9, 9, P.skin);
  p.rect(x + 23, by - 36, 1, 2, P.skin);
  p.rect(x + 20, by - 37, 1, 2, P.shoe);
  p.rect(x + 20, by - 33, 2, 1, P.skinDark);
  p.rect(x + 13, by - 42, 10, 4, P.hair);
  p.rect(x + 12, by - 41, 4, 8, P.hair);
  const flick = Math.round(Math.sin(t * 12) * wind);
  p.rect(x + 10, by - 40 + flick, 3, 2, P.hair);
  p.rect(x + 11, by - 37 - flick, 2, 2, P.hair);
  if (mortarboard) {
    p.rect(x + 13, by - 44, 9, 3, P.gown);
    p.rect(x + 9, by - 46, 17, 2, P.gown);
    p.rect(x + 10, by - 45, 1, 6, P.yellow);
  }
}

/** A mallard, in honour of All Souls. */
function drawMallard(p, x, y, time) {
  const up = Math.floor(time / 130) % 2;
  p.rect(x, y, 9, 3, '#8a7a6a');
  p.rect(x - 2, y, 2, 2, '#f1f1ea');
  p.rect(x + 9, y - 2, 4, 3, '#1f7a4d');
  p.rect(x + 8, y + 1, 2, 1, '#ffffff');
  p.rect(x + 13, y - 1, 2, 1, '#f5b82e');
  p.rect(x + 2, up ? y - 4 : y + 2, 5, up ? 4 : 3, '#5f6f9a');
}

/* ---- Scene --------------------------------------------------------------- */

/**
 * Animate the street on a full-bleed canvas.
 * `onFrame({ metres, toScreen, riderX, roadY })` lets the page pin its own
 * text to positions along the road.
 */
export function createScene(canvas, onFrame = () => {}) {
  const ctx = canvas.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const farOrder = ['fleche', 'magdalenTower', 'rooftops', 'cathedral', 'stMarys', 'rooftops'];
  const nearOrder = ['tomTower', 'stMarys', 'radcliffeCamera', 'allSouls', 'magdalenTower'];
  const skylines = LIGHT.map((light) => ({
    far: skylineLayer(farOrder, 78, light.far),
    near: skylineLayer(nearOrder, 116, light.near),
  }));
  const { street, lights } = streetLayers();
  const road = roadLayer();
  const verge = vergeLayer();
  const parsley = parsleyLayer();
  const streetCtx = document.createElement('canvas').getContext('2d');
  const state = { metres: 0, target: 0, speed: 0, cruise: 1, drift: 0, lift: 0, liftTarget: 0, mortarboard: false };
  let width = 0;
  let height = 0;
  let scale = 4;
  let last = 0;

  function resize() {
    const { width: w, height: h } = canvas.parentElement.getBoundingClientRect();
    if (!w || !h) return;
    scale = Math.max(w < 340 ? 2 : 3, Math.floor(Math.min(w / 300, h / 230)));
    width = canvas.width = Math.ceil(w / scale);
    height = canvas.height = Math.ceil(h / scale);
    canvas.style.width = `${width * scale}px`;
    canvas.style.height = `${height * scale}px`;
    ctx.imageSmoothingEnabled = false;
    streetCtx.canvas.width = width;
    streetCtx.canvas.height = height;
  }

  function tile(image, offset, y, target = ctx) {
    const start = -(((Math.round(offset) % image.width) + image.width) % image.width);
    for (let x = start; x < width; x += image.width) target.drawImage(image, x, y);
  }

  function lightAt(metres) {
    const next = Math.max(1, LIGHT.findIndex((l) => l.at > metres));
    const index = LIGHT.at(-1).at <= metres ? LIGHT.length - 1 : next;
    const [a, b] = [LIGHT[index - 1], LIGHT[index]];
    return { a, b, index, t: Math.min(1, Math.max(0, (metres - a.at) / (b.at - a.at))) };
  }

  function draw(time) {
    const p = painter(ctx);
    const top = Math.round(height - ART_HEIGHT - state.lift / scale); // where the art sheet starts
    const horizon = top + SKYLINE_BASE;
    const { a, b, index, t } = lightAt(state.metres);
    streetCtx.clearRect(0, 0, width, height);
    const lerp = (key) => a[key] + (b[key] - a[key]) * t;

    const band = Math.max(4, Math.ceil((horizon + 20) / a.sky.length));
    a.sky.forEach((colour, i) => {
      const shade = mixHex(colour, b.sky[i], t);
      p.rect(0, i * band, width, i === a.sky.length - 1 ? height : band, shade);
      if (i) for (let x = (i % 2) * 2; x < width; x += 4) p.rect(x, i * band - 1, 2, 1, shade); // dithered edge
    });
    ctx.globalAlpha = lerp('stars');
    if (ctx.globalAlpha) {
      for (let i = 0; i < 40; i++) {
        if (Math.sin(time / 700 + i * 2.1) > -0.7) p.rect((i * 97 + 13) % width, (i * 41 + 5) % Math.max(40, horizon - 50), 1, 1, P.star);
      }
    }
    ctx.globalAlpha = 1;

    const day = state.metres / 4600; // the sun sets as the student nears All Souls
    if (day < 1.15) {
      const y = Math.round(Math.max(14, horizon * 0.1) + (horizon - 10) * day ** 1.5);
      p.disc(Math.round(width * 0.84), y, 17, 'rgba(255,217,119,.28)');
      p.disc(Math.round(width * 0.84), y, 11, P.sun);
    } else {
      const y = Math.round(Math.max(26, horizon * 0.35 - (day - 1.15) * 30));
      p.disc(Math.round(width * 0.84), y, 9, P.moon);
      p.disc(Math.round(width * 0.84) + 3, y - 2, 2, '#d8d3b8');
    }

    const travelled = state.metres * PIXELS_PER_METRE + state.drift;
    const cloud = mixHex(a.cloud, b.cloud, t);
    for (let i = 0; i < 5; i++) {
      const span = width + 90;
      const x = (((i * 83 + 30 - time / 220 - travelled * 0.02) % span) + span) % span - 60;
      const y = 10 + ((i * 29) % Math.max(24, horizon - 70));
      p.rect(x, y + 6, 46, 4, cloud);
      p.rect(x + 6, y + 3, 32, 4, cloud);
      p.rect(x + 13, y, 14, 4, cloud);
    }
    drawMallard(p, ((time / 26) % (width * 2.4)) - 20, Math.round(horizon * 0.42 + Math.sin(time / 600) * 4), time);

    for (const [name, rate] of [['far', 0.05], ['near', 0.12]]) {
      tile(skylines[index - 1][name], travelled * rate, top);
      ctx.globalAlpha = t;
      tile(skylines[index][name], travelled * rate, top);
      ctx.globalAlpha = 1;
    }
    // Street and road go through a buffer so the evening tint never touches the sky.
    tile(street, travelled, top, streetCtx);
    tile(road, travelled, top + ROAD_TOP, streetCtx);
    streetCtx.fillStyle = '#4f8a4a';
    streetCtx.fillRect(0, top + ART_HEIGHT, width, height);
    tile(verge, travelled * 1.15, top + ART_HEIGHT, streetCtx);
    const [r, g, blue, alpha] = mix(a.tint, b.tint, t);
    streetCtx.globalCompositeOperation = 'source-atop';
    streetCtx.fillStyle = `rgba(${r | 0},${g | 0},${blue | 0},${alpha})`;
    streetCtx.fillRect(0, 0, width, height);
    streetCtx.globalCompositeOperation = 'source-over';
    ctx.drawImage(streetCtx.canvas, 0, 0);
    ctx.globalAlpha = lerp('glow');
    tile(lights, travelled, top);
    ctx.globalAlpha = 1;

    const riderX = Math.round(width * (width < 200 ? 0.34 : 0.3)) - 18;
    const ground = top + ROAD_TOP + 21;
    drawRider(ctx, riderX, ground, still.matches ? 0 : time, { speed: state.speed, mortarboard: state.mortarboard });
    if (state.lift > 160) { // only on the title screen, where there is room beneath the road
      tile(parsley, travelled * 1.6, height - FOREGROUND_HEIGHT + 22);
    }
    onFrame({
      metres: state.metres,
      riderX: (riderX + 18) * scale,
      roadY: (top + ART_HEIGHT) * scale,
      toScreen: (metres) => (riderX + 18 + (metres - state.metres) * PIXELS_PER_METRE) * scale,
    });
  }

  function frame(time) {
    const dt = Math.min((time - last) / 1000, 0.1);
    last = time;
    const gap = state.target - state.metres;
    state.lift += (state.liftTarget - state.lift) * (still.matches ? 1 : Math.min(1, dt * 5));
    if (still.matches) {
      state.metres = state.target;
      state.speed = 0;
    } else if (gap > 0.5) {
      state.metres += Math.min(gap, Math.max(Math.min(gap * 1.6, 420), 45) * dt);
      state.speed = Math.min(2, 0.7 + gap / 300);
    } else {
      state.metres = state.target;
      state.speed += (state.cruise * 0.6 - state.speed) * Math.min(1, dt * 4);
      state.drift += state.speed * 60 * dt;
    }
    if (width) draw(time);
    requestAnimationFrame(frame);
  }

  new ResizeObserver(resize).observe(canvas.parentElement);
  resize();
  requestAnimationFrame(frame);

  return {
    get arrived() { return state.metres === state.target; },
    rideTo(metres) { state.target = metres; },
    jumpTo(metres) { state.metres = state.target = metres; },
    cruise(on) { state.cruise = on ? 1 : 0; },
    /** Raise the street so `pixels` of interface fit beneath it. */
    lift(pixels) { state.liftTarget = pixels; },
    wearMortarboard(on) { state.mortarboard = on; },
  };
}
