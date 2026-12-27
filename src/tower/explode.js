// 结构拆解：连续滑块 → 6 个层级依次剥离（塔刹 → 屋面 → 平坐/装修 → 铺作 → 梁枋 → 柱网）
// 与时间轴完全独立：任意营造阶段都可进入任意拆解深度
export const EXPLODE_STAGES = ['塔刹', '屋面', '平坐 · 装修', '铺作', '梁枋', '柱网'];

export class ExplodeController {
  constructor(model) {
    this.model = model;
    this.value = 0;
  }

  set(x) {
    this.value = Math.max(0, Math.min(1, x));
    this.model.setExplode(this.value);
  }

  // 当前正在剥离（或已剥离）的层级索引集合，供 HUD 高亮
  activeStages() {
    const out = [];
    EXPLODE_STAGES.forEach((_, s) => {
      const f = (this.value * 7 - s - 0.3) / 1.5;
      if (f > 0.03) out.push(s);
    });
    return out;
  }
}
