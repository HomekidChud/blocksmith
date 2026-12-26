// Runs a project: threads for every hat block, a 30 or 60fps stage renderer,
// collision tests and keyboard/mouse sensing. The block tree is interpreted
// directly, so no compilation step sits between the blocks and the stage.

import { BLOCK_DEFS } from './model.js';

export const STAGE_W = 480;
export const STAGE_H = 360;

const KEY_NAMES = {
  space: ' ',
  'up arrow': 'ArrowUp',
  'down arrow': 'ArrowDown',
  'left arrow': 'ArrowLeft',
  'right arrow': 'ArrowRight',
  any: 'any',
};

const imageCache = new Map();

/** Thrown to unwind a script that hit a "stop" block. */
class StopScript extends Error {}

function loadImage(src) {
  if (!src) return Promise.resolve(null);
  if (imageCache.has(src)) return imageCache.get(src);
  const promise = new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
  imageCache.set(src, promise);
  return promise;
}

export function cacheImage(src, img) {
  imageCache.set(src, Promise.resolve(img));
}

/** A light lexical scope: variables live on the stage, like Scratch globals. */
class Scope {
  constructor(project) {
    this.vars = project.stage.variables;
    if (!project.stage.lists) project.stage.lists = {};
    this.lists = project.stage.lists;
  }

  list(name) {
    if (!Object.prototype.hasOwnProperty.call(this.lists, name)) this.lists[name] = [];
    return this.lists[name];
  }

  get(name) {
    return Object.prototype.hasOwnProperty.call(this.vars, name) ? this.vars[name] : 0;
  }

  set(name, value) {
    this.vars[name] = value;
  }
}

function toNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function keyDown(runtime, name) {
  const mapped = KEY_NAMES[name] || name;
  if (mapped === 'any') return runtime.keys.size > 0;
  return runtime.keys.has(mapped);
}

export class Runtime {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.penCanvas = document.createElement('canvas');
    this.penCanvas.width = STAGE_W;
    this.penCanvas.height = STAGE_H;
    this.penCtx = this.penCanvas.getContext('2d');
    this.penStates = new Map();
    this.project = null;
    this.threads = [];
    this.running = false;
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, inside: false };
    this.mouseDown = false;
    this.images = new Map();
    this.bubbles = new Map();
    this.clones = [];
    this.penStates.clear();
    this.penCtx.clearRect(0, 0, STAGE_W, STAGE_H);
    this.timerStart = performance.now();
    this.scope = null;
    this.raf = 0;
    this.last = 0;
    this.accumulator = 0;
    this.fps = 30;
    this.stepSeconds = 1 / 30;
    this.cloneLimit = 300;
    this.onStateChange = null;
    this.bindInput();
  }

  bindInput() {
    window.addEventListener('keydown', (event) => {
      if (this.typing(event.target)) return;
      if (this.running && [' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
        event.preventDefault();
      }
      const name = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      const fresh = !this.keys.has(name);
      this.keys.add(name);
      if (fresh && this.running) this.spawnKey(name);
    });
    window.addEventListener('keyup', (event) => {
      if (this.running && [' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
        event.preventDefault();
      }
      this.keys.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key);
    });
    const track = (clientX, clientY) => {
      const rect = this.canvas.getBoundingClientRect();
      const sx = ((clientX - rect.left) / rect.width) * STAGE_W;
      const sy = ((clientY - rect.top) / rect.height) * STAGE_H;
      this.mouse.x = sx - STAGE_W / 2;
      this.mouse.y = STAGE_H / 2 - sy;
      this.mouse.inside = sx >= 0 && sy >= 0 && sx <= STAGE_W && sy <= STAGE_H;
    };
    this.canvas.addEventListener('pointermove', (e) => track(e.clientX, e.clientY));
    this.canvas.addEventListener('pointerleave', () => { this.mouse.inside = false; });
    this.canvas.addEventListener('pointerdown', (e) => {
      track(e.clientX, e.clientY);
      this.mouseDown = true;
      if (this.project) this.clickAt(this.mouse.x, this.mouse.y);
    });
    const release = () => { this.mouseDown = false; };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
  }

  typing(target) {
    return target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
  }

  /** Load every costume image before a run so nothing pops in late. */
  async prepare(project) {
    const sources = new Set();
    for (const costume of project.stage.costumes) if (costume.src) sources.add(costume.src);
    for (const sprite of project.sprites) {
      for (const costume of sprite.costumes) if (costume.src) sources.add(costume.src);
    }
    this.images = new Map();
    await Promise.all([...sources].map(async (src) => {
      this.images.set(src, await loadImage(src));
    }));
  }

  start(project) {
    this.stop();
    this.project = project;
    this.fps = project.runtime && project.runtime.fps === 60 ? 60 : 30;
    this.stepSeconds = 1 / this.fps;
    const requestedLimit = project.runtime ? Number(project.runtime.cloneLimit) : 300;
    this.cloneLimit = requestedLimit === 0
      ? Infinity
      : (Number.isFinite(requestedLimit) && requestedLimit > 0 ? Math.floor(requestedLimit) : 300);
    this.running = true;
    this.bubbles.clear();
    this.clones = [];
    this.penStates.clear();
    this.penCtx.clearRect(0, 0, STAGE_W, STAGE_H);
    this.timerStart = performance.now();
    for (const name of Object.keys(project.stage.variables)) {
      if (project.stage.variables[name] === '' || project.stage.variables[name] == null) {
        project.stage.variables[name] = 0;
      }
    }
    this.spawn('flag');
    this.last = performance.now();
    this.loop(this.last);
    this.emit();
  }

  stop() {
    this.running = false;
    this.threads = [];
    this.bubbles.clear();
    this.clones = [];
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.draw();
    this.emit();
  }

  emit() {
    if (this.onStateChange) this.onStateChange(this.running);
  }

  spawn(trigger, filterSprite) {
    if (!this.project) return;
    for (const sprite of this.project.sprites) {
      if (filterSprite && sprite !== filterSprite) continue;
      for (const script of sprite.scripts || []) {
        const first = script[0];
        if (!first) continue;
        const matches =
          (trigger === 'flag' && first.opcode === 'event_whenflagclicked') ||
          (trigger === 'sprite' && first.opcode === 'event_whenthisspriteclicked') ||
          (trigger === 'key' && first.opcode === 'event_whenkeypressed' &&
            this.keyMatches(first.inputs.KEY, trigger.value));
        if (matches) {
          this.threads.push(new Thread(this, sprite, script));
        }
      }
    }
  }

  spawnKey(key) {
    for (const sprite of this.project.sprites) {
      for (const script of sprite.scripts || []) {
        const first = script[0];
        if (first && first.opcode === 'event_whenkeypressed' && this.keyMatches(first.inputs.KEY, key)) {
          this.threads.push(new Thread(this, sprite, script));
        }
      }
    }
  }

  /** Start every "when I receive" script, on sprites and on clones. */
  broadcast(message) {
    const started = [];
    if (!this.project) return started;
    const targets = [...this.project.sprites, ...this.clones];
    for (const target of targets) {
      for (const script of target.scripts || []) {
        const first = script[0];
        if (first && first.opcode === 'event_whenbroadcastreceived' &&
            String(first.inputs.MESSAGE ?? '') === String(message)) {
          const thread = new Thread(this, target, script);
          this.threads.push(thread);
          started.push(thread);
        }
      }
    }
    return started;
  }

  /** A clone begins its "when I start as a clone" scripts. */
  spawnClone(clone) {
    for (const script of clone.scripts || []) {
      const first = script[0];
      if (first && first.opcode === 'control_start_as_clone') {
        this.threads.push(new Thread(this, clone, script));
      }
    }
  }

  /** Make a runtime copy of a sprite, sharing costumes and scripts. */
  createClone(source) {
    if (!source || this.clones.length >= this.cloneLimit) return null;
    const clone = {
      isClone: true,
      name: source.name,
      sourceName: source.sourceName || source.name,
      x: source.x,
      y: source.y,
      direction: source.direction,
      size: source.size,
      visible: source.visible,
      rotationStyle: source.rotationStyle,
      currentCostume: source.currentCostume,
      costumes: source.costumes,
      scripts: source.scripts,
      variables: { ...(source.variables || {}) },
    };
    this.clones.push(clone);
    this.spawnClone(clone);
    return clone;
  }

  removeClone(clone) {
    this.clones = this.clones.filter((c) => c !== clone);
    this.penStates.delete(clone);
    for (const thread of this.threads) {
      if (thread.sprite === clone) thread.done = true;
    }
  }

  /** Touch controls feed the same key state as a physical keyboard. */
  setVirtualKey(name, down) {
    const had = this.keys.has(name);
    if (down) {
      this.keys.add(name);
      if (!had && this.running) this.spawnKey(name);
    } else {
      this.keys.delete(name);
    }
  }

  keyMatches(wanted, key) {
    if (!wanted || wanted === 'any') return true;
    const mapped = KEY_NAMES[wanted] || wanted;
    return mapped === key || (key.length === 1 && mapped === key.toLowerCase());
  }

  clickAt(x, y) {
    const scope = new Scope(this.project);
    for (let i = this.project.sprites.length - 1; i >= 0; i -= 1) {
      const sprite = this.project.sprites[i];
      if (!sprite.visible) continue;
      if (this.hitPoint(sprite, x, y, scope)) {
        this.spawn('sprite', sprite);
        return;
      }
    }
  }

  loop = (now) => {
    if (!this.running) return;
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.accumulator += dt;
    const step = this.stepSeconds;
    let guard = 0;
    while (this.accumulator >= step && guard < 4) {
      this.step();
      this.accumulator -= step;
      guard += 1;
    }
    this.draw();
    this.raf = requestAnimationFrame(this.loop);
  };

  step() {
    const scope = new Scope(this.project);
    for (const thread of this.threads.slice()) {
      if (thread.done) continue;
      thread.tick(scope, performance.now());
    }
    this.threads = this.threads.filter((t) => !t.done);
    this.updatePen();
    for (const [sprite, bubble] of this.bubbles) {
      if (bubble.until && performance.now() > bubble.until) this.bubbles.delete(sprite);
    }
  }

  // ------------------------------------------------------------ geometry
  costumeOf(sprite) {
    return sprite.costumes[sprite.currentCostume] || sprite.costumes[0] || null;
  }

  boxOf(sprite) {
    const costume = this.costumeOf(sprite);
    if (!costume) return null;
    const img = costume.src ? this.images.get(costume.src) : null;
    const w = (img ? img.width : costume.width || 80) * (sprite.size / 100);
    const h = (img ? img.height : costume.height || 80) * (sprite.size / 100);
    const spriteShape = sprite.rotationStyle || 'all around';
    const square = spriteShape === 'don\'t rotate';
    const halfW = (square ? Math.max(w, h) : w) / 2;
    const halfH = (square ? Math.max(w, h) : h) / 2;
    return { x: sprite.x, y: sprite.y, halfW, halfH, w, h };
  }

  hitPoint(sprite, x, y, scope) {
    const box = this.boxOf(sprite);
    if (!box) return false;
    return Math.abs(x - sprite.x) <= box.halfW && Math.abs(y - sprite.y) <= box.halfH;
  }

  touching(sprite, target, scope) {
    const a = this.boxOf(sprite);
    if (!a) return false;
    if (target === 'mouse-pointer') {
      return this.mouse.inside && Math.abs(this.mouse.x - sprite.x) <= a.halfW &&
        Math.abs(this.mouse.y - sprite.y) <= a.halfH;
    }
    if (target === 'edge') {
      return Math.abs(sprite.x) + a.halfW > STAGE_W / 2 || Math.abs(sprite.y) + a.halfH > STAGE_H / 2;
    }
    const others = [...this.project.sprites, ...this.clones]
      .filter((s) => s !== sprite && s.visible && s.name === target);
    for (const other of others) {
      const b = this.boxOf(other);
      if (!b) continue;
      if (Math.abs(a.x - b.x) <= a.halfW + b.halfW && Math.abs(a.y - b.y) <= a.halfH + b.halfH) {
        return true;
      }
    }
    return false;
  }

  // ------------------------------------------------------------------ pen
  penFor(sprite) {
    let state = this.penStates.get(sprite);
    if (!state) {
      state = { down: false, color: '#4c97ff', size: 4, lastX: sprite.x, lastY: sprite.y };
      this.penStates.set(sprite, state);
    }
    return state;
  }

  penStroke(sprite, fromX, fromY, toX, toY) {
    const state = this.penStates.get(sprite);
    if (!state || !state.down) return;
    if (state.lastX == null || state.lastY == null) {
      state.lastX = toX;
      state.lastY = toY;
      return;
    }
    const x1 = STAGE_W / 2 + fromX;
    const y1 = STAGE_H / 2 - fromY;
    const x2 = STAGE_W / 2 + toX;
    const y2 = STAGE_H / 2 - toY;
    if (Math.abs(x2 - x1) < 0.01 && Math.abs(y2 - y1) < 0.01) return;
    this.penCtx.strokeStyle = state.color;
    this.penCtx.lineWidth = state.size;
    this.penCtx.lineCap = 'round';
    this.penCtx.lineJoin = 'round';
    this.penCtx.beginPath();
    this.penCtx.moveTo(x1, y1);
    this.penCtx.lineTo(x2, y2);
    this.penCtx.stroke();
    state.lastX = toX;
    state.lastY = toY;
  }

  updatePen() {
    if (!this.project) return;
    const targets = [...this.project.sprites, ...this.clones];
    for (const sprite of targets) {
      const state = this.penStates.get(sprite);
      if (!state || !state.down) continue;
      const x = STAGE_W / 2 + sprite.x;
      const y = STAGE_H / 2 - sprite.y;
      if (state.lastX == null || state.lastY == null) {
        state.lastX = sprite.x;
        state.lastY = sprite.y;
        continue;
      }
      const lastX = STAGE_W / 2 + state.lastX;
      const lastY = STAGE_H / 2 - state.lastY;
      if (Math.abs(x - lastX) > 0.01 || Math.abs(y - lastY) > 0.01) {
        this.penCtx.strokeStyle = state.color;
        this.penCtx.lineWidth = state.size;
        this.penCtx.lineCap = 'round';
        this.penCtx.lineJoin = 'round';
        this.penCtx.beginPath();
        this.penCtx.moveTo(lastX, lastY);
        this.penCtx.lineTo(x, y);
        this.penCtx.stroke();
      }
      state.lastX = sprite.x;
      state.lastY = sprite.y;
    }
  }

  stamp(sprite) {
    const wasVisible = sprite.visible;
    sprite.visible = true;
    this.drawSprite(this.penCtx, sprite);
    sprite.visible = wasVisible;
  }

  // --------------------------------------------------------------- drawing
  draw() {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, STAGE_W, STAGE_H);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    if (this.project) {
      this.drawBackdrop(ctx);
      ctx.drawImage(this.penCanvas, 0, 0);
      for (const sprite of this.project.sprites) this.drawSprite(ctx, sprite);
      for (const clone of this.clones) this.drawSprite(ctx, clone);
      this.drawBubbles(ctx);
      this.drawMonitors(ctx);
    }
  }

  drawBackdrop(ctx) {
    const stage = this.project.stage;
    const costume = stage.costumes[stage.currentCostume] || stage.costumes[0];
    if (!costume) return;
    if (costume.src) {
      const img = this.images.get(costume.src);
      if (img) ctx.drawImage(img, 0, 0, STAGE_W, STAGE_H);
    } else if (costume.color) {
      ctx.fillStyle = costume.color;
      ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    }
  }

  drawSprite(ctx, sprite) {
    if (!sprite.visible) return;
    const costume = this.costumeOf(sprite);
    if (!costume) return;
    const img = costume.src ? this.images.get(costume.src) : null;
    const w = img ? img.width : costume.width || 60;
    const h = img ? img.height : costume.height || 60;
    const scale = sprite.size / 100;
    ctx.save();
    ctx.translate(STAGE_W / 2 + sprite.x, STAGE_H / 2 - sprite.y);
    const rotationStyle = sprite.rotationStyle || 'all around';
    if (rotationStyle === 'all around') ctx.rotate(((sprite.direction - 90) * Math.PI) / 180);
    let sx = scale;
    let sy = scale;
    if (rotationStyle === 'left-right' && (sprite.direction > 180 || sprite.direction < 0)) sx = -scale;
    ctx.scale(sx, sy);
    if (img) {
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
    } else {
      ctx.fillStyle = costume.color || '#8b93ff';
      ctx.beginPath();
      ctx.arc(0, 0, Math.min(w, h) / 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawBubbles(ctx) {
    for (const [sprite, bubble] of this.bubbles) {
      const text = String(bubble.text);
      ctx.save();
      ctx.font = '600 13px Nunito, system-ui, sans-serif';
      const maxWidth = 150;
      const words = text.split(/\s+/);
      const lines = [];
      let line = '';
      for (const word of words) {
        const test = line ? `${line} ${word}` : word;
        if (ctx.measureText(test).width > maxWidth) {
          lines.push(line);
          line = word;
        } else {
          line = test;
        }
      }
      if (line) lines.push(line);
      const lineHeight = 16;
      const width = Math.min(maxWidth, Math.max(...lines.map((l) => ctx.measureText(l).width))) + 22;
      const height = lines.length * lineHeight + 16;
      const box = this.boxOf(sprite);
      const bx = STAGE_W / 2 + sprite.x + (box ? box.halfW * 0.6 : 20);
      const by = STAGE_H / 2 - sprite.y - (box ? box.halfH : 20) - height;
      ctx.fillStyle = 'rgba(255,255,255,0.97)';
      ctx.strokeStyle = '#c9cde0';
      ctx.lineWidth = 1.5;
      const r = 10;
      ctx.beginPath();
      ctx.roundRect(bx, by, width, height, r);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(bx + 18, by + height - 1);
      ctx.lineTo(bx + 12, by + height + 9);
      ctx.lineTo(bx + 30, by + height - 1);
      ctx.fillStyle = 'rgba(255,255,255,0.97)';
      ctx.fill();
      ctx.fillStyle = '#2b2f45';
      lines.forEach((text2, index) => {
        ctx.fillText(text2, bx + 11, by + 19 + index * lineHeight);
      });
      ctx.restore();
    }
  }

  drawMonitors(ctx) {
    const vars = Object.entries(this.project.stage.variables || {}).filter(([name]) => !name.startsWith('_'));
    if (!vars.length) return;
    ctx.save();
    ctx.font = '600 12px Nunito, system-ui, sans-serif';
    let y = 8;
    for (const [name, value] of vars) {
      const label = `${name} ${formatValue(value)}`;
      const width = ctx.measureText(label).width + 18;
      ctx.fillStyle = 'rgba(23,26,46,0.82)';
      ctx.beginPath();
      ctx.roundRect(8, y, width, 22, 11);
      ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.fillText(label, 17, y + 15);
      y += 27;
    }
    ctx.restore();
  }

  // -------------------------------------------------------------- controls
  greenFlag() {
    if (!this.project) return;
    this.start(this.project);
  }

  stopAll() {
    this.stop();
  }
}

function formatValue(value) {
  if (typeof value === 'number') return Number.isInteger(value) ? String(value) : value.toFixed(2);
  return String(value);
}

/** One script running: a generator paused between frames or on a timer. */
class Thread {
  constructor(runtime, sprite, script) {
    this.runtime = runtime;
    this.sprite = sprite;
    this.script = script;
    this.done = false;
    this.waitUntil = 0;
    this.gen = this.run();
    this.started = false;
    this.callDepth = 0;
    this.warpDepth = 0;
  }

  tick(scope, now) {
    this.scope = scope;
    if (now < this.waitUntil) return;
    this.started = true;
    let result;
    try {
      result = this.gen.next();
    } catch (error) {
      if (!(error instanceof StopScript)) console.error(error);
      this.done = true;
      return;
    }
    if (result.done) {
      this.done = true;
      return;
    }
    const value = result.value;
    if (value && typeof value === 'object' && value.wait) {
      this.waitUntil = now + value.wait * 1000;
    }
  }

  *run() {
    yield* this.execSequence(this.script);
  }

  *execSequence(blocks) {
    for (const block of blocks || []) {
      yield* this.execBlock(block);
    }
  }

  /** Run a parameterless custom block defined in this sprite. */
  *runProcedure(name) {
    if (this.callDepth > 64) return;
    const wanted = String(name).trim();
    const script = (this.sprite.scripts || []).find((entry) => {
      const first = entry[0];
      return first && first.opcode === 'procedures_definition' &&
        String(first.inputs && first.inputs.NAME || '').trim() === wanted;
    });
    if (!script) return;
    const warp = Boolean(script[0].inputs && script[0].inputs.WARP);
    this.callDepth += 1;
    if (warp) this.warpDepth += 1;
    try {
      yield* this.execSequence(script.slice(1));
    } finally {
      if (warp) this.warpDepth -= 1;
      this.callDepth -= 1;
    }
  }

  value(input, scope) {
    if (input == null) return 0;
    if (typeof input === 'object' && input.opcode) return this.evaluate(input, scope);
    return input;
  }

  number(input, scope) {
    return toNumber(this.value(input, scope));
  }

  truth(input, scope) {
    const raw = this.value(input, scope);
    if (typeof raw === 'string') {
      const lower = raw.trim().toLowerCase();
      return !(lower === '' || lower === '0' || lower === 'false');
    }
    return Boolean(raw);
  }

  *execBlock(block) {
    const runtime = this.runtime;
    const sprite = this.sprite;
    const scope = this.scope;
    switch (block.opcode) {
      case 'event_whenflagclicked':
      case 'event_whenkeypressed':
      case 'event_whenthisspriteclicked':
        return;
      case 'motion_movesteps': {
        const steps = this.number(block.inputs.STEPS, scope);
        const radians = ((sprite.direction - 90) * Math.PI) / 180;
        const fromX = sprite.x;
        const fromY = sprite.y;
        sprite.x += Math.cos(radians) * steps;
        sprite.y += Math.sin(radians) * steps;
        runtime.penStroke(sprite, fromX, fromY, sprite.x, sprite.y);
        return;
      }
      case 'motion_turnright':
        sprite.direction = wrapDirection(sprite.direction + this.number(block.inputs.DEGREES, scope));
        return;
      case 'motion_turnleft':
        sprite.direction = wrapDirection(sprite.direction - this.number(block.inputs.DEGREES, scope));
        return;
      case 'motion_gotoxy': {
        const fromX = sprite.x;
        const fromY = sprite.y;
        sprite.x = this.number(block.inputs.X, scope);
        sprite.y = this.number(block.inputs.Y, scope);
        runtime.penStroke(sprite, fromX, fromY, sprite.x, sprite.y);
        return;
      }
      case 'motion_setx': {
        const fromX = sprite.x;
        const fromY = sprite.y;
        sprite.x = this.number(block.inputs.X, scope);
        runtime.penStroke(sprite, fromX, fromY, sprite.x, sprite.y);
        return;
      }
      case 'motion_sety': {
        const fromX = sprite.x;
        const fromY = sprite.y;
        sprite.y = this.number(block.inputs.Y, scope);
        runtime.penStroke(sprite, fromX, fromY, sprite.x, sprite.y);
        return;
      }
      case 'motion_changexby': {
        const fromX = sprite.x;
        const fromY = sprite.y;
        sprite.x += this.number(block.inputs.DX, scope);
        runtime.penStroke(sprite, fromX, fromY, sprite.x, sprite.y);
        return;
      }
      case 'motion_changeyby': {
        const fromX = sprite.x;
        const fromY = sprite.y;
        sprite.y += this.number(block.inputs.DY, scope);
        runtime.penStroke(sprite, fromX, fromY, sprite.x, sprite.y);
        return;
      }
      case 'motion_pointindirection':
        sprite.direction = wrapDirection(this.number(block.inputs.DIRECTION, scope));
        return;
      case 'motion_glidesecstoxy': {
        const secs = Math.max(0, this.number(block.inputs.SECS, scope));
        const toX = this.number(block.inputs.X, scope);
        const toY = this.number(block.inputs.Y, scope);
        const fromX = sprite.x;
        const fromY = sprite.y;
        const steps = Math.max(1, Math.round(secs * 30));
        for (let i = 1; i <= steps; i += 1) {
          const t = i / steps;
          sprite.x = fromX + (toX - fromX) * t;
          sprite.y = fromY + (toY - fromY) * t;
          if (i < steps) yield 'frame';
        }
        return;
      }
      case 'motion_ifonedgebounce': {
        const box = runtime.boxOf(sprite);
        if (!box) return;
        const limitX = STAGE_W / 2 - box.halfW;
        const limitY = STAGE_H / 2 - box.halfH;
        if (sprite.x > limitX || sprite.x < -limitX) {
          sprite.direction = wrapDirection(180 - sprite.direction);
          sprite.x = Math.max(-limitX, Math.min(limitX, sprite.x));
        }
        if (sprite.y > limitY || sprite.y < -limitY) {
          sprite.direction = wrapDirection(-sprite.direction);
          sprite.y = Math.max(-limitY, Math.min(limitY, sprite.y));
        }
        return;
      }
      case 'looks_say':
        runtime.bubbles.set(sprite, { text: this.value(block.inputs.MESSAGE, scope) });
        return;
      case 'looks_sayforsecs': {
        const text = this.value(block.inputs.MESSAGE, scope);
        const secs = this.number(block.inputs.SECS, scope);
        runtime.bubbles.set(sprite, { text, until: performance.now() + secs * 1000 });
        yield { wait: secs };
        runtime.bubbles.delete(sprite);
        return;
      }
      case 'looks_switchcostumeto': {
        const wanted = this.value(block.inputs.COSTUME, scope);
        const index = sprite.costumes.findIndex((c) => c.name === wanted);
        if (index >= 0) sprite.currentCostume = index;
        return;
      }
      case 'looks_nextcostume':
        if (sprite.costumes.length) sprite.currentCostume = (sprite.currentCostume + 1) % sprite.costumes.length;
        return;
      case 'looks_show':
        sprite.visible = true;
        return;
      case 'looks_hide':
        sprite.visible = false;
        return;
      case 'looks_setsizeto':
        sprite.size = this.number(block.inputs.SIZE, scope);
        return;
      case 'looks_changesizeby':
        sprite.size += this.number(block.inputs.SIZE, scope);
        return;
      case 'looks_switchbackdropto': {
        const stage = runtime.project.stage;
        const wanted = String(this.value(block.inputs.BACKDROP, scope));
        const index = stage.costumes.findIndex((c) => c.name === wanted);
        if (index >= 0) stage.currentCostume = index;
        return;
      }
      case 'looks_nextbackdrop': {
        const stage = runtime.project.stage;
        if (stage.costumes.length) stage.currentCostume = (stage.currentCostume + 1) % stage.costumes.length;
        return;
      }
      case 'looks_gotofrontback': {
        const layer = String(this.value(block.inputs.LAYER, scope));
        const list = runtime.project.sprites;
        const index = list.indexOf(sprite);
        if (index >= 0) {
          list.splice(index, 1);
          if (layer === 'back') list.unshift(sprite);
          else list.push(sprite);
        }
        return;
      }
      case 'control_wait': {
        const secs = Math.max(0, this.number(block.inputs.DURATION, scope));
        yield { wait: Math.min(secs, 10) };
        return;
      }
      case 'control_repeat': {
        const times = Math.floor(this.number(block.inputs.TIMES, scope));
        for (let i = 0; i < times; i += 1) {
          yield* this.execSequence(block.substacks.SUBSTACK);
          if (!this.warpDepth) yield 'frame';
        }
        return;
      }
      case 'control_forever': {
        let guard = 0;
        while (runtime.running && guard < 100000) {
          yield* this.execSequence(block.substacks.SUBSTACK);
          if (!this.warpDepth) yield 'frame';
          guard += 1;
        }
        return;
      }
      case 'control_if': {
        if (this.truth(block.inputs.CONDITION, scope)) {
          yield* this.execSequence(block.substacks.SUBSTACK);
        }
        return;
      }
      case 'control_if_else': {
        const branch = this.truth(block.inputs.CONDITION, scope) ? 'SUBSTACK' : 'SUBSTACK2';
        yield* this.execSequence(block.substacks[branch]);
        return;
      }
      case 'control_repeat_until': {
        let guard = 0;
        while (runtime.running && !this.truth(block.inputs.CONDITION, scope) && guard < 100000) {
          yield* this.execSequence(block.substacks.SUBSTACK);
          if (!this.warpDepth) yield 'frame';
          guard += 1;
        }
        return;
      }
      case 'control_wait_until': {
        let guard = 0;
        while (runtime.running && !this.truth(block.inputs.CONDITION, scope) && guard < 100000) {
          yield 'frame';
          guard += 1;
        }
        return;
      }
      case 'control_stop': {
        const option = String(this.value(block.inputs.OPTION, scope));
        if (option === 'all') {
          runtime.stopAll();
          throw new StopScript();
        }
        if (option === 'other scripts in sprite') {
          for (const thread of runtime.threads) {
            if (thread !== this && thread.sprite === sprite) thread.done = true;
          }
          return;
        }
        throw new StopScript();
      }
      case 'control_create_clone_of': {
        const wanted = String(this.value(block.inputs.CLONE, scope));
        let source = sprite;
        if (wanted !== 'myself') source = runtime.project.sprites.find((s) => s.name === wanted);
        if (source) runtime.createClone(source);
        return;
      }
      case 'control_delete_this_clone': {
        if (sprite.isClone) {
          runtime.removeClone(sprite);
          throw new StopScript();
        }
        return;
      }
      case 'event_broadcast':
        runtime.broadcast(this.value(block.inputs.MESSAGE, scope));
        return;
      case 'event_broadcastandwait': {
        const started = runtime.broadcast(this.value(block.inputs.MESSAGE, scope));
        let guard = 0;
        while (runtime.running && started.some((t) => !t.done) && guard < 600) {
          yield 'frame';
          guard += 1;
        }
        return;
      }
      case 'sensing_resettimer':
        runtime.timerStart = performance.now();
        return;
      case 'pen_clear':
        runtime.penCtx.clearRect(0, 0, STAGE_W, STAGE_H);
        for (const state of runtime.penStates.values()) {
          state.lastX = null;
          state.lastY = null;
        }
        return;
      case 'pen_penDown': {
        const state = runtime.penFor(sprite);
        state.down = true;
        state.lastX = sprite.x;
        state.lastY = sprite.y;
        return;
      }
      case 'pen_penUp':
        runtime.penFor(sprite).down = false;
        return;
      case 'pen_setPenColorToColor':
        runtime.penFor(sprite).color = String(this.value(block.inputs.COLOR, scope) || '#4c97ff');
        return;
      case 'pen_setPenSizeTo':
        runtime.penFor(sprite).size = Math.max(1, this.number(block.inputs.SIZE, scope));
        return;
      case 'pen_stamp':
        runtime.stamp(sprite);
        return;
      case 'data_addtolist': {
        const list = scope.list(String(this.value(block.inputs.LIST, scope)));
        list.push(this.value(block.inputs.ITEM, scope));
        return;
      }
      case 'data_deletealloflist':
        scope.list(String(this.value(block.inputs.LIST, scope))).length = 0;
        return;
      case 'data_deleteoflist': {
        const list = scope.list(String(this.value(block.inputs.LIST, scope)));
        const raw = this.value(block.inputs.INDEX, scope);
        if (String(raw) === 'all') list.length = 0;
        else {
          const index = listIndex(raw, list.length);
          if (index >= 1) list.splice(index - 1, 1);
        }
        return;
      }
      case 'data_insertatlist': {
        const list = scope.list(String(this.value(block.inputs.LIST, scope)));
        const index = listIndex(this.value(block.inputs.INDEX, scope), list.length, true);
        list.splice(Math.max(0, index - 1), 0, this.value(block.inputs.ITEM, scope));
        return;
      }
      case 'data_replaceitemoflist': {
        const list = scope.list(String(this.value(block.inputs.LIST, scope)));
        const index = listIndex(this.value(block.inputs.INDEX, scope), list.length);
        if (index >= 1 && index <= list.length) list[index - 1] = this.value(block.inputs.ITEM, scope);
        return;
      }
      case 'procedures_call': {
        yield* this.runProcedure(String(this.value(block.inputs.NAME, scope)));
        return;
      }
      case 'data_setvariableto': {
        scope.set(this.value(block.inputs.VARIABLE, scope), this.value(block.inputs.VALUE, scope));
        return;
      }
      case 'data_changevariableby': {
        const name = this.value(block.inputs.VARIABLE, scope);
        scope.set(name, toNumber(scope.get(name)) + this.number(block.inputs.VALUE, scope));
        return;
      }
      default:
        return;
    }
  }

  evaluate(block, scope) {
    const runtime = this.runtime;
    const sprite = this.sprite;
    switch (block.opcode) {
      case 'operator_add':
        return this.number(block.inputs.NUM1, scope) + this.number(block.inputs.NUM2, scope);
      case 'operator_subtract':
        return this.number(block.inputs.NUM1, scope) - this.number(block.inputs.NUM2, scope);
      case 'operator_multiply':
        return this.number(block.inputs.NUM1, scope) * this.number(block.inputs.NUM2, scope);
      case 'operator_divide': {
        const divisor = this.number(block.inputs.NUM2, scope);
        return divisor === 0 ? 0 : this.number(block.inputs.NUM1, scope) / divisor;
      }
      case 'operator_random': {
        const from = Math.ceil(this.number(block.inputs.FROM, scope));
        const to = Math.floor(this.number(block.inputs.TO, scope));
        const low = Math.min(from, to);
        const high = Math.max(from, to);
        return Math.floor(Math.random() * (high - low + 1)) + low;
      }
      case 'operator_lt':
        return compare(this.value(block.inputs.OPERAND1, scope), this.value(block.inputs.OPERAND2, scope)) < 0;
      case 'operator_gt':
        return compare(this.value(block.inputs.OPERAND1, scope), this.value(block.inputs.OPERAND2, scope)) > 0;
      case 'operator_equals':
        return compare(this.value(block.inputs.OPERAND1, scope), this.value(block.inputs.OPERAND2, scope)) === 0;
      case 'operator_and':
        return this.truth(block.inputs.OPERAND1, scope) && this.truth(block.inputs.OPERAND2, scope);
      case 'operator_or':
        return this.truth(block.inputs.OPERAND1, scope) || this.truth(block.inputs.OPERAND2, scope);
      case 'operator_not':
        return !this.truth(block.inputs.OPERAND, scope);
      case 'sensing_keypressed':
        return keyDown(runtime, block.inputs.KEY);
      case 'sensing_touchingobject':
        return runtime.touching(sprite, block.inputs.TARGET, scope);
      case 'motion_xposition':
        return Math.round(sprite.x);
      case 'motion_yposition':
        return Math.round(sprite.y);
      case 'sensing_mousex':
        return Math.round(runtime.mouse.x);
      case 'sensing_mousey':
        return Math.round(runtime.mouse.y);
      case 'data_variable':
        return scope.get(this.value(block.inputs.VARIABLE, scope));
      case 'operator_mod': {
        const divisor = this.number(block.inputs.NUM2, scope);
        if (divisor === 0) return 0;
        const remainder = this.number(block.inputs.NUM1, scope) % divisor;
        return remainder !== 0 && (remainder < 0) !== (divisor < 0) ? remainder + divisor : remainder;
      }
      case 'operator_round':
        return Math.round(this.number(block.inputs.NUM, scope));
      case 'operator_mathop': {
        const fn = String(block.inputs.FUNCTION || 'abs');
        const n = this.number(block.inputs.NUM, scope);
        const radians = (n * Math.PI) / 180;
        switch (fn) {
          case 'floor': return Math.floor(n);
          case 'ceiling': return Math.ceil(n);
          case 'sqrt': return Math.sqrt(Math.max(0, n));
          case 'sin': return Number(Math.sin(radians).toFixed(10));
          case 'cos': return Number(Math.cos(radians).toFixed(10));
          case 'tan': return Number(Math.tan(radians).toFixed(10));
          case 'asin': return (Math.asin(n) * 180) / Math.PI;
          case 'acos': return (Math.acos(n) * 180) / Math.PI;
          case 'atan': return (Math.atan(n) * 180) / Math.PI;
          case 'ln': return Math.log(n);
          case 'log': return Math.log10(n);
          case 'e ^': return Math.exp(n);
          case '10 ^': return 10 ** n;
          default: return Math.abs(n);
        }
      }
      case 'operator_join':
        return `${this.value(block.inputs.STRING1, scope)}${this.value(block.inputs.STRING2, scope)}`;
      case 'operator_letter_of': {
        const index = Math.floor(this.number(block.inputs.LETTER, scope));
        const text = String(this.value(block.inputs.STRING, scope));
        return index >= 1 && index <= text.length ? text[index - 1] : '';
      }
      case 'operator_length':
        return String(this.value(block.inputs.STRING, scope)).length;
      case 'operator_contains':
        return String(this.value(block.inputs.STRING1, scope)).toLowerCase()
          .includes(String(this.value(block.inputs.STRING2, scope)).toLowerCase());
      case 'data_itemoflist': {
        const list = scope.list(String(this.value(block.inputs.LIST, scope)));
        const index = listIndex(this.value(block.inputs.INDEX, scope), list.length);
        return index >= 1 && index <= list.length ? list[index - 1] : '';
      }
      case 'data_itemnumoflist': {
        const list = scope.list(String(this.value(block.inputs.LIST, scope)));
        const item = this.value(block.inputs.ITEM, scope);
        for (let i = 0; i < list.length; i += 1) {
          if (compare(list[i], item) === 0) return i + 1;
        }
        return 0;
      }
      case 'data_lengthoflist':
        return scope.list(String(this.value(block.inputs.LIST, scope))).length;
      case 'data_listcontainsitem': {
        const list = scope.list(String(this.value(block.inputs.LIST, scope)));
        const item = this.value(block.inputs.ITEM, scope);
        return list.some((entry) => compare(entry, item) === 0);
      }
      case 'sensing_timer':
        return (performance.now() - runtime.timerStart) / 1000;
      case 'sensing_mousedown':
        return Boolean(runtime.mouseDown);
      case 'sensing_distanceto': {
        const target = String(block.inputs.TARGET || 'mouse-pointer');
        const box = runtime.boxOf(sprite);
        const halfW = box ? box.halfW : 0;
        const halfH = box ? box.halfH : 0;
        if (target === 'mouse-pointer') {
          const dx = runtime.mouse.x - sprite.x;
          const dy = runtime.mouse.y - sprite.y;
          return Math.round(Math.sqrt(dx * dx + dy * dy));
        }
        const others = [...runtime.project.sprites, ...runtime.clones]
          .filter((s) => s !== sprite && s.name === target);
        if (!others.length) return 10000;
        let best = Infinity;
        for (const other of others) {
          const dx = other.x - sprite.x;
          const dy = other.y - sprite.y;
          best = Math.min(best, Math.hypot(dx, dy) - (halfW + halfH) / 2);
        }
        return Math.round(Math.max(0, best));
      }
      default:
        return 0;
    }
  }
}

function listIndex(raw, length, allowAppend) {
  const text = String(raw).trim().toLowerCase();
  if (text === 'last') return length;
  if (text === 'random' || text === 'any') return Math.floor(Math.random() * length) + 1;
  const n = Math.trunc(Number(raw));
  if (!Number.isFinite(n)) return 0;
  if (allowAppend) return Math.max(1, Math.min(length + 1, n));
  return Math.max(1, Math.min(length, n));
}

function compare(a, b) {
  const na = Number(a);
  const nb = Number(b);
  const aNumeric = a !== '' && b !== '' && !Number.isNaN(na) && !Number.isNaN(nb);
  if (aNumeric) return na === nb ? 0 : na < nb ? -1 : 1;
  const sa = String(a).toLowerCase();
  const sb = String(b).toLowerCase();
  return sa === sb ? 0 : sa < sb ? -1 : 1;
}

function wrapDirection(value) {
  let dir = value % 360;
  if (dir > 180) dir -= 360;
  if (dir < -180) dir += 360;
  return dir;
}
