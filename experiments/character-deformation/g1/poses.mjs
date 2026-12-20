// 让手臂、脊柱与腿在各自的关节空间解算，保留原生的指形、辅助骨响应及多重权重。
import {refine,displace} from './sculpt.mjs'
import {writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {Vector3 as V,Quaternion as Q,Euler,MathUtils} from 'three'
const rad=MathUtils.degToRad
const vec=(x,y,z)=>new V(x,y,z)
const pitch=a=>new Q().setFromAxisAngle(vec(1,0,0),rad(a))
const fmt=v=>v.map(x=>Math.round(x*1e6)/1e6)
export function capture(B,calculate,s,out,name){
 const names=B.jointNames,idx=k=>names.indexOf(k),N=names.length
 const pose=(opt={})=>calculate(B,{...s,pose:'relaxed',...opt},{clearance:false})
 const initial=pose(),P=initial.restPositions.slice(),J=initial.restJoints.slice(),R=initial.restRotations.slice()
 const j=k=>new V().fromArray(J,idx(k)*3)
 const rest=k=>new Q().fromArray(R,idx(k)*4).normalize()
 const q0=names.map((k,i)=>new Q().fromArray(initial.rotations,i*4).multiply(rest(k).invert()))
 const len=P.length, meta={names,parents:Array.from(B.parents),len,poses:{},eyes:[]},buffers=[]
 const save=(id,a)=>writeFileSync(join(out,id),Buffer.from(a.buffer,a.byteOffset,a.byteLength))
 // 把原生眼球投影到焊接后的头部坐标。与嘴、眼睑一起沿用模型自身的比例。
 const m=initial.rest.headProjection
 for(const k of ['eyeLeft','eyeRight']){
  const p=initial.head[k],h=initial.head.anchor,c=[]
  for(let i=0;i<p.length;i+=3){
   const x=p[i]-h[2949*3],y=p[i+1]-h[2949*3+1],z=p[i+2]-h[2949*3+2]
   for(let a=0;a<3;a++)c.push(P[2949*3+a]+m[a]*x+m[4+a]*y+m[8+a]*z)
  }
  meta.eyes.push({p:fmt(c),f:Array.from(initial.head.layout[k])})
 }
 if(name==='G1'){
   const {offsets,jointIds,weights}=initial.skin
   for(const [k,a] of Object.entries({offsets:new Uint32Array(offsets),jointIds:new Uint16Array(jointIds),weights:new Float32Array(weights)}))save(k+'.tmp',a)
   console.log('eyes',meta.eyes[0].p.slice(0,3),meta.eyes[0].f.length,'skin',weights.length)
 }
 function motion(id){
   const delta={},angles={}
   const set=(k,q)=>{
    if(idx(k)<0)throw Error(k)
    const parent=names[B.parents[idx(k)]],b=rest(k),p=delta[parent]??q0[idx(parent)]??new Q()
    const e=new Euler().setFromQuaternion(b.clone().invert().multiply(p.clone().invert()).multiply(q).multiply(b),'ZYX')
    angles[k]=[e.x,e.y,e.z].map(MathUtils.radToDeg)
    delta[k]=q
   }
   const aim=(a,b,v,d=q0[idx(a)])=>new Q().setFromUnitVectors(j(b).sub(j(a)).applyQuaternion(d).normalize(),v.normalize()).multiply(d)
   const sit=id==='sit',std=id==='study'
   if(sit){
    set('pelvis',pitch(-10))
    for(const [i,t] of [-4,2,7,10,11].entries())if(idx('spine_0'+(i+1))>=0)set('spine_0'+(i+1),pitch(t))
   }
   if(sit||id==='read'){
    set('neck_01',pitch(sit?12:8));set('neck_02',pitch(14));set('head',pitch(sit?12:21))
   }
   for(const sign of [-1,1]){
    const side=sign>0?'_l':'_r',k=n=>n+side,cl=k('clavicle'),u=k('upperarm'),l=k('lowerarm'),h=k('hand')
    const lift=id==='lateral'&&sign<0,reach=id==='reach',bend=(id==='elbow'||id==='deep')&&sign<0
    if(!sit&&!reach&&!lift){
     const scale=std?.62:1
     for(const [finger,curl] of Object.entries({index:[4,7,4],middle:[7,13,6],ring:[10,17,8],pinky:[13,21,11]})){
       curl.forEach((v,i)=>angles[k(finger+'_0'+(i+1))]=[0,0,v*scale])
     }
    }
    if(sit){
     const t=k('thigh'),c=k('calf'),f=k('foot')
     set(t,aim(t,c,vec(.105*sign,-.105,1),pitch(-88)))
     set(c,aim(c,f,vec(.015*sign,-1,-.19),pitch(10)));set(f,new Q())
    }
    if(lift||reach||sit){
     const y=lift?13:reach?4:0,z=reach?21:sit?11:1
     const d=new Q().setFromEuler(new Euler(0,-sign*rad(z),sign*rad(y),'ZYX'))
     set(cl,d)
    }
    let up=vec(sign*(std?.26:.202),-1,std?-.1:-.12)
    let low=vec(sign*(std?.285:.077),-1,std?.19:.26)
    if(lift){up=vec(sign,0,.045);low=vec(sign,-.01,.09)}
    if(reach){up=vec(.045*sign,-.04,1);low=vec(-.10*sign,.03,1)}
    if(sit){up=vec(.14*sign,-1,.30);low=vec(-.29*sign,-.345,1)}
    if(bend){up=vec(.14*sign,-1,id==='deep'?.22:.01);low=vec(-.09*sign,id==='deep'?.745:0,id==='deep'?.67:1)}
    const qu=aim(u,l,up)
    set(u,qu)
    let ql=aim(l,h,low)
    if(lift)ql=aim(l,h,low,qu)
    if(reach||sit)ql=new Q().setFromAxisAngle(low.normalize(),sign*rad(sit?112:93)).multiply(ql)
    set(l,ql)
    if(std||sit||lift||reach){
     const dock=ql.clone().multiply(q0[idx(l)].clone().invert()).multiply(q0[idx(h)])
     set(h,sit?aim(h,k('middle_01'),vec(-.29*sign,-.213,1),dock):dock)
    }
   }
   // 从目标欧拉角减去 relaxed 原有角度，交回原生求解器。
   for(const [k,a] of Object.entries(angles)){
    const key=k.split('_')[0],base=({clavicle:[0,1.6,-3],upperarm:[-6,28,11],lowerarm:[0,0,23],hand:[-7,0,-4]})[key]
    if(base)for(let i=0;i<3;i++)a[i]-=base[i]
   }
   if(name==='StudyAngles'||name==='ReadAngles')return angles
   return pose({angles,...(id==='smile'?{head:{...s.head,expression:{smile:.31}}}:{})})
 }
 if(name==='StudyAngles')return motion('study')
 if(name==='ReadAngles')return motion('read')
 const correction=name==='G1'?refine(P,j,B.triangles):null
 if(correction)save('G1.delta.tmp',correction)
 const ids=name==='Base'?['bind','study']:['bind','study','stand','reach','lateral','elbow','deep','sit','read','smile']
 for(const id of ids){
   const r=id==='bind'?pose({pose:'a'}):motion(id)
   const p=r.positions.slice(),a=r.joints.slice(),mats=Array.from(r.skinMatrices??[])
   if(correction)displace(p,correction,r)
   const joints=Object.fromEntries(names.map((k,i)=>[k,fmt(Array.from(a.slice(3*i,3*i+3)))]))
   // 求解器只将落地平移写入关节点，转换至已落地的官方 A 姿绑定空间。
   if(mats.length)for(let b=0;b<N;b++)for(let a0=0;a0<3;a0++){
    const offset=b*12+a0*4,ref=meta.poses.bind.j[names[b]]
    mats[offset+3]=a[b*3+a0]-mats[offset]*ref[0]-mats[offset+1]*ref[1]-mats[offset+2]*ref[2]
   }
   meta.poses[id]={i:buffers.length,j:joints,m:fmt(mats)}
   buffers.push(Buffer.from(p.buffer))
   if(name==='G1')console.log(id,...['upperarm_r','lowerarm_r','hand_r','thigh_l','calf_l','foot_l','head'].map(k=>joints[k].map(x=>Math.round(x*100)).join(',')))
 }
 writeFileSync(join(out,name+'.bin'),Buffer.concat(buffers))
 writeFileSync(join(out,name+'.json'),JSON.stringify(meta))
}
