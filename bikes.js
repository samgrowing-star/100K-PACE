// Styling values in millimetres for our shared rider rig. See docs/bikes.md.
export const bikes = [
  ['VAN RYSEL', 'RCR-F S', 'f6f9ff', 75, 86, 51, 376, 477, 63, 52, 0, 0, 'base'],
  ['SPECIALIZED', 'S-Works Venge', 'b51d39', 72, 87, 63, 361, 471, 57, 64, -3, 3, 'sweep'],
  ['TREK', 'Madone Gen 8', 'ed393d', 69, 79, 67, 352, 464, 57, 51, 4, 5, 'flow'],
  ['CANYON', 'Aeroad CFR', '97d4e6', 80, 91, 59, 351, 481, 71, 62, -2, -3, 'split'],
  ['GIANT', 'Propel Advanced SL', '2c6eee', 71, 87, 56, 383, 462, 60, 50, -5, 8, 'edge'],
  ['CERVÉLO', 'S5', 'fadd39', 90, 103, 77, 332, 467, 88, 65, 3, -3, 'wing'],
  ['MERIDA', 'Reacto', '43c8ae', 78, 89, 59, 354, 474, 57, 60, -4, 6, 'split'],
  ['SCOTT', 'Foil RC', '6356ac', 82, 88, 72, 345, 469, 69, 58, 5, -7, 'tail'],
  ['PINARELLO', 'Dogma F', 'b2b7bc', 72, 76, 52, 369, 482, 71, 50, 5, 4, 'onda'],
  ['FACTOR', 'Ostro VAM', 'e89ec5', 74, 86, 60, 361, 466, 63, 48, -4, -2, 'scoop'],
  ['COLNAGO', 'Y1Rs', 'ef3835', 83, 93, 78, 312, 433, 76, 64, 4, 5, 'y'],
  ['BMC', 'Teammachine R 01', 'c4e1ee', 82, 90, 63, 347, 453, 80, 58, 3, 6, 'wide'],
  ['BIANCHI', 'Oltre RC', '63e8d3', 78, 87, 70, 340, 462, 73, 60, -6, -4, 'vent'],
  ['ORBEA', 'Orca Aero', 'ed7430', 84, 91, 68, 357, 476, 72, 64, -5, -6, 'box'],
  ['CANNONDALE', 'SystemSix', 'cbec55', 76, 89, 59, 365, 457, 71, 62, 0, -7, 'edge'],
  ['RIDLEY', 'Noah Fast', '8d323f', 87, 100, 74, 338, 464, 90, 64, 0, 8, 'vent'],
  ['CUBE', 'Litening AERO', '719cec', 81, 91, 67, 359, 480, 75, 60, 4, 5, 'wide'],
  ['LOOK', '795 Blade RS', 'fcfaf1', 72, 81, 58, 366, 460, 67, 52, -3, 8, 'bands'],
  ['WINSPACE', 'T1550', '794dda', 78, 88, 71, 348, 477, 66, 60, -4, 3, 'split'],
  ['BH', 'Aerolight', 'cf343f', 77, 90, 63, 359, 469, 69, 61, -1, 8, 'scoop'],
  ['SPECIALIZED', 'Tarmac SL8', 'f3e7ca', 65, 76, 44, 385, 451, 50, 49, 3, 0, 'nose'],
].map(([brand, model, paint, base, top, seat, stay, height, fork, rim, reach, rise, style]) => ({
  brand,
  model,
  paint: '#' + paint,
  base,
  top,
  seat,
  stay,
  height,
  fork,
  rim,
  reach,
  rise,
  style,
}))
export const defaultKit = () => ({
  bike: 0,
  paint: bikes[0].paint,
  jersey: '#103668',
  helmet: '#f3f5f6',
  shoe: '#e9eff4',
  lens: '#0687a4',
  trim: '#4ae8d2',
  stickers: {},
})
export const bikeName = (k) => {
  const b = bikes[k?.bike] || bikes[0]
  return b.brand + ' ' + b.model
}
export const stickers =
  'bolt mountain flame trophy rocket crown meteor sun snowflake clover heart rainbow wind feather skull cherry fish plant cat paw atom yin-yang ghost bike butterfly sparkles moon-stars star diamond balloon'.split(
    ' ',
  )
export const labels =
  '闪电 山峰 火焰 奖杯 火箭 皇冠 流星 太阳 雪花 幸运草 爱心 彩虹 风 羽毛 骷髅 樱桃 鱼 新芽 猫 爪印 原子 太极 幽灵 骑行 蝴蝶 星光 月亮 星星 钻石 热气球'.split(
    ' ',
  )
export function badge(item) {
  const key = stickers.includes(item?.key) ? item.key : null
  if (!key) return ''
  const color = /^#[a-f0-9]{6}$/i.test(item.color) ? item.color : '#4ae8d2'
  const icon = ICONS[key].replace(/<svg[^>]*>/, '').replace('</svg>', '')
  const ink =
    parseInt(color.slice(1, 3), 16) * 0.299 +
      parseInt(color.slice(3, 5), 16) * 0.587 +
      parseInt(color.slice(5), 16) * 0.114 >
    150
      ? '#081629'
      : '#ffffff'
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 32 32"><circle cx="16" cy="16" r="15" stroke="white" stroke-width="1" fill="' +
    color +
    '"/><g transform="translate(4 4)" fill="none" stroke="' +
    ink +
    '" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
    icon +
    '</g></svg>'
  )
}
export const badgeURL = (item) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(badge(item))
