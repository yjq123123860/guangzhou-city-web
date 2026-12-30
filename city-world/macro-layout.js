/* ============================================================================
   珠江入海 · 宏大三角洲地图
   只放“大地图”级别的坐标、分区和产业节点，不描述单体建筑。
   ========================================================================== */

export const WORLD = {
  size: 160,
  seaLevel: 0,
  camFar: 720
};

/* 八个产业节点：保持真实相对方位，距离按大地图构图压缩 */
/* lat/lon used only for the HUD coordinate readout, not for world placement. */
export const NODES = [
  { id: 'csair',    x: -27, z: -30, lat: 23.3863, lon: 113.3023, index: '01', region: '白云机场' },
  { id: 'netease',  x:  18, z:  -7, lat: 23.1287, lon: 113.3677, index: '02', region: '天河软件园' },
  { id: 'wechat',   x:  -3, z:  10, lat: 23.1011, lon: 113.3198, index: '03', region: 'TIT创意园' },
  { id: 'wanglaoji',x:  14, z:  27, lat: 22.7958, lon: 113.5296, index: '04', region: '南沙' },
  { id: 'xpeng',    x:  14, z: -16, lat: 23.1619, lon: 113.3794, index: '05', region: '天河·岑村' },
  { id: 'aion',     x:  24, z:  12, lat: 23.0241, lon: 113.4834, index: '06', region: '番禺·石楼' },
  { id: 'miniso',   x: -16, z:   8, lat: 23.0746, lon: 113.2183, index: '07', region: '白鹅潭' },
  { id: 'shein',    x:   8, z:  17, lat: 23.0076, lon: 113.3457, index: '08', region: '番禺·南村' }
];

/* 地图上的地理注记，弱于产业节点 */
export const REGION_LABELS = [
  { text: '白云山', en: 'BAIYUN MOUNTAIN', x: -8, z: -27, kind: 'mountain' },
  { text: '珠江新城', en: 'ZHUJIANG NEW TOWN', x: 4, z: -8, kind: 'city' },
  { text: '琶洲', en: 'PAZHOU', x: 18, z: 4, kind: 'city' },
  { text: '海珠', en: 'HAIZHU', x: -11, z: 16, kind: 'city' },
  { text: '南沙港', en: 'NANSHA PORT', x: 31, z: 33, kind: 'port' }
];

/* 城市组团：只给体量、密度和气质，不生成“主角楼” */
export const DISTRICTS = [
  { id: 'cbd', center: [2, -4], radius: 10.5, count: 420, minH: 1.2, maxH: 7.6, style: 'cbd',
    colors: ['#e9e2d2', '#b8cec4', '#c9b795', '#8fa9a2', '#ddd1bc'] },
  /* Reserved for the hand-built Tianhe / Tiyu Xilu layer: no generic boxes. */
  { id: 'tianhe', center: [4, -27], radius: 9, count: 0, minH: 1, maxH: 1, style: 'cbd',
    colors: ['#d8d2c2'] },
  { id: 'tiyuxilu', center: [4, -17], radius: 5.5, count: 0, minH: 1, maxH: 1, style: 'town',
    colors: ['#d8d2c2'] },
  { id: 'pazhou', center: [16, 5], radius: 7.5, count: 230, minH: .8, maxH: 4.2, style: 'town',
    colors: ['#ded4c0', '#c0b195', '#a8b8ad', '#d9c6a7'] },
  { id: 'haizhu', center: [0, 13], radius: 9, count: 240, minH: .8, maxH: 3.6, style: 'town',
    colors: ['#ded8c6', '#bdc9b8', '#cbb89a', '#aebdb3'] },
  { id: 'baietan', center: [-20, 7], radius: 8.5, count: 250, minH: .7, maxH: 3.6, style: 'town',
    colors: ['#e0d3bd', '#c6b79a', '#b6a788', '#d8c8ae'] },
  { id: 'science', center: [-11, -19], radius: 9, count: 230, minH: .9, maxH: 3.4, style: 'tech',
    colors: ['#d9dfd2', '#aebfb1', '#c7c2a9', '#e4ddcb'] },
  { id: 'huangpu', center: [24, -10], radius: 8, count: 210, minH: .8, maxH: 3.8, style: 'industry',
    colors: ['#cdc3aa', '#b7b5a5', '#d6b78f', '#a9b0a2'] },
  { id: 'panyu', center: [28, 8], radius: 8.5, count: 220, minH: .7, maxH: 3.0, style: 'town',
    colors: ['#dbcdb5', '#c5b79c', '#b9c1ae', '#e2d6bf'] },
  { id: 'university', center: [-8, 15], radius: 5.5, count: 130, minH: .5, maxH: 1.8, style: 'campus',
    colors: ['#d9d9c4', '#b8c4a9', '#c7b99d'] },
  { id: 'nansha', center: [14, 27], radius: 9, count: 220, minH: .7, maxH: 3.4, style: 'port',
    colors: ['#c8c5b5', '#b2b6a8', '#d6c09d', '#9eaaa1'] },
  { id: 'port', center: [30, 32], radius: 8, count: 150, minH: .4, maxH: 2.1, style: 'port',
    colors: ['#c3c6ba', '#b5b1a1', '#d0b58d', '#a9b3a8'] },
  { id: 'airport', center: [-25, -31], radius: 10, count: 70, minH: .4, maxH: 1.3, style: 'airport',
    colors: ['#d5d3c4', '#bfc1b3', '#d9c9ad'] },
  { id: 'southtown', center: [-3, 25], radius: 7, count: 160, minH: .6, maxH: 2.6, style: 'town',
    colors: ['#dfd2ba', '#c9b99c', '#b9c0ad'] }
];

/* 珠江主河道：自西北向东南入海 */
export const RIVER = [
  [-60, -40], [-50, -31], [-40, -25], [-31, -19], [-23, -11],
  [-14, -5], [-5, 0], [3, 4], [9, 9], [14, 16], [19, 24],
  [25, 34], [33, 45], [44, 58]
];

/* 只保留珠江主河道；原先两条大支流已填成城市建设用地。 */
export const BRANCHES = [];