// 参数化斗拱（铺作）生成器
// 以《营造法式》材分制为模数：1 材 = 15 分°，足材 = 21 分°（材 + 架）
// 栌斗高 20 分°（耳 8 / 平 8 / 欹 4），栱坐入斗口，故栱底距斗底 12 分°
// 华栱为足材（21），泥道栱 / 慢栱 / 令栱为单材（15），每跳跳距 30 分°
import { GRADE_NAMES, gradeName, puName } from './cailfen.js';

export { GRADE_NAMES, gradeName, puName };

/**
 * @param {number} fen     1 分° 的实际长度（米）
 * @param {number} hua     华栱（水平出跳）层数
 * @param {number} ang     下昂（斜置出跳）层数
 * @param {number} slope   下昂斜率（每向前 1 分° 下降的分° 数）
 */
export function buildDougong({ fen, hua = 1, ang = 0, slope = 0.25 }) {
  const parts = [];
  const Y0 = 12;
  const box = (name, w, h, d, x, y, z, tone = 'gong', rx = 0) =>
    parts.push({ name, size: [w * fen, h * fen, d * fen], pos: [x * fen, y * fen, z * fen], tone, rx });
  // 斗 = 斗身（欹 + 平）+ 斗耳；栱自斗耳间穿过
  const dou = (name, w, x, yBottom, z) => {
    box(name, w, 6, w, x, yBottom + 3, z, 'dou');
    box(name, w, 4, w, x, yBottom + 8, z, 'dou');
  };
  const yTop = (k) => Y0 + 21 * k;   // 第 k 跳构件底高
  const seat = (k) => (k < 0 ? 0 : 30 * (k + 1)); // 第 k 跳跳距

  // 栌斗：底（欹）、身（平）、四角斗耳
  box('栌斗·斗底', 24, 4, 24, 0, 2, 0, 'dou');
  box('栌斗·斗身', 32, 8, 32, 0, 8, 0, 'dou');
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) box('栌斗·斗耳', 11, 8, 11, sx * 10.5, 16, sz * 10.5, 'dou');
  }

  const kinds = [...Array(hua).fill('hua'), ...Array(ang).fill('ang')];
  const n = kinds.length;
  let last = { y: Y0 };
  kinds.forEach((kind, k) => {
    const yT = yTop(k);
    const z = seat(k);
    if (kind === 'hua') {
      const zc = seat(k - 1);
      box(k === 0 ? '华栱（头跳）' : `华栱（第${k + 1}跳）`, 10, 21, 72, 0, yT + 10.5, zc);
      dou('交互斗', 18, 0, yT + 15, z);
      if (k === 0) dou('交互斗', 18, 0, yT + 15, -30);
      last = { y: yT + 21, kind };
    } else {
      const theta = Math.atan(slope);
      const c = Math.cos(theta);
      const zc = seat(k - 1) + 17;
      // 昂身：尾伸入内 36 分°，头伸出本跳 40 分°；底面在该跳座位处与华栱同高
      box('下昂', 10, 15, 106 / c, 0, yT - 17 * slope + 7.5 / c, zc, 'ang', theta);
      last = { y: yT - 30 * slope + 15 / c, kind };
    }
  });

  // 令栱与跳头散斗（承挑檐枋）
  const zl = seat(n - 1);
  box('令栱', 72, 15, 10, 0, last.y + 7.5, zl);
  dou('散斗', 14, -30, last.y + 15, zl);
  dou('散斗', 14, 30, last.y + 15, zl);

  // 泥道栱（第一层）与慢栱（其上各层），沿柱头方向，被出跳构件分为两半
  for (const sx of [-1, 1]) {
    box('泥道栱', 26, 15, 10, sx * 18, Y0 + 7.5, 0);
    dou('散斗', 14, sx * 26, Y0 + 15, 0);
  }
  for (let L = 1; L < n; L++) {
    const y = Y0 + 21 * L;
    for (const sx of [-1, 1]) {
      box('慢栱', 41, 15, 10, sx * 25.5, y + 7.5, 0);
      dou('散斗', 14, sx * 41, y + 15, 0);
    }
  }

  // 以下尺寸均已换算为米
  const eaveY = (last.y + 15) * fen;        // 挑檐枋底
  const fangY = (Y0 + 21 * n) * fen;        // 柱头枋底
  return {
    parts, fen, hua, ang,
    jumps: n,
    name: puName(n),
    eaveY, fangY,
    fangH: 15 * fen,
    tiaoZ: zl * fen,                                             // 最外跳跳距（挑檐枋位置）
    outZ: (kinds[n - 1] === 'ang' ? zl + 40 : zl + 9) * fen,     // 铺作向外悬挑极值
    height: fangY + 15 * fen,
    grade: gradeName(fen),
  };
}
