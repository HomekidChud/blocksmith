// Game generation. Two paths produce the same spec: a language model using the
// player's own API key, or the built-in builder that assembles a complete,
// playable game from templates with no key at all. Both land in applySpec,
// which validates every block before it reaches the workspace.

import { BLOCK_DEFS, makeBlock, makeSprite, uid } from './model.js';
import { costumeForName, backdropCostume } from './costumes.js';

// --------------------------------------------------------------- spec helpers

function b(opcode, inputs = {}, substacks = {}) {
  const block = makeBlock(opcode, { inputs: {}, substacks: {} });
  Object.assign(block.inputs, inputs);
  for (const [name, list] of Object.entries(substacks)) {
    block.substacks = block.substacks || {};
    block.substacks[name] = list;
  }
  return block;
}

const rep = (opcode, inputs = {}) => b(opcode, inputs);

const flag = () => b('event_whenflagclicked');
const forever = (...blocks) => b('control_forever', {}, { SUBSTACK: blocks });
const repeat = (times, ...blocks) => b('control_repeat', { TIMES: times }, { SUBSTACK: blocks });
const ifThen = (condition, ...blocks) => b('control_if', { CONDITION: condition }, { SUBSTACK: blocks });
const say = (message) => b('looks_say', { MESSAGE: message });
const sayFor = (message, secs) => b('looks_sayforsecs', { MESSAGE: message, SECS: secs });
const gotoxy = (x, y) => b('motion_gotoxy', { X: x, Y: y });
const changeY = (dy) => b('motion_changeyby', { DY: dy });
const changeX = (dx) => b('motion_changexby', { DX: dx });
const setVar = (name, value) => b('data_setvariableto', { VARIABLE: name, VALUE: value });
const changeVar = (name, value) => b('data_changevariableby', { VARIABLE: name, VALUE: value });
const random = (from, to) => rep('operator_random', { FROM: from, TO: to });
const keyPressed = (key) => rep('sensing_keypressed', { KEY: key });
const touching = (target) => rep('sensing_touchingobject', { TARGET: target });
const lt = (a, bx) => rep('operator_lt', { OPERAND1: a, OPERAND2: bx });
const gt = (a, bx) => rep('operator_gt', { OPERAND1: a, OPERAND2: bx });
const equals = (a, bx) => rep('operator_equals', { OPERAND1: a, OPERAND2: bx });

// ------------------------------------------------------------------ templates

const THEMES = {
  space: { backdrop: 'space', player: ['Rocket', 'rocket'], pickup: ['Star', 'star'], hazard: ['Bomb', 'bomb'] },
  garden: { backdrop: 'grass', player: ['Frog', 'creature'], pickup: ['Apple', 'apple'], hazard: ['Ghost', 'ghost'] },
  city: { backdrop: 'night', player: ['Cat', 'creature'], pickup: ['Coin', 'coin'], hazard: ['Bomb', 'bomb'] },
  sunset: { backdrop: 'sunset', player: ['Fish', 'fish'], pickup: ['Heart', 'heart'], hazard: ['Ghost', 'ghost'] },
  sky: { backdrop: 'sky', player: ['Ball', 'ball'], pickup: ['Star', 'star'], hazard: ['Bomb', 'bomb'] },
};

function pickTheme(prompt) {
  const lower = prompt.toLowerCase();
  if (/space|alien|rocket|galaxy|star/.test(lower)) return THEMES.space;
  if (/garden|forest|farm|frog|apple|nature/.test(lower)) return THEMES.garden;
  if (/city|night|coin|thief|street/.test(lower)) return THEMES.city;
  if (/sea|fish|ocean|underwater|beach/.test(lower)) return THEMES.sunset;
  return THEMES.sky;
}

function catchGame(theme, speed = 7) {
  const [playerName, playerKind] = theme.player;
  const [pickupName, pickupKind] = theme.pickup;
  return {
    name: 'Star catcher',
    backdrop: theme.backdrop,
    sprites: [
      {
        name: playerName,
        kind: playerKind,
        x: 0,
        y: -130,
        scripts: [[
          flag(),
          gotoxy(0, -130),
          forever(gotoxy(rep('sensing_mousex'), -130)),
        ]],
      },
      {
        name: pickupName,
        kind: pickupKind,
        x: 0,
        y: 160,
        scripts: [[
          flag(),
          setVar('score', 0),
          gotoxy(0, 160),
          forever(
            changeY(-speed),
            ifThen(touching(playerName),
              changeVar('score', 1),
              sayFor('Got it!', 0.4),
              gotoxy(random(-200, 200), 170)),
            ifThen(lt(rep('motion_yposition'), -170),
              gotoxy(random(-200, 200), 170)),
          ),
        ]],
      },
    ],
    variables: { score: 0 },
    notes: 'Move your mouse to catch the falling pieces. Every catch adds a point.',
  };
}

function dodgeGame(theme, speed = 5) {
  const [playerName, playerKind] = theme.player;
  const [hazardName, hazardKind] = theme.hazard;
  return {
    name: 'Dodge the ' + hazardName.toLowerCase(),
    backdrop: theme.backdrop,
    sprites: [
      {
        name: playerName,
        kind: playerKind,
        x: 0,
        y: -130,
        scripts: [[
          flag(),
          setVar('score', 0),
          gotoxy(0, -130),
          forever(
            ifThen(keyPressed('left arrow'), changeX(-12)),
            ifThen(keyPressed('right arrow'), changeX(12)),
            ifThen(keyPressed('up arrow'), changeY(12)),
            ifThen(keyPressed('down arrow'), changeY(-12)),
          ),
        ]],
      },
      {
        name: hazardName,
        kind: hazardKind,
        x: -180,
        y: 120,
        scripts: [[
          flag(),
          gotoxy(-180, 120),
          b('motion_pointindirection', { DIRECTION: 135 }),
          forever(
            b('motion_movesteps', { STEPS: speed }),
            b('motion_ifonedgebounce'),
            ifThen(touching(playerName),
              sayFor('Ouch!', 1),
              setVar('score', 0)),
          ),
        ]],
      },
    ],
    variables: { score: 0 },
    notes: 'Use the arrow keys to dodge. Touching the baddie resets your score.',
  };
}

function clickerGame(theme) {
  const [pickupName, pickupKind] = theme.pickup;
  return {
    name: 'Tap the ' + pickupName.toLowerCase(),
    backdrop: theme.backdrop,
    sprites: [
      {
        name: pickupName,
        kind: pickupKind,
        x: 0,
        y: 0,
        scripts: [
          [
            flag(),
            setVar('score', 0),
            gotoxy(0, 0),
            b('looks_setsizeto', { SIZE: 100 }),
          ],
          [
            b('event_whenthisspriteclicked'),
            changeVar('score', 1),
            b('looks_changesizeby', { SIZE: 8 }),
            sayFor('+1', 0.5),
            b('looks_changesizeby', { SIZE: -8 }),
          ],
        ],
      },
    ],
    variables: { score: 0 },
    notes: 'Click the sprite to score. Each tap gives a little bounce.',
  };
}

function chaseGame(theme, speed = 4) {
  const [playerName, playerKind] = theme.player;
  const [hazardName, hazardKind] = theme.hazard;
  return {
    name: 'Run from the ' + hazardName.toLowerCase(),
    backdrop: theme.backdrop,
    sprites: [
      {
        name: playerName,
        kind: playerKind,
        x: -120,
        y: -110,
        scripts: [[
          flag(),
          setVar('score', 0),
          gotoxy(-120, -110),
          forever(
            ifThen(keyPressed('right arrow'), b('motion_changexby', { DX: 10 })),
            ifThen(keyPressed('left arrow'), b('motion_changexby', { DX: -10 })),
            ifThen(keyPressed('up arrow'), b('motion_changeyby', { DY: 10 })),
            ifThen(keyPressed('down arrow'), b('motion_changeyby', { DY: -10 })),
            changeVar('score', 0.1),
          ),
        ]],
      },
      {
        name: hazardName,
        kind: hazardKind,
        x: 150,
        y: 120,
        scripts: [[
          flag(),
          gotoxy(150, 120),
          b('motion_pointindirection', { DIRECTION: 90 }),
          forever(
            b('motion_turnright', { DEGREES: 15 }),
            b('motion_movesteps', { STEPS: speed }),
            b('motion_ifonedgebounce'),
            ifThen(touching(playerName),
              sayFor('Caught you!', 1),
              setVar('score', 0),
              gotoxy(200, 150)),
          ),
        ]],
      },
    ],
    variables: { score: 0 },
    notes: 'Run with the arrow keys and keep away. Your score climbs while you survive.',
  };
}

export const TEMPLATE_LIST = [
  { id: 'catch', label: 'Catch game', hint: 'move and collect' },
  { id: 'dodge', label: 'Dodge game', hint: 'arrow keys' },
  { id: 'clicker', label: 'Tap game', hint: 'click to score' },
  { id: 'chase', label: 'Chase game', hint: 'run away' },
];

export function chooseTemplate(prompt = '') {
  const lower = prompt.toLowerCase();
  if (/dodge|avoid|enemy|baddie|survive/.test(lower)) return dodgeGame;
  if (/click|tap|point|coin|collector/.test(lower)) return clickerGame;
  if (/chase|run|escape|race|fly/.test(lower)) return chaseGame;
  if (/catch|collect|fall|star|apple/.test(lower)) return catchGame;
  return catchGame;
}

export function buildSpec(prompt = '', templateId = null) {
  const theme = pickTheme(prompt);
  const factory = templateId === 'dodge' ? dodgeGame
    : templateId === 'clicker' ? clickerGame
      : templateId === 'chase' ? chaseGame
        : templateId === 'catch' ? catchGame
          : chooseTemplate(prompt);
  const spec = factory(theme);
  if (/fast|quick|speed|hard/.test(prompt.toLowerCase())) {
    // nudge the challenge up a little
    spec.sprites.forEach((sprite) => {
      for (const script of sprite.scripts) {
        for (const block of script) {
          if (block.opcode === 'motion_movesteps') block.inputs.STEPS = 8;
          if (block.opcode === 'control_forever') {
            const mover = (block.substacks.SUBSTACK || []).find((inner) => inner.opcode === 'motion_changeyby');
            if (mover) mover.inputs.DY = -10;
          }
        }
      }
    });
  }
  spec.source = 'builder';
  return spec;
}

// ------------------------------------------------------- model call plumbing

export const PROVIDERS = {
  anthropic: {
    label: 'Anthropic Claude',
    keyUrl: 'https://console.anthropic.com/settings/keys',
    models: ['claude-sonnet-4-5', 'claude-opus-4-1', 'claude-haiku-4-5'],
    placeholder: 'sk-ant-...',
  },
  openai: {
    label: 'OpenAI',
    keyUrl: 'https://platform.openai.com/api-keys',
    models: ['gpt-5', 'gpt-5-mini', 'gpt-4.1'],
    placeholder: 'sk-...',
  },
  google: {
    label: 'Google Gemini',
    keyUrl: 'https://aistudio.google.com/app/apikey',
    models: ['gemini-2.5-pro', 'gemini-2.5-flash'],
    placeholder: 'AIza...',
  },
  openrouter: {
    label: 'OpenRouter',
    keyUrl: 'https://openrouter.ai/keys',
    models: ['anthropic/claude-sonnet-4.5', 'openai/gpt-5', 'google/gemini-2.5-pro'],
    placeholder: 'sk-or-...',
  },
};

const SYSTEM_PROMPT = `You build games for children in a Scratch-like block editor called Blocksmith.
Reply with a single JSON object and nothing else. Shape:
{"name":"game name","backdrop":"sky|space|grass|sunset|night","notes":"one short sentence of how to play","sprites":[{"name":"Player","kind":"creature|star|rocket|apple|ball|coin|bomb|ghost|heart|fish","x":0,"y":-120,"scripts":[[{"opcode":"event_whenflagclicked"},{"opcode":"motion_gotoxy","inputs":{"X":0,"Y":-120}}]]}]}
Rules:
- A script is an array of blocks, starting with a hat block.
- Use only these opcodes: event_whenflagclicked, event_whenkeypressed, event_whenthisspriteclicked, motion_movesteps, motion_turnright, motion_turnleft, motion_gotoxy, motion_setx, motion_sety, motion_changexby, motion_changeyby, motion_pointindirection, motion_ifonedgebounce, motion_xposition, motion_yposition, looks_say, looks_sayforsecs, looks_switchcostumeto, looks_nextcostume, looks_show, looks_hide, looks_setsizeto, looks_changesizeby, control_wait, control_repeat, control_forever, control_if, control_if_else, sensing_keypressed, sensing_touchingobject, sensing_mousex, sensing_mousey, operator_add, operator_subtract, operator_multiply, operator_divide, operator_random, operator_lt, operator_gt, operator_equals, operator_and, operator_or, operator_not, data_setvariableto, data_changevariableby, data_variable.
- control_repeat and control_forever use {"substacks":{"SUBSTACK":[...]}}. control_if uses the same plus "CONDITION". control_if_else adds "SUBSTACK2".
- A CONDITION or reporter slot takes a nested block object, for example {"opcode":"sensing_touchingobject","inputs":{"TARGET":"Player"}}.
- data_setvariableto and data_changevariableby use {"VARIABLE":"score","VALUE":1}. Always declare score in "variables": {"score":0}.
- Keep games small: 1 to 3 sprites, 1 to 3 scripts each, under 40 blocks total. Always make it playable and winnable.`;

async function callAnthropic(config, prompt) {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': config.key,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model: config.model || 'claude-sonnet-4-5',
      max_tokens: 2000,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: prompt }],
    }),
  });
  if (!response.ok) throw new Error(`Anthropic replied ${response.status}. ${await safeError(response)}`);
  const data = await response.json();
  return data.content.map((part) => part.text || '').join('');
}

async function callOpenAICompatible(config, prompt, baseUrl) {
  const response = await fetch(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${config.key}` },
    body: JSON.stringify({
      model: config.model || 'gpt-5',
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: prompt },
      ],
      temperature: 0.7,
    }),
  });
  if (!response.ok) throw new Error(`The model replied ${response.status}. ${await safeError(response)}`);
  const data = await response.json();
  return data.choices[0].message.content;
}

async function callGoogle(config, prompt) {
  const model = config.model || 'gemini-2.5-flash';
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(config.key)}`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
      }),
    },
  );
  if (!response.ok) throw new Error(`Gemini replied ${response.status}. ${await safeError(response)}`);
  const data = await response.json();
  return data.candidates[0].content.parts.map((p) => p.text || '').join('');
}

async function safeError(response) {
  try {
    const data = await response.json();
    return data.error?.message || JSON.stringify(data).slice(0, 160);
  } catch (error) {
    return '';
  }
}

export async function generateWithModel(prompt, config) {
  if (!config.key) throw new Error('Add your API key first.');
  let text;
  if (config.provider === 'anthropic') text = await callAnthropic(config, prompt);
  else if (config.provider === 'google') text = await callGoogle(config, prompt);
  else if (config.provider === 'openrouter') text = await callOpenAICompatible(config, prompt, 'https://openrouter.ai/api/v1');
  else text = await callOpenAICompatible(config, prompt, config.baseUrl || 'https://api.openai.com/v1');
  const spec = parseSpec(text);
  spec.source = 'model';
  return spec;
}

export function parseSpec(text) {
  const cleaned = String(text || '')
    .replace(/^```(?:json)?/i, '')
    .replace(/```$/, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end < 0) throw new Error('The model did not send a game back. Try a simpler request.');
  const parsed = JSON.parse(cleaned.slice(start, end + 1));
  return normaliseSpec(parsed);
}

// ---------------------------------------------------------------- validation

export function normaliseSpec(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('That reply was not a game.');
  const spec = {
    name: String(raw.name || 'My game').slice(0, 48),
    backdrop: ['sky', 'space', 'grass', 'sunset', 'night'].includes(raw.backdrop) ? raw.backdrop : 'sky',
    notes: String(raw.notes || '').slice(0, 180),
    variables: {},
    sprites: [],
  };
  const variables = raw.variables && typeof raw.variables === 'object' ? raw.variables : { score: 0 };
  for (const [name, value] of Object.entries(variables).slice(0, 8)) {
    spec.variables[String(name).slice(0, 20)] = Number(value) || 0;
  }
  if (!('score' in spec.variables)) spec.variables.score = 0;

  const sprites = Array.isArray(raw.sprites) ? raw.sprites.slice(0, 6) : [];
  for (const item of sprites) {
    if (!item || typeof item !== 'object') continue;
    const name = String(item.name || 'Sprite').slice(0, 24);
    const sprite = {
      name,
      kind: String(item.kind || 'creature'),
      x: clampNumber(item.x, -220, 220, 0),
      y: clampNumber(item.y, -160, 160, 0),
      scripts: [],
    };
    const scripts = Array.isArray(item.scripts) ? item.scripts.slice(0, 5) : [];
    for (const script of scripts) {
      const clean = sanitiseSequence(script);
      if (clean.length) sprite.scripts.push(clean);
    }
    spec.sprites.push(sprite);
  }
  if (!spec.sprites.length) throw new Error('That reply had no sprites in it.');
  return spec;
}

function clampNumber(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function sanitiseSequence(sequence) {
  if (!Array.isArray(sequence)) return [];
  const out = [];
  for (const raw of sequence.slice(0, 40)) {
    const block = sanitiseBlock(raw);
    if (block) out.push(block);
  }
  return out;
}

function sanitiseBlock(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const def = BLOCK_DEFS[raw.opcode];
  if (!def) return null;
  const block = makeBlock(raw.opcode, { inputs: {}, substacks: {} });
  for (const [name, spec] of Object.entries(def.inputs || {})) {
    const incoming = raw.inputs ? raw.inputs[name] : undefined;
    if (spec.type === 'boolean' || (spec.type === 'text' || spec.type === 'number' || spec.type === 'dropdown')) {
      if (incoming && typeof incoming === 'object' && incoming.opcode) {
        const nested = sanitiseBlock(incoming);
        if (nested) block.inputs[name] = nested;
        else block.inputs[name] = spec.type === 'boolean' ? null : spec.default;
      } else if (incoming != null && spec.type !== 'boolean') {
        if (spec.type === 'number') {
          const num = Number(incoming);
          block.inputs[name] = Number.isFinite(num) ? num : spec.default;
        } else if (spec.type === 'dropdown') {
          block.inputs[name] = String(incoming).slice(0, 40);
        } else {
          block.inputs[name] = String(incoming).slice(0, 120);
        }
      } else if (spec.type === 'boolean') {
        block.inputs[name] = null;
      }
    }
  }
  for (const sub of def.subs || []) {
    const incoming = raw.substacks ? raw.substacks[sub] : null;
    block.substacks[sub] = sanitiseSequence(incoming);
  }
  return block;
}

// ------------------------------------------------------------- materialising

export function applySpec(project, spec) {
  project.name = spec.name || project.name;
  project.actionLabel = spec.actionLabel || 'Jump';
  project.stage.costumes = [backdropCostume(spec.backdrop || 'sky')];
  project.stage.currentCostume = 0;
  project.stage.variables = {};
  for (const [name, value] of Object.entries(spec.variables || {})) project.stage.variables[name] = value;
  project.stage.lists = {};
  for (const [name, value] of Object.entries(spec.lists || {})) project.stage.lists[name] = Array.isArray(value) ? value.slice() : [];
  project.sprites = [];
  const used = new Set();
  for (const item of spec.sprites) {
    let name = item.name || 'Sprite';
    while (used.has(name.toLowerCase())) name = `${name}2`;
    used.add(name.toLowerCase());
    const costume = costumeForName(name);
    if (item.kind && item.kind !== costume.name) {
      // keep the artwork chosen by the plan, label it with the sprite name
      costume.name = name;
    }
    costume.name = name;
    project.sprites.push(makeSprite({
      name,
      x: item.x || 0,
      y: item.y || 0,
      costumes: [costume],
      currentCostume: 0,
      scripts: item.scripts || [],
    }));
  }
  return project;
}

export function describeSpec(spec) {
  const blocks = spec.sprites.reduce((sum, sprite) => sum + sprite.scripts.reduce((n, s) => n + s.length, 0), 0);
  return `${spec.sprites.length} sprite${spec.sprites.length === 1 ? '' : 's'}, ${blocks} scripts, ${spec.variables ? Object.keys(spec.variables).length : 0} variables`;
}

export const SAMPLE_PROMPTS = [
  'A game where you catch falling stars with a rocket',
  'Dodge bombs with a frog using the arrow keys',
  'Tap a coin to score points in a night city',
  'Run away from a ghost while collecting points',
];
