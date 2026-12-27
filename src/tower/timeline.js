// 营造工序时间轴：8 道工序，每道工序内的构件按营造先后错峰出现
// 只负责"可见性 / 出现进度"，与拆解控制器完全解耦
import * as THREE from 'three';

export const STEPS = [
  { key: '台基', title: '台基石作', desc: '夯土筑基，石砌台明。台基高约 4 m，下层方形、上层八角，四面设阶，承托全塔柱网。' },
  { key: '立柱', title: '立柱', desc: '先立副阶檐柱，再立塔身外槽柱与内槽柱。柱身微向内倾（侧脚），三层柱网套成"筒中筒"。' },
  { key: '铺作', title: '铺作（斗拱）', desc: '柱头置栌斗，逐跳施华栱、下昂。一层用七铺作双抄双下昂，向上逐层递减为五铺作、四铺作。' },
  { key: '梁枋', title: '梁枋平坐', desc: '柱间施阑额、普拍枋，内外柱间以乳栿相连。暗层加交叉斜撑形成刚性层，上铺楼板，承平坐。' },
  { key: '屋面', title: '屋面瓦作', desc: '各层施八角腰檐，翼角起翘。椽上铺望板、苫背、瓦瓦；腰檐与平坐栏杆相间，成"明五暗四"之势。' },
  { key: '装修', title: '门窗装修', desc: '各层外槽柱间装格扇门，格心作步步锦；一层塔身外周砌筑厚约 2.6 m 的土坯墙。' },
  { key: '塔刹', title: '塔刹', desc: '五层顶作八角攒尖，上立铁刹：刹座、覆钵、刹杆、相轮、宝盖、仰月、宝珠，通高约 10 m。' },
  { key: '彩绘', title: '彩绘告成', desc: '梁枋铺作施彩绘，斗用朱、栱用石绿。辽清宁二年（1056）落成，历九百余年，是世界现存最高大的木结构楼阁式塔。' },
];

export class TimelineController {
  constructor(model, steps = STEPS) {
    this.model = model;
    this.steps = steps;
    this.value = 0;
  }

  set(v) {
    v = THREE.MathUtils.clamp(v, 0, this.steps.length - 1);
    this.value = v;
    const now = performance.now() / 1000;
    const stagger = 0.012;
    for (const c of this.model.components) {
      const target = c.step <= v + 1e-6 ? 1 : 0;
      if (target !== c.target) {
        c.target = target;
        c.from = c.a;
        // 出现：自下而上；撤去：自上而下
        c.t0 = now + (target ? c.order : c.maxOrder - c.order) * stagger;
      }
    }
    this.model.setPaint(v >= this.steps.length - 1 - 1e-6);
  }

  stepIndex() {
    return Math.min(this.steps.length - 1, Math.floor(this.value + 1e-6));
  }
}
