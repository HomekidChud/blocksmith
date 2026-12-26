// Exports a project as a genuine Scratch 3 file: .sb3 for a whole project and
// .sprite3 for a single sprite. A Scratch project is a zip holding project.json
// plus one PNG per costume; asset ids must be the MD5 of the PNG bytes, so this
// module carries its own MD5 and zip writer and creates no fake placeholders.

import { BLOCK_DEFS, walkBlocks } from './model.js';

// ---------------------------------------------------------------- utilities

const encoder = new TextEncoder();

export function bytesFromDataUrl(url) {
  const comma = url.indexOf(',');
  const meta = url.slice(0, comma);
  const data = url.slice(comma + 1);
  if (!meta.includes('base64')) {
    const text = decodeURIComponent(data);
    return encoder.encode(text);
  }
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function dataUrlFromBytes(bytes, mime = 'image/png') {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return `data:${mime};base64,${btoa(binary)}`;
}

export function pngSize(bytes) {
  if (bytes.length < 24) return { width: 0, height: 0 };
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

// ---------------------------------------------------------------------- MD5

const MD5_S = [7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21];

const MD5_K = new Uint32Array(64);
for (let i = 0; i < 64; i += 1) MD5_K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296);

export function md5(input) {
  const bytes = typeof input === 'string' ? encoder.encode(input) : input;
  const length = bytes.length;
  const withPadding = new Uint8Array((((length + 8) >> 6) + 1) * 64);
  withPadding.set(bytes);
  withPadding[length] = 0x80;
  const view = new DataView(withPadding.buffer);
  const bits = length * 8;
  view.setUint32(withPadding.length - 8, bits >>> 0, true);
  view.setUint32(withPadding.length - 4, Math.floor(bits / 4294967296), true);

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;
  const words = new Uint32Array(16);

  for (let offset = 0; offset < withPadding.length; offset += 64) {
    for (let i = 0; i < 16; i += 1) words[i] = view.getUint32(offset + i * 4, true);
    let a = a0;
    let b = b0;
    let c = c0;
    let d = d0;
    for (let i = 0; i < 64; i += 1) {
      let f;
      let g;
      if (i < 16) {
        f = (b & c) | (~b & d);
        g = i;
      } else if (i < 32) {
        f = (d & b) | (~d & c);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        f = b ^ c ^ d;
        g = (3 * i + 5) % 16;
      } else {
        f = c ^ (b | ~d);
        g = (7 * i) % 16;
      }
      f = (f + a + MD5_K[i] + words[g]) >>> 0;
      a = d;
      d = c;
      c = b;
      b = (b + ((f << MD5_S[i]) | (f >>> (32 - MD5_S[i])))) >>> 0;
    }
    a0 = (a0 + a) >>> 0;
    b0 = (b0 + b) >>> 0;
    c0 = (c0 + c) >>> 0;
    d0 = (d0 + d) >>> 0;
  }

  const out = new Uint8Array(16);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, a0, true);
  outView.setUint32(4, b0, true);
  outView.setUint32(8, c0, true);
  outView.setUint32(12, d0, true);
  return [...out].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// ---------------------------------------------------------------------- zip

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i += 1) {
  let c = i;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[i] = c >>> 0;
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Build a zip with stored (uncompressed) entries, which Scratch reads fine. */
export function makeZip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  const now = new Date();
  const time = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) & 0xffff;
  const date = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xffff;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const data = entry.data instanceof Uint8Array ? entry.data : new Uint8Array(entry.data);
    const crc = crc32(data);
    const local = new Uint8Array(30 + nameBytes.length + data.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, time, true);
    lv.setUint16(12, date, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    local.set(nameBytes, 30);
    local.set(data, 30 + nameBytes.length);
    locals.push(local);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, time, true);
    cv.setUint16(14, date, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centrals.push(central);

    offset += local.length;
  }

  const centralSize = centrals.reduce((sum, c) => sum + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const total = offset + centralSize + 22;
  const out = new Uint8Array(total);
  let cursor = 0;
  for (const part of [...locals, ...centrals, end]) {
    out.set(part, cursor);
    cursor += part.length;
  }
  return new Blob([out], { type: 'application/zip' });
}

// ------------------------------------------------------------ serialisation

async function costumeAsset(costume, fallbackColor = '#8b93ff') {
  let bytes;
  if (costume.src && costume.src.startsWith('data:image/png')) {
    bytes = bytesFromDataUrl(costume.src);
  } else if (costume.src && costume.src.startsWith('data:image/')) {
    bytes = await rasterise(costume.src);
  } else {
    bytes = await solidPng(costume.color || fallbackColor, costume.width || 60, costume.height || 60);
  }
  const { width, height } = pngSize(bytes);
  return {
    bytes,
    width: width || costume.width || 60,
    height: height || costume.height || 60,
  };
}

function rasterise(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      canvas.getContext('2d').drawImage(img, 0, 0);
      resolve(bytesFromDataUrl(canvas.toDataURL('image/png')));
    };
    img.onerror = () => resolve(new Uint8Array());
    img.src = src;
  });
}

function solidPng(color, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, width, height);
  return Promise.resolve(bytesFromDataUrl(canvas.toDataURL('image/png')));
}

async function serialiseCostumes(costumes, assets, fallbackColor) {
  const out = [];
  const usedNames = new Set();
  for (const costume of costumes.length ? costumes : [{}]) {
    let name = (costume.name || 'costume').replace(/[\\/:*?"<>|]/g, '-').slice(0, 60);
    while (usedNames.has(name.toLowerCase())) name = `${name}-2`;
    usedNames.add(name.toLowerCase());
    const asset = await costumeAsset(costume, fallbackColor);
    const id = md5(asset.bytes);
    assets.push({ name: `${id}.png`, data: asset.bytes });
    out.push({
      assetId: id,
      name,
      bitmapResolution: 1,
      md5ext: `${id}.png`,
      dataFormat: 'png',
      rotationCenterX: Math.round(asset.width / 2),
      rotationCenterY: Math.round(asset.height / 2),
    });
  }
  return out;
}

const KEY_ALIAS = { space: 'space' };

class BlockWriter {
  constructor(target, variableIds) {
    this.target = target;
    this.variableIds = variableIds || {};
    this.blocks = {};
    this.counter = 0;
  }

  id() {
    this.counter += 1;
    return `${this.target}_b${this.counter}`;
  }

  /** Serialise a script (array of blocks) into the flat Scratch block map. */
  writeScript(script, x, y) {
    return this.writeSequence(script, null, x, y, true);
  }

  writeSequence(blocks, parentId, x, y, topLevel) {
    let firstId = null;
    let previousId = null;
    blocks.forEach((block, index) => {
      const position = index === 0 && topLevel ? { x, y } : null;
      const id = this.writeBlock(block, previousId || parentId, position);
      if (previousId) this.blocks[previousId].next = id;
      else firstId = id;
      previousId = id;
    });
    return firstId;
  }

  writeBlock(block, parentId, position) {
    const def = BLOCK_DEFS[block.opcode];
    const id = this.id();
    const record = {
      opcode: block.opcode,
      next: null,
      parent: parentId || null,
      inputs: {},
      fields: {},
      shadow: false,
      topLevel: Boolean(position),
    };
    if (position) {
      record.x = position.x;
      record.y = position.y;
    }
    this.blocks[id] = record;
    if (!def) return id;

    if (block.opcode === 'procedures_definition') {
      const name = String(block.inputs && block.inputs.NAME || 'my block').trim() || 'my block';
      const warp = block.inputs && block.inputs.WARP ? 'true' : 'false';
      const protoId = this.id();
      this.blocks[protoId] = {
        opcode: 'procedures_prototype',
        next: null,
        parent: id,
        inputs: {},
        fields: {},
        shadow: true,
        topLevel: false,
        mutation: {
          tagName: 'mutation',
          children: [],
          proccode: name,
          argumentids: '[]',
          argumentnames: '[]',
          argumentdefaults: '[]',
          warp,
        },
      };
      record.inputs.custom_block = [1, protoId];
      return id;
    }

    if (block.opcode === 'procedures_call') {
      const name = String(block.inputs && block.inputs.NAME || 'my block').trim() || 'my block';
      record.mutation = {
        tagName: 'mutation',
        children: [],
        proccode: name,
        argumentids: '[]',
        warp: 'false',
      };
      return id;
    }

    for (const [name, spec] of Object.entries(def.inputs || {})) {
      const value = block.inputs ? block.inputs[name] : spec.default;
      if (spec.type === 'dropdown' && spec.source === 'variables') {
        const varId = this.variableIds[value] || md5(`var:${value}`).slice(0, 20);
        record.fields.VARIABLE = [String(value), varId];
        continue;
      }
      if ((block.opcode === 'event_broadcast' || block.opcode === 'event_broadcastandwait') && name === 'MESSAGE') {
        record.inputs.BROADCAST_INPUT = [1, this.menuShadow(block.opcode, name, value, id)];
        continue;
      }
      if (spec.type === 'dropdown' && spec.source === 'lists') {
        const listId = md5(`list:${value}`).slice(0, 20);
        record.fields.LIST = [String(value), listId];
        continue;
      }
      if (isFieldMenu(block.opcode, name)) {
        const field = fieldName(block.opcode, name);
        const raw = normaliseMenu(value, spec);
        const fieldValue = field === 'BROADCAST_OPTION'
          ? [String(raw), md5(`msg:${raw}`).slice(0, 20)]
          : [raw, null];
        record.fields[field] = fieldValue;
        continue;
      }
      if (spec.type === 'dropdown') {
        record.inputs[inputName(block.opcode, name)] = [1, this.menuShadow(block.opcode, name, value, id)];
        continue;
      }
      record.inputs[inputName(block.opcode, name)] = this.inputValue(value, spec, id);
    }

    if (block.opcode === 'control_stop') {
      const stopOption = String(block.inputs && block.inputs.OPTION || 'all');
      record.mutation = {
        tagName: 'mutation',
        children: [],
        hasnext: stopOption === 'other scripts in sprite' ? 'true' : 'false',
      };
    }

    for (const [subName, subBlocks] of Object.entries(block.substacks || {})) {
      const subId = this.writeSequence(subBlocks, id, 0, 0, false);
      record.inputs[subName] = subId ? [2, subId] : [2, null];
    }

    return id;
  }

  inputValue(value, spec, parentId) {
    if (value && typeof value === 'object' && value.opcode) {
      const childId = this.writeBlock(value, parentId, null);
      if (spec.type === 'boolean') return [2, childId];
      return [3, childId, reporterShadow(spec)];
    }
    if (value == null || value === '') {
      if (spec.type === 'boolean') return [2, null];
      return [1, primitiveFor(spec, '')];
    }
    if (spec.type === 'boolean') {
      return [2, primitiveFor(spec, value)];
    }
    return [1, primitiveFor(spec, value)];
  }

  menuShadow(opcode, name, value, parentId) {
    const id = this.id();
    const menu = MENU_SHADOWS[`${opcode}:${name}`] || MENU_SHADOWS[`*:${name}`];
    if (!menu) {
      return this.literalShadow(value, parentId);
    }
    const fieldValue = menu.field === 'BROADCAST_OPTION'
      ? [String(value), md5(`msg:${value}`).slice(0, 20)]
      : [value, null];
    this.blocks[id] = {
      opcode: menu.opcode,
      next: null,
      parent: parentId,
      inputs: {},
      fields: { [menu.field]: fieldValue },
      shadow: true,
      topLevel: false,
    };
    return id;
  }

  literalShadow(value, parentId) {
    const id = this.id();
    this.blocks[id] = {
      opcode: 'text',
      next: null,
      parent: parentId,
      inputs: {},
      fields: { TEXT: [String(value)] },
      shadow: true,
      topLevel: false,
    };
    return id;
  }
}

function reporterShadow(spec) {
  if (!spec) return [10, ''];
  if (spec.type === 'number') return [4, String(spec.default ?? 0)];
  if (spec.type === 'boolean') return null;
  return [10, String(spec.default ?? '')];
}

function primitiveFor(spec, value) {
  if (spec.type === 'color') return [9, String(value || spec.default || '#4c97ff')];
  const primitive = spec.primitive || (spec.type === 'number' ? 4 : 10);
  const text = spec.type === 'number' ? String(value === '' ? 0 : value) : String(value);
  return [primitive, text];
}

// Scratch stores a few dropdowns as plain fields rather than menu blocks.
function isFieldMenu(opcode, name) {
  if (opcode === 'event_whenkeypressed' && name === 'KEY') return true;
  if (opcode === 'event_whenbroadcastreceived' && name === 'MESSAGE') return true;
  if (opcode === 'looks_gotofrontback' && name === 'LAYER') return true;
  if (opcode === 'control_stop' && name === 'OPTION') return true;
  if (opcode === 'operator_mathop' && name === 'FUNCTION') return true;
  return false;
}

function fieldName(opcode, name) {
  if (opcode === 'event_whenkeypressed') return 'KEY_OPTION';
  if (opcode === 'event_whenbroadcastreceived') return 'BROADCAST_OPTION';
  if (opcode === 'looks_gotofrontback') return 'FRONT_BACK';
  if (opcode === 'control_stop') return 'STOP_OPTION';
  if (opcode === 'operator_mathop') return 'OPERATOR';
  return name;
}

// Model input names are friendly; Scratch's JSON uses its own names.
function inputName(opcode, name) {
  if (opcode === 'sensing_keypressed' && name === 'KEY') return 'KEY_OPTION';
  if (opcode === 'sensing_touchingobject' && name === 'TARGET') return 'TOUCHINGOBJECTMENU';
  if (opcode === 'sensing_distanceto' && name === 'TARGET') return 'DISTANCETOMENU';
  if (opcode === 'control_create_clone_of' && name === 'CLONE') return 'CLONE_OPTION';
  return name;
}

function normaliseMenu(value, spec) {
  if (spec.source === 'keys') return value || 'space';
  return value;
}

const MENU_SHADOWS = {
  'looks_switchcostumeto:COSTUME': { opcode: 'looks_costume', field: 'COSTUME' },
  'sensing_touchingobject:TARGET': { opcode: 'sensing_touchingobjectmenu', field: 'TOUCHINGOBJECTMENU' },
  'sensing_keypressed:KEY': { opcode: 'sensing_keyoptions', field: 'KEY_OPTION' },
  'looks_switchbackdropto:BACKDROP': { opcode: 'looks_backdrops', field: 'BACKDROP' },
  'control_create_clone_of:CLONE': { opcode: 'control_create_clone_of_menu', field: 'CLONE_OPTION' },
  'sensing_distanceto:TARGET': { opcode: 'sensing_distancetomenu', field: 'DISTANCETOMENU' },
  'event_broadcast:MESSAGE': { opcode: 'event_broadcast_menu', field: 'BROADCAST_OPTION', broadcast: true },
  'event_broadcastandwait:MESSAGE': { opcode: 'event_broadcast_menu', field: 'BROADCAST_OPTION', broadcast: true },
};

async function targetJson(project, sprite, layerOrder, assets, variableIds) {
  const isStage = !sprite;
  const source = isStage ? project.stage : sprite;
  const target = {
    isStage,
    name: isStage ? 'Stage' : source.name || 'Sprite',
    variables: {},
    lists: {},
    broadcasts: {},
    blocks: {},
    comments: {},
    currentCostume: source.currentCostume || 0,
    costumes: await serialiseCostumes(source.costumes || [], assets, isStage ? '#ffffff' : '#8b93ff'),
    sounds: [],
    volume: 100,
    layerOrder,
  };
  if (isStage) {
    for (const [name, value] of Object.entries(project.stage.variables || {})) {
      const id = variableIds[name];
      target.variables[id] = [name, value];
    }
    target.broadcasts = collectBroadcasts(project);
    const listNames = collectListNames(project);
    for (const name of listNames) {
      const id = md5(`list:${name}`).slice(0, 20);
      const values = (project.stage.lists && project.stage.lists[name]) || [];
      target.lists[id] = [name, values.slice()];
    }
    target.tempo = 60;
    target.videoTransparency = 50;
    target.videoState = 'on';
    target.textToSpeechLanguage = null;
  } else {
    Object.assign(target, {
      visible: source.visible !== false,
      x: source.x || 0,
      y: source.y || 0,
      size: source.size || 100,
      direction: source.direction || 90,
      draggable: false,
      rotationStyle: source.rotationStyle || 'all around',
    });
  }

  const writer = new BlockWriter(target.name.replace(/\s+/g, '_') || 'target', variableIds);
  writer.blocks = target.blocks;
  (source.scripts || []).forEach((script, index) => {
    writer.writeScript(script, 48 + (index % 3) * 340, 48 + Math.floor(index / 3) * 220);
  });
  return target;
}

/** Every broadcast message needs a shared id in the stage's broadcasts map. */
function collectBroadcasts(project) {
  const found = {};
  const visit = (block) => {
    if (!block || !block.opcode) return;
    if (block.opcode === 'event_broadcast' || block.opcode === 'event_broadcastandwait' ||
        block.opcode === 'event_whenbroadcastreceived') {
      const message = block.inputs && block.inputs.MESSAGE;
      if (typeof message === 'string' && message) {
        found[md5(`msg:${message}`).slice(0, 20)] = message;
      }
    }
  };
  for (const sprite of project.sprites || []) {
    for (const script of sprite.scripts || []) walkBlocks(script, visit);
  }
  for (const script of (project.stage && project.stage.scripts) || []) walkBlocks(script, visit);
  return found;
}

/** List names from the project plus any used by a block, so exports stay valid. */
function collectListNames(project) {
  const names = new Set(Object.keys((project.stage && project.stage.lists) || {}));
  const visit = (block) => {
    if (!block || !block.opcode || !block.opcode.startsWith('data_')) return;
    const list = block.inputs && block.inputs.LIST;
    if (typeof list === 'string' && list) names.add(list);
  };
  for (const sprite of project.sprites || []) {
    for (const script of sprite.scripts || []) walkBlocks(script, visit);
  }
  for (const script of (project.stage && project.stage.scripts) || []) walkBlocks(script, visit);
  return [...names];
}

function usesPen(project) {
  let found = false;
  const visit = (block) => {
    if (block && block.opcode && block.opcode.startsWith('pen_')) found = true;
  };
  for (const sprite of project.sprites || []) {
    for (const script of sprite.scripts || []) walkBlocks(script, visit);
  }
  return found;
}

function collectVariableIds(project) {
  const ids = {};
  for (const name of Object.keys(project.stage.variables || {})) ids[name] = md5(`var:${name}`).slice(0, 20);
  return ids;
}

function projectMeta() {
  return {
    semver: '3.0.0',
    vm: '0.2.0',
    agent: 'Blocksmith',
  };
}

function variableMonitors(project, variableIds) {
  const monitors = [];
  let row = 0;
  for (const [name, value] of Object.entries(project.stage.variables || {})) {
    if (name.startsWith('_')) continue;
    monitors.push({
      id: variableIds[name] || md5(`var:${name}`).slice(0, 20),
      mode: 'default',
      opcode: 'data_variable',
      params: { VARIABLE: name },
      spriteName: null,
      value: Number(value) || 0,
      width: 0,
      height: 0,
      x: 5,
      y: 5 + row * 28,
      visible: true,
      sliderMin: 0,
      sliderMax: 100,
      isDiscrete: true,
    });
    row += 1;
  }
  return monitors;
}

function baseProject(targets) {
  return {
    targets,
    monitors: [],
    extensions: [],
    meta: projectMeta(),
  };
}

/** Serialise everything and return { blob, fileName, json }. */
export async function buildSb3(project) {
  const assets = [];
  const variableIds = collectVariableIds(project);
  const targets = [];
  targets.push(await targetJson(project, null, 0, assets, variableIds));
  for (let i = 0; i < project.sprites.length; i += 1) {
    targets.push(await targetJson(project, project.sprites[i], i + 1, assets, variableIds));
  }
  const json = baseProject(targets);
  json.extensions = usesPen(project) ? ['pen'] : [];
  json.monitors = variableMonitors(project, variableIds);
  const entries = [{ name: 'project.json', data: encoder.encode(JSON.stringify(json)) }];
  for (const asset of assets) {
    if (!entries.some((e) => e.name === asset.name)) entries.push({ name: asset.name, data: asset.data });
  }
  const blob = makeZip(entries);
  return { blob, json, fileName: `${safeName(project.name)}.sb3` };
}

/** A single sprite as a .sprite3 file, scripts and costumes included. */
export async function buildSprite3(project, sprite) {
  const assets = [];
  const variableIds = collectVariableIds(project);
  const target = await targetJson(project, sprite, 1, assets, variableIds);
  // A sprite file has no stage, so its variables live on the sprite itself.
  for (const [name, value] of Object.entries(project.stage.variables || {})) {
    const id = variableIds[name];
    if (!target.variables[id]) target.variables[id] = [name, value];
  }
  const json = target;
  const entries = [{ name: 'sprite.json', data: encoder.encode(JSON.stringify(json)) }];
  for (const asset of assets) {
    if (!entries.some((e) => e.name === asset.name)) entries.push({ name: asset.name, data: asset.data });
  }
  return { blob: makeZip(entries), json, fileName: `${safeName(sprite.name)}.sprite3` };
}

export function safeName(name) {
  return (name || 'project').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 60) || 'project';
}

export function download(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Rough count of what the exported file will contain, shown before download. */
export function exportSummary(project) {
  let blocks = 0;
  for (const sprite of project.sprites) {
    for (const script of sprite.scripts || []) walkBlocks(script, () => { blocks += 1; });
  }
  const costumes = project.sprites.reduce((sum, s) => sum + s.costumes.length, project.stage.costumes.length);
  return { blocks, costumes, sprites: project.sprites.length };
}
