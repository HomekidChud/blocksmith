// "Neon Breach": a first-person raycasting shooter that runs entirely on
// Blocksmith's own blocks. A warp custom block traces 60 rays per frame and
// paints the walls with the pen, so the whole scene is genuine project logic
// rather than a canvas overlay.

import { makeBlock } from './model.js';

const b = (opcode, inputs = {}, substacks = {}) => {
  const block = makeBlock(opcode, { inputs: {}, substacks: {} });
  Object.assign(block.inputs, inputs);
  for (const [name, list] of Object.entries(substacks)) {
    block.substacks = block.substacks || {};
    block.substacks[name] = list;
  }
  return block;
};

const rep = (opcode, inputs = {}) => b(opcode, inputs);
const flag = () => b('event_whenflagclicked');
// Branches may be passed either as individual blocks or as one array of
// blocks; flatten so the runtime always gets a real list of statements.
const seq = (blocks) => blocks.flat();
const branch = (value) => (Array.isArray(value) ? value.flat() : [value]);
const forever = (...blocks) => b('control_forever', {}, { SUBSTACK: seq(blocks) });
const repeat = (times, ...blocks) => b('control_repeat', { TIMES: times }, { SUBSTACK: seq(blocks) });
const repeatUntil = (condition, ...blocks) => b('control_repeat_until', { CONDITION: condition }, { SUBSTACK: seq(blocks) });
const ifThen = (condition, ...blocks) => b('control_if', { CONDITION: condition }, { SUBSTACK: seq(blocks) });
const ifElse = (condition, yes, no) => b('control_if_else', { CONDITION: condition }, { SUBSTACK: branch(yes), SUBSTACK2: branch(no) });
const say = (message) => b('looks_say', { MESSAGE: message });
const sayFor = (message, secs) => b('looks_sayforsecs', { MESSAGE: message, SECS: secs });
const gotoxy = (x, y) => b('motion_gotoxy', { X: x, Y: y });
const setVar = (name, value) => b('data_setvariableto', { VARIABLE: name, VALUE: value });
const changeVar = (name, value) => b('data_changevariableby', { VARIABLE: name, VALUE: value });
const random = (from, to) => rep('operator_random', { FROM: from, TO: to });
const keyPressed = (key) => rep('sensing_keypressed', { KEY: key });
const item = (index, list) => rep('data_itemoflist', { INDEX: index, LIST: list });
const add = (a, bx) => rep('operator_add', { NUM1: a, NUM2: bx });
const sub = (a, bx) => rep('operator_subtract', { NUM1: a, NUM2: bx });
const mul = (a, bx) => rep('operator_multiply', { NUM1: a, NUM2: bx });
const div = (a, bx) => rep('operator_divide', { NUM1: a, NUM2: bx });
const math = (fn, num) => rep('operator_mathop', { FUNCTION: fn, NUM: num });
const sin = (num) => math('sin', num);
const cos = (num) => math('cos', num);
const abs = (num) => math('abs', num);
const floor = (num) => math('floor', num);
const sqrt = (num) => math('sqrt', num);
const round = (num) => rep('operator_round', { NUM: num });
const eq = (a, bx) => rep('operator_equals', { OPERAND1: a, OPERAND2: bx });
const lt = (a, bx) => rep('operator_lt', { OPERAND1: a, OPERAND2: bx });
const gt = (a, bx) => rep('operator_gt', { OPERAND1: a, OPERAND2: bx });
const and = (a, bx) => rep('operator_and', { OPERAND1: a, OPERAND2: bx });
const or = (a, bx) => rep('operator_or', { OPERAND1: a, OPERAND2: bx });
const not = (a) => rep('operator_not', { OPERAND: a });
const v = (name) => rep('data_variable', { VARIABLE: name });
const show = () => b('looks_show');
const hide = () => b('looks_hide');
const size = (value) => b('looks_setsizeto', { SIZE: value });
const front = () => b('looks_gotofrontback', { LAYER: 'front' });
const penUp = () => b('pen_penUp');
const penDown = () => b('pen_penDown');
const penColor = (color) => b('pen_setPenColorToColor', { COLOR: color });
const penSize = (value) => b('pen_setPenSizeTo', { SIZE: value });
const call = (name) => b('procedures_call', { NAME: name });
const define = (name, ...body) => [b('procedures_definition', { NAME: name, WARP: true }), ...body];

// 10 x 10 arena, row 0 is the southern edge. 1/2/3 are neon wall types.
const MAP_ROWS = [
  '1111111111',
  '1000000001',
  '1000000001',
  '1000000001',
  '1000003331',
  '1000000001',
  '1000002221',
  '1000000001',
  '1000000001',
  '1111111111',
];

const map = MAP_ROWS.flatMap((row) => row.split('').map(Number));
const spawnX = [-210, 210, 210, -210];
const spawnY = [-210, -210, 30, 210];

/* --------------------------------------------------------------- raycasting */

function wallColor() {
  // _wall is the tile value, _lit is distance with side walls pushed darker.
  const pick = (near, mid, far, deep) => ifElse(
    lt(v('_lit'), 80),
    [penColor(near)],
    [ifElse(
      lt(v('_lit'), 170),
      [penColor(mid)],
      [ifElse(lt(v('_lit'), 300), [penColor(far)], [penColor(deep)])],
    )],
  );
  return ifElse(
    eq(v('_wall'), 2),
    [pick('#ff9ade', '#e445a8', '#8d2270', '#3a1030')],
    [ifElse(
      eq(v('_wall'), 3),
      [pick('#ffe98a', '#d9a520', '#7a5a10', '#2f2508')],
      [pick('#7cf9ff', '#34b9d6', '#14607a', '#0a2c3c')],
    )],
  );
}

const ddaSteps = [
  ifElse(
    lt(v('_sdx'), v('_sdy')),
    [
      setVar('_dist', v('_sdx')),
      changeVar('_sdx', v('_ddx')),
      changeVar('_mx', v('_stepX')),
      setVar('_side', 0),
    ],
    [
      setVar('_dist', v('_sdy')),
      changeVar('_sdy', v('_ddy')),
      changeVar('_my', v('_stepY')),
      setVar('_side', 1),
    ],
  ),
  ifElse(
    or(or(lt(v('_mx'), 0), gt(v('_mx'), 9)), or(lt(v('_my'), 0), gt(v('_my'), 9))),
    [setVar('_hit', 1), setVar('_wall', 1)],
    [
      setVar('_wall', item(add(mul(v('_my'), 10), add(v('_mx'), 1)), 'map')),
      ifThen(gt(v('_wall'), 0), setVar('_hit', 1)),
    ],
  ),
  changeVar('_guard', 1),
];

const ddaBody = [
  setVar('_hit', 0),
  setVar('_wall', 0),
  setVar('_dist', 0),
  setVar('_side', 0),
  setVar('_guard', 0),
  repeatUntil(or(eq(v('_hit'), 1), gt(v('_guard'), 31)), ...ddaSteps),
];

const setupX = [
  ifElse(
    lt(abs(v('_rayX')), 0.0001),
    [setVar('_ddx', 99999), setVar('_sdx', 99999), setVar('_stepX', 1)],
    [
      setVar('_ddx', abs(div(60, v('_rayX')))),
      ifElse(
        lt(v('_rayX'), 0),
        [
          setVar('_stepX', -1),
          setVar('_sdx', div(sub(v('_px'), sub(mul(v('_mx'), 60), 300)), abs(v('_rayX')))),
        ],
        [
          setVar('_stepX', 1),
          setVar('_sdx', div(sub(sub(mul(add(v('_mx'), 1), 60), 300), v('_px')), abs(v('_rayX')))),
        ],
      ),
    ],
  ),
];

const setupY = [
  ifElse(
    lt(abs(v('_rayY')), 0.0001),
    [setVar('_ddy', 99999), setVar('_sdy', 99999), setVar('_stepY', 1)],
    [
      setVar('_ddy', abs(div(60, v('_rayY')))),
      ifElse(
        lt(v('_rayY'), 0),
        [
          setVar('_stepY', -1),
          setVar('_sdy', div(sub(v('_py'), sub(mul(v('_my'), 60), 300)), abs(v('_rayY')))),
        ],
        [
          setVar('_stepY', 1),
          setVar('_sdy', div(sub(sub(mul(add(v('_my'), 1), 60), 300), v('_py')), abs(v('_rayY')))),
        ],
      ),
    ],
  ),
];

const raycastProcedure = define(
  'render 3d',
  penUp(),
  setVar('_col', 0),
  repeat(
    60,
    setVar('_ang', sub(add(v('_dir'), 30), add(v('_col'), 0.5))),
    setVar('_rad', sub(v('_ang'), 90)),
    setVar('_rayX', cos(v('_rad'))),
    setVar('_rayY', sin(v('_rad'))),
    setVar('_mx', floor(div(add(v('_px'), 300), 60))),
    setVar('_my', floor(div(add(v('_py'), 300), 60))),
    ...setupX,
    ...setupY,
    ...ddaBody,
    ifThen(lt(v('_dist'), 1), setVar('_dist', 1)),
    setVar('_dist', mul(v('_dist'), cos(sub(v('_ang'), v('_dir'))))),
    ifThen(lt(v('_dist'), 1), setVar('_dist', 1)),
    setVar('_h', div(24000, v('_dist'))),
    ifThen(gt(v('_h'), 620), setVar('_h', 620)),
    setVar('_lit', v('_dist')),
    ifThen(eq(v('_side'), 1), setVar('_lit', mul(v('_dist'), 1.35))),
    wallColor(),
    setVar('_sx', add(add(-240, mul(v('_col'), 8)), 4)),
    gotoxy(v('_sx'), mul(-0.5, v('_h'))),
    penDown(),
    gotoxy(v('_sx'), mul(0.5, v('_h'))),
    penUp(),
    changeVar('_col', 1),
  ),
  penUp(),
);

const rendererScript = [
  flag(),
  hide(),
  penUp(),
  penSize(8),
  b('pen_clear'),
  forever(call('render 3d')),
];

/* ------------------------------------------------------------------- player */

const move = (sign) => [
  setVar('_ny', add(v('_py'), mul(v('_fy'), 4.5 * sign))),
  setVar('_cy', floor(div(add(v('_ny'), 300), 60))),
  setVar('_cx', floor(div(add(v('_px'), 300), 60))),
  ifThen(
    eq(item(add(mul(v('_cy'), 10), add(v('_cx'), 1)), 'map'), 0),
    setVar('_py', v('_ny')),
  ),
  setVar('_nx', add(v('_px'), mul(v('_fx'), 4.5 * sign))),
  setVar('_cx', floor(div(add(v('_nx'), 300), 60))),
  setVar('_cy', floor(div(add(v('_py'), 300), 60))),
  ifThen(
    eq(item(add(mul(v('_cy'), 10), add(v('_cx'), 1)), 'map'), 0),
    setVar('_px', v('_nx')),
  ),
];

const directorScript = [
  flag(),
  hide(),
  setVar('_gameover', 0),
  setVar('health', 5),
  setVar('score', 0),
  setVar('_cool', 0),
  setVar('_px', 30),
  setVar('_py', 30),
  setVar('_dir', 90),
  setVar('_e1x', -210),
  setVar('_e1y', -210),
  setVar('_e2x', 210),
  setVar('_e2y', -210),
  setVar('_e3x', 210),
  setVar('_e3y', 30),
  setVar('_e4x', -210),
  setVar('_e4y', 210),
  setVar('_e1hp', 3),
  setVar('_e2hp', 3),
  setVar('_e3hp', 3),
  setVar('_e4hp', 3),
  setVar('_e1cool', 0),
  setVar('_e2cool', 0),
  setVar('_e3cool', 0),
  setVar('_e4cool', 0),
  forever(
    ifThen(
      eq(v('_gameover'), 0),
      [
        ifThen(keyPressed('ArrowLeft'), changeVar('_dir', 4)),
        ifThen(keyPressed('ArrowRight'), changeVar('_dir', -4)),
        setVar('_fx', cos(sub(v('_dir'), 90))),
        setVar('_fy', sin(sub(v('_dir'), 90))),
        ifThen(keyPressed('ArrowUp'), ...move(1)),
        ifThen(keyPressed('ArrowDown'), ...move(-1)),
        ifThen(gt(v('_cool'), 0), changeVar('_cool', -1)),
        ifThen(
          and(keyPressed(' '), lt(v('_cool'), 1)),
          [setVar('_cool', 7), b('event_broadcast', { MESSAGE: 'fire' })],
        ),
        ifThen(
          lt(v('health'), 1),
          [
            setVar('health', 0),
            setVar('_gameover', 1),
            b('event_broadcast', { MESSAGE: 'gameover' }),
          ],
        ),
      ],
    ),
  ),
];

/* ------------------------------------------------------------------- wraiths */

function sightProcedure(n) {
  const x = `_e${n}x`;
  const y = `_e${n}y`;
  return define(
    'check sight',
    setVar('_sight', 0),
    setVar('_sstep', 1),
    setVar('_sblock', 0),
    repeatUntil(
      or(gt(v('_sstep'), 20), eq(v('_sblock'), 1)),
      setVar('_ssx', add(v('_px'), mul(sub(v(x), v('_px')), div(v('_sstep'), 20)))),
      setVar('_ssy', add(v('_py'), mul(sub(v(y), v('_py')), div(v('_sstep'), 20)))),
      setVar('_smx', floor(div(add(v('_ssx'), 300), 60))),
      setVar('_smy', floor(div(add(v('_ssy'), 300), 60))),
      setVar('_swall', item(add(mul(v('_smy'), 10), add(v('_smx'), 1)), 'map')),
      ifThen(gt(v('_swall'), 0), setVar('_sblock', 1)),
      changeVar('_sstep', 1),
    ),
    ifThen(eq(v('_sblock'), 0), setVar('_sight', 1)),
  );
}

function enemyScript(n) {
  const x = `_e${n}x`;
  const y = `_e${n}y`;
  const hp = `_e${n}hp`;
  const cool = `_e${n}cool`;
  const sx = `_e${n}sx`;
  const depth = `_e${n}depth`;
  const sz = `_e${n}size`;
  const sight = `_e${n}sight`;
  const chase = [
    setVar('_dx', sub(v('_px'), v(x))),
    setVar('_dy', sub(v('_py'), v(y))),
    setVar('_dist', sqrt(add(mul(v('_dx'), v('_dx')), mul(v('_dy'), v('_dy'))))),
    ifElse(
      gt(v('_dist'), 60),
      [
        setVar(x, add(v(x), mul(div(v('_dx'), v('_dist')), 1.15))),
        setVar(y, add(v(y), mul(div(v('_dy'), v('_dist')), 1.15))),
      ],
      [
        ifThen(
          lt(v(cool), 1),
          [
            changeVar('health', -1),
            setVar(cool, 80),
            setVar('_spawn', round(random(1, 4))),
            setVar(x, item(v('_spawn'), 'spawnX')),
            setVar(y, item(v('_spawn'), 'spawnY')),
          ],
        ),
      ],
    ),
  ];
  const project = [
    setVar('_efx', cos(sub(v('_dir'), 90))),
    setVar('_efy', sin(sub(v('_dir'), 90))),
    setVar('_dx', sub(v(x), v('_px'))),
    setVar('_dy', sub(v(y), v('_py'))),
    setVar('_depth', add(mul(v('_dx'), v('_efx')), mul(v('_dy'), v('_efy')))),
    setVar('_side', sub(mul(v('_dx'), v('_efy')), mul(v('_dy'), v('_efx')))),
    ifElse(
      and(gt(v('_depth'), 30), eq(v(sight), 1)),
      [
        setVar(sx, mul(div(v('_side'), v('_depth')), 415)),
        setVar(depth, v('_depth')),
        setVar(sz, div(15000, v('_depth'))),
        ifThen(lt(v(sz), 18), setVar(sz, 18)),
        ifThen(gt(v(sz), 280), setVar(sz, 280)),
        setVar('_ey', div(2400, v('_depth'))),
        ifElse(
          lt(abs(v(sx)), 300),
          [
            gotoxy(v(sx), v('_ey')),
            size(v(sz)),
            show(),
          ],
          [hide()],
        ),
      ],
      [hide(), setVar(depth, 0)],
    ),
  ];
  return [
    flag(),
    hide(),
    setVar(hp, 3),
    setVar(cool, 0),
    setVar(sx, 0),
    setVar(depth, 0),
    setVar(sz, 0),
    setVar(sight, 0),
    forever(
      ifElse(
        eq(v('_gameover'), 1),
        [hide(), setVar(depth, 0)],
        [
          ifThen(gt(v(cool), 0), changeVar(cool, -1)),
          ...chase,
          call('check sight'),
          setVar(sight, v('_sight')),
          ...project,
        ],
      ),
    ),
  ];
}

function fireScript(n) {
  const x = `_e${n}x`;
  const y = `_e${n}y`;
  const hp = `_e${n}hp`;
  const sx = `_e${n}sx`;
  const depth = `_e${n}depth`;
  const sz = `_e${n}size`;
  return [
    b('event_whenbroadcastreceived', { MESSAGE: 'fire' }),
    ifThen(
      and(and(eq(v('_gameover'), 0), gt(v(hp), 0)), eq(v(`_e${n}sight`), 1)),
      [
        ifThen(
          gt(v(depth), 30),
          [
            ifThen(
              lt(abs(v(sx)), mul(v(sz), 0.62)),
              [
                changeVar(hp, -1),
                ifThen(
                  lt(v(hp), 1),
                  [
                    changeVar('score', 1),
                    setVar(hp, 3),
                    setVar('_spawn', round(random(1, 4))),
                    setVar(x, item(v('_spawn'), 'spawnX')),
                    setVar(y, item(v('_spawn'), 'spawnY')),
                    setVar(depth, 0),
                    setVar(sx, 0),
                  ],
                ),
              ],
            ),
          ],
        ),
      ],
    ),
  ];
}

/* ---------------------------------------------------------------------- HUD */

const blasterScript = [
  flag(),
  b('pen_clear'),
  front(),
  size(125),
  gotoxy(112, -116),
  show(),
  forever(
    gotoxy(112, add(-116, mul(sin(rep('operator_multiply', { NUM1: rep('sensing_timer'), NUM2: 360 })), 4))),
  ),
];

const crosshairScript = [
  flag(),
  front(),
  size(48),
  gotoxy(0, 0),
  show(),
  forever(
    size(add(46, mul(sin(mul(rep('sensing_timer'), 720)), 3))),
  ),
];

const announcerScripts = [
  [
    flag(),
    hide(),
    gotoxy(0, 0),
    sayFor('Arrow keys move. Space fires. Survive the wraiths.', 4),
  ],
  [
    b('event_whenbroadcastreceived', { MESSAGE: 'gameover' }),
    say(rep('operator_join', {
      STRING1: 'GAME OVER  -  score ',
      STRING2: v('score'),
    })),
  ],
];

/* -------------------------------------------------------------------- build */

export function fpsGame() {
  return {
    name: 'Neon Breach',
    backdrop: 'neon',
    actionLabel: 'Fire',
    variables: {
      score: 0,
      health: 5,
      _gameover: 0,
      _cool: 0,
      _px: 30,
      _py: 30,
      _dir: 90,
      _fx: 1,
      _fy: 0,
      _e1x: -210,
      _e1y: -210,
      _e2x: 210,
      _e2y: -210,
      _e3x: 210,
      _e3y: 30,
      _e4x: -210,
      _e4y: 210,
      _e1hp: 3,
      _e2hp: 3,
      _e3hp: 3,
      _e4hp: 3,
      _e1cool: 0,
      _e2cool: 0,
      _e3cool: 0,
      _e4cool: 0,
      _e1sx: 0,
      _e2sx: 0,
      _e3sx: 0,
      _e4sx: 0,
      _e1depth: 0,
      _e2depth: 0,
      _e3depth: 0,
      _e4depth: 0,
      _e1size: 0,
      _e1sight: 0,
      _e2size: 0,
      _e2sight: 0,
      _e3size: 0,
      _e3sight: 0,
      _e4size: 0,
      _e4sight: 0,
      _col: 0,
      _ang: 0,
      _rad: 0,
      _rayX: 0,
      _rayY: 0,
      _mx: 0,
      _my: 0,
      _ddx: 0,
      _ddy: 0,
      _sdx: 0,
      _sdy: 0,
      _stepX: 0,
      _stepY: 0,
      _hit: 0,
      _wall: 0,
      _dist: 0,
      _side: 0,
      _guard: 0,
      _lit: 0,
      _h: 0,
      _sx: 0,
      _nx: 0,
      _ny: 0,
      _cx: 0,
      _cy: 0,
      _dx: 0,
      _dy: 0,
      _depth: 0,
      _efx: 0,
      _efy: 0,
      _ey: 0,
      _spawn: 1,
      _sight: 1,
      _sstep: 0,
      _sblock: 0,
      _ssx: 0,
      _ssy: 0,
      _smx: 0,
      _smy: 0,
      _swall: 0,
    },
    lists: {
      map,
      spawnX,
      spawnY,
    },
    sprites: [
      { name: 'Director', kind: 'ghost', x: 0, y: 0, scripts: [directorScript] },
      { name: 'Raycaster', kind: 'ghost', x: 0, y: 0, scripts: [rendererScript, raycastProcedure] },
      { name: 'Wraith A', kind: 'wraith', x: 0, y: 0, scripts: [enemyScript(1), fireScript(1), sightProcedure(1)] },
      { name: 'Wraith B', kind: 'wraith', x: 0, y: 0, scripts: [enemyScript(2), fireScript(2), sightProcedure(2)] },
      { name: 'Wraith C', kind: 'wraith', x: 0, y: 0, scripts: [enemyScript(3), fireScript(3), sightProcedure(3)] },
      { name: 'Wraith D', kind: 'wraith', x: 0, y: 0, scripts: [enemyScript(4), fireScript(4), sightProcedure(4)] },
      { name: 'Blaster', kind: 'blaster', x: 112, y: -116, scripts: [blasterScript] },
      { name: 'Crosshair', kind: 'crosshair', x: 0, y: 0, scripts: [crosshairScript] },
      { name: 'Announcer', kind: 'ghost', x: 0, y: 0, scripts: announcerScripts },
    ],
  };
}
