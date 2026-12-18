import * as T from "three";
import type { Species } from "./material";

// 前三项是主干、枝、梢的顺风柔度（米）。后四项按相位拆成两对分量。
// 插值发生在分量上，保证分叉点在任意时刻都跟着所在的两圈父枝移动。
export const fixed = [0, 0, 0, 0, 0, 0, 0];
export function stiffness(
  species: Species,
  level: number,
  radius: number,
  length: number,
  end: T.Vector3,
  seed: number,
) {
  const willow = species === "willow",
    oak = species === "oak";
  const scale = oak ? 0.77 : willow ? 1.23 : 1;
  // 各级按参考尺寸归一化，限制短细枝和长柳条的极值，细端比根部更易弯。
  const reference = [0.28, 0.094, 0.023, 0.008, 0.003][level];
  const reach = [5.4, 2.55, 1.25, 0.64, 0.23][level];
  const bend = [0.00265, 0.00245, 0.0052, 0.0085, 0.0035][level];
  const compliance = T.MathUtils.clamp(
    (reference / radius) ** 1.32 * (length / reach) ** 1.45,
    0.26,
    willow && level === 3 ? 2.3 : 1.57,
  );
  const gain = scale * bend * compliance;
  const phi = end.x * 0.94 + end.z * 0.58 + end.y * 0.37 + seed * 0.17;
  const phase = level < 3 ? phi : phi * 1.77 + end.x * 0.42 - end.z * 0.33;
  const x = Math.cos(phase),
    y = Math.sin(phase);
  return (base: number[], arc: number, local: number, height: number) => {
    const s =
      level === 0
        ? T.MathUtils.clamp((height - 1.78) / (5.26 - 1.78), 0, 1)
        : arc;
    const d =
      gain * s * s * (1.5 - 0.5 * s) * (0.7 + 0.3 * (1 - local / radius));
    const weights = base.slice();
    if (level === 0) weights[0] = d;
    else {
      const twig = level > 2,
        i = twig ? 5 : 3;
      weights[twig ? 2 : 1] += d;
      weights[i] += x * d;
      weights[i + 1] += y * d;
    }
    return weights;
  };
}

// 全场每帧只计算一次缓慢变化的脉冲和复合波。分支的幅度、相位在建模时烘焙。
export function windClock() {
  const slow = { value: new T.Vector4() },
    fast = { value: new T.Vector4() };
  let time = 0;
  const clock = {
    get value() {
      return time;
    },
    set value(t: number) {
      time = t;
      const s =
        t * 0.63 + 0.43 * Math.sin(0.314 * t) + 0.17 * Math.sin(0.91 * t);
      const m =
        t * 1.31 + 0.55 * Math.sin(0.46 * t) + 0.29 * Math.sin(0.811 * t);
      const a =
        t * 2.12 + 0.64 * Math.sin(0.74 * t) + 0.25 * Math.sin(1.14 * t);
      const pulse =
        0.54 +
        0.25 * Math.sin(0.52 * t + 0.5 * Math.sin(0.17 * t)) +
        0.21 * Math.cos(0.893 * t);
      slow.value.set(
        0.63 + 0.28 * Math.sin(s) + 0.09 * Math.cos(1.27 * s),
        0.41 + 0.59 * pulse,
        Math.cos(m),
        Math.sin(m),
      );
      fast.value.set(
        Math.cos(a),
        Math.sin(a),
        Math.sin(t * 3.72 + 0.6 * Math.sin(0.77 * t)),
        Math.cos(t * 4.43 + 0.54 * Math.sin(1.27 * t)),
      );
    },
  };
  clock.value = 0;
  return { clock, slow, fast };
}

// 同一株内的木质部分只用分量的线性组合。实例树各自引入空间延迟。
// 枝条在世界风向上弯，叶片沿自身横轴转，叶根固定在承托枝上。
export const windShader = `
uniform vec2 flow;
uniform vec4 slow,fast;
attribute vec4 flex;
attribute vec4 phasePair;
#ifdef PETIOLE
attribute vec3 hinge;
attribute vec3 blade;
#endif
vec3 canopy(inout vec3 facing){
  vec3 weights=flex.xyz*.064;
  vec4 modes=phasePair*.064;
  vec2 dir=flow;
  vec4 waves=vec4(slow.zw,fast.xy);
  float pressure=slow.y;
  #ifdef USE_INSTANCING
    vec2 p=instanceMatrix[3].xz;
    float phase=dot(p,vec2(.59,.35));
    vec2 axis=vec2(cos(phase),sin(phase));
    mat2 rotation=mat2(axis,vec2(-axis.y,axis.x));
    waves=vec4(rotation*waves.xy,rotation*waves.zw);
    pressure*=.89+.11*dot(axis,fast.xy);
    dir=vec2(dot(instanceMatrix[0].xz,flow),dot(instanceMatrix[2].xz,flow))/max(.01,dot(instanceMatrix[0].xz,instanceMatrix[0].xz));
  #endif
  float broad=dot(modes.xy,waves.xy);
  float fine=dot(modes.zw,waves.zw);
  float push=dot(weights,vec3(slow.x,.63,.56))+pressure*(.37*broad+.48*fine);
  vec2 delta=dir*push+vec2(-dir.y,dir.x)*(.08*broad+.19*fine)*pressure;
  vec3 drift=vec3(delta.x,0.,delta.y);
  #ifdef PETIOLE
    vec2 key=hinge.xz+blade.xz*.49;
    float turn=dot(key,fast.zw)*.63+dot(hinge.zy,waves.zw)*.37;
    float speed=length(flow);
    float pulse=smoothstep(-.32,.75,dot(key,waves.xy)+.32*speed);
    float tilt=flex.w*min(2.55,speed)*(.16+.84*pulse)*pressure*turn;
    float angle=tilt*mix(.235,.057,smoothstep(.11,.48,length(blade)));
    vec3 leafAxis=normalize(hinge);
    vec3 d=blade*flex.w;
    drift+=angle*(cross(leafAxis,d)-.5*angle*d);
    facing=normalize(facing+angle*cross(leafAxis,facing));
  #endif
  return drift;
}
`;
