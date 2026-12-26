"""本地硬件离屏光栅化，正投影和 36 mm 宽画幅透视，共用相机、着色和环境遮蔽。"""

from lab import *
from PIL import Image
import moderngl as gl
from solve import unit
import cv2

cv2.setNumThreads(2)
vert = """#version 330
in vec3 p,n,c;
in vec2 uv;
uniform mat3 view;
uniform vec3 center;
uniform vec4 fr;
out vec3 N,C,P;
out vec2 U;
void main(){
 P=view*(p-center);
 N=view*n; C=c; U=uv;
 float w=1.-fr.z*P.z;
 gl_Position=vec4(2.*P.xy/fr.xy,-P.z*0.25,w);
}
"""
frag = """#version 330
in vec3 N,C,P;
in vec2 U;
out vec4 normalDepth;
out vec4 diffuse;
uniform int mode;
uniform sampler2D hair;
void main(){
 vec3 normal=normalize(N);
 vec3 albedo=C;
 if(mode==2 && texture(hair,U).a<.17) discard;
 if(!gl_FrontFacing)normal=-normal;
 normalDepth=vec4(normal,P.z);
 diffuse=vec4(albedo,(float(mode)+1.)/10.);
}
"""
post = """#version 330
uniform sampler2D nd,diff;
uniform vec4 fr;
in vec2 uv;
out vec4 o;
const float pi=3.14159265;
void main(){
 vec4 a=texture(diff,uv);
 float vignette=dot(uv-.5,uv-.5);
 vec3 bg=mix(vec3(.88,.89,.895),vec3(.765,.797,.824),uv.y*.55+vignette*.85);
 if(a.w<.05){o=vec4(bg,1);return;}
 int mode=int(round(a.w*10.))-1;
 vec4 b=texture(nd,uv);
 vec3 n=normalize(b.xyz);
 vec3 v=normalize(vec3(-fr.z*(uv-.5)*fr.xy,1.));
 float ao=0.;
 float rnd=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 float r0=min(.055,fr.y*.06);
 for(int i=0;i<24;i++){
  float u=(float(i)+.35+rnd*.55)/24.;
  float theta=2.39996*float(i)+6.283*rnd;
  vec2 d=r0*(.019+u*u)*vec2(cos(theta),sin(theta));
  vec4 h=texture(nd,uv+d/fr.xy);
  vec3 ray=vec3(d,h.w-b.w);
  float l=length(ray)+.000005;
  ao+=max(0.,dot(n,ray)/l-.075)*max(0.,1.-l/(r0*1.6))*step(.1,dot(h.xyz,h.xyz));
 }
 ao=max(.31,1.-ao*.096);
 vec3 light=normalize(vec3(-.54,.78,.65));
 vec3 edge=normalize(vec3(.9,.65,-.54));
 float key=dot(n,light);
 float side=max(0.,dot(n,edge));
 float wrap=clamp(.28+.72*key,0.,1.);
 float fill=clamp(.5+.5*dot(n,normalize(vec3(.65,.2,.6))),0.,1.);
 vec3 lit=vec3(.285,.27,.273)+vec3(.76,.713,.67)*wrap+vec3(.185,.205,.245)*fill+vec3(.48,.55,.69)*side*side;
 vec3 col=pow(max(a.rgb,vec3(.001)),vec3(2.2))*lit*ao;
 float spec=max(0.,dot(n,normalize(light+v)));
 float fres=pow(1.-clamp(dot(n,v),0.,1.),3.);
 if(mode==1){col+=vec3(.66*pow(spec,186.)+.048*pow(spec,16.))*ao;}
 else if(mode==2||mode==3)col+=vec3(.023,.024,.028)*pow(spec,17.)*ao;
 else if(mode!=4)col+=vec3(.038*pow(spec,22.)+.08*fres*side)*ao;
 col+=vec3(.025,.03,.035)*side*side*ao;
 o=vec4(pow(col,vec3(1./2.2)),1.);
}
"""


def normal(v, f):
    a, b, c = v[f].transpose(1, 0, 2)
    n = np.cross(b - a, c - a)
    out = np.zeros_like(v)
    for k in f.T:
        np.add.at(out, k, n)
    return unit(out)


class Studio:
    def __init__(self):
        ctx = self.ctx = gl.create_standalone_context()
        self.shader = ctx.program(vertex_shader=vert, fragment_shader=frag)
        self.light = ctx.program(
            vertex_shader="""#version 330
   out vec2 uv;
   void main(){uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(uv*2.-1.,0.,1.);}""",
            fragment_shader=post,
        )
        self.tri = ctx.vertex_array(self.light, [])
        im = Image.open("k0/hair.png").convert("RGBA").transpose(Image.Transpose.FLIP_TOP_BOTTOM)
        self.tex = ctx.texture(im.size, 4, im.tobytes())
        self.tex.build_mipmaps()
        self.refs = []
        self.size = None
        self.objs = []
        print("renderer", ctx.info["GL_RENDERER"], flush=True)

    def bind(self, meshes, mode):
        for r in self.objs:
            r.release()
        self.objs = []
        self.draw = []
        for name, attr in meshes.items():
            if name in ["Hair", "Strands"] and mode != "hair":
                continue
            if name in ["Brow", "Lash"] and mode == "clay":
                continue
            v, f, c, uv = [attr.get(k) for k in ["v", "f", "rgb", "uv"]]
            if mode == "clay" and name != "Shorts":
                c = np.broadcast_to([0.727, 0.717, 0.692], v.shape)
            if uv is None or uv.ndim != 2:
                uv = np.zeros((len(v), 2), "f")
            n = normal(v, f)
            if name == "Body" and len(v) == 56742:
                ids = np.load("k0/base.npz")["native"]
                s = np.zeros_like(n)
                np.add.at(s, ids, n)
                n = unit(s[ids])
            b = self.ctx.buffer(np.column_stack((v, n, c, uv)).astype("f").tobytes())
            t = self.ctx.buffer(f.astype("i").tobytes())
            vao = self.ctx.vertex_array(self.shader, [(b, "3f 3f 3f 2f", "p", "n", "c", "uv")], t)
            self.objs.extend([b, t, vao])
            self.draw.append(
                (
                    vao,
                    dict(Eye=1, Hair=2, Strands=3, Brow=4, Lash=4, Shorts=4).get(name, 0)
                    if mode != "clay"
                    else 0,
                )
            )

    def frame(
        self, center=(0, 1.717, 0.023), height=0.355, yaw=0, pitch=0, lens=0, size=(720, 800), ss=1.35
    ):
        ctx = self.ctx
        w, h = [round(ss * x) for x in size]
        if (w, h) != self.size:
            for r in self.refs:
                r.release()
            self.size = (w, h)
            nd = ctx.texture((w, h), 4, dtype="f2")
            diff = ctx.texture((w, h), 4)
            for a in (nd, diff):
                a.filter = (gl.NEAREST, gl.NEAREST)
                a.repeat_x = False
                a.repeat_y = False
            z = ctx.depth_renderbuffer((w, h))
            self.fbo = ctx.framebuffer([nd, diff], z)
            self.last = ctx.simple_framebuffer((w, h), components=4)
            self.refs = [self.fbo, self.last, nd, diff, z]
        self.fbo.use()
        self.fbo.clear(0, 0, 0, 0, depth=1)
        ctx.enable(gl.DEPTH_TEST)
        width = height * w / h
        fr = (width, height, 36 / (lens * width) if lens else 0, 0)
        view = R.from_euler("YX", [yaw, -pitch], degrees=True).as_matrix()
        self.shader["view"].write(view.astype("f").tobytes())
        self.shader["fr"].value = fr
        self.shader["center"].value = center
        self.tex.use(0)
        self.shader["hair"].value = 0
        for vao, mode in self.draw:
            self.shader["mode"].value = mode
            vao.render()
        self.last.use()
        ctx.disable(gl.DEPTH_TEST)
        self.refs[2].use(0)
        self.refs[3].use(1)
        self.light["nd"].value = 0
        self.light["diff"].value = 1
        self.light["fr"].value = fr
        self.tri.render(vertices=3)
        raw = np.frombuffer(self.last.read(components=3, alignment=1), np.uint8).reshape(h, w, 3)[::-1]
        return Image.fromarray(cv2.resize(raw, size, interpolation=cv2.INTER_AREA))


if __name__ == "__main__":
    st = Studio()
    k = load("data/K2.npz")
    st.bind(dict(Body=k), "clay")
    ims = []
    for a in [0, 35, 90]:
        ims.append(np.asarray(st.frame(yaw=a, size=(480, 560), ss=2)))
    Image.fromarray(np.hstack(ims)).save("checks/K2-clay.jpg", quality=95)
