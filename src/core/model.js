// Block definitions and the project model.
// One source of truth for the editor, the runtime and the Scratch exporter.

export const CATEGORIES = [
  { id: 'motion', name: 'Motion', color: '#4c97ff' },
  { id: 'looks', name: 'Looks', color: '#9966ff' },
  { id: 'events', name: 'Events', color: '#ffbf00' },
  { id: 'control', name: 'Control', color: '#ffab19' },
  { id: 'sensing', name: 'Sensing', color: '#5cb1d6' },
  { id: 'operators', name: 'Operators', color: '#59c059' },
  { id: 'variables', name: 'Variables', color: '#ff8c1a' },
  { id: 'lists', name: 'Lists', color: '#ff661a' },
  { id: 'pen', name: 'Pen', color: '#0fbd8c' },
];

export const KEY_OPTIONS = [
  'space', 'up arrow', 'down arrow', 'right arrow', 'left arrow',
  'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm',
  'n', 'o', 'p', 'q', 'r', 's', 't', 'u', 'v', 'w', 'x', 'y', 'z',
  'any',
];

const MENU_KEYS = { source: 'keys', default: 'space' };

// shape: hat | stack | cap | c | reporter | boolean
// inputs: { KEY: { type, default, primitive, source } }
export const BLOCK_DEFS = {
  // ---------------------------------------------------------------- events
  event_whenflagclicked: {
    cat: 'events', shape: 'hat', text: 'when 🏳 clicked',
  },
  event_whenkeypressed: {
    cat: 'events', shape: 'hat', text: 'when {KEY} key pressed',
    inputs: { KEY: { type: 'dropdown', ...MENU_KEYS } },
  },
  event_whenthisspriteclicked: {
    cat: 'events', shape: 'hat', text: 'when this sprite clicked',
  },

  // ---------------------------------------------------------------- motion
  motion_movesteps: {
    cat: 'motion', shape: 'stack', text: 'move {STEPS} steps',
    inputs: { STEPS: { type: 'number', default: 10, primitive: 4 } },
  },
  motion_turnright: {
    cat: 'motion', shape: 'stack', text: 'turn ↻ {DEGREES} degrees',
    inputs: { DEGREES: { type: 'number', default: 15, primitive: 8 } },
  },
  motion_turnleft: {
    cat: 'motion', shape: 'stack', text: 'turn ↺ {DEGREES} degrees',
    inputs: { DEGREES: { type: 'number', default: 15, primitive: 8 } },
  },
  motion_gotoxy: {
    cat: 'motion', shape: 'stack', text: 'go to x: {X} y: {Y}',
    inputs: {
      X: { type: 'number', default: 0, primitive: 4 },
      Y: { type: 'number', default: 0, primitive: 4 },
    },
  },
  motion_setx: {
    cat: 'motion', shape: 'stack', text: 'set x to {X}',
    inputs: { X: { type: 'number', default: 0, primitive: 4 } },
  },
  motion_sety: {
    cat: 'motion', shape: 'stack', text: 'set y to {Y}',
    inputs: { Y: { type: 'number', default: 0, primitive: 4 } },
  },
  motion_changexby: {
    cat: 'motion', shape: 'stack', text: 'change x by {DX}',
    inputs: { DX: { type: 'number', default: 10, primitive: 4 } },
  },
  motion_changeyby: {
    cat: 'motion', shape: 'stack', text: 'change y by {DY}',
    inputs: { DY: { type: 'number', default: 10, primitive: 4 } },
  },
  motion_pointindirection: {
    cat: 'motion', shape: 'stack', text: 'point in direction {DIRECTION}',
    inputs: { DIRECTION: { type: 'number', default: 90, primitive: 8 } },
  },
  motion_ifonedgebounce: {
    cat: 'motion', shape: 'stack', text: 'if on edge, bounce',
  },
  motion_xposition: { cat: 'motion', shape: 'reporter', text: 'x position' },
  motion_yposition: { cat: 'motion', shape: 'reporter', text: 'y position' },

  // ---------------------------------------------------------------- looks
  looks_say: {
    cat: 'looks', shape: 'stack', text: 'say {MESSAGE}',
    inputs: { MESSAGE: { type: 'text', default: 'Hello!', primitive: 10 } },
  },
  looks_sayforsecs: {
    cat: 'looks', shape: 'stack', text: 'say {MESSAGE} for {SECS} seconds',
    inputs: {
      MESSAGE: { type: 'text', default: 'Hello!', primitive: 10 },
      SECS: { type: 'number', default: 2, primitive: 4 },
    },
  },
  looks_switchcostumeto: {
    cat: 'looks', shape: 'stack', text: 'switch costume to {COSTUME}',
    inputs: { COSTUME: { type: 'dropdown', source: 'costumes', default: 'costume1' } },
  },
  looks_nextcostume: {
    cat: 'looks', shape: 'stack', text: 'next costume',
  },
  looks_show: { cat: 'looks', shape: 'stack', text: 'show' },
  looks_hide: { cat: 'looks', shape: 'stack', text: 'hide' },
  looks_setsizeto: {
    cat: 'looks', shape: 'stack', text: 'set size to {SIZE} %',
    inputs: { SIZE: { type: 'number', default: 100, primitive: 4 } },
  },
  looks_changesizeby: {
    cat: 'looks', shape: 'stack', text: 'change size by {SIZE}',
    inputs: { SIZE: { type: 'number', default: 10, primitive: 4 } },
  },

  // ---------------------------------------------------------------- control
  control_wait: {
    cat: 'control', shape: 'stack', text: 'wait {DURATION} seconds',
    inputs: { DURATION: { type: 'number', default: 1, primitive: 5 } },
  },
  control_repeat: {
    cat: 'control', shape: 'c', text: 'repeat {TIMES}',
    inputs: { TIMES: { type: 'number', default: 10, primitive: 6 } },
    subs: ['SUBSTACK'],
  },
  control_forever: {
    cat: 'control', shape: 'cap', text: 'forever', subs: ['SUBSTACK'],
  },
  control_if: {
    cat: 'control', shape: 'c', text: 'if {CONDITION} then',
    inputs: { CONDITION: { type: 'boolean' } },
    subs: ['SUBSTACK'],
  },
  control_if_else: {
    cat: 'control', shape: 'c', text: 'if {CONDITION} then',
    inputs: { CONDITION: { type: 'boolean' } },
    subs: ['SUBSTACK', 'SUBSTACK2'],
    elseLabel: 'else',
  },

  // ---------------------------------------------------------------- sensing
  sensing_keypressed: {
    cat: 'sensing', shape: 'boolean', text: 'key {KEY} pressed?',
    inputs: { KEY: { type: 'dropdown', ...MENU_KEYS } },
  },
  sensing_touchingobject: {
    cat: 'sensing', shape: 'boolean', text: 'touching {TARGET} ?',
    inputs: { TARGET: { type: 'dropdown', source: 'touching', default: 'mouse-pointer' } },
  },
  sensing_mousex: { cat: 'sensing', shape: 'reporter', text: 'mouse x' },
  sensing_mousey: { cat: 'sensing', shape: 'reporter', text: 'mouse y' },

  // -------------------------------------------------------------- operators
  operator_add: {
    cat: 'operators', shape: 'reporter', text: '{NUM1} + {NUM2}', inline: true,
    inputs: {
      NUM1: { type: 'number', default: '', primitive: 4 },
      NUM2: { type: 'number', default: '', primitive: 4 },
    },
  },
  operator_subtract: {
    cat: 'operators', shape: 'reporter', text: '{NUM1} − {NUM2}', inline: true,
    inputs: {
      NUM1: { type: 'number', default: '', primitive: 4 },
      NUM2: { type: 'number', default: '', primitive: 4 },
    },
  },
  operator_multiply: {
    cat: 'operators', shape: 'reporter', text: '{NUM1} × {NUM2}', inline: true,
    inputs: {
      NUM1: { type: 'number', default: '', primitive: 4 },
      NUM2: { type: 'number', default: '', primitive: 4 },
    },
  },
  operator_divide: {
    cat: 'operators', shape: 'reporter', text: '{NUM1} ÷ {NUM2}', inline: true,
    inputs: {
      NUM1: { type: 'number', default: '', primitive: 4 },
      NUM2: { type: 'number', default: '', primitive: 4 },
    },
  },
  operator_random: {
    cat: 'operators', shape: 'reporter', text: 'pick random {FROM} to {TO}', inline: true,
    inputs: {
      FROM: { type: 'number', default: 1, primitive: 4 },
      TO: { type: 'number', default: 10, primitive: 4 },
    },
  },
  operator_lt: {
    cat: 'operators', shape: 'boolean', text: '{OPERAND1} < {OPERAND2}', inline: true,
    inputs: {
      OPERAND1: { type: 'text', default: '', primitive: 10 },
      OPERAND2: { type: 'text', default: '', primitive: 10 },
    },
  },
  operator_gt: {
    cat: 'operators', shape: 'boolean', text: '{OPERAND1} > {OPERAND2}', inline: true,
    inputs: {
      OPERAND1: { type: 'text', default: '', primitive: 10 },
      OPERAND2: { type: 'text', default: '', primitive: 10 },
    },
  },
  operator_equals: {
    cat: 'operators', shape: 'boolean', text: '{OPERAND1} = {OPERAND2}', inline: true,
    inputs: {
      OPERAND1: { type: 'text', default: '', primitive: 10 },
      OPERAND2: { type: 'text', default: '', primitive: 10 },
    },
  },
  operator_and: {
    cat: 'operators', shape: 'boolean', text: '{OPERAND1} and {OPERAND2}', inline: true,
    inputs: { OPERAND1: { type: 'boolean' }, OPERAND2: { type: 'boolean' } },
  },
  operator_or: {
    cat: 'operators', shape: 'boolean', text: '{OPERAND1} or {OPERAND2}', inline: true,
    inputs: { OPERAND1: { type: 'boolean' }, OPERAND2: { type: 'boolean' } },
  },
  operator_not: {
    cat: 'operators', shape: 'boolean', text: 'not {OPERAND}', inline: true,
    inputs: { OPERAND: { type: 'boolean' } },
  },

  // -------------------------------------------------------------- variables
  data_setvariableto: {
    cat: 'variables', shape: 'stack', text: 'set {VARIABLE} to {VALUE}',
    inputs: {
      VARIABLE: { type: 'dropdown', source: 'variables', default: 'score' },
      VALUE: { type: 'text', default: '0', primitive: 10 },
    },
  },
  data_changevariableby: {
    cat: 'variables', shape: 'stack', text: 'change {VARIABLE} by {VALUE}',
    inputs: {
      VARIABLE: { type: 'dropdown', source: 'variables', default: 'score' },
      VALUE: { type: 'number', default: 1, primitive: 4 },
    },
  },
  data_variable: {
    cat: 'variables', shape: 'reporter', text: '{VARIABLE}',
    inputs: { VARIABLE: { type: 'dropdown', source: 'variables', default: 'score' } },
  },
  // ------------------------------------------------------ more events
  event_whenbroadcastreceived: {
    cat: 'events', shape: 'hat', text: 'when I receive {MESSAGE}',
    inputs: { MESSAGE: { type: 'text', default: 'start', primitive: 10 } },
  },
  event_broadcast: {
    cat: 'events', shape: 'stack', text: 'broadcast {MESSAGE}',
    inputs: { MESSAGE: { type: 'text', default: 'start', primitive: 10 } },
  },
  event_broadcastandwait: {
    cat: 'events', shape: 'stack', text: 'broadcast {MESSAGE} and wait',
    inputs: { MESSAGE: { type: 'text', default: 'start', primitive: 10 } },
  },

  // ------------------------------------------------------ more motion
  motion_glidesecstoxy: {
    cat: 'motion', shape: 'stack', text: 'glide {SECS} secs to x: {X} y: {Y}',
    inputs: {
      SECS: { type: 'number', default: 1, primitive: 5 },
      X: { type: 'number', default: 0, primitive: 4 },
      Y: { type: 'number', default: 0, primitive: 4 },
    },
  },

  // ------------------------------------------------------ more looks
  looks_switchbackdropto: {
    cat: 'looks', shape: 'stack', text: 'switch backdrop to {BACKDROP}',
    inputs: { BACKDROP: { type: 'dropdown', source: 'backdrops', default: 'backdrop1' } },
  },
  looks_nextbackdrop: { cat: 'looks', shape: 'stack', text: 'next backdrop' },
  looks_gotofrontback: {
    cat: 'looks', shape: 'stack', text: 'go to {LAYER} layer',
    inputs: { LAYER: { type: 'dropdown', choices: ['front', 'back'], default: 'front' } },
  },

  // ------------------------------------------------------ more control
  control_repeat_until: {
    cat: 'control', shape: 'c', text: 'repeat until {CONDITION}',
    inputs: { CONDITION: { type: 'boolean' } },
    subs: ['SUBSTACK'],
  },
  control_wait_until: {
    cat: 'control', shape: 'stack', text: 'wait until {CONDITION}',
    inputs: { CONDITION: { type: 'boolean' } },
  },
  control_stop: {
    cat: 'control', shape: 'cap', text: 'stop {OPTION}',
    inputs: { OPTION: { type: 'dropdown', choices: ['all', 'this script', 'other scripts in sprite'], default: 'all' } },
  },
  control_create_clone_of: {
    cat: 'control', shape: 'stack', text: 'create clone of {CLONE}',
    inputs: { CLONE: { type: 'dropdown', source: 'sprites', default: 'myself' } },
  },
  control_start_as_clone: { cat: 'control', shape: 'hat', text: 'when I start as a clone' },
  control_delete_this_clone: { cat: 'control', shape: 'cap', text: 'delete this clone' },

  // ------------------------------------------------------ more sensing
  sensing_timer: { cat: 'sensing', shape: 'reporter', text: 'timer' },
  sensing_resettimer: { cat: 'sensing', shape: 'stack', text: 'reset timer' },
  sensing_mousedown: { cat: 'sensing', shape: 'boolean', text: 'mouse down?' },
  sensing_distanceto: {
    cat: 'sensing', shape: 'reporter', text: 'distance to {TARGET}',
    inputs: { TARGET: { type: 'dropdown', source: 'distance', default: 'mouse-pointer' } },
  },

  // ------------------------------------------------------ more operators
  operator_mod: {
    cat: 'operators', shape: 'reporter', text: '{NUM1} mod {NUM2}', inline: true,
    inputs: {
      NUM1: { type: 'number', default: '', primitive: 4 },
      NUM2: { type: 'number', default: '', primitive: 4 },
    },
  },
  operator_round: {
    cat: 'operators', shape: 'reporter', text: 'round {NUM}', inline: true,
    inputs: { NUM: { type: 'number', default: '', primitive: 4 } },
  },
  operator_mathop: {
    cat: 'operators', shape: 'reporter', text: '{FUNCTION} of {NUM}', inline: true,
    inputs: {
      FUNCTION: { type: 'dropdown', choices: ['abs', 'floor', 'ceiling', 'sqrt', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'ln', 'log', 'e ^', '10 ^'], default: 'abs' },
      NUM: { type: 'number', default: '', primitive: 4 },
    },
  },
  operator_join: {
    cat: 'operators', shape: 'reporter', text: 'join {STRING1} {STRING2}', inline: true,
    inputs: {
      STRING1: { type: 'text', default: 'apple ', primitive: 10 },
      STRING2: { type: 'text', default: 'banana', primitive: 10 },
    },
  },
  operator_letter_of: {
    cat: 'operators', shape: 'reporter', text: 'letter {LETTER} of {STRING}', inline: true,
    inputs: {
      LETTER: { type: 'number', default: 1, primitive: 4 },
      STRING: { type: 'text', default: 'world', primitive: 10 },
    },
  },
  operator_length: {
    cat: 'operators', shape: 'reporter', text: 'length of {STRING}', inline: true,
    inputs: { STRING: { type: 'text', default: 'world', primitive: 10 } },
  },
  operator_contains: {
    cat: 'operators', shape: 'boolean', text: '{STRING1} contains {STRING2}?', inline: true,
    inputs: {
      STRING1: { type: 'text', default: 'apple', primitive: 10 },
      STRING2: { type: 'text', default: 'a', primitive: 10 },
    },
  },

  // ---------------------------------------------------------------- lists
  data_addtolist: {
    cat: 'lists', shape: 'stack', text: 'add {ITEM} to {LIST}',
    inputs: {
      ITEM: { type: 'text', default: 'thing', primitive: 10 },
      LIST: { type: 'dropdown', source: 'lists', default: 'list' },
    },
  },
  data_deleteoflist: {
    cat: 'lists', shape: 'stack', text: 'delete {INDEX} of {LIST}',
    inputs: {
      INDEX: { type: 'number', default: 1, primitive: 7 },
      LIST: { type: 'dropdown', source: 'lists', default: 'list' },
    },
  },
  data_deletealloflist: {
    cat: 'lists', shape: 'stack', text: 'delete all of {LIST}',
    inputs: { LIST: { type: 'dropdown', source: 'lists', default: 'list' } },
  },
  data_insertatlist: {
    cat: 'lists', shape: 'stack', text: 'insert {ITEM} at {INDEX} of {LIST}',
    inputs: {
      ITEM: { type: 'text', default: 'thing', primitive: 10 },
      INDEX: { type: 'number', default: 1, primitive: 7 },
      LIST: { type: 'dropdown', source: 'lists', default: 'list' },
    },
  },
  data_replaceitemoflist: {
    cat: 'lists', shape: 'stack', text: 'replace item {INDEX} of {LIST} with {ITEM}',
    inputs: {
      INDEX: { type: 'number', default: 1, primitive: 7 },
      LIST: { type: 'dropdown', source: 'lists', default: 'list' },
      ITEM: { type: 'text', default: 'thing', primitive: 10 },
    },
  },
  data_itemoflist: {
    cat: 'lists', shape: 'reporter', text: 'item {INDEX} of {LIST}', inline: true,
    inputs: {
      INDEX: { type: 'number', default: 1, primitive: 7 },
      LIST: { type: 'dropdown', source: 'lists', default: 'list' },
    },
  },
  data_itemnumoflist: {
    cat: 'lists', shape: 'reporter', text: 'item number of {ITEM} in {LIST}', inline: true,
    inputs: {
      ITEM: { type: 'text', default: 'thing', primitive: 10 },
      LIST: { type: 'dropdown', source: 'lists', default: 'list' },
    },
  },
  data_lengthoflist: {
    cat: 'lists', shape: 'reporter', text: 'length of {LIST}', inline: true,
    inputs: { LIST: { type: 'dropdown', source: 'lists', default: 'list' } },
  },
  data_listcontainsitem: {
    cat: 'lists', shape: 'boolean', text: '{LIST} contains {ITEM}?', inline: true,
    inputs: {
      LIST: { type: 'dropdown', source: 'lists', default: 'list' },
      ITEM: { type: 'text', default: 'thing', primitive: 10 },
    },
  },

  // ---------------------------------------------------------------- pen
  pen_clear: { cat: 'pen', shape: 'stack', text: 'erase all' },
  pen_penDown: { cat: 'pen', shape: 'stack', text: 'pen down' },
  pen_penUp: { cat: 'pen', shape: 'stack', text: 'pen up' },
  pen_stamp: { cat: 'pen', shape: 'stack', text: 'stamp' },
  pen_setPenColorToColor: {
    cat: 'pen', shape: 'stack', text: 'set pen color to {COLOR}',
    inputs: { COLOR: { type: 'color', default: '#4c97ff' } },
  },
  pen_setPenSizeTo: {
    cat: 'pen', shape: 'stack', text: 'set pen size to {SIZE}',
    inputs: { SIZE: { type: 'number', default: 4, primitive: 4 } },
  },

  // ------------------------------------------------------- custom blocks
  procedures_definition: {
    cat: 'control', shape: 'hat', text: 'define {NAME}',
    inputs: {
      NAME: { type: 'text', default: 'my block', primitive: 10 },
      WARP: { type: 'checkbox', default: false },
    },
  },
  procedures_call: {
    cat: 'control', shape: 'stack', text: 'call {NAME}',
    inputs: { NAME: { type: 'dropdown', source: 'procedures', default: 'my block' } },
  },

};

// Palette order: hats first inside events, loops before conditions, etc.
export const PALETTE_ORDER = [
  'event_whenflagclicked', 'event_whenkeypressed', 'event_whenthisspriteclicked',
  'event_whenbroadcastreceived', 'event_broadcast', 'event_broadcastandwait',
  'motion_movesteps', 'motion_turnright', 'motion_turnleft', 'motion_gotoxy',
  'motion_glidesecstoxy', 'motion_changexby', 'motion_changeyby', 'motion_setx', 'motion_sety',
  'motion_pointindirection', 'motion_ifonedgebounce', 'motion_xposition', 'motion_yposition',
  'looks_say', 'looks_sayforsecs', 'looks_switchcostumeto', 'looks_nextcostume',
  'looks_switchbackdropto', 'looks_nextbackdrop', 'looks_gotofrontback',
  'looks_show', 'looks_hide', 'looks_setsizeto', 'looks_changesizeby',
  'control_wait', 'control_repeat', 'control_forever', 'control_repeat_until',
  'control_if', 'control_if_else', 'control_wait_until', 'control_stop',
  'control_create_clone_of', 'control_start_as_clone', 'control_delete_this_clone',
  'procedures_definition', 'procedures_call',
  'sensing_keypressed', 'sensing_touchingobject', 'sensing_mousedown',
  'sensing_mousex', 'sensing_mousey', 'sensing_distanceto',
  'sensing_timer', 'sensing_resettimer',
  'operator_add', 'operator_subtract', 'operator_multiply', 'operator_divide',
  'operator_random', 'operator_mod', 'operator_round', 'operator_mathop',
  'operator_lt', 'operator_gt', 'operator_equals',
  'operator_and', 'operator_or', 'operator_not',
  'operator_join', 'operator_letter_of', 'operator_length', 'operator_contains',
  'data_setvariableto', 'data_changevariableby', 'data_variable',
  'data_addtolist', 'data_deleteoflist', 'data_deletealloflist', 'data_insertatlist',
  'data_replaceitemoflist', 'data_itemoflist', 'data_itemnumoflist',
  'data_lengthoflist', 'data_listcontainsitem',
  'pen_clear', 'pen_penDown', 'pen_penUp', 'pen_stamp', 'pen_setPenColorToColor', 'pen_setPenSizeTo',
];

export function defOf(opcode) {
  return BLOCK_DEFS[opcode] || null;
}

export function categoryColor(cat) {
  return (CATEGORIES.find((c) => c.id === cat) || CATEGORIES[0]).color;
}

let counter = 0;
export function uid(prefix = 'b') {
  counter += 1;
  return `${prefix}${Date.now().toString(36).slice(-4)}${counter.toString(36)}`;
}

/** Instantiate a block from its definition, prefilling default inputs. */
export function makeBlock(opcode, overrides = {}) {
  const def = BLOCK_DEFS[opcode];
  if (!def) throw new Error(`Unknown block: ${opcode}`);
  const block = {
    id: uid(),
    opcode,
    inputs: {},
    ...overrides,
  };
  for (const [name, spec] of Object.entries(def.inputs || {})) {
    if (overrides.inputs && name in overrides.inputs) continue;
    if (spec.type === 'boolean') block.inputs[name] = null;
    else block.inputs[name] = spec.default;
  }
  for (const sub of def.subs || []) {
    if (!(overrides.substacks && sub in overrides.substacks)) block.substacks = {
      ...(block.substacks || {}),
      [sub]: [],
    };
  }
  return block;
}

/** A tiny builder used by the AI generator and the starter projects. */
export function stack(...blocks) {
  return blocks;
}

export const PRESET_SPRITES = [
  { name: 'Cat', emoji: '🐱' },
  { name: 'Frog', emoji: '🐸' },
  { name: 'Rocket', emoji: '🚀' },
  { name: 'Star', emoji: '⭐' },
  { name: 'Apple', emoji: '🍎' },
  { name: 'Ball', emoji: '⚽' },
  { name: 'Ghost', emoji: '👻' },
  { name: 'Alien', emoji: '👾' },
  { name: 'Coin', emoji: '🪙' },
  { name: 'Bomb', emoji: '💣' },
  { name: 'Fish', emoji: '🐠' },
  { name: 'Heart', emoji: '❤️' },
];

export function blankProject(name = 'Untitled game') {
  return {
    name,
    stage: {
      costumes: [{ id: uid('c'), name: 'backdrop1', src: null, kind: 'blank', width: 480, height: 360 }],
      currentCostume: 0,
      variables: {},
      lists: {},
    },
    sprites: [],
    runtime: { fps: 30, cloneLimit: 300 },
    createdAt: Date.now(),
  };
}

export function makeSprite(overrides = {}) {
  return {
    id: uid('s'),
    name: 'Sprite',
    x: 0,
    y: 0,
    direction: 90,
    size: 100,
    visible: true,
    currentCostume: 0,
    costumes: [],
    scripts: [],
    ...overrides,
  };
}

/** Every block in a subtree, depth first. */
export function walkBlocks(blocks, visit) {
  for (const block of blocks || []) {
    visit(block);
    for (const sub of Object.values(block.substacks || {})) walkBlocks(sub, visit);
    for (const value of Object.values(block.inputs || {})) {
      if (value && typeof value === 'object' && value.opcode) walkBlocks([value], visit);
    }
  }
}

/** Count blocks and scripts for the sprite summary panel. */
export function spriteStats(sprite) {
  let blocks = 0;
  let hats = 0;
  for (const script of sprite.scripts || []) {
    if (script[0] && (BLOCK_DEFS[script[0].opcode] || {}).shape === 'hat') hats += 1;
    walkBlocks(script, () => { blocks += 1; });
  }
  return { blocks, hats, scripts: (sprite.scripts || []).length };
}
