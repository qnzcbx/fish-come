// 将实际玻璃的世界矩阵求逆，在玻璃局部平面求交。只折射深度在玻璃之后的颜色。
export const rainGlass = `
uniform mat4 pane[3],eye;
uniform vec4 beads;
vec3 rnd(vec2 p){vec3 v=fract(p.xyx*vec3(.1831,.2733,.0973));v+=dot(v,v.yzx+31.3);return fract((v.xxy+v.yzz)*v.zyx);}
vec3 beadsAt(vec2 p,float wet,float t){
 vec2 q=p*44.;
 vec3 r=rnd(floor(q));
 vec2 f=fract(q)-.19-.62*r.xy;
 float rad=.047+.13*r.y*r.y;
 vec2 g=p*vec2(13.,3.7);
 vec3 a=rnd(floor(g));
 float cycle=fract(t*(.044+.061*a.y)+a.z);
 float down=smoothstep(.18,.95,cycle);
 vec2 d=fract(g)-vec2(.18+.64*a.x+.013*sin(g.y*13.+a.y*47.),.89-.78*down);
 d.y*=3.51;
 float run=smoothstep(a.z,a.z+.22,wet)*smoothstep(0.,.14,cycle)*(1.-smoothstep(.9,1.,cycle));
 float line=(1.-smoothstep(.002,.019,abs(d.x)))*smoothstep(.0,.12,d.y)*(1.-smoothstep(.14,1.15,d.y))*run;
 // 流痕扫过的小珠逐渐消失，下滑的珠体同时增大。
 float mask=smoothstep(r.z,r.z+.15,wet)*(1.-line);
 d.y*=.78;
 vec2 big=d/(.036+.034*down);
 float bead=run*(1.-smoothstep(.63,1.1,length(big)));
 vec2 small=f/rad;
 float m=mask*(1.-smoothstep(.38,1.26,length(small)));
 vec2 n=big*bead+small*m;
 return vec3(n,line*.11+bead+m);
}
vec3 onGlass(vec3 c,vec3 p){
 vec3 ray=(eye*vec4(p,0.)).xyz;
 for(int i=0;i<3;i++){
 vec3 org=(pane[i]*eye[3]).xyz;
 vec3 stepRay=(pane[i]*vec4(ray,0.)).xyz;
 if(abs(stepRay.z)<.0001)continue;
 float u=-org.z/stepRay.z;
 if(u<=0.||u>=1.)continue;
 vec2 uv=org.xy+stepRay.xy*u;
 if(i==0){
 if(abs(uv.x)>.835||abs(uv.y)>.895)continue;
 }else{
 if(abs(uv.x)>.227||abs(uv.y)>.85||abs(uv.y+.27)<.0135||abs(uv.y-.29)<.0135)continue;
 }
 float fade=1.-smoothstep(2.9,6.,length(p)*u);
 vec3 g=beadsAt(uv+float(i)*4.,beads.y,beads.x)*fade;
 vec3 back=texture2D(frame,clamp(v-g.xy*.009,.0,1.)).rgb;
 vec3 tint=vec3(.49,.589,.74)*beads.z;
 return mix(c,back,clamp(g.z,0.,1.))*(1.-.19*g.z)+tint*(.05*g.z+pow(max(0.,dot(g.xy,vec2(-.72,.85))),3.)*2.);
 }
 return c;
}
`;
