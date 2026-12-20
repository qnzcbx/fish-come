// 可回退的毫米级局部修形。以 A 姿为坐标系，独立于 Humanoit 原生控件。
// 分区的衰减边界用连续函数过渡，避免切开手臂内侧、膝盖及颈根的拓扑。
const g=(x,o,r)=>Math.exp(-(((x-o)/r)**2))
const fade=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
export function refine(p,joint,triangles){
 const delta=new Float32Array(p.length)
 const arms=[['upperarm_l','lowerarm_l'],['lowerarm_l','hand_l']].map(([a,b])=>{
   const o=joint(a),d=joint(b).sub(o),l=d.lengthSq()
   return (x,y,z)=>{
    const t=((x-o.x)*d.x+(y-o.y)*d.y+(z-o.z)*d.z)/l
    return [t,x-o.x-t*d.x,y-o.y-t*d.y,z-o.z-t*d.z]
   }
 })
 for(let i=0;i<p.length;i+=3){
  const side=Math.sign(p[i]),x=Math.abs(p[i]),y=p[i+1],z=p[i+2]
  let dx=0,dy=0,dz=0
  if(x<.23&&y>1.04&&y<1.625){
   const chest=fade(.227,.146,x)*fade(1.045,1.09,y),front=fade(.021,.08,z)*chest,back=fade(-.028,-.098,z)*chest
   // 胸骨上窝、锁骨外端和三角肌之间只保留浅的起伏。
   const collar=1.516+.019*Math.sin(x*11.1)-.006*g(x,.154,.021)
   dz+=front*(3.55*g(y,collar,.008)*g(x,.081,.083)-1.8*g(x,0,.019)*g(y,1.525,.018)-1.6*g(y,collar+.013,.011))
   const pec=g(x,.084,.079),edge=1.353+.041*g(x,.16,.043)+.016*g(x,0,.049)
   dz+=front*(10.6*pec*g(y,1.417,.05)+9.9*g(x,.086,.047)*g(y,1.387,.03)+7.4*g(x,.098,.038)*g(y,1.367,.021)
     -2.7*g(x,0,.012)*g(y,1.443,.066)-2.1*pec*g(y,edge,.011)-1.8*g(x,.141,.01)*g(y,1.475,.042))
   const center=g(x,0,.006),abs=g(x,.034,.034),ab=g(y,1.247,.143)
   const rows=[1.317,1.253,1.189].reduce((a,r)=>a+g(y,r+.004*Math.cos(51*x),.026),0)
   dz+=front*((6.25*rows+1.25)*abs-1.13*center*ab-2.8*g(x,.074,.012)*ab-5.5*g(x,0,.011)*g(y,1.163,.009)
     +2.3*g(x,.095,.022)*g(y,1.193,.061)-2.2*g(y,1.107,.037))
   // 消除外侧肋弓处的突变，保留肩胛骨内缘和竖脊肌。
   dx+=fade(.075,.14,x)*chest*(-6.3*g(y,1.298,.061)+1.8*g(y,1.20,.05)-2*g(y,1.096,.034))
   dz+=back*(2.1*g(x,0,.014)*g(y,1.349,.18)-3.6*g(x,.036,.023)*g(y,1.27,.14)
    -6.8*g(x,.104,.043)*g(y,1.427,.063)+3.05*g(x,.063,.014)*g(y,1.42,.063)+1.35*g(y,1.36,.063)*g(x,.112,.047))
   const neck=fade(1.525,1.565,y)*fade(1.637,1.596,y)*fade(.075,.047,x)
   dz+=neck*(2.2*g(x,.012+.42*(y-1.53),.008)*fade(-.008,.025,z)+1.45*g(x,0,.014)*g(y,1.57,.015))
  }
  if(x>.155&&y<1.56&&y>.99){
    for(let a=0;a<2;a++){
      const [t,u,v,w]=arms[a](x,y,z)
      const length=Math.hypot(u,v,w)
      if(t<.04||t>.995||length>.09)continue
      const mask=fade(.04,.26,t)*fade(1,.82,t)*fade(.093,.071,length)*fade(.159,.213,x)
      const outer=fade(-.023,.023,u),anterior=fade(-.023,.028,w)
      const mm=a?(-2.05*g(t,.275,.18)+.95*g(t,.55,.14)+1.8*g(t,.35,.26)*fade(.007,.036,v))
       :(2.65*g(t,.54,.23)+2.05*anterior*g(t,.57,.23)+1.8*(1-anterior)*g(t,.46,.22)-1.5*g(t,.28,.07)*outer)
      const k=(a?.66:.56)*mask*mm/Math.max(.018,length)
      dx+=u*k;dy+=v*k;dz+=w*k
    }
  }
  if(y<1&&y>.095){
    const t=(y-.53)/.477,axis=.104-.019*t,r=x-axis
    const front=fade(.022,.08,z),back=fade(-.015,-.067,z)
    dz+=front*(2.4*g(r,.032,.027)*g(y,.77,.159)+3.5*g(r,-.032,.031)*g(y,.627,.065)
      +2.65*g(r,0,.037)*g(y,.541,.03)-1.65*g(r,.042,.011)*g(y,.545,.039))
    dx+=fade(.007,.06,r)*(2.6*g(y,.746,.112)-1.4*g(y,.558,.035))
    dx-=fade(-.017,-.063,r)*(2.1*g(y,.652,.056)-1.2*g(y,.851,.08))*fade(.001,.026,x)
    dx+=(fade(.019,.055,r)*1.65*g(y,.422,.068)-fade(-.019,-.056,r)*1.4*g(y,.369,.077))
    dz+=back*(-2.9*g(r,.027,.029)*g(y,.428,.06)-3.5*g(r,-.023,.026)*g(y,.386,.071)+1.4*g(r,0,.007)*g(y,.414,.046))
    dz+=fade(-.012,.027,z)*1.7*g(r,-.012,.013)*g(y,.351,.125)
  }
  // 下颌后角与颏部过渡。眼睑、唇缘与耳廓不受身体修形影响。
  if(y>1.602&&y<1.72){
    dx-=1.95*fade(.02,.055,x)*g(y,1.646,.035)*fade(-.018,.058,z)
    dz+=1.5*g(x,.009,.025)*g(y,1.625,.014)*fade(.075,.1,z)
  }
  delta[i]=side*dx*.001;delta[i+1]=dy*.001;delta[i+2]=dz*.001
 }
 // 仅过滤位移场，原网格不做全局平滑。
 const mean=new Float32Array(p.length),n=new Uint16Array(p.length/3)
 for(let i=0;i<triangles.length;i++){
   const a=triangles[i],b=triangles[i%3===2?i-2:i+1]
   for(let j=0;j<3;j++)mean[a*3+j]+=delta[b*3+j]
   n[a]++
 }
 for(let i=0;i<delta.length;i++)if(n[Math.floor(i/3)])delta[i]=delta[i]*.74+mean[i]*.26/n[Math.floor(i/3)]
 return delta
}
export function displace(p,delta,r){
 const {offsets,jointIds,weights}=r.skin,m=r.skinMatrices
 for(let v=0,i=0;i<p.length;i+=3,v++){
   const x=delta[i],y=delta[i+1],z=delta[i+2]
   if(!x&&!y&&!z)continue
   if(!m){p[i]+=x;p[i+1]+=y;p[i+2]+=z;continue}
   for(let a=offsets[v];a<offsets[v+1];a++){
     for(let d=0;d<3;d++){
       const j=jointIds[a]*12+d*4
       p[i+d]+=weights[a]*(m[j]*x+m[j+1]*y+m[j+2]*z)
     }
   }
 }
}
