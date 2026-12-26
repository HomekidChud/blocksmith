// The paint editor for costumes and backdrops. A real canvas with brush, shapes,
// flood fill, undo and a starter-art shelf, so drawing a sprite is a few strokes
// rather than a form full of numbers.

import { ART_KINDS, artCostume, backdropCostume, BACKDROP_LABELS, BACKDROP_CHOICES } from '../core/costumes.js';

const TOOLS = [
  { id: 'brush', label: 'Brush', icon: '✎' },
  { id: 'eraser', label: 'Eraser', icon: '⌫' },
  { id: 'line', label: 'Line', icon: '╱' },
  { id: 'rect', label: 'Square', icon: '▭' },
  { id: 'ellipse', label: 'Circle', icon: '◯' },
  { id: 'fill', label: 'Fill', icon: '🪣' },
];

const COLORS = [
  '#20233a', '#ffffff', '#ff5d8f', '#ff9f6b', '#ffc93c', '#5ed6a4',
  '#4fc3f7', '#7c8cff', '#8f7bff', '#b06bff', '#7a5230', '#9aa3b8',
];

let openLayer = null;

export function openPaint(options = {}) {
  if (openLayer) openLayer.close();
  const {
    title = 'Paint a costume',
    width = 128,
    height = 128,
    src = null,
    mode = 'sprite',
    onSave = null,
    onClose = null,
  } = options;

  const overlay = document.createElement('div');
  overlay.className = 'paint-overlay';
  overlay.innerHTML = `
    <div class="paint-window" role="dialog" aria-modal="true" aria-label="${title}">
      <header class="paint-head">
        <div>
          <h2>${title}</h2>
          <p class="paint-sub">${mode === 'backdrop' ? 'Backdrop' : 'Costume'} · ${width} × ${height} pixels</p>
        </div>
        <button class="icon-btn" data-close aria-label="Close paint editor">×</button>
      </header>
      <div class="paint-body">
        <div class="paint-tools">
          <div class="tool-grid">
            ${TOOLS.map((tool, index) => `
              <button class="tool ${index === 0 ? 'active' : ''}" data-tool="${tool.id}" title="${tool.label}">
                <span aria-hidden="true">${tool.icon}</span><em>${tool.label}</em>
              </button>`).join('')}
          </div>
          <div class="swatches">
            ${COLORS.map((color, index) => `
              <button class="swatch ${index === 0 ? 'active' : ''}" style="--c:${color}" data-color="${color}" aria-label="Colour ${color}"></button>`).join('')}
            <label class="swatch custom" title="Pick any colour">
              <input type="color" value="#7c8cff" data-custom-color />
            </label>
          </div>
          <label class="size-row">
            <span>Brush</span>
            <input type="range" min="1" max="32" value="8" data-size />
            <output data-size-out>8</output>
          </label>
          <div class="paint-actions">
            <button class="btn small ghost" data-undo>Undo</button>
            <button class="btn small ghost" data-redo>Redo</button>
            <button class="btn small ghost" data-clear>Clear</button>
          </div>
          <div class="starter-shelf">
            <h3>Quick start</h3>
            <div class="starter-row" data-starters></div>
          </div>
        </div>
        <div class="paint-canvas-wrap">
          <canvas class="paint-canvas" width="${width}" height="${height}"></canvas>
        </div>
      </div>
      <footer class="paint-foot">
        <span class="paint-hint" data-hint>Pick a tool and draw. Undo is free.</span>
        <div class="paint-foot-actions">
          <button class="btn ghost" data-cancel>Cancel</button>
          <button class="btn ghost" data-download>Download PNG</button>
          <button class="btn primary" data-save>Use this</button>
        </div>
      </footer>
    </div>`;
  document.body.appendChild(overlay);

  const canvas = overlay.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const hint = overlay.querySelector('[data-hint]');
  let tool = 'brush';
  let color = COLORS[0];
  let size = 8;
  let drawing = false;
  let start = null;
  let snapshot = null;
  const undoStack = [];
  const redoStack = [];

  // transparent canvas: for sprites, a checkerboard shows through from CSS
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  function restore(imageData) {
    ctx.putImageData(imageData, 0, 0);
  }

  if (src) {
    const img = new Image();
    img.onload = () => ctx.drawImage(img, 0, 0, width, height);
    img.src = src;
  } else if (mode === 'backdrop') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
  }

  function pushUndo() {
    undoStack.push(ctx.getImageData(0, 0, width, height));
    if (undoStack.length > 30) undoStack.shift();
    redoStack.length = 0;
  }

  function pointerPos(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * width,
      y: ((event.clientY - rect.top) / rect.height) * height,
    };
  }

  function floodFill(x, y, hex) {
    const image = ctx.getImageData(0, 0, width, height);
    const data = image.data;
    const target = pixelAt(data, x, y);
    const replacement = hexToRgb(hex);
    if (target.r === replacement.r && target.g === replacement.g && target.b === replacement.b && target.a === replacement.a) return;
    const stack = [[Math.round(x), Math.round(y)]];
    const tolerance = 32;
    const seen = new Uint8Array(width * height);
    while (stack.length) {
      const [cx, cy] = stack.pop();
      if (cx < 0 || cy < 0 || cx >= width || cy >= height) continue;
      const index = cy * width + cx;
      if (seen[index]) continue;
      seen[index] = 1;
      const offset = index * 4;
      if (!closeEnough(data, offset, target, tolerance)) continue;
      data[offset] = replacement.r;
      data[offset + 1] = replacement.g;
      data[offset + 2] = replacement.b;
      data[offset + 3] = replacement.a;
      stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
    }
    ctx.putImageData(image, 0, 0);
  }

  function pixelAt(data, x, y) {
    const offset = (Math.round(y) * width + Math.round(x)) * 4;
    return { r: data[offset], g: data[offset + 1], b: data[offset + 2], a: data[offset + 3] };
  }

  function closeEnough(data, offset, target, tolerance) {
    return Math.abs(data[offset] - target.r) <= tolerance &&
      Math.abs(data[offset + 1] - target.g) <= tolerance &&
      Math.abs(data[offset + 2] - target.b) <= tolerance &&
      Math.abs(data[offset + 3] - target.a) <= tolerance;
  }

  function hexToRgb(hex) {
    const value = hex.replace('#', '');
    const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value;
    const num = parseInt(full, 16);
    return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255, a: 255 };
  }

  function beginStroke(event) {
    const point = pointerPos(event);
    if (tool === 'fill') {
      pushUndo();
      floodFill(point.x, point.y, color);
      return;
    }
    drawing = true;
    start = point;
    snapshot = ctx.getImageData(0, 0, width, height);
    pushUndo();
    if (tool === 'brush' || tool === 'eraser') {
      ctx.strokeStyle = tool === 'eraser' ? 'rgba(0,0,0,1)' : color;
      ctx.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over';
      ctx.lineWidth = size;
      ctx.beginPath();
      ctx.moveTo(point.x, point.y);
      ctx.lineTo(point.x + 0.01, point.y);
      ctx.stroke();
    }
  }

  function moveStroke(event) {
    if (!drawing) return;
    const point = pointerPos(event);
    if (tool === 'brush' || tool === 'eraser') {
      ctx.lineWidth = size;
      ctx.strokeStyle = tool === 'eraser' ? 'rgba(0,0,0,1)' : color;
      ctx.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over';
      ctx.lineTo(point.x, point.y);
      ctx.stroke();
      return;
    }
    restore(snapshot);
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = size;
    if (tool === 'line') {
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(point.x, point.y);
      ctx.stroke();
    } else if (tool === 'rect') {
      ctx.strokeRect(start.x, start.y, point.x - start.x, point.y - start.y);
    } else if (tool === 'ellipse') {
      ctx.beginPath();
      ctx.ellipse((start.x + point.x) / 2, (start.y + point.y) / 2,
        Math.abs(point.x - start.x) / 2, Math.abs(point.y - start.y) / 2, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function endStroke() {
    drawing = false;
    ctx.globalCompositeOperation = 'source-over';
    snapshot = null;
  }

  canvas.addEventListener('pointerdown', (event) => {
    canvas.setPointerCapture(event.pointerId);
    beginStroke(event);
  });
  canvas.addEventListener('pointermove', moveStroke);
  canvas.addEventListener('pointerup', endStroke);
  canvas.addEventListener('pointercancel', endStroke);

  overlay.querySelectorAll('[data-tool]').forEach((button) => {
    button.addEventListener('click', () => {
      tool = button.dataset.tool;
      overlay.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('active', b === button));
      hint.textContent = {
        brush: 'Draw freehand lines.',
        eraser: 'Rub parts away.',
        line: 'Drag for a straight line.',
        rect: 'Drag for a square or rectangle.',
        ellipse: 'Drag for a circle or oval.',
        fill: 'Click a region to fill it.',
      }[tool] || '';
    });
  });

  overlay.querySelectorAll('[data-color]').forEach((button) => {
    button.addEventListener('click', () => {
      color = button.dataset.color;
      overlay.querySelectorAll('.swatch').forEach((s) => s.classList.toggle('active', s === button));
    });
  });

  overlay.querySelector('[data-custom-color]').addEventListener('input', (event) => {
    color = event.target.value;
    overlay.querySelectorAll('[data-color]').forEach((s) => s.classList.remove('active'));
  });

  const sizeInput = overlay.querySelector('[data-size]');
  const sizeOut = overlay.querySelector('[data-size-out]');
  sizeInput.addEventListener('input', () => {
    size = Number(sizeInput.value);
    sizeOut.textContent = String(size);
  });

  overlay.querySelector('[data-undo]').addEventListener('click', () => {
    const last = undoStack.pop();
    if (!last) return;
    redoStack.push(ctx.getImageData(0, 0, width, height));
    restore(last);
  });
  overlay.querySelector('[data-redo]').addEventListener('click', () => {
    const next = redoStack.pop();
    if (!next) return;
    undoStack.push(ctx.getImageData(0, 0, width, height));
    restore(next);
  });
  overlay.querySelector('[data-clear]').addEventListener('click', () => {
    pushUndo();
    ctx.clearRect(0, 0, width, height);
    if (mode === 'backdrop') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
    }
  });

  const starters = overlay.querySelector('[data-starters]');
  if (mode === 'backdrop') {
    for (const kind of BACKDROP_CHOICES) {
      const button = document.createElement('button');
      button.className = 'starter-chip';
      button.innerHTML = `<span class="starter-preview backdrop-${kind}"></span><em>${BACKDROP_LABELS[kind]}</em>`;
      button.addEventListener('click', () => {
        pushUndo();
        const art = backdropCostume(kind);
        const img = new Image();
        img.onload = () => {
          ctx.clearRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
        };
        img.src = art.src;
      });
      starters.appendChild(button);
    }
  } else {
    for (const kind of ART_KINDS) {
      const sample = artCostume(kind);
      const button = document.createElement('button');
      button.className = 'starter-chip';
      button.innerHTML = `<img src="${sample.src}" alt="${kind}" /><em>${kind}</em>`;
      button.addEventListener('click', () => {
        pushUndo();
        const img = new Image();
        img.onload = () => {
          ctx.clearRect(0, 0, width, height);
          const scale = Math.min(width / img.width, height / img.height) * 0.92;
          const w = img.width * scale;
          const h = img.height * scale;
          ctx.drawImage(img, (width - w) / 2, (height - h) / 2, w, h);
        };
        img.src = sample.src;
      });
      starters.appendChild(button);
    }
  }

  function close() {
    overlay.remove();
    openLayer = null;
    if (onClose) onClose();
  }
  openLayer = { close };

  overlay.querySelector('[data-close]').addEventListener('click', close);
  overlay.querySelector('[data-cancel]').addEventListener('click', close);
  overlay.addEventListener('pointerdown', (event) => {
    if (event.target === overlay) close();
  });

  overlay.querySelector('[data-download]').addEventListener('click', () => {
    const link = document.createElement('a');
    link.download = `${mode}-${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  });

  overlay.querySelector('[data-save]').addEventListener('click', () => {
    const data = canvas.toDataURL('image/png');
    close();
    if (onSave) onSave({ src: data, width, height });
  });

  // Escape closes, matching every other dialog in the studio.
  const onKey = (event) => {
    if (event.key === 'Escape') {
      close();
      window.removeEventListener('keydown', onKey);
    }
  };
  window.addEventListener('keydown', onKey);
  return { close };
}

export const ART_KIND_LIST = ART_KINDS;
