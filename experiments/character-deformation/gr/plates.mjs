// 每个模型格来自离屏画布的真实 WebGL 绘制。参考格单独等比裁切，互不叠加。
export const refs={'40a':'40a-male-face-stylized-turnaround','40b':'40b-male-head-hairless-turnaround','40c':'40c-male-facial-expression-study','40d':'40d-male-hair-structure-study'}
export const refUrl=k=>'/tasks/assets/character/'+refs[k]+'.jpeg'
const cache=new Map()
export async function sheet({cols,w,h,title,cells}){
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
 const W=canvas.width=cols*w,H=canvas.height=56+Math.ceil(cells.length/cols)*(h+38)
 ctx.fillStyle='#f6f5ef';ctx.fillRect(0,0,W,H)
 ctx.fillStyle='#233736';ctx.font='600 21px Microsoft YaHei';ctx.fillText(title,18,36)
 ctx.fillStyle='#47736c';ctx.font='600 14px Segoe UI';ctx.textAlign='right';ctx.fillText('FISH COME     /     G1.1',W-18,34);ctx.textAlign='left'
 for(let i=0;i<cells.length;i++){
  const [name,id,opts]=cells[i],x=i%cols*w,y=56+Math.floor(i/cols)*(h+38)
  if(id==='rim'){
    const img=new Image()
    img.src='../views/gr/'+opts[0]+'.jpg';await img.decode()
    // 两帧同一视角的原始像素，直接截取画面右侧眼睛，不做图像修整。
    ctx.drawImage(img,786-w/2,229-h/2,w,h,x,y,w,h)
  }else if(id==='cycles'){
    const img=new Image()
    img.src='../views/gr/GR-'+opts[0]+'.jpg';await img.decode()
    const ratio=Math.min(img.naturalWidth/w,img.naturalHeight/h)
    ctx.drawImage(img,(img.naturalWidth-w*ratio)/2,(img.naturalHeight-h*ratio)/2,w*ratio,h*ratio,x,y,w,h)
  }else if(id==='prior'){
    const img=new Image()
    img.src='../views/gr/before0.jpg';await img.decode()
    const h0=img.naturalWidth*h/w
    ctx.drawImage(img,0,(img.naturalHeight-h0)/2,img.naturalWidth,h0,x,y,w,h)
  }else if(refs[id]){
    if(!cache.has(id)){
      const img=new Image();img.src=refUrl(id);await img.decode();cache.set(id,img)
    }
    const img=cache.get(id),d=img.naturalWidth/3
    const [n,frac=1,cx=.5,cy=.5]=opts
    const ww=Math.min(1,w/h)*d*frac,hh=Math.min(1,h/w)*d*frac
    ctx.drawImage(img,(n%3+cx)*d-ww/2,(Math.floor(n/3)+cy)*d-hh/2,ww,hh,x,y,w,h)
  }else{
    const img=new Image()
    img.src='data:image/jpeg;base64,'+window.gr.shot(opts,w,h,[id]);await img.decode()
    ctx.drawImage(img,x,y,w,h)
  }
  ctx.fillStyle='#2f4541';ctx.font='500 16px Microsoft YaHei';ctx.fillText(name,x+15,y+h+25)
  ctx.fillStyle='#ffffff96';ctx.fillRect(x,y,1,h)
 }
 return canvas.toDataURL('image/jpeg',.954).split(',')[1]
}
