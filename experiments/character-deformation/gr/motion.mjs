// 角度均为度，正俯仰向下。两个眼球共用注视方向并加上各自的近距会聚。
export const states=['自然平视','半闭眼','闭眼','低头阅读','从书上抬眼','看远处','浅笑','专注浮漂','放松休息']
const values=[
 [0,0,0,0,0,0,0,0,0,0,.42],
 [0,0,0,5,0,.47,0,0,0,.07,.42],
 [0,0,0,1,0,1,0,0,0,.1,.42],
 [15,1,-1,15,-4,.066,0,.11,0,.03,3.1],
 [6,0,0,-12,2,0,0,0,.28,0,1.2],
 [-3,24,-1,-2,10,0,0,.12,0,.05,.1],
 [0,0,-1,-1,0,.07,1,0,.06,.65,.45],
 [2,3,0,2,3,.085,0,.83,0,.28,.16],
 [4,5,9,4,-7,.29,.12,0,0,.8,.51]
]
export const duration=15
export const defaults=[...values[0]]
export function pose(i){return values[i].slice()}
const mod=(i,changes)=>Object.assign(pose(i),changes)
const frames=[
 [0,0],[.64,0],[.73,2],[.78,2],[.94,0],[1.12,0],
 [1.37,mod(0,{4:-17})],[1.73,mod(0,{4:-17})],[2.09,mod(0,{4:15})],[2.42,mod(0,{4:15})],
 [2.74,mod(0,{3:-12})],[3.16,mod(0,{3:9})],[3.46,0],[3.85,0],
 [4.08,mod(0,{0:4,3:16,5:.24})],[4.75,3],[5.38,mod(3,{4:5})],[5.61,mod(3,{4:-7})],
 [6.31,3],[6.52,mod(4,{0:16,3:-15})],[7.03,4],[7.57,4],[8.08,0],[8.52,0],
 [9.18,6],[9.85,6],[10.54,0],[10.76,0],[10.92,mod(0,{4:15,5:.38})],[11.59,5],[12.09,5],
 [12.7,7],[13.06,7],[13.8,8],[14.03,8],[14.46,0],[15,0]
].map(([t,v])=>[t,typeof v==='number'?pose(v):v])
export function sample(t){
 t=Math.max(0,Math.min(t,duration))
 const j=Math.max(1,frames.findIndex(([k])=>k>=t))
 const [t0,a]=frames[j-1],[t1,b]=frames[j]
 const f=(t-t0)/(t1-t0),w=f*f*(3-2*f)
 return a.map((x,i)=>x+(b[i]-x)*w)
}
export function recipe(input,fit=true,linked=true){
 const [pitch,yaw,tilt,down,side,blink,Smile,Focus,Lift,Ease,converge]=input
 const Up=linked?Math.max(0,-down/17)*(1-blink):0
 const Down=linked?Math.max(0,down/21)*(1-blink):0
 return {pitch,yaw,tilt,down,side,converge,weights:{Fit:+fit,Blink:blink,Bend:4*blink*(1-blink),Smile,Focus,Lift,Ease,Up,Down}}
}
