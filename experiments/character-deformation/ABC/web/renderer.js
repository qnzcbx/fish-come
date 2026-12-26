import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

// 两个线性缓冲区分别存视空间法线和反照率。第二通道记录牙齿和眼球分区。
const vertexShader = `
in float band;
in float region;
in vec3 pigment;
out float marked;
out float part;
out vec3 N;
out vec3 albedo;
out vec2 cardUV;
out vec3 point;
void main(){
 marked=band;
 part=region;
 albedo=pigment;
 N=normalMatrix*normal;
 point=position;
 cardUV=uv;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const fragmentShader = `
in vec3 N;
in vec3 albedo;
in vec3 point;
in vec2 cardUV;
in float part;
in float marked;
uniform sampler2D hairAlpha;
uniform float materialId;
uniform bool showBand;
layout(location=0) out vec4 normalId;
layout(location=1) out vec4 base;
float noise(vec3 v){
 v=fract(v*vec3(.1031,.103,.0973));
 v+=dot(v,v.yzx+33.33);
 return fract((v.x+v.y)*v.z);
}
void main(){
 vec3 n=normalize(N)*(gl_FrontFacing?1.:-1.);
 vec3 c=albedo;
 if(materialId>.71 && materialId<.79){
   float a=texture(hairAlpha,cardUV).a;
   float b=noise(vec3(floor(gl_FragCoord.xy),1.));
   if(a<.144+.034*b)discard;
   c*=.83+.31*a;
 }
 if(materialId>.34 && materialId<.44){
    float height=(point.y-.846)/.291;
    c=(height<.052||height>.909)?vec3(.013,.019,.027):vec3(.030,.044,.060);
 }
 if(materialId>.95) c*=.987+.026*noise(floor(point*1700.));
 normalId=vec4(n*.5+.5,showBand&&marked>.5?.26:materialId);
 base=vec4(sqrt(max(vec3(0.),c)),part*.25);
}`;
const postVertex = `
varying vec2 coord;
void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`;
const postFragment = `
varying vec2 coord;
uniform sampler2D normalMap;
uniform sampler2D baseMap;
uniform sampler2D depthMap;
uniform vec2 span;
uniform vec2 pixel;
uniform vec3 depthParams;
uniform float radius;
uniform bool skin;
uniform vec2 feet;
uniform vec2 offsetFoot;
uniform int steps;
float depth(vec2 uv){
 float z=texture2D(depthMap,uv).x;
 float n=depthParams.x, f=depthParams.y;
 return depthParams.z>.0 ? n*f/(f-z*(f-n)) : mix(n,f,z);
}
float shadow(vec2 d,vec2 dev){vec2 v=d/dev;return exp(-dot(v,v));}
float sat(float v){return clamp(v,0.,1.);}
float spec(vec3 n,vec3 l,float p){
 return pow(max(dot(n,normalize(l+vec3(0.,0.,1.))),0.),p);
}
void main(){
 vec4 raw=texture2D(normalMap,coord);
 if(raw.a<.05){
   vec3 bg=mix(vec3(.77,.79,.805),vec3(.811,.82,.829),coord.y*.72+.22);
   bg-=.040*dot(coord-.5,coord-.5);
   vec2 g=(coord-feet)*span;
   float soft=.14*shadow(g-vec2(.035,.004),vec2(.38,.042));
   soft+=.26*shadow(g-offsetFoot,vec2(.09,.012))+.26*shadow(g+offsetFoot,vec2(.09,.012));
   gl_FragColor=vec4(bg*(1.-soft),1.);return;
 }
 if(raw.a<.18){gl_FragColor=vec4(.066,.151,.151,1.);return;}
 vec3 N=normalize(raw.xyz*2.-1.);
 float z=depth(coord);
 vec3 L=normalize(vec3(-.62,.49,1.10));
 vec3 R=normalize(vec3(.74,.22,-.56));
 float k=dot(N,L);
 float rim=pow(sat(dot(N,R)),2.8);
 float fill=sat(dot(N,normalize(vec3(.75,.04,.47))));
 float ao=0.;
 float angle=6.283185*fract(52.982*fract(dot(floor(coord/pixel),vec2(.06711056,.00583715))));
 float physical=max(.12,depthParams.z>.0?z/depthParams.z:1.);
 vec2 area=span*physical;
 float delta=max(area.y*pixel.y,.00026);
 for(int i=0;i<32;i++){
    if(i>=steps) break;
    float u=float(i)/float(steps);
    float r=delta+radius*u*u;
    vec2 dir=round(vec2(cos(angle),sin(angle))*r/area/pixel)*area*pixel;
    angle+=2.399963;
    float dz=z-depth(coord+dir/area);
    vec3 diff=vec3(dir,dz);
    float d=max(.00001,length(diff));
    ao+=max(0.,dot(N,diff)/d-.046)*exp(-d/radius);
 }
 ao=ao*24./float(steps);
 float lum=.22+.52*max(0.,.26+.74*k)+.25*rim+.17*fill+.085*spec(N,L,21.)+.05*N.y;
 float shade=clamp((.056+lum)*exp(-ao*.104),.07,1.);
 vec4 texel=texture2D(baseMap,coord);
 vec3 alb=texel.rgb*texel.rgb;
 vec3 c;
 if(raw.a<.32){
   c=mix(vec3(.22,.08,.015),vec3(1.,.725,.275),shade);
 }else if(raw.a<.44){
   c=texel.rgb*(.47+.72*shade)+.026*rim;
 }else if(!skin && raw.a>.95){
   c=mix(vec3(.056,.067,.08),vec3(1.,.99,.964),shade);
 }else if(raw.a>.93 || (raw.a>.81&&raw.a<.91)){
   bool eye=(texel.a>.125&&texel.a<.375)||raw.a<.91;
   bool oral=texel.a>.375;
   vec3 amb=vec3(.275,.269,.295)*(.88+.21*N.y);
   float wrap=sat((k+.29)/1.29);
   float sss=eye?0.:.038*(1.-wrap);
   vec3 lighting=amb+vec3(1.026,1.037,1.096)*wrap+.138*fill*vec3(.875,.936,1.)
                 +rim*vec3(.69,.76,.86)+sss*vec3(1.6,.34,.09);
   vec3 bounce=exp(-ao*(eye?vec3(.158):vec3(.121,.134,.14)));
   float gloss=eye?.20*spec(N,L,245.):.021*spec(N,L,36.)+.012*spec(N,L,10.);
   if(oral) gloss*=.2;
   vec3 lin=(alb*lighting+gloss)*bounce;
   // 体表已有局部遮挡，保留窗光亮度，缓和高光截断。
   lin=lin*(1.12/(1.+.28*lin));
   lin+=.014*rim*vec3(.95,.96,1.);
   c=1.055*pow(max(lin,vec3(.00003)),vec3(1./2.4))-.055;
 }else if(raw.a<.61){
   c=texel.rgb*(.64+.46*shade);
 }else{
   float sheen=.061*spec(N,L,13.)+.147*rim+.027*fill+.023*pow(1.-abs(N.z),2.);
   c=(texel.rgb*(.69+.43*lum)+sheen)*exp(-ao*.066);
 }
 gl_FragColor=vec4(clamp(c,.0,1.),1.);
}`;

async function modelFor(key) {
  const data = window.abcMeshes[key];
  if (!data) throw Error("没有找到 " + key + "，请核对本地几何缓存");
  const binary = Uint8Array.fromBase64
    ? Uint8Array.fromBase64(data)
    : Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
  const stream = new Blob([binary]).stream().pipeThrough(new DecompressionStream("deflate"));
  const buffer = await new Response(stream).arrayBuffer();
  return (await new GLTFLoader().parseAsync(buffer, "")).scene;
}

export function createRenderer(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: false, alpha: false });
  const gl = renderer.getContext();
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  canvas.dataset.driver = info
    ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL)
    : gl.getParameter(gl.RENDERER);
  renderer.autoClear = false;
  renderer.setClearColor(0, 0);
  const target = new T.WebGLRenderTarget(4, 4, {
    count: 2,
    depthTexture: new T.DepthTexture(4, 4, T.UnsignedIntType),
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
  });
  const post = new T.Scene(),
    flatCamera = new T.Camera();
  const uniforms = {
    normalMap: { value: target.textures[0] },
    baseMap: { value: target.textures[1] },
    skin: {value:true}, steps:{value:32},
    feet:{value:new T.Vector2()},offsetFoot:{value:new T.Vector2()},
    depthMap: { value: target.depthTexture },
    span: { value: new T.Vector2() },
    pixel: { value: new T.Vector2() },
    depthParams: { value: new T.Vector3() },
    radius: { value: 0.014 },
  };
  const pass = new T.ShaderMaterial({
    vertexShader: postVertex,
    fragmentShader: postFragment,
    uniforms,
    depthTest: false,
    depthWrite: false,
  });
  // 对静止画面二倍采样，在 GPU 上平均像素，减少碎发和眉睫的闪烁。
  const resolved = new T.WebGLRenderTarget(4,4,{depthBuffer:false});
  const reduction = new T.ShaderMaterial({
    vertexShader:postVertex, depthTest:false,depthWrite:false,
    uniforms:{img:{value:resolved.texture},px:uniforms.pixel},
    fragmentShader:`
      varying vec2 coord; uniform sampler2D img; uniform vec2 px;
      void main(){
        vec2 a=px*vec2(.55,.55), b=vec2(a.x,-a.y);
        vec3 c=texture2D(img,coord).rgb*.24;
        c+=.19*(texture2D(img,coord-a).rgb+texture2D(img,coord+a).rgb+
                 texture2D(img,coord-b).rgb+texture2D(img,coord+b).rgb);
        gl_FragColor=vec4(c,1.);
      }`
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), pass);
  quad.frustumCulled = false;
  post.add(quad);
  function shader(materialId, wireframe = false, alpha=null) {
    return new T.ShaderMaterial({
      vertexShader,fragmentShader,wireframe,
      glslVersion:T.GLSL3,side:T.DoubleSide,
      polygonOffset: !wireframe,polygonOffsetFactor: 1,polygonOffsetUnits: 1,
      uniforms: { materialId: { value: materialId }, showBand: { value: false },hairAlpha:{value:alpha} },
    });
  }
  const wire=shader(.11,true);
  const codes={Body:1,Head:1,Shorts:.38,Lash:.53,Brow:.52,Hair:.75,Strands:.67,Cap:.66,Iris:.86};
  const hairParts=new Set(["Hair","Strands","Cap"]);
  const facial=new Set(["Brow","Lash","Iris"]);
  const resources=new Set();
  const models = new Map(),
    pending = new Map();
  let disposed = false;
  async function load(key) {
    if (models.has(key)) return;
    if (!pending.has(key))
      pending.set(
        key,
        modelFor(key).finally(() => pending.delete(key)),
      );
    const source = await pending.get(key);
    if (models.has(key)) return;
    const surface = new T.Scene(),
      lines = new T.Group();
    source.traverse((o) => {
      if (!o.isMesh) return;
      const tex=o.material.map;
      o.material.dispose();
      if (disposed) {
        o.geometry.dispose();tex?.dispose();
        return;
      }
      o.material=shader(codes[o.name]||1,false,tex);
      if(tex){tex.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),8);resources.add(tex);}
      resources.add(o.material);
      const g=o.geometry,a=g.attributes,count=a.position.count;
      g.setAttribute("region",a._region||new T.BufferAttribute(new Float32Array(count),1));
      g.setAttribute("pigment",a.color||new T.BufferAttribute(new Float32Array(3*count),3));
      const marked = window.abcBands[key];
      const flags =
        o.name === "Body" && marked
          ? Uint8Array.from(atob(marked), (c) => c.charCodeAt(0))
          : new Uint8Array(o.geometry.attributes.position.count);
      o.geometry.setAttribute("band", new T.BufferAttribute(flags, 1));
      const line = new T.Mesh(o.geometry, wire);
      line.name=o.name;
      line.renderOrder = 2;
      line.matrixAutoUpdate = false;
      line.matrix.copy(o.matrixWorld);
      lines.add(line);
    });
    if (disposed) return;
    surface.add(source, lines);
    models.set(key, { surface, lines, source });
  }
  function render(state, layout, nodes, still) {
    const rect = canvas.getBoundingClientRect();
    const d = Math.min(
      still ? 2 : 1.1,
      window.devicePixelRatio || 1,
      3200 / rect.width,
      1900 / rect.height,
    );
    const W = Math.round(rect.width * d),
      H = Math.round(rect.height * d);
    if (W < 2 || H < 2) return;
    if (canvas.width !== W || canvas.height !== H) renderer.setSize(W, H, false);
    renderer.setRenderTarget(null);
    renderer.setScissorTest(false);
    renderer.clear();
    const { center, rotation, span } = layout;
    const { zoom, x, y, lens } = state;
    uniforms.skin.value=state.skin;
    uniforms.steps.value=still?32:10;
    const R = rotation;
    const matrix = new T.Matrix4().set(...R[0], 0, ...R[1], 0, ...R[2], 0, 0, 0, 0, 1).transpose();
    const distance = lens ? (span * lens) / 36 : 3.5;
    const h = span / zoom;
    for (const frame of nodes) {
      const model = models.get(frame.dataset.model);
      if (!model) continue;
      const r = frame.getBoundingClientRect();
      const left = Math.round((r.left - rect.left) * d);
      const width = Math.round((r.right - rect.left) * d) - left;
      const bottom = Math.round((rect.bottom - r.bottom) * d);
      const height = Math.round((rect.bottom - r.top) * d) - bottom;
      const a = width / Math.max(1, height);
      if (width < 2 || height < 2) continue;
      const camera = lens
        ? new T.PerspectiveCamera((2 * Math.atan(h / (2 * distance)) * 180) / Math.PI, a, Math.max(.025,distance-2.05), Math.max(14,distance+3))
        : new T.OrthographicCamera((-a * h) / 2, (a * h) / 2, h / 2, -h / 2, 0.015, 14);
      camera.position
        .set(...R[2])
        .multiplyScalar(distance)
        .add(new T.Vector3(...center));
      camera.quaternion.setFromRotationMatrix(matrix);
      const p = camera.projectionMatrix.elements;
      if (lens) {
        p[8] = (-2 * x) / a;
        p[9] = 2 * y;
      } else {
        p[12] = (2 * x) / a;
        p[13] = -2 * y;
      }
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      model.lines.visible = state.wire;
      const visible=name=>hairParts.has(name)?state.hair:facial.has(name)?state.skin:true;
      model.source.traverse(o=>{
        if(!o.isMesh) return;
        o.visible=visible(o.name);
        o.material.uniforms.showBand.value=state.band&&o.name==="Body";
      });
      for(const line of model.lines.children)line.visible=visible(line.name);
      camera.updateMatrixWorld();
      const floor=new T.Vector3(0,.003,.04).project(camera);
      const foot=new T.Vector3(.105,.003,.04).project(camera);
      uniforms.feet.value.set(floor.x*.5+.5,floor.y*.5+.5);
      uniforms.offsetFoot.value.set((foot.x-floor.x)*.5*a*h,(foot.y-floor.y)*.5*h);
      const detail=still?Math.max(d,Math.min(2.2,3540/rect.width,2100/rect.height)):d;
      const fixedWidth = Math.round((rect.width * detail) / layout.cols),
        fixedHeight = Math.round((rect.height * detail) / layout.rows);
      if (target.width !== fixedWidth || target.height !== fixedHeight)
        target.setSize(fixedWidth, fixedHeight);
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(model.surface, camera);
      uniforms.pixel.value.set(1 / fixedWidth, 1 / fixedHeight);
      uniforms.span.value.set(a * h, h);
      uniforms.depthParams.value.set(camera.near, camera.far, lens ? distance : 0);
      uniforms.radius.value = Math.max(0.006, Math.min(0.048, h * 0.043));
      quad.material=pass;
      if(still){
        resolved.setSize(fixedWidth,fixedHeight);
        renderer.setRenderTarget(resolved);
        renderer.render(post,flatCamera);
        quad.material=reduction;
      }
      renderer.setRenderTarget(null);
      renderer.setViewport(left, bottom, width, height);
      renderer.render(post, flatCamera);
    }
  }
  function dispose() {
    disposed = true;
    for (const { surface } of models.values()) surface.traverse((o) => o.geometry?.dispose());
    models.clear();
    for (const resource of [target, resolved, reduction, pass, quad.geometry, wire, ...resources, renderer]) resource.dispose();
  }
  return { load, render, dispose };
}

