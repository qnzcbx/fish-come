// 参考图始终是独立的等比取景，只用于比对。其他栏目逐格用同一相机拍摄实际几何。
const local='/experiments/character-deformation/views/g1/'
const sources={reading:local+'native-read.png',studio:local+'native-hair.png',right:local+'native-right.png',back:local+'native-back.png',top:local+'native-top.png',hair:'/tasks/assets/character/34e-male-hairstyle-turnaround.png',body:'/tasks/assets/character/34-athletic-male-185-body-turnaround.png',face:'/tasks/assets/character/34b-male-face-turnaround.png'}
export async function sheet({title,cells,cols,w,h}){
 const c=document.createElement('canvas')
 const ctx=c.getContext('2d')
 c.width=w*cols;c.height=54+Math.ceil(cells.length/cols)*(h+38)
 ctx.fillStyle='#f6f5f1';ctx.fillRect(0,0,c.width,c.height)
 ctx.font='600 21px "Microsoft YaHei"';ctx.fillStyle='#233538';ctx.fillText(title,20,34)
 ctx.textAlign='right';ctx.font='600 14px "Segoe UI"';ctx.fillStyle='#427672';ctx.fillText('FISH COME    /    G.1      +      185 CM',c.width-20,33);ctx.textAlign='left'
 for(let i=0;i<cells.length;i++){
  const [label,q]=cells[i]
  const x=i%cols*w,y=54+Math.floor(i/cols)*(h+38)
  const img=new Image()
  img.src=q.ref?sources[q.ref]:'data:image/jpeg;base64,'+await window.lab.shot(q,w,h)
  await img.decode()
  ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip()
  if(q.ref==='body'){
    const a=h/img.naturalHeight
    const u=[288,676,1061,1468][q.col||0]
    ctx.fillStyle='#aca9ae';ctx.fillRect(x,y,w,h)
    ctx.drawImage(img,x+w/2-u*a,y,img.naturalWidth*a,h)
  }else if(q.ref==='face'||q.ref==='hair'){
    const a=Math.max(w,h),n=q.col||0
    ctx.drawImage(img,x+(w-a)/2-(n%3)*a,y+(h-a)/2-Math.floor(n/3)*a,a*3,a*2)
  }else if(q.ref){
    const span=img.naturalHeight,start=q.ref==='studio'||q.ref==='reading'?(q.col||0)*span:(img.naturalWidth-span)*.5
    ctx.drawImage(img,start,0,span,span,x,y,w,h)
  }else ctx.drawImage(img,x,y,w,h)
  ctx.restore()
  ctx.fillStyle='#253e41';ctx.font='500 16px "Microsoft YaHei"'
  ctx.fillText(label,x+16,y+h+25)
  if(i%cols>0){ctx.fillStyle='#ffffff78';ctx.fillRect(x,y,1,h)}
 }
 return c.toDataURL('image/jpeg',.952).split(',')[1]
}