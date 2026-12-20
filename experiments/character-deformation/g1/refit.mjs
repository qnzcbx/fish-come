// 第二轮完全在原生参数域中做。分别调腋下、肘窝、上臂两侧和前臂，避免整段等比增厚。
export function refit(s){
 s.name='G1-185'
 s.clean=true
 Object.assign(s.targets,{11:49,7:92,1:99,29:.82})
 const d=s.detail,c=d.localContours,p=d.proportions
 Object.assign(p,{headWidth:-7,neck:-10,shoulder:7,shoulderY:25,underarm:-5,
  chest:-4,chestSide:-4,waist:-5,waistDepth:-5,upper:-7,lower:-9,hip:5,thigh:1,
  knee:-4,calf:-1,ankle:-6,legDepth:2,ribDepth:2,hand:2,headZ:-4})
 Object.assign(d,{deltoid:20,shinDefinition:48,abdomen:-21,posture:20,armProfile:-16,forearmProfile:-9})
 Object.assign(c,{cap:5,slope:-1.8,bladeRelief:5.5,spineRelief:1.25,ribSweep:3.2,lumbarFill:1.4,rearArm:2,
  Torsofront3:-2.5,Torsofront4:-3.5,Torsofront5:-3.8,Torsofront6:-1,Torsofront7:1.2,Torsofront8:1.5,
  Torsofront9:2.5,Torsofront10:7,Torsofront11:15,Torsofront12:14,Torsofront13:4,Torsofront14:2,
  Torsooutside8:-2,Torsooutside9:-4,Torsooutside10:-3,Torsooutside11:-2,Torsooutside12:0,
  Torsoback9:-1,Torsoback10:1.5,Torsoback11:2,Torsoback13:-1.3,
  Armoutside0:1,Armoutside1:4,Armoutside2:4.2,Armoutside3:3.8,Armoutside4:-.5,Armoutside5:-8,Armoutside6:-5.8,Armoutside7:-.3,Armoutside8:.4,Armoutside9:-1,
  Arminside0:-2,Arminside1:-3.6,Arminside2:-2,Arminside3:.6,Arminside4:-.8,Arminside5:-6,Arminside6:-2,Arminside7:.2,Arminside10:-1,
  Armdepth1:1,Armdepth2:2.3,Armdepth3:3.3,Armdepth4:2,Armdepth5:-.5,Armdepth6:-.4,Armdepth7:1.4,
  Leginside14:-5,Leginside13:-6,Leginside12:-3,Leginside11:0,Leginside10:1.5,
  Legoutside13:5,Legoutside14:4,Legoutside12:3.5,Legfront9:1,Legfront10:3,Legfront11:2.6,Legfront12:4,Legfront13:6,Legback13:5,Legback14:3,
  Legfront7:-1,Legfront8:1,Leginside8:-1,Legoutside8:-.5,Legoutside5:2.5,Leginside4:2,Legback4:2.6,Legback5:3.8})
 for(const side of ['left','right'])Object.assign(d.breasts[side],{projection:-1,width:3,upper:1,lower:-4,roundness:-10,lift:-2,spacing:0})
 for(const side of ['left','right'])Object.assign(d.glutes[side],{width:2.5,projection:5,upper:6,turn:6,spread:10})
 Object.assign(s.head.values,{faceWidth:-6,temples:4,forehead:3,browHeight:-6,browDepth:27,browArch:-28,
  eyeOpen:-62,eyeTilt:25,eyeWidth:48,eyeSize:5,eyeHeight:-4,eyeSpace:4,eyeDepth:6,bridge:19,noseWidth:-2,noseLength:5,
  tipAngle:-12,cheekbone:21,cheekHeight:10,cheekVolume:11,mouthWidth:-12,mouthHeight:11,upperLip:13,lowerLip:13,cornerLift:20,
  jawWidth:-27,jawHeight:-3,chinLength:7,chinWidth:-6,chinDepth:12,earSize:-8})
 return s
}
