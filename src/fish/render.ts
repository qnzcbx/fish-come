import * as T from "three";
import { species } from "./registry";
import { Swimmer, stride } from "./motion";
import type { Lease } from "./resources";

// 顶点局部坐标来自官方装配后的 GLB，吻端朝 +X，背向 +Y。法线随中线和鳍轴一起转动。
const vertex = `
attribute vec4 fin,hinge;
attribute vec2 photo;
uniform highp sampler2D motion;
varying vec4 detail;
varying vec2 st,hp;
varying vec3 vn,rest,view;
varying vec4 tone;
varying float gill;
mat2 turn(float a){float s=sin(a),c=cos(a);return mat2(c,s,-s,c);}
vec4 row(int i){return texelFetch(motion,ivec2(i,gl_InstanceID),0);}
void main(){
 vec4 act=row(33),breath=row(34),look=row(35),pattern=row(36);
 float part=fin.x,w=fin.y,side=sign(hinge.z);
 vec3 p=position,n=normal;
 st=uv;hp=photo;rest=position;detail=fin;tone=vec4(look.zw,pattern.x,hinge.w);gill=breath.y;
 if(part==0.||part>=8.){
  mat2 R=turn(-breath.x*fin.w);
  p.xy=hinge.xy+R*(p.xy-hinge.xy);
  n.xy=R*n.xy;
  if(part==8.)p.y+=.004*w*w*sin(act.w-w*2.);
 }else if(part==7.){
  p.x+=w*(1.-cos(breath.y));p.z+=sign(p.z)*w*sin(breath.y);
  n.xz=turn(-sign(p.z)*breath.y*min(1.,w*20.))*n.xz;
 }else if(part==4.){
  float beat=act.x-.92*w+side*(.31+act.y*.46);
  float open=.18+.27*act.z+(.26+.21*act.z)*(.5-.5*cos(beat))+.19*act.y*side;
  vec3 q=p-hinge.xyz;
  q*=1.+(breath.w-1.)*w;
  mat2 scull=turn(-side*w*clamp(open,.08,1.21)),lift=turn((.12+.22*act.z)*w*sin(beat-.85));
  q.xz=scull*q.xz;n.xz=scull*n.xz;
  q.xy=lift*q.xy;n.xy=lift*n.xy;
  p=hinge.xyz+q;
 }else if(part==5.){
  p.z+=side*w*.012*sin(act.x*.83+side);
  p.y+=w*(.008*cos(act.x*.81+side)+.014*(1.-breath.w));
 }else if(part==1.||part==2.){
  float dir=part==1.?1.:-1.;
  p.z+=w*w*.009*sin(act.w*.76+5.*p.x+dir);
  p.y+=dir*w*(.043*(breath.w-1.)+.003*sin(act.x*.5+dir)-.017*max(0.,breath.z-.8));
 }
 p.yz*=look.xy;n.yz/=look.xy;
 float t=clamp((.5-p.x)*32.,0.,32.);
 int i=min(31,int(t));
 vec4 path=mix(row(i),row(i+1),t-float(i));
 mat2 bend=mat2(path.zw,-path.w,path.z);
 p.xz=path.xy+bend*vec2(p.x-.5+t/32.,p.z);
 n.xz=bend*n.xz;
 vec4 mv=modelViewMatrix*instanceMatrix*vec4(p,1.);
 vn=normalMatrix*mat3(instanceMatrix)*n;
 view=-mv.xyz;
 gl_Position=projectionMatrix*mv;
}`;

const fragment = `
uniform sampler2D atlas,cover,head;
uniform vec3 key,fill,sun,water;
uniform float rows,dampness,veil;
varying vec4 detail,tone;
varying vec2 st,hp;
varying vec3 vn,rest,view;
varying float gill;
void main(){
 float part=detail.x,w=detail.y;
 vec4 albedo=texture2D(atlas,st);
 vec3 c=albedo.rgb;
 float alpha=1.;
 bool membrane=part>.5&&part<5.5;
 if(part==9.)c=vec3(.064,.024,.018);
 else if(part>7.5)c=vec3(.195,.123,.048)*(.8+.4*w);
 else if(albedo.a<.44)discard;
 vec3 v=normalize(view),n=normalize(vn);
 if(dot(n,v)<0.)n=-n;
 vec3 h=normalize(v+key);
 float edge=1.-max(dot(n,v),0.);
 float rough=.52,shine=.064,tint=0.;
 #ifndef DISTANT
 if(part==7.){
   vec4 shell=texture2D(cover,hp);
   if(detail.z>.52)c=mix(c,vec3(.12,.067,.039),.52);
   else c=mix(c,shell.rgb,shell.a);
 }else if(part<.5&&hp.x>0.&&hp.x<1.&&hp.y>0.&&hp.y<1.){
   vec4 flesh=texture2D(head,hp);
   c=mix(c,flesh.rgb,flesh.a*texture2D(cover,hp).a*min(.95,gill*9.));
 }
 #endif
 if(membrane){
 #ifndef DISTANT
    float rim=smoothstep(.02,.92,w);
    alpha=mix(.985,part==4.?.77:.88,rim)*albedo.a;
 #endif
    c*=.92;
    rough=.66;shine=.028;
 }
 #ifndef SOURCE
 float s=.5-rest.x;
 float body= smoothstep(.185,.314,s)*(1.-smoothstep(.74,.88,s));
 float variation=sin(rest.x*43.+tone.z*23.)*sin(rest.y*64.+tone.z*12.);
 if(part<.5){
   float back=smoothstep(-.12,.15,rest.y);
   c*=mix(vec3(.98,1.,.98),vec3(.55,.64,.68),back);
   c*=1.+body*.075*variation;
   #ifndef DISTANT
   if(rows>0.){
     // 原有图集保留鳞纹，细小各向异性高光随视角和体侧曲率变化。
     float groove=rest.y*rows*1.37;
     float u=fract(s*rows+.5*floor(groove)+.17*rest.y);
     float line=abs(u-.61+.82*pow(abs(fract(groove)-.5),2.));
     float ridge=(1.-smoothstep(.01,.12,line))*body*(1.-smoothstep(.035,.1,fwidth(u)));
     float glint=pow(max(0.,dot(n,h)),19.);
     c*=1.-.068*ridge;
     tint+=ridge*(.014+.13*glint);
     rough=mix(.52,.32,body*.68+.27*ridge);
     shine+=.102*body*glint;
   }else rough=.37;
   #endif
 }
 if(part==3.||part==4.)c*=.93+.2*w;
 c=mix(vec3(dot(c,vec3(.213,.715,.072))),c,.83);
 c*=tone.y*vec3(1.+tone.x*.25,1.+tone.x*.036,1.-tone.x*.26);
 #endif
 if(part==6.){
    #ifndef SOURCE
    rough=.13;shine=.64;
    c*=.96;
    tint+=.102*pow(edge,3.)+.57*pow(max(dot(n,normalize(vec3(-.27,.45,.86))),0.),206.);
    #else
    rough=.23;shine=.22;
    #endif
 }
 float l=max(0.,dot(n,key));
 float power=mix(194.,17.,rough);
 float spec=(shine+.18*dampness)*pow(max(dot(n,h),0.),power+.49*power*dampness);
 float rim=pow(edge,3.)*(.064+.16*dampness);
 vec3 rgb=c*(fill*(.82+.18*n.y)+sun*(l+.085));
 rgb+=sun*(spec+tint)+fill*rim;
 if(membrane)rgb+=c*.18*fill;
 rgb=mix(rgb,water,veil);
 gl_FragColor=vec4(rgb,alpha);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
export function illumination() {
  return {
    key: { value: new T.Vector3(-0.32, 0.72, 0.58).normalize() },
    sun: { value: new T.Color(1, 0.95, 0.88) },
    fill: { value: new T.Color(0.63, 0.69, 0.72) },
    water: { value: new T.Color(0.14, 0.32, 0.31) },
    veil: { value: 0 },
    dampness: { value: 0 },
  };
}
export type Lighting = ReturnType<typeof illumination>;
// 一个批次共用网格、贴图、骨架采样纹理和两个材质。深度写入先于鳍膜，远档单次绘制。
export class FishBatch {
  readonly mesh: T.InstancedMesh<T.BufferGeometry, T.ShaderMaterial[]>;
  readonly data: T.DataTexture;
  readonly buffer: Float32Array;
  private disposed = false;
  constructor(
    readonly lease: Lease,
    readonly capacity: number,
    light: Lighting,
  ) {
    const a = lease.asset,
      far = a.level === 2;
    this.buffer = new Float32Array(capacity * stride * 4);
    this.data = new T.DataTexture(
      this.buffer,
      stride,
      capacity,
      T.RGBAFormat,
      T.FloatType,
    );
    const uniforms = {
      ...light,
      motion: { value: this.data },
      atlas: { value: a.atlas },
      head: { value: a.head },
      cover: { value: a.cover },
      rows: { value: species[a.id].scale },
    };
    const material = (fin: boolean) => {
      const mat = new T.ShaderMaterial({
        uniforms,
        vertexShader: vertex,
        fragmentShader: fragment,
        side: T.DoubleSide,
        transparent: fin,
        depthWrite: !fin,
        defines: {
          ...(far ? { DISTANT: 1 } : {}),
          ...(a.original ? { SOURCE: 1 } : {}),
        },
      });
      mat.forceSinglePass = true;
      return mat;
    };
    this.mesh = new T.InstancedMesh(
      a.geometry,
      far ? [material(false)] : [material(false), material(true)],
      capacity,
    );
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  }
  update(fish: Swimmer[]) {
    if (fish.length > this.capacity) throw Error("鱼群超出批次容量");
    this.mesh.count = fish.length;
    for (let i = 0; i < fish.length; i++) {
      const f = fish[i];
      this.buffer.set(f.row, i * stride * 4);
      this.mesh.setMatrixAt(i, f.matrix);
    }
    this.data.needsUpdate = true;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.mesh.removeFromParent();
    this.mesh.dispose();
    for (const m of this.mesh.material) m.dispose();
    this.data.dispose();
    this.lease.release();
  }
}
