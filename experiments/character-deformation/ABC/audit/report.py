"""从 Blender 验收记录生成中文说明、头部尺寸表和统一颈部量测表。"""
import csv
import json
import numpy as np
from shape import HERE, ROOT, SOURCE, digest, lengths

dims=dict(head_height="头高",ear_span="含耳宽",head_depth="头深",outer_canthus="外眼角距",
          inner_canthus="内眼角距",alar_width="鼻翼宽",mouth_width="口角宽",nose_chin="鼻尖至颏")
axes=dict(front="前",rear="后",left="左",right="右")

def csv_save(name,rows):
    with (HERE/name).open("w",encoding="utf-8-sig",newline="") as fp:
        csv.writer(fp).writerows(rows)

def read(name):
    return json.loads((HERE/name).read_text(encoding="utf8"))

def build():
    rows=[["试样","测项","07 原头 mm","接入后 mm","差值 mm"]]
    rings=[["试样","距地高 mm","横宽 mm","前后深 mm","截面周长 mm","右侧 x","左侧 x","后方 z","前方 z"]]
    table=[]
    ids={}
    residuals=[]
    errors=[]
    totals=[]
    data={}
    extra=[]
    for tag in ["K0","K2"]:
        for head in "AC":
            k=tag+"-"+head
            r=read(k+".json")
            data[k]=r
            m=r["mesh"]
            h=r["head"]
            n=m["neck"]
            b=n["transition"]
            a=b["angles"]
            w=n["contours"]
            file=ROOT/"data"/(k+".npz")
            assert r["sha256"]==digest(file), k+" 网格已变更"
            assert h["sha256"]==digest(SOURCE/h["source"])
            original=SOURCE.parent/("k0/rest.npz" if tag=="K0" else "data/K2-rest.npz")
            assert r["body"]["sha256"]==digest(original)
            assert not r["failures"] and not r["review"],(k,r["failures"],r["review"])
            assert not h["missing_above_1628"] and h["protected_vs_head"]["max_mm"]==0.
            assert h["shift_only_residual"]["max_mm"]<.001
            assert a["over_30"]==0
            with np.load(file) as z:
                ids[k]=(z["protected"],z["v"][z["mapping"][z["protected"]]].astype(float)*1000)
            for name,cn in dims.items():
                vals=[h[col][name] for col in ("source_mm","product_mm","difference_mm")]
                rows.append([k,cn,*[round(v,7) for v in vals]])
            residuals.append(h["groups"]["protected"]["max_mm"])
            errors.extend(abs(x) for x in h["difference_mm"].values())
            totals.append(h["shift_only_residual"]["max_mm"])
            rings.extend([[k,*[round(x,5) for x in s]] for s in w["rows"]])
            table.append(f"| [{k}]({k}.json) | {m['height_mm']:.3f} | {h['groups']['protected']['n']:,} | {h['protected_faces']:,} | {b['triangles']:,} | {a['p95_deg']:.2f}° | {a['max_deg']:.2f}° | {w['kink_deg']:.2f}° |")
            if n["angles"]["over_30"]:
                peak=n["angles"]
                extra.append(f"{k} 的扩展检查区有 {peak['over_30']} 条边超过 30°。最大值 {peak['max_deg']:.2f}°，位于距地 {peak['max_at_mm'][1]:.1f} mm 的背部中线，处于接头过渡带下方。")
    csv_save("head.csv",rows)
    csv_save("sections.csv",rings)
    pp=[]
    for x in "AC":
        mask,p=ids["K0-"+x]
        mask2,q=ids["K2-"+x]
        assert np.array_equal(mask,mask2)
        t=np.median(q-p,axis=0)
        err=float(lengths(q-p-t).max())
        assert err<.001
        pp.append(dict(head=x,n=len(p),K2_minus_K0_mm=t.tolist(),residual_mm=err))
    (HERE/"paired.json").write_text(json.dumps(pp,indent=2),encoding="utf8")
    def ref_row(name):
        v=[data["K0-"+x]["head"]["source_mm"][name] for x in "AC"]
        return "| "+dims[name]+" | "+" | ".join(f"{x:.2f}" for x in v)+" |"
    overview="\n".join(table)
    ref="\n".join(ref_row(k) for k in dims)
    old=read("k2-only.json")
    assert old["sha256"]==digest(SOURCE.parent/old["output"])
    delta=max(x["residual_mm"] for x in pp)
    text=f"""# 07 独立头接入两套身体后的复核

[头部尺寸逐项对照](head.csv) · [四套水平截面](sections.csv) · [跨身体逐点比较](paired.json) · [独立 K2 工程验收](k2-only.json)

**四套成品均保留了 07 原头的面部和头颅尺寸。** 每套从足底到裸头皮为 1850.00 mm。皮肤整体均为单一连通分量，没有边界边、三面及以上共边、相邻面绕序冲突或颈区非邻接三角面自交。以下只检查交付的静态垂臂网格，未覆盖后续绑定、服装碰撞和动画。

## 接头检查

| 组合 | 身高 mm | 保护点 | 保护三角面 | 过渡三角面 | 法向夹角 P95 | 最大夹角 | 轮廓最大转角 |
|---|---:|---:|---:|---:|---:|---:|---:|
{overview}

表中夹角为实际过渡顶点关联三角面与其邻面之间的法向夹角。所有过渡带的法向朝外，夹角超过 30° 的边为零。以 Blender {r['blender']} 的 BVH 在过渡带及颏下延伸区筛查相交三角对，过滤共享顶点的相邻面。各版取颏底下方约 4 至 92 mm，每毫米一层，均得到连续闭合的颈肩截环。轮廓转角取相邻三个截面最前、最后、最左、最右点的投影方向变化，超过 20° 的位置为零。两个角度阈值只用于本轮查找突变。

{" ".join(extra)}

## 头部尺寸

| 07 原头，单位 mm | A | C |
|---|---:|---:|
{ref}

头高取原始颏区最低点至头顶的垂距，含耳宽取耳区左右极值，头深取颏底以上皮肤的前后极值。眼角、鼻翼、口角取 GNM 68 点定义并作三维直距，鼻尖用第 30 号点。C 的头高比 A 小 {data['K0-A']['head']['source_mm']['head_height']-data['K0-C']['head']['source_mm']['head_height']:.2f} mm，这一差值在两套身体上均保留。

- 以 [A](../../K2/head/A.npz)、[C](../../K2/head/C.npz) 各 17,821 个顶点为源，复核实接位置的独立头。仅扣除整体平移后，最大位置误差 {max(totals):.7f} mm。身体上的保护点与同位置独立头逐点差值为零，所有完全受保护的三角面保持顶点顺序。
- 独立复算无缩放刚体变换，保护点最大残差 {max(residuals):.7f} mm，八项尺寸最大差值 {max(errors):.7f} mm。另按同一头型比较两套身体，扣除约 {pp[0]['K2_minus_K0_mm'][2]:.1f} mm 的前后位移后，最大点差 {delta:.7f} mm。微小差值来自储存精度。
- 距地 1628 mm 以上的原头均受保护。面部、双耳、双眼、牙齿、舌及 68 点相关顶点均另行按原始分组复核。裁口以下的颈肩过渡允许变化。距地 1450 mm 以下，成品和对应垂臂原身体的顶点集双向最近距离均低于 0.001 mm。

## 独立 K2 工程

另对 [K2 工程](../../K2/K2-185-GNM.blend) 做保存后重开检查。保留原工程中的 {len(old['objects'])} 个 K2 对象、{len(old['bones'])} 根骨骼、{len(old['meshes']['K2.Body']['shape_keys'])} 个人体形态键、附件、打包贴图、灯光及相机。19 帧逐帧比较身体全部 37,105 个顶点，最大误差 {old['max_error_mm']:.5f} mm。未检出其他版本的模型或外部链接库。该工程的 19 帧检查仅针对原有 K2。

## 复测

从 ABC 目录运行。第一步只读四个网格、原头、GNM 分区与两版垂臂原件，输出逐套 JSON。第二步校验文件指纹并汇总。

~~~powershell
& 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe' --background --factory-startup --disable-autoexec --python-exit-code 1 --python audit/check.py
python audit/report.py
~~~
"""
    (HERE/"README.md").write_text(text,encoding="utf8")
    print("checked",len(data),"models,",len(rows)-1,"dimensions,",len(rings)-1,"contours")

if __name__=="__main__":
    build()
