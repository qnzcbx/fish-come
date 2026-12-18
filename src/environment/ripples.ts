import * as T from "three";
export type Disturbance =
  "rain" | "leaf" | "drip" | "fish" | "float" | "line" | "bait" | "cast";
export function ripples() {
  const events = Array.from({ length: 12 }, () => new T.Vector4(0, 0, 0, 0));
  const meta = events.map(() => new T.Vector2());
  const history: Partial<Record<Disturbance, number>> = {};
  let cursor = 0,
    fishCursor = 0,
    elapsed = 0;
  function emitRipple(
    position: { x: number; z: number },
    radius: number,
    strength: number,
    duration: number,
    kind: Disturbance,
  ) {
    if (
      ![position.x, position.z, radius, strength, duration].every(
        Number.isFinite,
      ) ||
      radius <= 0 ||
      duration <= 0
    )
      return;
    // 鱼群最多占末三槽，同一区域的连续摆尾合并，保留落叶、檐滴和未来钓具事件。
    if (kind === "fish") {
      for (let j = 9; j < 12; j++) {
        const e = events[j];
        if (
          e.w &&
          (e.x - position.x) ** 2 + (e.y - position.z) ** 2 < 0.12 &&
          elapsed - meta[j].x < 0.45
        )
          return;
      }
    }
    const i = kind === "fish" ? 9 + (fishCursor++ % 3) : cursor++ % 9;
    events[i].set(position.x, position.z, radius, strength);
    meta[i].set(elapsed, 1 / duration);
    history[kind] = (history[kind] ?? 0) + 1;
  }
  const total = { value: 0 };
  return {
    emitRipple,
    history,
    total,
    events,
    meta,
    update(t: number) {
      elapsed = t;
      total.value = 0;
      for (let i = 0; i < events.length; i++) {
        if ((t - meta[i].x) * meta[i].y >= 1) events[i].w = 0;
        if (events[i].w !== 0) total.value = i + 1;
      }
    },
  };
}
// 常规雨用两个错开的空间格，特殊扰动只检查有限长度的活动列表。
export const waves = `
 uniform vec4 events[12],weather;
 uniform vec2 meta[12];
 uniform int total;
 vec2 circles(vec2 uv,float clock,float amount){
 vec2 id=floor(uv),p=fract(uv);
 vec3 r=fract(id.xyx*vec3(.163,.127,.173));
 r+=dot(r,r.zxy+31.7);
 r=fract((r.yzz+r.xxy)*r.zyx);
 float cycle=fract(clock+r.x);
 vec2 delta=p-.5-(r.yz-.5)*.28;
 float d=length(delta),s=cycle*.349-d;
 return delta/max(d,.001)*sin(103.*s)*smoothstep(-.031,.014,s)*(1.-smoothstep(.02,.18,s))*(1.-cycle)*smoothstep(r.z-.18,r.z+.15,amount);
 }
 vec2 disturbance(vec2 p,float detail){
 vec2 n=vec2(0.);
 if(weather.z>.004){
 n=circles(p*1.5,time*1.76,weather.z)+.63*circles(p*2.41+13.75,time*2.12,weather.z);
 n*=.33+.67*weather.z;
 }
 for(int i=0;i<12;i++){
 if(i>=total)break;
 if(events[i].w==0.||events[i].z<=0.)continue;
 vec2 d=p-events[i].xy;
 float r=length(d)/events[i].z;
 float t=(time-meta[i].x)*meta[i].y;
 float a=t-r;
 n+=d/max(length(d),.001)*events[i].w*sin(59.*a)*smoothstep(-.025,.025,a)*(1.-smoothstep(.08,.43,a))*(1.-t);
 }
 return n*detail*weather.w;
 }`;
