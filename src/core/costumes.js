// Procedural artwork. Sprites and backdrops are drawn to a canvas and stored as
// PNG data URLs, which is exactly what the paint editor, the stage and the
// Scratch exporter all consume. Nothing depends on network fonts or images.

import { uid } from './model.js';

const SPRITE_SIZE = 128;

function canvasOf(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function shade(hex, amount) {
  const value = hex.replace('#', '');
  const num = parseInt(value.length === 3 ? value.split('').map((c) => c + c).join('') : value, 16);
  const r = Math.max(0, Math.min(255, (num >> 16) + amount));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 0xff) + amount));
  const b = Math.max(0, Math.min(255, (num & 0xff) + amount));
  return `rgb(${r}, ${g}, ${b})`;
}

function eyes(ctx, cx, cy, gap, radius, look = 0) {
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.fillStyle = '#20233a';
    ctx.arc(cx + dir * gap, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.arc(cx + dir * gap + radius * 0.32 + look, cy - radius * 0.34, radius * 0.36, 0, Math.PI * 2);
    ctx.fill();
  }
}

function smile(ctx, cx, cy, width, depth) {
  ctx.beginPath();
  ctx.strokeStyle = '#20233a';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.arc(cx, cy, width, 0.25 * Math.PI, 0.75 * Math.PI);
  ctx.stroke();
  ctx.closePath();
  void depth;
}

const ART = {
  creature(ctx, s, color) {
    const c = s / 2;
    const r = s * 0.36;
    // feet
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.fillStyle = shade(color, -34);
      ctx.ellipse(c + dir * r * 0.55, c + r * 0.92, r * 0.3, r * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // body
    const grad = ctx.createLinearGradient(c - r, c - r, c + r, c + r);
    grad.addColorStop(0, shade(color, 26));
    grad.addColorStop(1, shade(color, -22));
    ctx.beginPath();
    ctx.fillStyle = grad;
    ctx.ellipse(c, c, r, r * 0.96, 0, 0, Math.PI * 2);
    ctx.fill();
    // ears
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.fillStyle = shade(color, -12);
      ctx.moveTo(c + dir * r * 0.42, c - r * 0.78);
      ctx.lineTo(c + dir * r * 0.82, c - r * 1.22);
      ctx.lineTo(c + dir * r * 0.78, c - r * 0.52);
      ctx.closePath();
      ctx.fill();
    }
    eyes(ctx, c, c - r * 0.08, r * 0.34, r * 0.15);
    smile(ctx, c, c + r * 0.18, r * 0.34);
    // cheeks
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.fillStyle = 'rgba(255,120,150,0.35)';
      ctx.arc(c + dir * r * 0.6, c + r * 0.16, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
    }
  },
  star(ctx, s, color) {
    const c = s / 2;
    const outer = s * 0.44;
    const inner = outer * 0.45;
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const radius = i % 2 === 0 ? outer : inner;
      const angle = (Math.PI / 5) * i - Math.PI / 2;
      const x = c + Math.cos(angle) * radius;
      const y = c + Math.sin(angle) * radius;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, 0, s, s);
    grad.addColorStop(0, shade(color, 40));
    grad.addColorStop(1, shade(color, -14));
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = shade(color, -46);
    ctx.lineWidth = 4;
    ctx.stroke();
    eyes(ctx, c, c - s * 0.02, s * 0.09, s * 0.045);
    smile(ctx, c, c + s * 0.06, s * 0.1);
  },
  rocket(ctx, s, color) {
    const c = s / 2;
    ctx.save();
    ctx.translate(c, c);
    ctx.beginPath();
    ctx.fillStyle = shade(color, -30);
    ctx.moveTo(-s * 0.3, s * 0.34);
    ctx.lineTo(-s * 0.14, s * 0.12);
    ctx.lineTo(-s * 0.14, s * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(s * 0.3, s * 0.34);
    ctx.lineTo(s * 0.14, s * 0.12);
    ctx.lineTo(s * 0.14, s * 0.4);
    ctx.closePath();
    ctx.fill();
    const grad = ctx.createLinearGradient(-s * 0.2, 0, s * 0.2, 0);
    grad.addColorStop(0, '#eef1ff');
    grad.addColorStop(0.5, '#ffffff');
    grad.addColorStop(1, '#c3c9e6');
    ctx.beginPath();
    ctx.fillStyle = grad;
    ctx.moveTo(0, -s * 0.44);
    ctx.quadraticCurveTo(s * 0.24, -s * 0.1, s * 0.2, s * 0.34);
    ctx.lineTo(-s * 0.2, s * 0.34);
    ctx.quadraticCurveTo(-s * 0.24, -s * 0.1, 0, -s * 0.44);
    ctx.fill();
    ctx.beginPath();
    ctx.fillStyle = shade(color, 10);
    ctx.moveTo(0, -s * 0.44);
    ctx.quadraticCurveTo(s * 0.2, -s * 0.18, s * 0.18, 0);
    ctx.lineTo(-s * 0.18, 0);
    ctx.quadraticCurveTo(-s * 0.2, -s * 0.18, 0, -s * 0.44);
    ctx.fill();
    ctx.beginPath();
    ctx.fillStyle = '#8fd3ff';
    ctx.arc(0, s * 0.06, s * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#5c6b8a';
    ctx.lineWidth = 4;
    ctx.stroke();
    const flame = ctx.createLinearGradient(0, s * 0.3, 0, s * 0.52);
    flame.addColorStop(0, '#ffd166');
    flame.addColorStop(1, '#ff6b6b');
    ctx.beginPath();
    ctx.fillStyle = flame;
    ctx.moveTo(-s * 0.1, s * 0.34);
    ctx.quadraticCurveTo(0, s * 0.56, s * 0.1, s * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  },
  apple(ctx, s, color) {
    const c = s / 2;
    ctx.beginPath();
    ctx.fillStyle = shade(color, -40);
    ctx.ellipse(c + s * 0.03, c - s * 0.28, s * 0.04, s * 0.12, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.fillStyle = '#4fbf6a';
    ctx.ellipse(c + s * 0.14, c - s * 0.3, s * 0.11, s * 0.055, -0.5, 0, Math.PI * 2);
    ctx.fill();
    const grad = ctx.createRadialGradient(c - s * 0.1, c - s * 0.12, s * 0.05, c, c, s * 0.4);
    grad.addColorStop(0, shade(color, 40));
    grad.addColorStop(1, shade(color, -26));
    ctx.beginPath();
    ctx.fillStyle = grad;
    ctx.ellipse(c, c + s * 0.04, s * 0.33, s * 0.31, 0, 0, Math.PI * 2);
    ctx.fill();
    eyes(ctx, c, c, s * 0.09, s * 0.04);
    smile(ctx, c, c + s * 0.09, s * 0.08);
  },
  ball(ctx, s, color) {
    const c = s / 2;
    const r = s * 0.37;
    const grad = ctx.createRadialGradient(c - r * 0.3, c - r * 0.4, r * 0.2, c, c, r);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.55, '#f2f5ff');
    grad.addColorStop(1, shade(color, -30));
    ctx.beginPath();
    ctx.fillStyle = grad;
    ctx.arc(c, c, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.fillStyle = shade(color, 0);
    ctx.arc(c, c - r * 0.05, r * 0.3, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 5; i += 1) {
      const angle = (i / 5) * Math.PI * 2 - Math.PI / 2;
      ctx.beginPath();
      ctx.fillStyle = shade(color, -18);
      ctx.arc(c + Math.cos(angle) * r * 0.66, c + Math.sin(angle) * r * 0.66, r * 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  },
  coin(ctx, s, color) {
    const c = s / 2;
    const r = s * 0.33;
    const grad = ctx.createLinearGradient(c - r, c - r, c + r, c + r);
    grad.addColorStop(0, '#ffe89a');
    grad.addColorStop(0.5, color);
    grad.addColorStop(1, '#c98a1a');
    ctx.beginPath();
    ctx.fillStyle = grad;
    ctx.ellipse(c, c, r * 0.86, r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 5;
    ctx.ellipse(c, c, r * 0.6, r * 0.74, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = `700 ${Math.round(s * 0.3)}px Nunito, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★', c, c + s * 0.01);
  },
  bomb(ctx, s, color) {
    const c = s / 2;
    ctx.beginPath();
    ctx.strokeStyle = '#8a6b4a';
    ctx.lineWidth = 6;
    ctx.moveTo(c + s * 0.1, c - s * 0.26);
    ctx.quadraticCurveTo(c + s * 0.28, c - s * 0.44, c + s * 0.2, c - s * 0.52);
    ctx.stroke();
    ctx.beginPath();
    ctx.fillStyle = '#ffd166';
    ctx.arc(c + s * 0.2, c - s * 0.52, s * 0.055, 0, Math.PI * 2);
    ctx.fill();
    const grad = ctx.createRadialGradient(c - s * 0.1, c - s * 0.12, s * 0.04, c, c, s * 0.38);
    grad.addColorStop(0, shade(color, 40));
    grad.addColorStop(1, shade(color, -30));
    ctx.beginPath();
    ctx.fillStyle = grad;
    ctx.arc(c, c + s * 0.03, s * 0.33, 0, Math.PI * 2);
    ctx.fill();
    eyes(ctx, c, c, s * 0.1, s * 0.045);
    smile(ctx, c, c + s * 0.1, s * 0.09);
  },
  ghost(ctx, s, color) {
    const c = s / 2;
    const w = s * 0.3;
    ctx.beginPath();
    ctx.fillStyle = color;
    ctx.moveTo(c - w, c + s * 0.24);
    ctx.lineTo(c - w, c - s * 0.02);
    ctx.arc(c, c - s * 0.02, w, Math.PI, 0);
    ctx.lineTo(c + w, c + s * 0.24);
    for (let i = 0; i < 3; i += 1) {
      const step = (w * 2) / 3;
      const x = c + w - step * i;
      ctx.quadraticCurveTo(x - step * 0.5, c + s * 0.36, x - step, c + s * 0.24);
    }
    ctx.closePath();
    ctx.fill();
    eyes(ctx, c, c - s * 0.02, s * 0.1, s * 0.05);
    ctx.beginPath();
    ctx.fillStyle = '#20233a';
    ctx.ellipse(c, c + s * 0.1, s * 0.045, s * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();
  },
  heart(ctx, s, color) {
    const c = s / 2;
    ctx.beginPath();
    ctx.fillStyle = color;
    ctx.moveTo(c, c + s * 0.32);
    ctx.bezierCurveTo(c - s * 0.5, c - s * 0.02, c - s * 0.26, c - s * 0.38, c, c - s * 0.16);
    ctx.bezierCurveTo(c + s * 0.26, c - s * 0.38, c + s * 0.5, c - s * 0.02, c, c + s * 0.32);
    ctx.fill();
    ctx.beginPath();
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.ellipse(c - s * 0.13, c - s * 0.14, s * 0.06, s * 0.04, -0.6, 0, Math.PI * 2);
    ctx.fill();
  },
  fish(ctx, s, color) {
    const c = s / 2;
    ctx.beginPath();
    ctx.fillStyle = shade(color, -20);
    ctx.moveTo(c - s * 0.28, c);
    ctx.lineTo(c - s * 0.45, c - s * 0.16);
    ctx.lineTo(c - s * 0.45, c + s * 0.16);
    ctx.closePath();
    ctx.fill();
    const grad = ctx.createLinearGradient(c, c - s * 0.2, c, c + s * 0.2);
    grad.addColorStop(0, shade(color, 30));
    grad.addColorStop(1, shade(color, -18));
    ctx.beginPath();
    ctx.fillStyle = grad;
    ctx.ellipse(c, c, s * 0.3, s * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    eyes(ctx, c + s * 0.12, c - s * 0.04, s * 0.09, s * 0.045);
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 4;
    ctx.arc(c - s * 0.02, c + s * 0.02, s * 0.12, -0.5, 0.9);
    ctx.stroke();
  },

  wraith(ctx, s, color) {
    const c = s / 2;
    const glow = ctx.createRadialGradient(c, c * 0.95, 4, c, c, c * 0.96);
    glow.addColorStop(0, 'rgba(255,110,199,0.30)');
    glow.addColorStop(0.55, 'rgba(255,110,199,0.10)');
    glow.addColorStop(1, 'rgba(255,110,199,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, s, s);
    // ragged cloak
    const grad = ctx.createLinearGradient(c, 8, c, s - 6);
    grad.addColorStop(0, shade(color, 40));
    grad.addColorStop(0.5, color);
    grad.addColorStop(1, shade(color, -66));
    ctx.beginPath();
    ctx.moveTo(c, 10);
    ctx.bezierCurveTo(c + 30, 12, c + 44, 42, c + 38, 74);
    ctx.lineTo(c + 46, 104);
    ctx.lineTo(c + 24, 94);
    ctx.lineTo(c + 14, 114);
    ctx.lineTo(c + 2, 96);
    ctx.lineTo(c - 12, 116);
    ctx.lineTo(c - 22, 94);
    ctx.lineTo(c - 42, 106);
    ctx.lineTo(c - 37, 76);
    ctx.bezierCurveTo(c - 44, 40, c - 30, 12, c, 10);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,220,245,0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // hood shadow
    ctx.beginPath();
    ctx.fillStyle = '#160a22';
    ctx.ellipse(c, 46, 21, 27, 0, 0, Math.PI * 2);
    ctx.fill();
    // burning eyes
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.shadowColor = '#ff8ad8';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.fillStyle = '#ffe6fb';
      ctx.ellipse(c + dir * 8, 45, 3.4, 5.6, dir * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // claws
    ctx.strokeStyle = 'rgba(255,225,248,0.7)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (const dir of [-1, 1]) {
      for (let i = 0; i < 3; i += 1) {
        ctx.beginPath();
        ctx.moveTo(c + dir * (30 + i * 2), 78);
        ctx.lineTo(c + dir * (40 + i * 5), 86 + i * 4);
        ctx.stroke();
      }
    }
  },
  blaster(ctx, s) {
    ctx.save();
    ctx.translate(s * 0.5, s * 0.58);
    ctx.rotate(-0.5);
    ctx.shadowColor = 'rgba(110,249,255,0.55)';
    ctx.shadowBlur = 16;
    // grip
    ctx.beginPath();
    ctx.fillStyle = '#20253a';
    ctx.moveTo(14, 8);
    ctx.lineTo(38, 14);
    ctx.lineTo(30, 50);
    ctx.lineTo(8, 43);
    ctx.closePath();
    ctx.fill();
    // barrel shroud
    const metal = ctx.createLinearGradient(0, -16, 0, 16);
    metal.addColorStop(0, '#5a6288');
    metal.addColorStop(0.5, '#2b3150');
    metal.addColorStop(1, '#141827');
    ctx.beginPath();
    ctx.fillStyle = metal;
    ctx.moveTo(-56, -11);
    ctx.lineTo(30, -15);
    ctx.lineTo(42, -3);
    ctx.lineTo(42, 10);
    ctx.lineTo(28, 15);
    ctx.lineTo(-56, 11);
    ctx.closePath();
    ctx.fill();
    // muzzle
    ctx.beginPath();
    ctx.fillStyle = '#0e1220';
    ctx.rect(-64, -8, 12, 16);
    ctx.fill();
    // energy coil
    for (let i = 0; i < 4; i += 1) {
      ctx.beginPath();
      ctx.fillStyle = i % 2 ? '#6ff9ff' : '#2bb7c9';
      ctx.rect(-34 + i * 13, -9, 5, 18);
      ctx.fill();
    }
    // sight rail
    ctx.beginPath();
    ctx.fillStyle = '#6ff9ff';
    ctx.rect(-18, -20, 16, 5);
    ctx.fill();
    ctx.restore();
    // muzzle glow
    ctx.save();
    ctx.shadowColor = '#6ff9ff';
    ctx.shadowBlur = 22;
    ctx.beginPath();
    ctx.fillStyle = 'rgba(190,255,255,0.9)';
    ctx.arc(16, 52, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  },
  crosshair(ctx, s) {
    const c = s / 2;
    ctx.save();
    ctx.translate(c, c);
    ctx.strokeStyle = 'rgba(160,255,255,0.95)';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.shadowColor = '#6ff9ff';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(0, 0, 30, 0, Math.PI * 2);
    ctx.stroke();
    for (const [x1, y1, x2, y2] of [[0, -46, 0, -24], [0, 24, 0, 46], [-46, 0, -24, 0], [24, 0, 46, 0]]) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.fillStyle = '#ffffff';
    ctx.arc(0, 0, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  },
};

export const ART_KINDS = Object.keys(ART);

const KIND_WORDS = [
  ['rocket', 'rocket ship spaceship space'],
  ['star', 'star sparkle'],
  ['apple', 'apple fruit food'],
  ['ball', 'ball football soccer sport'],
  ['coin', 'coin money gold treasure'],
  ['bomb', 'bomb danger spike'],
  ['ghost', 'ghost spooky enemy'],
  ['heart', 'heart love life health'],
  ['fish', 'fish sea water ocean'],
  ['creature', 'cat dog creature animal player hero monster frog alien'],
  ['wraith', 'wraith ghost specter phantom spirit enemy'],
  ['blaster', 'blaster gun weapon pistol shooter'],
  ['crosshair', 'crosshair reticle aim sight'],
];

export function guessKind(name = '') {
  const lower = name.toLowerCase();
  for (const [kind, words] of KIND_WORDS) {
    if (words.split(' ').some((word) => lower.includes(word))) return kind;
  }
  return 'creature';
}

const KIND_COLORS = {
  creature: '#7c8cff',
  star: '#ffc93c',
  rocket: '#ff7b7b',
  apple: '#ef5350',
  ball: '#f5f7fa',
  coin: '#f4b73f',
  bomb: '#4a4f6a',
  ghost: '#dfe6ff',
  heart: '#ff5d8f',
  fish: '#4fc3f7',
  wraith: '#ff6ec7',
  blaster: '#6ff9ff',
  crosshair: '#6ff9ff',
};

const PALETTE = ['#7c8cff', '#ff8fab', '#5ed6a4', '#ffc93c', '#8f7bff', '#4fc3f7', '#ff9f6b'];

export function artCostume(kind = 'creature', color, name) {
  const canvas = canvasOf(SPRITE_SIZE, SPRITE_SIZE);
  const ctx = canvas.getContext('2d');
  const chosen = color || KIND_COLORS[kind] || PALETTE[Math.floor(Math.random() * PALETTE.length)];
  (ART[kind] || ART.creature)(ctx, SPRITE_SIZE, chosen);
  return {
    id: uid('c'),
    name: name || kind,
    src: canvas.toDataURL('image/png'),
    width: SPRITE_SIZE,
    height: SPRITE_SIZE,
  };
}

/** A costume for any sprite name, with stable colouring per name. */
export function costumeForName(name = 'Sprite') {
  const kind = guessKind(name);
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) % 9973;
  const color = KIND_COLORS[kind] && kind !== 'ball' ? '' : PALETTE[hash % PALETTE.length];
  return artCostume(kind, color || undefined, name);
}

const BACKDROP_KINDS = ['sky', 'space', 'grass', 'sunset', 'night', 'neon'];

export const BACKDROP_LABELS = {
  sky: 'Blue sky',
  space: 'Star space',
  grass: 'Green field',
  sunset: 'Sunset',
  night: 'Night city',
  neon: 'Neon grid',
};

function stars(ctx, count, width, height) {
  for (let i = 0; i < count; i += 1) {
    const x = Math.random() * width;
    const y = Math.random() * height;
    const r = Math.random() * 1.6 + 0.5;
    ctx.beginPath();
    ctx.fillStyle = `rgba(255,255,255,${0.4 + Math.random() * 0.6})`;
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function backdropCostume(kind = 'sky', color) {
  const canvas = canvasOf(480, 360);
  const ctx = canvas.getContext('2d');
  const w = 480;
  const h = 360;
  if (kind === 'solid') {
    ctx.fillStyle = color || '#ffffff';
    ctx.fillRect(0, 0, w, h);
  } else if (kind === 'space') {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#0b1030');
    grad.addColorStop(1, '#241a4a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    stars(ctx, 120, w, h);
    ctx.beginPath();
    ctx.fillStyle = 'rgba(124,140,255,0.35)';
    ctx.arc(w * 0.8, h * 0.22, 60, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'grass') {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#bfe9ff');
    grad.addColorStop(0.55, '#e8f7ff');
    grad.addColorStop(1, '#8fd98f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.beginPath();
    ctx.fillStyle = '#6cc56c';
    ctx.ellipse(w * 0.25, h + 30, w * 0.6, 130, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.fillStyle = '#57b657';
    ctx.ellipse(w * 0.8, h + 40, w * 0.55, 120, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'sunset') {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#ff9a8b');
    grad.addColorStop(0.45, '#ffd3a5');
    grad.addColorStop(1, '#7a5ea8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.beginPath();
    ctx.fillStyle = 'rgba(255,247,214,0.9)';
    ctx.arc(w * 0.5, h * 0.62, 70, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.fillStyle = 'rgba(90,60,110,0.5)';
    ctx.moveTo(0, h);
    ctx.lineTo(w * 0.25, h * 0.62);
    ctx.lineTo(w * 0.5, h);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'neon') {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#08020f');
    grad.addColorStop(0.42, '#1a0733');
    grad.addColorStop(0.5, '#3d0f5c');
    grad.addColorStop(0.56, '#12051f');
    grad.addColorStop(1, '#03010a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    // horizon glow
    const halo = ctx.createRadialGradient(w / 2, h / 2, 8, w / 2, h / 2, w * 0.55);
    halo.addColorStop(0, 'rgba(255,110,199,0.38)');
    halo.addColorStop(0.4, 'rgba(110,249,255,0.10)');
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, h * 0.2, w, h * 0.6);
    // ceiling grid
    ctx.strokeStyle = 'rgba(110,249,255,0.16)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 12; i += 1) {
      const x = i * 40;
      ctx.beginPath();
      ctx.moveTo(w / 2, h / 2);
      ctx.lineTo(x, 0);
      ctx.stroke();
    }
    for (let i = 1; i <= 4; i += 1) {
      const y = h / 2 - i * i * 11;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    // floor grid
    ctx.strokeStyle = 'rgba(255,110,199,0.30)';
    for (let i = 0; i <= 16; i += 1) {
      const x = i * 30;
      ctx.beginPath();
      ctx.moveTo(w / 2, h / 2);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let i = 1; i <= 9; i += 1) {
      const y = h / 2 + i * i * 3.4;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    // horizon line
    ctx.strokeStyle = 'rgba(255,140,220,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();
  } else if (kind === 'night') {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#161b39');
    grad.addColorStop(1, '#3b2b58');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    stars(ctx, 80, w, h * 0.7);
    ctx.beginPath();
    ctx.fillStyle = 'rgba(255,255,220,0.9)';
    ctx.arc(w * 0.82, h * 0.18, 30, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 9; i += 1) {
      const bh = 50 + Math.random() * 90;
      const bw = 36 + Math.random() * 26;
      const x = i * 56 + 6;
      ctx.fillStyle = '#11142c';
      ctx.fillRect(x, h - bh, bw, bh);
      ctx.fillStyle = 'rgba(255,214,120,0.8)';
      for (let wy = h - bh + 12; wy < h - 12; wy += 20) {
        for (let wx = x + 8; wx < x + bw - 8; wx += 16) {
          if (Math.random() > 0.4) ctx.fillRect(wx, wy, 7, 9);
        }
      }
    }
  } else {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#6ec6ff');
    grad.addColorStop(0.7, '#c9ecff');
    grad.addColorStop(1, '#eafaff');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (const [cx, cy, scale] of [[90, 70, 1], [300, 110, 0.8], [400, 60, 0.6]]) {
      for (const dx of [-26, 0, 26]) {
        ctx.beginPath();
        ctx.arc(cx + dx * scale, cy, 22 * scale, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  return {
    id: uid('c'),
    name: kind === 'solid' ? 'backdrop1' : kind,
    src: canvas.toDataURL('image/png'),
    width: w,
    height: h,
    kind,
  };
}

export function randomBackdropFor(name = '') {
  const lower = name.toLowerCase();
  if (/space|star|alien|galaxy|rocket/.test(lower)) return backdropCostume('space');
  if (/neon|cyber|synth|fps|shooter|arena/.test(lower)) return backdropCostume('neon');
  if (/night|dark|ghost|spooky/.test(lower)) return backdropCostume('night');
  if (/sunset|desert|warm/.test(lower)) return backdropCostume('sunset');
  if (/field|forest|grass|farm|garden/.test(lower)) return backdropCostume('grass');
  return backdropCostume('sky');
}

export const BACKDROP_CHOICES = BACKDROP_KINDS;
