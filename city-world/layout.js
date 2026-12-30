/* ============================================================================
   广州企业集群沙盘 · 共享主题与布局
   —— 色板 / 企业数据 / 街区坐标都集中在这里，改一处全场景生效
   ========================================================================== */

/* ---- 1.4 色板（低饱和暖城市 + 唯一强调色绿） ---- */
export const PALETTE = {
  sea: '#284e5a',
  sand: '#b5a88a',
  ground: '#817c67',
  road: '#4b5050',
  line: '#f5f0e6',

  /* 唯一强调色：只给中央穹顶、发光圆环与选中态 */
  green: '#10c37d',
  greenGlow: '#2effa8',

  /* 楼群基调 */
  brick: '#a0524d',
  coral: '#e8a590',
  sandTone: '#d9c9a8',
  cream: '#eceae4',

  /* 主角楼主色（按提示词 2.2 表） */
  wechat: '#10c37d',
  wanglaoji: '#d0342c',
  xpeng: '#2b2f36',
  aion: '#4a90d9',
  miniso: '#e60012',
  shein: '#111111',
  csair: '#1f6bb4',
  netease: '#d43c33',

  /* 细节 */
  gold: '#d4af37',
  silver: '#c0c4c8',
  concrete: '#cfc8bd',
  tree: '#3e5640',
  park: '#556749',
  plaza: '#a59883',
  glass: '#7fa9c9'
};

/* 楼群基调的混布比例（1.4 表要求"按比例混布"） */
export const FILL_TONES = [
  { color: PALETTE.cream, weight: 34 },
  { color: PALETTE.sandTone, weight: 26 },
  { color: PALETTE.coral, weight: 20 },
  { color: PALETTE.brick, weight: 20 }
];

/* ---- 沙盘本体尺寸（1.1 节：约 240×180） ---- */
export const LAYOUT = {
  plateW: 300,
  plateD: 300,
  plateR: 46,
  plateDepth: 11,
  shore: 7, // 沙滩环宽度
  seaY: -3.8,

  cell: 30, // 街区步距
  road: 9, // 主街宽度
  lane: 6, // 次级街宽度

  plazaR: 33, // 中央广场半径
  ringRoadR: 38, // 广场环路半径
  ringRoadW: 11,
  ringGlowR: 27, // 地面发光跑道半径

  lotHalf: 19, // 主角楼用地半边长（46×46 总部街区）
  domeR: 24,
  domeH: 21,

  /* 可建范围（超出就是沙滩/水面） */
  buildX: 130,
  buildZ: 130
};

/* 网格线位置：街区被道路切分 → 单元中心点 */
LAYOUT.roadX = LAYOUT.roadZ = [-120, -90, -60, -30, 0, 30, 60, 90, 120];
LAYOUT.cellX = LAYOUT.cellZ = [-135, -105, -75, -45, -15, 15, 45, 75, 105, 135];

export const PARKS = [[45,-15],[-45,15],[105,45],[-75,-105],[-105,75]];

/* ---- 8 栋主角楼（7 栋塔 + 中央穹顶；亿航为第二梯队停机坪） ---- */
export const COMPANIES = {
  wechat: {
    name: '微信',
    en: 'WeChat',
    color: PALETTE.wechat,
    logo: 'assets/logos/wechat.png',
    plate: '#ffffff',
    desc: '从一个对话框出发，长成连接十亿人的数字生活基础设施。这里把它做成一座会呼吸的穹顶。',
    tags: ['社交 · 12 亿用户', '生态平台']
  },
  wanglaoji: {
    name: '王老吉',
    en: 'WANG LAO JI',
    color: PALETTE.wanglaoji,
    logo: 'assets/logos/wanglaoji.png',
    plate: '#7d1a14',
    desc: '一罐凉茶，从岭南街巷走到全国货架，成为几代人的夏日记忆。罐身金环是它的年轮。',
    tags: ['消费 · 190 年', '凉茶']
  },
  xpeng: {
    name: '小鹏汽车',
    en: 'XPENG',
    color: PALETTE.xpeng,
    logo: 'assets/logos/xpeng.svg',
    plate: '#ffffff',
    desc: '以智能驾驶为核心，把出行工具做成可以持续进化的移动终端。两片斜板咬合成一个 X。',
    tags: ['智能汽车 · 量产交付', '自动驾驶']
  },
  aion: {
    name: '广汽埃安',
    en: 'GAC AION',
    color: PALETTE.aion,
    logo: 'assets/logos/aion.png',
    plate: '#ffffff',
    desc: '从传统制造走向新能源科技，用一座座智能工厂验证电动化与智造的可能。',
    tags: ['新能源 · 智造', '电池科技']
  },
  miniso: {
    name: '名创优品',
    en: 'MINISO',
    color: PALETTE.miniso,
    logo: 'assets/logos/miniso.png',
    plate: '#ffffff',
    desc: '把高质价比的日常好物装进全球门店，让「好看又好用」变成一件可负担的小事。',
    tags: ['零售 · 全球门店', '生活方式']
  },
  shein: {
    name: 'SHEIN',
    en: 'SHEIN',
    color: PALETTE.shein,
    logo: 'assets/logos/shein.png',
    plate: '#ffffff',
    desc: '以数据驱动的柔性供应链，让一件时装从设计到上架只需数天，包裹从这里发往全球。',
    tags: ['跨境电商 · 敏捷供应链', '全球履约']
  },
  csair: {
    name: '南方航空',
    en: 'CHINA SOUTHERN',
    color: PALETTE.csair,
    logo: 'assets/logos/csair.png',
    plate: '#ffffff',
    desc: '以广州为枢纽，把一座城市的航线织成覆盖全球的网络，尾翼是它最容易被认出的轮廓。',
    tags: ['航空 · 枢纽', '全球航线']
  },
  netease: {
    name: '网易',
    en: 'NETEASE',
    color: PALETTE.netease,
    logo: 'assets/logos/netease.png',
    plate: '#ffffff',
    desc: '从邮箱到游戏与音乐，用长期主义打磨产品体验。整栋楼立起来，是一个八分音符。',
    tags: ['游戏 · 内容生态', '音乐']
  }
};

/* 楼座位置：每个主角楼占一个 46×46 的总部街区，落在街心十字路口上 */
export const LOT_LIST = [
  { id: 'netease', x: 0, z: -52, clickable: true, label: '北' },
  { id: 'wanglaoji', x: 56, z: -52, clickable: true, label: '东北' },
  { id: 'xpeng', x: 92, z: 12, clickable: true, label: '东' },
  { id: 'aion', x: 56, z: 52, clickable: true, label: '东南' },
  { id: 'miniso', x: 0, z: 52, clickable: true, label: '南' },
  { id: 'shein', x: -56, z: 52, clickable: true, label: '西南' },
  { id: 'csair', x: -88, z: -7, clickable: true, label: '西' },
  { id: 'ehang', x: -56, z: -52, clickable: false, label: '西北' }
];

/* ---------------- 小工具 ---------------- */
export function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

/* 角度 → 坐标：0° 正北（-z），顺时针 */
export function polar(radius, degrees, y = 0) {
  const a = (degrees * Math.PI) / 180;
  return { x: Math.sin(a) * radius, y, z: -Math.cos(a) * radius };
}

/* 朝向广场中心 */
export function facingCenter(x, z) {
  return Math.atan2(-x, -z);
}

/* 圆角矩形路径（canvas） */
export function roundRectPath(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

