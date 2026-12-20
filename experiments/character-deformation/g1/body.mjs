// 在用户本机安装的 Humanoit 开发包中进行独立的 Creator 拟合。所有产物仅写入实验目录。
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL, fileURLToPath } from 'node:url'
const out=resolve(dirname(fileURLToPath(import.meta.url)), '../views/g1')
mkdirSync(out,{recursive:true})
const home=resolve(process.env.H185_HOME??join(process.env.LOCALAPPDATA,'Humanoit'))
const source=join(home,'source'), mod=f=>import(pathToFileURL(join(source,f)))
const req=createRequire(join(source,'package.json'))
process.env.HUMANOIT_HOME ||= join(home,'data')
process.env.HUMANOIT_PACKAGES_ROOT ||= join(process.env.HUMANOIT_HOME,'PrivateAssets/Companion/Packages')
const {companionPaths}=await mod('services/humanoit-home.mjs')
const {readMountedFile}=await mod('services/package-store.mjs')
const {loadEpic}=await mod('src/epic/index.js')
const {loadPoseSkin}=await mod('src/posing/skin.js')
const {project,calculate}=await mod('src/app/models.js')
const {neutralState}=await mod('src/rig/schema.js')
const {root,pack}=companionPaths()
const read=key=>readMountedFile('Runtime/'+key,pack,root)
const B=await loadEpic({bytes:await read('epic/form-v1.bin'),poseSkin:await loadPoseSkin({bytes:await read('posing/skin-v1.bin')})})
await B.enableReference()
await B.enableHead({bytes:await read('head/model-v1.bin')})
const {unzipSync}=req('fflate')
const h185=JSON.parse(new TextDecoder().decode(unzipSync(readFileSync(join(home,'research/H185-fit.humanoit')))['project.json']))
const adult={...project('neutral'),custom:true,detail:{balancedShoulders:1,proportionVersion:2},targets:{0:185,1:99,4:78,6:86,7:96,11:56,12:38,13:37.5,17:32,19:17,27:-.45,28:-1.8,29:1.15}}
if(process.argv.includes('--info')){
 console.log('presets',Object.keys(B.presets),Object.keys(B.poses).slice(0,33))
 console.log(B.controls.slice(0,31).map((v,i)=>[i,v.id,v.label,v.min,v.max].join(':')).join(' '))
 console.log('athletic',!!(await readMountedFile('BodySources/Athletic.body',pack,root).catch(()=>null)))
 for(const s of [h185,adult]){
  const r=calculate(B,neutralState(s))
  console.log(s.preset,r.stature,r.raw?.length,Array.from(r.values).map(v=>v.toFixed(2)).join(' '),r.restPositions.length, r.positions.length, r.restJoints.length, Object.keys(r.head??{}).slice(0,10))
 }
}

const g1=structuredClone(adult)
Object.assign(g1,{name:'G1-185',pose:'relaxed',targets:{
  0:184.86,1:100,4:79,6:87,7:96,10:38,11:56,12:37,13:37,15:37,16:27,
  17:31.6,19:16.2,21:39,25:28.2,26:21.3,27:-.45,28:-1.80,29:1.02
}})
Object.assign(g1.detail,{
  proportions:{shoulder:6,shoulderY:23,pelvisY:-16,kneeY:-8,waist:-4,waistDepth:-4,hip:1,seatDepth:4,chest:-3,ribDepth:1,hand:3,
   neck:-7,head:-2,headWidth:-5,upper:-3,lower:-8,arm:0,calf:0,thigh:-4,legDepth:-2,ankle:-4,
   headZ:-6,ribZ:25,waistZ:-15,seatZ:-12,kneeZ:-3,chestSide:-3,underarm:-1},
  localContours:{cap:3,slope:.8,bladeRelief:2,spineRelief:1.4,lumbarFill:1.8,rearArm:2,
   Torsooutside10:-2,Torsooutside11:-1,Torsooutside12:1,Torsofront11:5,Torsofront12:4,
   Torsofront9:3,Torsofront10:5,Torsofront4:-4,Torsofront5:-5,Torsofront6:-3,Torsoback6:-1,
   Torsooutside6:1.5,Torsooutside7:1,Torsooutside8:-1,Torsooutside9:-2,forearmLength:-4,
   Armoutside1:1.5,Armoutside2:1.8,Armoutside3:3,Armoutside4:2,Arminside4:1.8,Armdepth3:2.1,Armdepth4:1.7,
   Armoutside6:-1.8,Armoutside7:-1,Armdepth6:-1.5,Armdepth7:-1.2,Armdepth9:-.6,Armdepth10:-1,Arminside10:-1,
   Legoutside4:1.3,Leginside5:1.2,Leginside13:-2,Leginside14:-2.5,Legfront10:2.4,Leginside10:1.6,Legfront12:2.5,Legoutside13:2},
  deltoid:12,shinDefinition:24,abdomen:-14,taper:5,posture:13,
  breasts:{projection:6,width:5,upper:9,lower:8,lift:2},
  glutes:{projection:3,upper:5,dip:1.5,transition:2.5}
})
for(const k of ['breasts','glutes']){const row=g1.detail[k]; g1.detail[k]={left:row,right:{...row}}}
// 不套用真人身份。眼裂宽度、眼尾高度、口角和下颌分别保留可编辑值。
Object.assign(g1.head.values,{faceWidth:-7,forehead:4,temples:3,skullDepth:4,
 browHeight:3,browArch:-17,browDepth:19,eyeSize:4,eyeWidth:31,eyeTilt:22,eyeOpen:-31,eyeSpace:5,eyeDepth:6,
 bridge:10,noseWidth:-7,noseDepth:10,noseLength:4,tipAngle:-5,
 cheekVolume:9,cheekbone:13,cheekHeight:8,upperLip:7,lowerLip:5,cornerLift:5,mouthWidth:-5,mouthDepth:-6,
 jawWidth:10,jawHeight:2,chinDepth:14,chinWidth:9,chinLength:2,earSize:-7})
Object.assign(g1.look,{skin:'#d4a484',shorts:'#373943',skinRoughness:55,skinTexture:28})
const raw=structuredClone(g1)
const {refit}=await import('./refit.mjs')
refit(g1)
if(process.argv.includes('--check-groom')){
 const {readProject}=await mod('src/app/storage.js')
 const result=await readProject(readFileSync(join(out,'G1-185-Groom.humanoit')),undefined,{referencesOnly:true})
 const second=calculate(B,neutralState(result))
 const original=calculate(B,neutralState(g1))
 const peak=second.restPositions.reduce((a,x,i)=>Math.max(a,Math.abs(x-original.restPositions[i])),0)
 console.log('带发型原生工程',result.look.groom.lockGroups.length,second.stature,'与拟合稿最大差值 mm',1000*peak)
 if(peak>1e-5||result.look.groom.lockGroups.length!==128)throw Error('绑定与发型母版的身形或发束数不符')
 const {capture}=await import('./poses.mjs')
 const {neck_01,neck_02,head}=capture(B,calculate,neutralState(g1),out,'ReadAngles')
 console.log('原生阅读姿态',JSON.stringify({neck_01,neck_02,head}))
}else if(!process.argv.includes('--info')){
 const {bundle,readProject}=await mod('src/app/storage.js')
 const first=calculate(B,neutralState(g1))
 const before=first.restPositions.slice()
 g1.solved=Array.from(first.raw)
 {
   const {capture}=await import('./poses.mjs')
   g1.angles=capture(B,calculate,neutralState(g1),out,'StudyAngles')
   g1.name='G1-185-Fit'
 }
 const bytes=await bundle(g1)
 const saved=await readProject(bytes)
 const second=calculate(B,neutralState(saved))
 const peak=second.restPositions.reduce((a,x,i)=>Math.max(a,Math.abs(x-before[i])),0)
 console.log('原生往返',first.stature,second.stature,peak, Object.keys(saved.detail))
 if(peak>1e-5)throw Error('重新载入有偏差')
 writeFileSync(join(out,'G1-185-Fit.humanoit'),bytes)
 for(const [name,s] of Object.entries({F:h185,Base:adult,Raw:raw,Trial:saved,G1:saved})){

   const r=calculate(B,neutralState(s))
   const p=r.restPositions.slice(), joints=r.restJoints.slice()
   const a=Object.fromEntries(B.jointNames.map((k,i)=>[k,Array.from(joints.slice(i*3,i*3+3))]))
   console.log(name,r.stature,Array.from(r.values).map(x=>x.toFixed(1)).join(' '),a.upperarm_l.map(x=>x.toFixed(3)),a.thigh_l.map(x=>x.toFixed(3)))
   writeFileSync(join(out,name+'.tmp'),Buffer.from(new Float32Array(p).buffer))
   if(!process.argv.includes('--quick'))(await import('./poses.mjs')).capture(B,calculate,neutralState(s),out,name)
   writeFileSync(join(out,name+'.landmarks.json'),JSON.stringify({a,values:Array.from(r.values),head:Object.keys(r.head??{}),poses:Object.keys(B.poses)}))
 }
 writeFileSync(join(out,'faces.bin'),Buffer.from(new Uint32Array(B.triangles).buffer))
}
