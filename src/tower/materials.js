// 材质库：程序化贴图（木纹 / 瓦 / 石 / 土墙 / 格扇 / 地面）+ 世界空间三平面映射着色器
import * as THREE from 'three';

function canvasTexture(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function addNoise(g, size, amp) {
  const img = g.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * amp;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  g.putImageData(img, 0, 0);
}

const clamp = (v) => Math.max(0, Math.min(255, v | 0));

// 木纹：竖向顺纹 + 细微明暗噪声
export function woodTexture(size = 512) {
  return canvasTexture(size, (g, s) => {
    g.fillStyle = '#cdb089';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 170; i++) {
      const x = Math.random() * s;
      const w = 0.6 + Math.random() * 2.0;
      const a = 0.03 + Math.random() * 0.09;
      g.strokeStyle = `rgba(${clamp(80 + Math.random() * 40)},${clamp(50 + Math.random() * 25)},${clamp(22 + Math.random() * 10)},${a})`;
      g.lineWidth = w;
      g.beginPath();
      let xx = x;
      g.moveTo(xx, 0);
      for (let y = 0; y <= s; y += 12) {
        xx += (Math.random() - 0.5) * 5;
        g.lineTo(xx, y);
      }
      g.stroke();
    }
    for (let i = 0; i < 60; i++) {
      g.strokeStyle = `rgba(255,238,210,${0.05 + Math.random() * 0.08})`;
      g.lineWidth = 1 + Math.random() * 4;
      const x = Math.random() * s;
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + (Math.random() - 0.5) * 24, s);
      g.stroke();
    }
    addNoise(g, s, 14);
  });
}

// 筒瓦屋面：竖向瓦垄 + 横向瓦行
export function tileTexture(size = 512) {
  return canvasTexture(size, (g, s) => {
    g.fillStyle = '#6f7376';
    g.fillRect(0, 0, s, s);
    const pitch = 32;
    for (let x = 0; x < s; x += pitch) {
      const grad = g.createLinearGradient(x, 0, x + pitch, 0);
      grad.addColorStop(0, 'rgba(30,32,34,0.5)');
      grad.addColorStop(0.35, 'rgba(150,156,160,0.45)');
      grad.addColorStop(0.5, 'rgba(180,186,190,0.6)');
      grad.addColorStop(0.65, 'rgba(150,156,160,0.4)');
      grad.addColorStop(1, 'rgba(30,32,34,0.5)');
      g.fillStyle = grad;
      g.fillRect(x, 0, pitch, s);
    }
    g.fillStyle = 'rgba(25,27,29,0.5)';
    for (let y = 0; y < s; y += 64) g.fillRect(0, y, s, 4);
    addNoise(g, s, 14);
  });
}

// 条石：噪声 + 错缝砌块
export function stoneTexture(size = 512) {
  return canvasTexture(size, (g, s) => {
    g.fillStyle = '#b6ae9f';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 24; i++) {
      g.fillStyle = `rgba(${90 + Math.random() * 60 | 0},${80 + Math.random() * 50 | 0},${60 + Math.random() * 40 | 0},${0.05 + Math.random() * 0.08})`;
      g.beginPath();
      g.ellipse(Math.random() * s, Math.random() * s, 30 + Math.random() * 90, 20 + Math.random() * 60, Math.random() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
    g.strokeStyle = 'rgba(60,50,40,0.28)';
    g.lineWidth = 2;
    const row = 128;
    for (let y = 0, r = 0; y <= s; y += row, r++) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(s, y); g.stroke();
      const off = r % 2 ? 64 : 0;
      for (let x = off; x <= s; x += row) {
        g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + row); g.stroke();
      }
    }
    addNoise(g, s, 24);
  });
}

// 土坯墙
export function wallTexture(size = 512) {
  return canvasTexture(size, (g, s) => {
    g.fillStyle = '#b99c79';
    g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 36) {
      g.fillStyle = `rgba(90,65,40,${0.04 + Math.random() * 0.07})`;
      g.fillRect(0, y, s, 10 + Math.random() * 8);
    }
    g.strokeStyle = 'rgba(230,210,160,0.25)';
    g.lineWidth = 1;
    for (let i = 0; i < 400; i++) {
      const x = Math.random() * s, y = Math.random() * s;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 14, y + (Math.random() - 0.5) * 14); g.stroke();
    }
    addNoise(g, s, 30);
  });
}

// 格扇门：木框 + 纸面 + 步步锦格心 + 裙板
// aspect = 面板世界高/宽；贴图会被拉伸到面板上，所以竖向尺寸按 aspect 放大，保证格心在世界中接近正方
export function latticeTexture(size = 512, aspect = 3.4) {
  return canvasTexture(size, (g, s) => {
    const k = s / 512;
    const ky = Math.min(aspect, 4.2);
    const m = 30 * k;                 // 左右边框
    const mt = 30 * k * ky / 3.4;     // 上下边框（随比例略调）
    g.fillStyle = '#5e3f22';
    g.fillRect(0, 0, s, s);
    // 纸面
    g.fillStyle = '#efe3c6';
    g.fillRect(m, mt, s - 2 * m, s - 2 * mt);
    // 裙板（下 36%）
    const skirtTop = s - mt - (s - 2 * mt) * 0.36;
    g.fillStyle = '#7a5432';
    g.fillRect(m, skirtTop, s - 2 * m, s - mt - skirtTop);
    g.strokeStyle = 'rgba(45,26,10,0.55)';
    g.lineWidth = 3 * k;
    g.strokeRect(m + 16 * k, skirtTop + 16 * k * ky / 3.4, s - 2 * m - 32 * k, s - mt - skirtTop - 32 * k * ky / 3.4);
    // 绦环板（格心与裙板之间）
    const bandTop = skirtTop - 26 * k * ky / 3.4;
    g.fillStyle = '#5e3f22';
    g.fillRect(m, bandTop, s - 2 * m, 26 * k * ky / 3.4);
    // 格心：步步锦
    g.strokeStyle = '#6a4726';
    const stepX = 46 * k, stepY = 46 * k * ky;
    g.lineWidth = 5 * k;
    for (let x = m + stepX; x < s - m - 4; x += stepX) { g.beginPath(); g.moveTo(x, mt); g.lineTo(x, bandTop); g.stroke(); }
    for (let y = mt + stepY; y < bandTop - 4; y += stepY) { g.beginPath(); g.moveTo(m, y); g.lineTo(s - m, y); g.stroke(); }
    g.lineWidth = 2 * k;
    for (let x = m + stepX; x < s - m - 4; x += stepX) {
      for (let y = mt + stepY; y < bandTop - 4; y += stepY) {
        g.strokeRect(x - 12 * k, y - 12 * k * ky, 24 * k, 24 * k * ky);
      }
    }
    // 边框内侧压线
    g.strokeStyle = 'rgba(255,220,160,0.25)';
    g.lineWidth = 2 * k;
    g.strokeRect(m, mt, s - 2 * m, s - 2 * mt);
    addNoise(g, s, 8);
  });
}

export function groundTexture(size = 512) {
  return canvasTexture(size, (g, s) => {
    g.fillStyle = '#7c8b5c';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 60; i++) {
      g.fillStyle = `rgba(${60 + Math.random() * 70 | 0},${70 + Math.random() * 60 | 0},${30 + Math.random() * 40 | 0},${0.08 + Math.random() * 0.12})`;
      g.beginPath();
      g.ellipse(Math.random() * s, Math.random() * s, 20 + Math.random() * 80, 20 + Math.random() * 80, Math.random() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
    addNoise(g, s, 36);
  });
}

/**
 * 把 MeshStandardMaterial 的贴图采样改为世界空间三平面映射：
 * 这样所有实例共用一张单位几何体时，纹理密度不随缩放变化。
 * r188 中 map_fragment 位于 normal_fragment_begin 之前，所以世界法线从顶点着色器传入。
 */
export function triplanar(mat, scale = 0.25) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTriScale = { value: scale };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNormal;')
      .replace(
        '#include <defaultnormal_vertex>',
        `#include <defaultnormal_vertex>
        vWNormal = normalize( ( vec4( transformedNormal, 0.0 ) * viewMatrix ).xyz );`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 triWp = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          triWp = instanceMatrix * triWp;
        #endif
        vWPos = ( modelMatrix * triWp ).xyz;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNormal;\nuniform float uTriScale;')
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
          vec3 triW = pow( abs( normalize( vWNormal ) ), vec3( 4.0 ) );
          triW /= ( triW.x + triW.y + triW.z );
          vec4 sampledDiffuseColor = texture2D( map, vWPos.zy * uTriScale ) * triW.x
                                    + texture2D( map, vWPos.xz * uTriScale ) * triW.y
                                    + texture2D( map, vWPos.xy * uTriScale ) * triW.z;
          diffuseColor *= sampledDiffuseColor;
        #endif`
      );
  };
  mat.customProgramCacheKey = () => 'triplanar';
  return mat;
}

export function createMaterials() {
  const all = new Set();
  const track = (m) => { all.add(m); return m; };

  const woodTex = woodTexture();
  const tileTex = tileTexture();
  const stoneTex = stoneTexture();
  const wallTex = wallTexture();
  const latticeTex = latticeTexture();
  const groundTex = groundTexture();

  const make = (map, { scale = 0.25, roughness = 0.8, metalness = 0, color = 0xffffff, tri = true, side = THREE.DoubleSide } = {}) => {
    const m = new THREE.MeshStandardMaterial({ map, roughness, metalness, color, side });
    if (tri) triplanar(m, scale);
    return track(m);
  };

  const iron = track(new THREE.MeshStandardMaterial({ color: 0x4a4744, roughness: 0.5, metalness: 0.55, side: THREE.DoubleSide }));
  const brass = track(new THREE.MeshStandardMaterial({ color: 0xd9b25a, roughness: 0.3, metalness: 0.7, side: THREE.DoubleSide }));

  const unique = (kind) => {
    switch (kind) {
      case 'wood': return make(woodTex, { scale: 0.25 });
      case 'stone': return make(stoneTex, { scale: 0.14, roughness: 0.92 });
      case 'stoneLight': return make(stoneTex, { scale: 0.1, roughness: 0.92, color: 0xd8d1c3 });
      case 'tile': return track(new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.78, metalness: 0.05, color: 0xffffff, side: THREE.DoubleSide }));
      case 'iron': return track(iron.clone());
      case 'brass': return track(brass.clone());
      case 'ground': return make(groundTex, { scale: 0.035, roughness: 1 });
      case 'lattice': return make(latticeTex, { tri: false, roughness: 0.85, side: THREE.FrontSide });
      default: throw new Error('unknown material ' + kind);
    }
  };

  return {
    all,
    textures: { woodTex, tileTex, stoneTex, wallTex, latticeTex, groundTex },
    shared: {
      wood: make(woodTex, { scale: 0.25 }),
      stone: make(stoneTex, { scale: 0.14, roughness: 0.92 }),
      wall: make(wallTex, { scale: 0.18, roughness: 0.95 }),
      lattice: make(latticeTex, { tri: false, roughness: 0.85, side: THREE.FrontSide }),
    },
    unique,
    // 共享材质（仅用于不会单独换材质的地方）
    iron, brass,
  };
}
