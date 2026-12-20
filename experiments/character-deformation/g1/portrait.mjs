import * as T from 'three'
import {shortHair} from './hair.mjs'

// F 与 G1 的眉睫、眼球由各自的官方 GLB 提供。
// 未导出的两次过程白模只需摆入原生白色眼球，避免替代眼睛混入验收。
export async function accessories(meta,mesh,id){
  const group=new T.Group()
  if(id==='Raw'||id==='Base'){
    for(const eye of meta.eyes){
      const geo=new T.BufferGeometry()
      geo.setAttribute('position',new T.Float32BufferAttribute(eye.p,3))
      geo.setIndex(eye.f)
      geo.computeVertexNormals()
      group.add(new T.Mesh(geo,new T.MeshStandardMaterial({color:0xcfcac1,roughness:.75,side:T.DoubleSide})))
    }
  }
  const hair=id==='G1'?await shortHair(mesh):null
  if(hair)group.add(hair)
  group.userData.update=s=>{if(hair)hair.visible=!!s.hair}
  return group
}
