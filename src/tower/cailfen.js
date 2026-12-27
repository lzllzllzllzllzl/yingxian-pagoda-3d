// 《营造法式》材分制工具：八等材、铺作命名

// 八等材：材广（寸）。宋 1 寸 ≈ 3.12 cm
export const GRADES = [9, 8.25, 7.5, 7.2, 6.6, 6, 5.25, 4.5];
export const GRADE_NAMES = ['一', '二', '三', '四', '五', '六', '七', '八'];
export const CUN_M = 0.0312;

/** 由 1 分° 的实际长度推算材等 */
export function gradeName(fen) {
  const caiM = fen * 15;              // 材高（米）
  let best = 0, bd = Infinity;
  GRADES.forEach((cun, i) => {
    const d = Math.abs(cun * CUN_M - caiM);
    if (d < bd) { bd = d; best = i; }
  });
  return GRADE_NAMES[best] + '等材';
}

/** 铺作命名：出跳数 n → (n + 3) 铺作 */
export function puName(n) {
  const CN = ['四', '五', '六', '七', '八', '九'];
  return `${CN[Math.min(n, 6) - 1] || n}铺作`;
}

export function fmt(n, digits = 2) {
  return Number(n.toFixed(digits)).toString();
}
