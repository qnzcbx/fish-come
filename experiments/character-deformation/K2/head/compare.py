"""离屏正交渲染中性三维网格，所有列使用同一组相机。仅对原参考作等比裁切。"""

from prepare import *
import os

os.environ["OPENBLAS_NUM_THREADS"] = "1"
import numpy as np, moderngl as gl
from PIL import ImageFont, ImageDraw

ctx = gl.create_standalone_context()
cam = json.loads((HERE / "C.json").read_text())
size = 1656
geo = ctx.program(
    vertex_shader="""#version 330
in vec3 pos;
in vec3 norm;
out vec3 n;
void main() { gl_Position=vec4(pos,1.0); n=norm; }""",
    fragment_shader="""#version 330
in vec3 n;
out vec4 result;
void main() {
    vec3 N=normalize(n);
    float k=dot(N,normalize(vec3(-.63,.77,.66)));
    float rim=pow(clamp(dot(N,normalize(vec3(.8,.48,-.18))),0.,1.),3.);
    float fill=max(0., dot(N,normalize(vec3(.7,.12,.5))));
    float shine=pow(max(dot(N,normalize(vec3(-.63,.77,1.66))),0.),18.);
    float lum=.23+.52*max(0.,.26+.74*k)+.25*rim+.17*fill+.095*shine+.05*N.y;
    result=vec4(lum,N.xy*.5+.5,1.);
}""",
)
fx = ctx.program(
    vertex_shader="""#version 330
out vec2 uv;
void main() {uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(uv*2.-1.,0,1);}""",
    fragment_shader="""#version 330
uniform sampler2D data;
uniform sampler2D depth;
uniform float ppm;
in vec2 uv;
out vec4 color;
void main(){
    vec4 buf=texture(data,uv);
    if(buf.a<.1) {color=vec4(vec3(.902,.907,.894)+.021*(uv.y-.5),1.); return;}
    vec2 nxy=buf.gb*2.-1.;
    vec3 normal=vec3(nxy,sqrt(max(0.,1.-dot(nxy,nxy))));
    float z=texture(depth,uv).r;
    float ao=0.;
    float angle=6.283185*fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9898,78.233)))*43758.5453);
    for(int i=0;i<32;i++){
        float r=.35+14.*pow(float(i)/32.,2.);
        vec2 dir=vec2(cos(angle),sin(angle))*r;
        angle+=2.399963;
        float dz=(z-texture(depth,uv+dir*ppm/828.).r)*420.;
        vec3 d=vec3(dir,dz);
        ao+=max(0.,dot(normal,normalize(d))-.035)*exp(-length(d)*.068);
    }
    float k=clamp(buf.r*exp(-ao*.084),.07,1.);
    color=vec4(mix(vec3(.041,.056,.071),vec3(.969,.955,.917),k),1.);
}""",
)
C = ctx.texture((size, size), 4)
Z = ctx.depth_texture((size, size))
Z.compare_func = ""
Z.repeat_x = Z.repeat_y = False
fb = ctx.framebuffer([C], Z)
final = ctx.simple_framebuffer((size, size), components=3)
quad = ctx.vertex_array(fx, [])
fx["data"] = 0
fx["depth"] = 1


def render(source, key):
    if isinstance(source, dict):
        model = source
    elif source == "mean":
        with np.load(ROOT / ".cache/gnm/gnm_head.npz") as base:
            model = {"v": base["template_vertex_positions"], "f": base["triangles"]}
    else:
        model = np.load(HERE / (source + ".npz"))
    v, f = model["v"].astype("f8"), model["f"].astype("i4")
    par = cam["views"][key]
    xyz = (v * 1000 - cam["origin_xyz_mm"]) @ np.array(par["rotation_matrix_yxz"]).T
    faces = xyz[f]
    n = np.cross(faces[:, 1] - faces[:, 0], faces[:, 2] - faces[:, 0])
    normals = np.zeros_like(xyz)
    for j in range(3):
        np.add.at(normals, f[:, j], n)
    normals /= np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-9)
    ppm = par["pixel_per_mm"]
    xyz[:, :2] = (
        xyz[:, :2] * ppm / 414.0 + (np.array(par["origin_xy_px"]) - 414) * np.array([1, -1]) / 414.0
    )
    xyz[:, 2] /= -210.0
    vb = ctx.buffer(np.c_[xyz, normals].astype("f4").tobytes())
    ib = ctx.buffer(f.tobytes())
    vao = ctx.vertex_array(geo, [(vb, "3f 3f", "pos", "norm")], ib)
    fb.use()
    fb.clear()
    ctx.enable(gl.DEPTH_TEST)
    vao.render()
    final.use()
    final.clear()
    ctx.disable(gl.DEPTH_TEST)
    C.use(0)
    Z.use(1)
    fx["ppm"] = ppm
    quad.render(vertices=3)
    image = Image.frombytes("RGB", (size, size), final.read(alignment=1)).transpose(
        Image.Transpose.FLIP_TOP_BOTTOM
    )
    vao.release()
    ib.release()
    vb.release()
    return image


def font(size, bold=False):
    return ImageFont.truetype("C:/Windows/Fonts/" + ("msyhbd.ttc" if bold else "msyh.ttc"), size)


def board(official=False, methods=False):
    variants = ["official/A", "official/B", "official/C"] if official else ["A", "B", "C"]
    if methods:
        variants = ["mean", "official/C", "C"]
    if any(not (HERE / (name + ".npz")).is_file() for name in variants if name != "mean"):
        raise FileNotFoundError(variants)
    W, H = 660, 756
    dx, dy = 12, 16
    x0 = 46
    cols = [x0 + i * (W + dx) for i in range(4)]
    y0 = 191
    rows = [y0 + i * (H + dy) for i in range(4)]
    paper = Image.new("RGB", (cols[-1] + W + x0, rows[-1] + H + 102), "#131a1b")
    draw = ImageDraw.Draw(paper)
    white = "#f1f2ec"
    mute = "#a7b5b2"
    mint = "#9ce0c1"
    draw.text(
        (x0, 31),
        "07    /    求解方案比较" if methods else "07    /    多图共享身份拟合",
        font=font(49, True),
        fill=white,
    )
    draw.text(
        (paper.width - x0, 50),
        "GNM HEAD    ·    NEUTRAL    /    "
        + ("METHODS" if methods else "FIRST ORDER FITTER" if official else "GLR + LANDMARKS + CONTOUR"),
        font=font(25),
        fill=mint,
        anchor="rt",
    )
    draw.line((x0, 111, paper.width - x0, 111), fill="#475455", width=2)
    for i, lab in enumerate(
        ["设计参考", "平均头模", "官方求解器    C", "轮廓与手标联合求解    C"]
        if methods
        else ["设计参考", "A     41h 无发", "B     41a 带发", "C     41h 与 41a 联合"]
    ):
        draw.text((cols[i] + 3, 131), lab, font=font(31, True), fill=(mint if i == 3 else white))
    folder = HERE / ("methods" if methods else "official/renders" if official else "renders")
    folder.mkdir(parents=True, exist_ok=True)
    for row, key in enumerate(["41h_0", "41h_1", "41h_2", "41a_3"]):
        refkey = key.replace("41h", "41k") if methods else key
        for col in range(4):
            if col == 0:
                img = Image.open(CROPS / (refkey + ".png")).convert("RGB")
                scale = 1
            else:
                name = variants[col - 1]
                img = render(name, key)
                # 两组 C 已由各自的 A/B/C 对照写出，无需在方法对照中重复保存。
                if not methods or name == "mean":
                    img.save(
                        folder / (name.split("/")[-1] + "_" + key + ".jpg"),
                        quality=96,
                        subsampling=0,
                    )
                scale = 2
            view = img.crop(tuple(t * scale for t in (139, 22, 689, 652))).resize(
                (W, H), Image.Resampling.LANCZOS
            )
            x, y = cols[col], rows[row]
            paper.paste(view, (x, y))
            if not col:
                label = ["41h   正面", "41h   左前", "41h   左侧", "41a   右前留出"][row].replace(
                    "41h", "41k" if methods else "41h"
                )
                draw.rectangle((x, y + H - 53, x + 197, y + H), fill="#1b2425")
                draw.text((x + 15, y + H - 45), label, font=font(24, True), fill=mint)
    text = "三组均关闭表情，共用联合拟合的弱透视相机。第四行不参与身份求解，仅估计相机。"
    draw.text((x0, rows[-1] + H + 29), text, font=font(28), fill=mute)
    p = (
        HERE / "methods/compare.jpg"
        if methods
        else HERE / "official/compare.jpg"
        if official
        else HERE.parents[1] / "ABC/originals/07-Head.jpg"
    )
    p.parent.mkdir(parents=True, exist_ok=True)
    paper.save(p, quality=95, subsampling=0)
    print(p, ctx.info["GL_RENDERER"])


if __name__ == "__main__":
    import sys

    board("official" in sys.argv, "methods" in sys.argv)
