// 20 枚原创 32×32 SVG 图块（夜仓主题）。全部为矢量、内联字符串，运行时零第三方素材与字体。
// 规则：
//  - 静态地块（9）：wall / floor / goal / ice_a / ice_b / conveyor_{up,down,left,right}
//  - 叠加物（11）：box / box_on_goal / box_on_ice / player_{dir} ×4 / player_on_goal_{dir} ×4
//  - 每个图块只含纯色与基本图形，不引用外部 URL / 字体 / 滤镜，可在 Canvas 2D 中直接栅格化。

export const TILE_NAMES = [
  'wall',
  'floor',
  'goal',
  'ice_a',
  'ice_b',
  'conveyor_up',
  'conveyor_down',
  'conveyor_left',
  'conveyor_right',
  'box',
  'box_on_goal',
  'box_on_ice',
  'player_up',
  'player_down',
  'player_left',
  'player_right',
  'player_on_goal_up',
  'player_on_goal_down',
  'player_on_goal_left',
  'player_on_goal_right',
] as const;

export type TileName = (typeof TILE_NAMES)[number];

const SVG_OPEN = '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">';
const close = (inner: string): string => `${SVG_OPEN}${inner}</svg>`;

// ---------- 静态地块 ----------

const WALL = close(
  [
    '<rect width="32" height="32" fill="#141c2e"/>',
    '<rect x="0" y="0" width="32" height="15" fill="#44557a"/>',
    '<rect x="0" y="17" width="32" height="15" fill="#3a4a6c"/>',
    '<rect x="15" y="0" width="2" height="15" fill="#141c2e"/>',
    '<rect x="7" y="17" width="2" height="15" fill="#141c2e"/>',
    '<rect x="23" y="17" width="2" height="15" fill="#141c2e"/>',
    '<rect x="0" y="0" width="32" height="2" fill="#5d73a1"/>',
    '<rect x="0" y="15" width="32" height="2" fill="#141c2e"/>',
    '<rect x="0" y="30" width="32" height="2" fill="#0f1524"/>',
  ].join(''),
);

const FLOOR = close(
  [
    '<rect width="32" height="32" fill="#162036"/>',
    '<rect x="1" y="1" width="30" height="30" rx="3" fill="#1d2a44"/>',
    '<path d="M4 4h3M25 4h3M4 25h3M25 25h3" stroke="#2c3d63" stroke-width="1.2" stroke-linecap="round"/>',
    '<rect x="1" y="1" width="30" height="1.5" fill="#243454"/>',
  ].join(''),
);

const GOAL = close(
  [
    '<rect width="32" height="32" fill="#162036"/>',
    '<rect x="1" y="1" width="30" height="30" rx="3" fill="#1d2a44"/>',
    '<circle cx="16" cy="16" r="10.5" fill="#2a2a1c" fill-opacity="0.55"/>',
    '<circle cx="16" cy="16" r="10" fill="none" stroke="#f5b942" stroke-width="2.2"/>',
    '<circle cx="16" cy="16" r="5.6" fill="none" stroke="#ffd166" stroke-width="1.4" stroke-dasharray="2.4 2.4"/>',
    '<path d="M16 11.2l4.2 4.8-4.2 4.8-4.2-4.8z" fill="#ffd166"/>',
  ].join(''),
);

function ice(base: string, facet: string, streak: string, variant: 'a' | 'b'): string {
  const cracks =
    variant === 'a'
      ? `<path d="M5 22l6-8 5 3 6-9" fill="none" stroke="${streak}" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" opacity="0.85"/>`
      : `<path d="M26 8l-7 7 3 6-6 6" fill="none" stroke="${streak}" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" opacity="0.85"/>`;
  return close(
    [
      '<rect width="32" height="32" fill="#162036"/>',
      `<rect x="1" y="1" width="30" height="30" rx="3" fill="${base}"/>`,
      `<path d="M2 20L20 2h8L4 30H2z" fill="${facet}" fill-opacity="0.55"/>`,
      '<path d="M3 8l5-5M3 14l10-11" stroke="#ffffff" stroke-width="1.3" stroke-linecap="round" opacity="0.7"/>',
      cracks,
      '<rect x="1" y="1" width="30" height="30" rx="3" fill="none" stroke="#e4f6ff" stroke-width="1.4" opacity="0.9"/>',
    ].join(''),
  );
}

const ICE_A = ice('#8fd0f2', '#c8ecff', '#ffffff', 'a');
const ICE_B = ice('#7cc4ea', '#b7e4ff', '#f0fbff', 'b');

// 传送带：深色带面 + 钢轨 + 黄色双箭头（箭头指向传送方向）
const CONV_ANGLE: Record<'up' | 'down' | 'left' | 'right', number> = {
  right: 0,
  down: 90,
  left: 180,
  up: 270,
};

function conveyor(dir: 'up' | 'down' | 'left' | 'right'): string {
  const a = CONV_ANGLE[dir];
  return close(
    [
      '<rect width="32" height="32" fill="#101828"/>',
      '<rect x="1" y="1" width="30" height="30" rx="3" fill="#233150"/>',
      '<rect x="2" y="5" width="28" height="2.4" fill="#4d6390"/>',
      '<rect x="2" y="24.6" width="28" height="2.4" fill="#4d6390"/>',
      `<g transform="rotate(${a} 16 16)">`,
      '<rect x="3.5" y="8" width="25" height="16" rx="2" fill="#2b3c60"/>',
      '<path d="M7 10.5L13 16l-6 5.5M14 10.5L20 16l-6 5.5M21 10.5L27 16l-6 5.5" fill="none" stroke="#ffd166" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
      '</g>',
      '<circle cx="4.5" cy="4.5" r="1.1" fill="#93b4e8"/><circle cx="27.5" cy="27.5" r="1.1" fill="#93b4e8"/>',
    ].join(''),
  );
}

const CONVEYOR_UP = conveyor('up');
const CONVEYOR_DOWN = conveyor('down');
const CONVEYOR_LEFT = conveyor('left');
const CONVEYOR_RIGHT = conveyor('right');

// ---------- 箱子（透明背景叠加物） ----------

function crateBody(outer: string, inner: string, dark: string, light: string): string {
  return [
    `<rect x="4" y="4" width="24" height="24" rx="3" fill="${outer}"/>`,
    `<rect x="6" y="6" width="20" height="20" rx="2" fill="${inner}"/>`,
    `<path d="M6 11h20M6 21h20M11 6v20M21 6v20" stroke="${dark}" stroke-width="1" opacity="0.55"/>`,
    `<path d="M6 6l20 20M26 6L6 26" stroke="${dark}" stroke-width="1.6" opacity="0.6"/>`,
    `<rect x="4" y="4" width="24" height="24" rx="3" fill="none" stroke="${light}" stroke-width="1.6"/>`,
    `<rect x="11" y="11" width="10" height="10" rx="1.5" fill="${outer}"/>`,
    `<path d="M13 13h6v6h-6z" fill="none" stroke="${light}" stroke-width="1.2" opacity="0.85"/>`,
  ].join('');
}

const BOX = close(crateBody('#b06526', '#d98a3f', '#7a4216', '#f3b567'));

const BOX_ON_GOAL = close(
  [
    '<circle cx="16" cy="16" r="14.5" fill="#ffd166" fill-opacity="0.28"/>',
    crateBody('#b06526', '#e59a4d', '#7a4216', '#ffe08a'),
    '<circle cx="25.5" cy="25.5" r="6" fill="#15803d" stroke="#ffffff" stroke-width="1.2"/>',
    '<path d="M22.8 25.6l2 2 3-4.2" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  ].join(''),
);

const BOX_ON_ICE = close(
  [
    crateBody('#3f7ca8', '#6fb3dd', '#24506e', '#e6f7ff'),
    '<path d="M5 9l1.2 2.4L8.6 12.6 6.2 13.8 5 16.2 3.8 13.8 1.4 12.6l2.4-1.2z" fill="#ffffff" opacity="0.95"/>',
    '<path d="M27 20l.8 1.6 1.6.8-1.6.8-.8 1.6-.8-1.6-1.6-.8 1.6-.8z" fill="#ffffff" opacity="0.95"/>',
    '<path d="M8 24.5h5M19.5 7.5h4.5" stroke="#ffffff" stroke-width="1.4" stroke-linecap="round" opacity="0.9"/>',
  ].join(''),
);

// ---------- 玩家（透明背景叠加物；基准朝下，其余方向旋转） ----------

const PLAYER_ROT: Record<'up' | 'down' | 'left' | 'right', number> = {
  down: 0,
  left: 90,
  up: 180,
  right: 270,
};

function player(dir: 'up' | 'down' | 'left' | 'right', onGoal: boolean): string {
  const ring = onGoal
    ? '<circle cx="16" cy="16" r="14.6" fill="none" stroke="#ffd166" stroke-width="2.2"/><circle cx="16" cy="16" r="14.6" fill="#ffd166" fill-opacity="0.14"/>'
    : '';
  // 基准：面朝下（+y 方向）：安全帽在下沿有面罩，胸前有向下指示的三角
  const body = [
    '<ellipse cx="16" cy="27.2" rx="8.4" ry="2.4" fill="#000000" opacity="0.35"/>',
    '<rect x="8.5" y="14.5" width="15" height="12.5" rx="4" fill="#f59f0b"/>',
    '<rect x="11" y="17" width="10" height="2.2" rx="1.1" fill="#fff7cf"/>',
    '<rect x="11" y="21.4" width="10" height="2.2" rx="1.1" fill="#fff7cf"/>',
    '<path d="M12.5 15.2l3.5 4 3.5-4" fill="none" stroke="#7c3d06" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>',
    '<circle cx="16" cy="10.2" r="6.2" fill="#ffe08a" stroke="#b45309" stroke-width="1.5"/>',
    '<rect x="10.6" y="10.2" width="10.8" height="4.4" rx="1.8" fill="#0f2a4a"/>',
    '<rect x="12.6" y="11.4" width="2.6" height="1.2" rx="0.6" fill="#7dd3fc"/>',
    '<rect x="16.8" y="11.4" width="2.6" height="1.2" rx="0.6" fill="#7dd3fc"/>',
    '<path d="M16 27.4l-2.6 2.6h5.2z" fill="#ffd166"/>',
  ].join('');
  return close(
    [
      ring,
      `<g transform="rotate(${PLAYER_ROT[dir]} 16 16)">`,
      body,
      '</g>',
    ].join(''),
  );
}

const PLAYER_UP = player('up', false);
const PLAYER_DOWN = player('down', false);
const PLAYER_LEFT = player('left', false);
const PLAYER_RIGHT = player('right', false);
const PLAYER_ON_GOAL_UP = player('up', true);
const PLAYER_ON_GOAL_DOWN = player('down', true);
const PLAYER_ON_GOAL_LEFT = player('left', true);
const PLAYER_ON_GOAL_RIGHT = player('right', true);

export const TILE_SVGS: Record<TileName, string> = {
  wall: WALL,
  floor: FLOOR,
  goal: GOAL,
  ice_a: ICE_A,
  ice_b: ICE_B,
  conveyor_up: CONVEYOR_UP,
  conveyor_down: CONVEYOR_DOWN,
  conveyor_left: CONVEYOR_LEFT,
  conveyor_right: CONVEYOR_RIGHT,
  box: BOX,
  box_on_goal: BOX_ON_GOAL,
  box_on_ice: BOX_ON_ICE,
  player_up: PLAYER_UP,
  player_down: PLAYER_DOWN,
  player_left: PLAYER_LEFT,
  player_right: PLAYER_RIGHT,
  player_on_goal_up: PLAYER_ON_GOAL_UP,
  player_on_goal_down: PLAYER_ON_GOAL_DOWN,
  player_on_goal_left: PLAYER_ON_GOAL_LEFT,
  player_on_goal_right: PLAYER_ON_GOAL_RIGHT,
};

/** 背景层图块选择：按静态地块字符决定（与实体无关） */
export function backgroundTileName(tile: string, r: number, c: number): TileName {
  switch (tile) {
    case '#':
      return 'wall';
    case 'G':
      return 'goal';
    case '~':
      return (r + c) % 2 === 0 ? 'ice_a' : 'ice_b';
    case '^':
      return 'conveyor_up';
    case 'v':
      return 'conveyor_down';
    case '<':
      return 'conveyor_left';
    case '>':
      return 'conveyor_right';
    default:
      return 'floor';
  }
}

/** 实体层图块选择：玩家优先于箱子；叠加在目标/冰面上时切换对应变体 */
export function entityTileName(kind: 'player' | 'box', facing: 'U' | 'D' | 'L' | 'R', tile: string): TileName {
  const dirWord = ({ U: 'up', D: 'down', L: 'left', R: 'right' } as const)[facing];
  if (kind === 'player') {
    return tile === 'G' ? (`player_on_goal_${dirWord}` as TileName) : (`player_${dirWord}` as TileName);
  }
  if (tile === 'G') return 'box_on_goal';
  if (tile === '~') return 'box_on_ice';
  return 'box';
}
