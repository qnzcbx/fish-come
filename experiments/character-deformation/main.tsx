import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { studio, type Studio } from "./studio";
import { painted } from "./body-paint";
import { defaults, modes, tests, limits, neutral, type State } from "./pose";
import { readingMarks, atDesk } from "./desk-cycle";
import "./style.css";
const plans: Record<string, string> = {
  A: "现行基线",
  C: "原形变",
  D: "稳定基线",
  E: "肌肉形变",
  H: "原生求解 · CPU",
  G: "H 内存预研 · GPU",
  F: "Blender 回导 · GPU",
  W: "官方全权重 · GPU",
  P: "官方 Portable · GPU",
};
const shots: Record<string, [string, Partial<State>]> = {
  arms: [
    "31 自然垂臂",
    {
      mode: "idle",
      t: 0.2,
      view: "front",
      focus: "torso",
      scheme: "F",
      layout: "31",
      style: "paint",
      match: "surface",
    },
  ],
  settle: [
    "31 站坐起身",
    {
      mode: "settle",
      t: 0,
      view: "front",
      focus: "seat",
      scheme: "F",
      layout: "31",
      style: "paint",
      match: "surface",
    },
  ],
  neutral: [
    "31 站姿侧面",
    {
      mode: "idle",
      t: 0.2,
      view: "left",
      focus: "seat",
      height: 185,
      scheme: "EHF",
      match: "surface",
      style: "uniform",
    },
  ],
  sitting: [
    "32 坐姿承重",
    {
      mode: "readingTea",
      t: 0,
      view: "left",
      focus: "seat",
      layout: "32",
      scheme: "F",
      match: "surface",
      style: "paint",
    },
  ],
  linen: [
    "33 取壶与饮茶",
    {
      mode: "readingTea",
      t: 4,
      view: "table",
      focus: "torso",
      scheme: "F",
      match: "surface",
      style: "cloth",
    },
  ],
  paint: [
    "F 贴身蒙皮",
    {
      mode: "readingTea",
      view: "table",
      focus: "torso",
      t: 3.071,
      scheme: "F",
      style: "paint",
      match: "surface",
    },
  ],
  closeRead: [
    "30 近读与搭腿",
    {
      mode: "readLap",
      view: "deskTop",
      focus: "torso",
      t: 0,
      match: "surface",
      style: "paint",
      scheme: "F",
    },
  ],
  readingTea: [
    "29 读书与茶",
    {
      mode: "readingTea",
      view: "table",
      focus: "torso",
      t: 0,
      match: "surface",
      style: "paint",
      scheme: "F",
    },
  ],
  collar: [
    "E / F 衣领",
    {
      mode: "readingTea",
      view: "front",
      focus: "collar",
      t: 3.071,
      match: "surface",
      style: "cloth",
      scheme: "EF",
    },
  ],
  fitWatch: [
    "腕表适配",
    {
      mode: "seatWatch",
      t: 1.2,
      view: "watchFace",
      style: "cloth",
      focus: "Hand",
      side: "L",
      match: "surface",
      scheme: "F",
    },
  ],
  readPour: [
    "28 边读边倒",
    {
      mode: "pot",
      view: "front",
      focus: "seat",
      t: 3,
      scheme: "F",
      layout: "28",
      match: "surface",
      style: "cloth",
    },
  ],
  penHand: ["钢笔握姿", { mode: "write", view: "handEye", t: 1.86 }],
  swipeHand: [
    "屏幕滑动",
    { mode: "seatSwipe", view: "handEye", side: "L", t: 1.57 },
  ],
  rodHand: [
    "右手握竿",
    { mode: "rodWatch", view: "finger", side: "R", t: 1.2 },
  ],
  cupHand: ["把手与指腹", { mode: "cup", view: "finger", side: "R", t: 2.85 }],
  pageHand: [
    "夹页与放手",
    { mode: "next", view: "handSide", side: "R", t: 1.64 },
  ],
  scapula: [
    "肩胛背侧",
    { mode: "reach", view: "back", focus: "torso", zoom: 1.25, t: 0.4 },
  ],
  axilla: ["腋间背侧", { view: "axilla" }],
  chest: ["胸臂连接", { mode: "arc", view: "angle", focus: "Upper", t: 1.66 }],
  sip: ["喝茶正面", { mode: "cup", view: "front", focus: "sip", t: 3 }],
  tea: ["喝茶斜前", { mode: "cup", view: "tea", focus: "sip", t: 2.92 }],
  overhead: [
    "高举手臂",
    { mode: "arc", view: "front", focus: "torso", zoom: 0.6, t: 3.13 },
  ],
  seat: ["坐姿臀腿", { mode: "relax", view: "left", focus: "hips", t: 2.4 }],
  extend: [
    "伸腿侧面",
    { mode: "extend", view: "left", focus: "legs", side: "L", t: 2.9 },
  ],
  watch: ["持竿看表背侧", { view: "back", side: "L", zoom: 1.15 }],
};
function initial() {
  const q = new URLSearchParams(location.search);
  const shot = shots[q.get("shot") ?? ""]?.[1];
  if (
    shot?.layout === "31" ||
    shot?.scheme === "EHF" ||
    shot?.view === "watchFace" ||
    shot?.layout === "28" ||
    shot?.mode === "readingTea" ||
    shot?.mode === "readLap"
  )
    return {
      ...defaults,
      ...shot,
      ...(q.has("play") ? { t: 0 } : {}),
      ...(shot.mode === "readLap"
        ? {
            view: q.has("eye")
              ? "eye"
              : q.has("side") || q.has("lap")
                ? "deskSide"
                : "deskTop",
            t: q.has("lap") && !q.has("play") ? 2.5 : 0,
          }
        : shot.mode === "readingTea"
          ? {
              view: q.has("eye")
                ? "eye"
                : q.has("over")
                  ? "deskTop"
                  : (shot.view ?? "table"),
              layout: q.has("quad")
                ? "28"
                : shot.layout === "32" &&
                    !["eye", "over", "cloth", "paint", "grid", "side"].some(
                      (k) => q.has(k),
                    )
                  ? "32"
                  : "normal",
            }
          : {}),
      ...(shot.scheme === "F" &&
      (q.has("cloth") || q.has("paint") || q.has("grid"))
        ? {
            style: q.has("grid")
              ? "paintGrid"
              : q.has("paint")
                ? "paint"
                : "cloth",
          }
        : {}),
      height: q.get("height") === "180" && shot.scheme !== "EHF" ? 180 : 185,
    };
  const scheme = q.has("hands") ? "F" : (q.get("compare") ?? defaults.scheme);
  if (
    !/^(A|C|D|E|AC|AD|CD|DE|H|HE|DH|DHE|G|EG|HG|EHG|F|W|P|EF|HF|EHF|WF|WPF|HWF)$/.test(
      scheme,
    )
  )
    return defaults;
  return {
    ...defaults,
    ...shot,
    scheme,
    match:
      q.get("match") === "surface" ||
      (!q.has("match") && /[HF]/.test(scheme) && !/[GWP]/.test(scheme))
        ? "surface"
        : q.get("match") === "contact"
          ? "contact"
          : "joint",
    height: q.get("height") === "180" && !/[HGWP]/.test(scheme) ? 180 : 185,
    style:
      q.has("cloth") && !/[HGWP]/.test(scheme)
        ? "cloth"
        : /[HGFWP]/.test(scheme)
          ? "uniform"
          : defaults.style,
    ...(q.has("eye") ? { view: "eye" } : {}),
    ...(q.has("hands") ? { layout: "hands", match: "surface" } : {}),
  };
}
const views = {
  left: "左侧",
  right: "右侧",
  front: "正面",
  back: "背面",
  top: "正上",
  angle: "斜前",
  table: "书桌斜前",
  watchFace: "表盘",
  watchEdge: "表带侧面",
  watchBack: "表扣",
  tea: "茶杯斜前",
  rear: "后俯",
  free: "自由",
  rodFront: "圈图前斜",
  rodLow: "圈图后仰",
  axilla: "腋间近景",
  incident: "问题机位",
  kneeSide: "右后斜视",
  eye: "第一人称",
  handEye: "眼位看手",
  handSide: "手指侧面",
  palm: "掌心",
  dorsal: "手背",
  finger: "指尖接触",
};
const focus = {
  seat: "全身",
  torso: "半身",
  collar: "衣领",
  legs: "下肢",
  hips: "臀髋",
  sip: "手与杯",
  Upper: "肩",
  Fore: "肘",
  Hand: "腕",
  Shin: "膝",
  Foot: "踝",
};
const styles = {
  clay: "白模",
  cloth: "成衣",
  wire: "线框",
  bones: "骨骼",
  heat: "权重",
  uniform: "统一白模",
  solid: "轮廓",
  normals: "法线",
};
function App() {
  const host = useRef<HTMLDivElement>(null),
    lab = useRef<Studio | null>(null);
  const [s, set] = useState<State>(initial),
    [status, msg] = useState("装配骨架…"),
    [duration, end] = useState(4),
    [speed, rate] = useState(
      s.mode === "readingTea" || s.mode === "readLap" ? 1 : 0.5,
    ),
    [playing, play] = useState(
      new URLSearchParams(location.search).has("play"),
    );
  const patch = (p: Partial<State>) => set((v) => ({ ...v, ...p }));
  useEffect(() => {
    const a = (lab.current = studio(host.current!));
    Object.assign(window, {
      study: a,
      studySet: (p: Partial<State>) => {
        play(false);
        set({ ...defaults, ...p });
      },
    });
    return () => a.dispose();
  }, []);
  useEffect(() => {
    let valid = true;
    const a = lab.current!;
    const timer = setTimeout(() => {
      if (valid) msg("装配骨架…");
    }, 180);
    a.update(s)
      .then(() => {
        if (!valid) return;
        clearTimeout(timer);
        end(a.run.duration);
        msg("");
      })
      .catch((e) => {
        clearTimeout(timer);
        msg(String(e));
        console.error(e);
      });
    return () => {
      valid = false;
      clearTimeout(timer);
    };
  }, [s]);
  useEffect(() => {
    if (!playing || status) return;
    let start = performance.now(),
      id = 0;
    const step = (now: number) => {
      const dt = Math.min(0.08, (now - start) / 1000);
      start = now;
      set((v) => ({ ...v, t: (v.t + dt * speed) % duration }));
      id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [playing, speed, duration, status]);
  const seek = (t: number) => {
    play(false);
    patch({ t: Math.max(0, Math.min(t, duration)) });
  };
  function choose(
    key:
      | "style"
      | "focus"
      | "view"
      | "scheme"
      | "layout"
      | "side"
      | "light"
      | "match"
      | "influences",
    items: Record<string, string>,
  ) {
    return (
      <div className="tabs">
        {Object.entries(items).map(([k, v]) => (
          <button
            key={k}
            aria-pressed={s[key] === k}
            disabled={
              /[HGWP]/.test(s.scheme) &&
              ((key === "style" && k === "cloth") ||
                (key === "layout" && ["25", "26", "pair"].includes(k)))
            }
            onClick={() => {
              if (key === "layout" && ["25", "26"].includes(k)) {
                play(false);
                patch({
                  layout: k,
                  mode: "next",
                  t: 1.64,
                  scheme: s.scheme.slice(-1),
                  zoom: 1,
                });
              } else
                patch({
                  [key]: k,
                  ...(key === "match" && k !== "surface" && s.layout === "hands"
                    ? { layout: "normal" }
                    : {}),
                  ...(key === "scheme" && painted(s.style) && !k.includes("F")
                    ? { style: "cloth" }
                    : {}),
                  ...(key === "scheme" && /[HGFWP]/.test(k)
                    ? {
                        height: /[HGWP]/.test(k) ? 185 : s.height,
                        style:
                          k.includes("F") &&
                          !/[HGWP]/.test(k) &&
                          painted(s.style)
                            ? s.style
                            : k === "F"
                              ? "paint"
                              : "uniform",
                        match:
                          /[HF]/.test(k) && !/[GWP]/.test(k)
                            ? "surface"
                            : s.match,
                      }
                    : {}),
                  ...(key === "scheme" ||
                  (s.layout === "28" && key === "view") ||
                  (s.layout === "31" && ["view", "focus"].includes(key)) ||
                  (s.layout === "32" &&
                    ["style", "view", "focus"].includes(key)) ||
                  (["25", "26"].includes(s.layout) &&
                    key !== "side" &&
                    key !== "layout") ||
                  (key === "style" && s.layout === "pair")
                    ? { layout: "normal" }
                    : {}),
                });
            }}
          >
            {v}
          </button>
        ))}
      </div>
    );
  }
  const canPaint = s.scheme.includes("F") && !/[HGWP]/.test(s.scheme);
  const manual = tests.includes(s.mode);
  const columns =
    s.layout === "31"
      ? ["正面", "斜前", "正侧"]
      : s.layout === "32"
        ? ["正侧 · 贴身彩绘", "正侧 · 成衣", "后侧 · 贴身彩绘", "后侧 · 成衣"]
        : s.layout === "28"
          ? ["正面", "左侧", "右侧", "俯视"]
          : s.layout === "hands"
            ? ["F　原指形", "F　Handcraft 重定向", "F　接触精修"]
            : s.layout === "normal"
              ? [...s.scheme].map((k) => k + "　" + plans[k])
              : s.layout === "matrix"
                ? ["D　原动作", "E　原动作", "D　新动作", "E　新动作"]
                : s.layout === "pair"
                  ? ["白模", "成衣"]
                  : s.layout === "25"
                    ? ["成衣", "白模"]
                    : [
                        "左侧 · 成衣",
                        "右侧 · 成衣",
                        "左侧 · 白模",
                        "右侧 · 白模",
                      ];
  return (
    <main>
      <aside>
        <header>
          <b>鱼来</b>　/　人体研究 <small>05</small>
        </header>
        <section>
          <h3>
            对照方案{" "}
            <select
              value={s.height}
              onChange={(e) =>
                patch({
                  height: +e.target.value,
                  scheme: /[HGWP]/.test(s.scheme) ? "DE" : s.scheme,
                })
              }
            >
              {[185, 180].map((h) => (
                <option key={h} value={h}>
                  {h} cm
                </option>
              ))}
            </select>
          </h3>
          {canPaint && (
            <>
              {choose("style", {
                paint: "贴身彩绘",
                paintGrid: "彩绘网格",
                cloth: "成衣",
              })}
              {painted(s.style) && (
                <small className="hint">
                  F 在原身体表面着色，保留腕表和鞋。网格在绑定姿势下每 3 cm
                  一线。
                </small>
              )}
            </>
          )}
          {s.mode === "readLap" && (
            <>
              <h4>30 · 扶书与收手</h4>
              <div className="tabs">
                {(
                  [
                    ["伏案俯视", "deskTop", 0],
                    ["侧面近读", "deskSide", 0],
                    ["阅读眼位", "eye", 0],
                    ["单手搭腿", "deskSide", 2.5],
                  ] as const
                ).map(([label, view, t]) => (
                  <button
                    key={label}
                    aria-pressed={
                      s.view === view && s.t === t && s.layout === "normal"
                    }
                    onClick={() => {
                      play(false);
                      patch({
                        view,
                        t,
                        layout: "normal",
                        zoom: 1,
                        focus: "torso",
                      });
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <small className="hint">
                播放可看右手从书角撤回、搭腿再返回。下方可切换到同桌读书与茶。
              </small>
            </>
          )}
          {s.mode === "readingTea" && (
            <>
              <h4>29 · 同一张书桌</h4>
              <div className="tabs">
                {readingMarks.map(([t, title]) => (
                  <button
                    key={t}
                    aria-pressed={Math.abs(s.t - t) < 0.01}
                    onClick={() => seek(t)}
                  >
                    {title}
                  </button>
                ))}
              </div>
              <div className="tabs">
                <button
                  onClick={() =>
                    patch({
                      layout: "normal",
                      view: "table",
                      focus: "torso",
                      zoom: 1,
                    })
                  }
                >
                  同机位
                </button>
                <button
                  onClick={() =>
                    patch({
                      layout: "normal",
                      view: "deskTop",
                      focus: "torso",
                      zoom: 1,
                    })
                  }
                >
                  伏案俯视
                </button>
                <button
                  onClick={() =>
                    patch({ layout: "28", scheme: "F", view: "front", zoom: 1 })
                  }
                >
                  四视图
                </button>
                <button
                  onClick={() =>
                    patch({ layout: "normal", view: "eye", zoom: 1 })
                  }
                >
                  眼位
                </button>
              </div>
            </>
          )}
          <div className="tabs">
            {(["standPhone", "seatWatch"] as const).map((mode, i) => (
              <button
                key={mode}
                onClick={() => {
                  play(false);
                  set({
                    ...defaults,
                    scheme: s.scheme,
                    height: s.height,
                    match: s.match,
                    style: s.style,
                    mode,
                    view: "incident",
                    t: i ? 1.2 : 1.007,
                    side: i ? "L" : "R",
                  });
                }}
              >
                {i ? "看表 1.200 s" : "取机 1.007 s"}
              </button>
            ))}
          </div>
          {choose("scheme", {
            E: "E",
            H: "H",
            F: "F",
            EF: "E / F",
            HF: "H / F",
            EHF: "E / H / F",
            DE: "D E",
          })}
          <details
            className="audit-options"
            open={/^[WPG]|[WPG]$/.test(s.scheme)}
          >
            <summary>导出与 GPU 对照</summary>
            {choose("scheme", {
              W: "全权重",
              P: "四权重",
              WF: "全 / F",
              HWF: "H / 全 / F",
              WPF: "全 / 四 / F",
              G: "H · GPU",
              HG: "H / GPU",
              EG: "E / GPU",
              EHG: "E / H / GPU",
            })}
          </details>
          <details
            className="audit-options"
            open={["A", "C", "D", "AC", "AD", "CD", "DH", "HE", "DHE"].includes(
              s.scheme,
            )}
          >
            <summary>历史对照</summary>
            {choose("scheme", {
              A: "A",
              C: "C",
              D: "D",
              AC: "A C",
              AD: "A D",
              CD: "C D",
              DH: "D H",
              HE: "H E",
              DHE: "D H E",
            })}
          </details>
          {s.scheme.includes("F") && (
            <>
              <h4>手指动画</h4>
              <div className="tabs">
                {Object.entries({
                  original: "原指形",
                  bank: "重定向",
                  refine: "接触精修",
                  all: "手部三列",
                }).map(([key, title]) => (
                  <button
                    key={key}
                    aria-pressed={
                      key === "all"
                        ? s.layout === "hands"
                        : s.layout !== "hands" && s.handLayer === key
                    }
                    onClick={() =>
                      patch({
                        layout: key === "all" ? "hands" : "normal",
                        scheme: key === "all" ? "F" : s.scheme,
                        handLayer: key === "all" ? "refine" : key,
                        match: "surface",
                      })
                    }
                  >
                    {title}
                  </button>
                ))}
              </div>
              <small className="hint">
                在表面接触模式下，手指动画只作用于 F。
              </small>
            </>
          )}
          {/[HGFWP]/.test(s.scheme) && (
            <>
              <h4>姿态匹配</h4>
              {choose("match", {
                joint: "匹配方向",
                contact: "匹配手脚",
                surface: "表面接触",
              })}
              {/[GFW]/.test(s.scheme) &&
                choose("influences", {
                  "4": "4 影响",
                  "8": "8 影响",
                  "12": "完整 12",
                })}
              <small className="hint">
                {/[GWP]/.test(s.scheme)
                  ? "全、四为官方全权重与 Portable，G 为原生数据的 GPU 预研。"
                  : "H 用原生求解，F 用 Blender 回导模型。"}
                均依赖本机服务。量角时保持关节方向。
              </small>
            </>
          )}
          <h4>动作与特写</h4>
          <div className="checks">
            {Object.entries(shots).map(([id, [title, shot]]) => (
              <button
                className="action"
                key={id}
                aria-pressed={
                  id === "arms" || id === "settle"
                    ? s.layout === "31" && s.mode === shot.mode
                    : id === "neutral"
                      ? s.scheme === "EHF" &&
                        s.mode === "idle" &&
                        s.view === "left"
                      : id === "sitting"
                        ? s.layout === "32"
                        : id === "linen"
                          ? s.mode === "readingTea" &&
                            s.style === "cloth" &&
                            s.view === "table" &&
                            s.layout === "normal"
                          : id === "paint"
                            ? s.mode === "readingTea" &&
                              painted(s.style) &&
                              s.t === 3.071
                            : id === "closeRead"
                              ? s.mode === "readLap"
                              : id === "collar"
                                ? s.focus === "collar" && s.scheme === "EF"
                                : id === "readingTea"
                                  ? s.mode === "readingTea" &&
                                    s.focus !== "collar" &&
                                    s.layout !== "32" &&
                                    !(
                                      s.style === "cloth" && s.view === "table"
                                    ) &&
                                    !(painted(s.style) && s.t === 3.071)
                                  : id === "readPour"
                                    ? s.layout === "28" && s.mode === "pot"
                                    : id.endsWith("Hand") &&
                                      s.layout === "hands" &&
                                      shot.mode === s.mode
                }
                onClick={() => {
                  play(
                    id === "readingTea" || id === "linen" || id === "settle",
                  );
                  if (
                    id === "readingTea" ||
                    id === "closeRead" ||
                    id === "paint"
                  )
                    rate(1);
                  set({
                    ...defaults,
                    scheme: s.scheme,
                    style: s.style,
                    match: s.match,
                    influences: s.influences,
                    height: s.height,
                    handLayer: s.handLayer,
                    ...shot,
                    ...(id.endsWith("Hand")
                      ? { scheme: "F", match: "surface", layout: "hands" }
                      : {}),
                  });
                }}
              >
                {title}
              </button>
            ))}
          </div>
          <div className="checks">
            {["前斜 · 腋下", "后仰 · 上臂", "腋间 · 背侧"].map((v, i) => (
              <button
                className="action"
                key={v}
                onClick={() => {
                  play(false);
                  set({
                    ...defaults,
                    height: s.height,
                    match: s.match,
                    scheme: /[HGFWP]/.test(s.scheme) ? s.scheme : "DE",
                    style: /[HGFWP]/.test(s.scheme) ? "uniform" : "clay",
                    view: ["rodFront", "rodLow", "axilla"][i],
                  });
                }}
              >
                {v}
              </button>
            ))}
          </div>
          {choose("layout", {
            normal: "同步",
            matrix: "动作 × 形变",
            pair: "白模 · 成衣",
            25: "25 俯视",
            26: "26 侧视",
          })}
          <div className="checks">
            {["坐姿取机 · 侧面", "圈图 · 右膝"].map((title, i) => (
              <button
                key={title}
                className="action"
                title="185 cm · 坐姿取机 1.200 s"
                onClick={() => {
                  play(false);
                  set({
                    ...defaults,
                    scheme: s.scheme,
                    height: s.height,
                    match: s.match,
                    style: s.style,
                    mode: "seatPhone",
                    view: i ? "kneeSide" : "left",
                    focus: i ? "Shin" : "legs",
                    side: i ? "R" : "L",
                    t: 1.2,
                    zoom: i ? 1.04 : 1,
                  });
                }}
              >
                {title}
              </button>
            ))}
          </div>
          <div className="checks">
            {(
              [
                "motion",
                "shape",
                "shoulder",
                "joint",
                "twist",
                "knee",
                "helper",
                "ground",
                "targets",
              ] as const
            ).map((k, i) => (
              <label key={k}>
                <input
                  type="checkbox"
                  checked={s[k]}
                  disabled={k === "motion" && (manual || s.layout === "matrix")}
                  onChange={() => patch({ [k]: !s[k] })}
                />
                {
                  [
                    "新动作",
                    "全部形态",
                    "肩部形态",
                    "屈肘修正",
                    "分段扭转",
                    "膝与坐垫",
                    "辅助骨",
                    "裸足校准",
                    "接触目标",
                  ][i]
                }
              </label>
            ))}
          </div>
          <small className="hint">
            {s.layout === "matrix"
              ? "上下两排共用时间轴，分别播放原动作与新动作。"
              : manual
                ? "按侧选择试验关节，播放或拖动时间轴。"
                : s.targets
                  ? "青色为腕踝目标，橙色为当前骨点。线环标记座面及地面支撑区。"
                  : "E 为稳定候选。圈图复现使用原动作。"}
          </small>
        </section>
        <section>
          <h3>观察</h3>
          {choose(
            "style",
            canPaint
              ? Object.fromEntries(
                  Object.entries(styles).filter(([key]) => key !== "cloth"),
                )
              : styles,
          )}
          {choose("light", { soft: "柔光", cross: "斜光", edge: "轮廓光" })}
          {choose(
            "view",
            atDesk(s.mode)
              ? {
                  ...views,
                  deskSide: "桌旁侧面",
                  ...(s.mode === "readingTea" || s.mode === "readLap"
                    ? {}
                    : { deskTop: "伏案俯视" }),
                }
              : views,
          )}
          {choose("focus", focus)}
          <label>
            放大
            <input
              type="range"
              min=".55"
              max="2.8"
              step=".05"
              value={s.zoom}
              onChange={(e) => patch({ zoom: +e.target.value })}
            />
            <output>{s.zoom.toFixed(2)}×</output>
          </label>
          {choose("side", { L: "左侧关节", R: "右侧关节" })}
          {s.style === "heat" && (
            <select
              value={s.bone}
              onChange={(e) => patch({ bone: e.target.value })}
            >
              {[
                "Clav",
                "Scapula",
                "Upper",
                "Humerus",
                "Elbow",
                "Fore",
                "Roll1",
                "Roll2",
                "Roll3",
                "Hand",
                "Thigh",
                "Knee",
                "Shin",
                "Foot",
              ].map((n) => (
                <option key={n}>{n}</option>
              ))}
              {/[HGFWP]/.test(s.scheme) && (
                <>
                  <option value="bicep">H · 肱二头肌</option>
                  <option value="tricep">H · 肱三头肌</option>
                  <option value="pectoral">H · 胸侧牵引</option>
                </>
              )}
            </select>
          )}
        </section>
        <section>
          <h3>
            动作{" "}
            <button
              onClick={() => {
                play(false);
                set(defaults);
              }}
            >
              复位
            </button>
          </h3>
          <select
            className="action"
            value={s.mode}
            onChange={(e) => {
              play(false);
              const mode = e.target.value as State["mode"];
              patch({
                mode,
                layout:
                  s.layout === "matrix" && !tests.includes(mode)
                    ? "matrix"
                    : "normal",
                view: atDesk(mode)
                  ? atDesk(s.mode) && s.layout === "normal"
                    ? s.view
                    : "table"
                  : mode === "settle" || mode === "extend"
                    ? "left"
                    : s.view === "incident" ||
                        s.view === "deskTop" ||
                        s.view === "deskSide"
                      ? "angle"
                      : s.view,
                focus:
                  mode === "settle"
                    ? "seat"
                    : mode === "extend"
                      ? "legs"
                      : atDesk(mode)
                        ? "torso"
                        : s.focus,
                t:
                  mode === "settle" || mode === "extend"
                    ? 2.4
                    : mode === "pot" || mode === "cup"
                      ? 2.9
                      : mode === "next" || mode === "prev"
                        ? 1.64
                        : tests.includes(mode)
                          ? 2
                          : mode.includes("Watch") ||
                              mode.includes("Phone") ||
                              mode === "read"
                            ? 1.2
                            : mode.endsWith("Tap")
                              ? 1.65
                              : 0,
              });
            }}
          >
            {Object.entries(modes).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <div className="tabs">
            <button onClick={() => patch({ mode: "joint", layout: "normal" })}>
              关节量角
            </button>
            <button
              onClick={() => {
                patch({
                  mode: "cycle",
                  layout: "normal",
                  L: { ...neutral, knee: 120, elbow: 145 },
                  R: { ...neutral, knee: 120, elbow: 145 },
                  t: 0,
                });
                play(true);
              }}
            >
              连续屈伸
            </button>
          </div>
          {manual && (
            <>
              {(Object.keys(limits) as (keyof typeof limits)[]).map((k) => (
                <label key={k}>
                  {limits[k][0]}
                  <input
                    type="range"
                    min={limits[k][1]}
                    max={limits[k][2]}
                    value={s[s.side][k]}
                    onChange={(e) =>
                      patch({
                        [s.side]: { ...s[s.side], [k]: +e.target.value },
                      })
                    }
                  />
                  <output>{s[s.side][k]}°</output>
                </label>
              ))}
              <button onClick={() => patch({ L: s[s.side], R: s[s.side] })}>
                同步到另一侧
              </button>
            </>
          )}
        </section>
      </aside>
      <article>
        <div ref={host} className="stage" />
        <div
          className="panels"
          style={{
            gridTemplateColumns:
              "repeat(" +
              Math.min(
                s.layout === "26" ||
                  s.layout === "28" ||
                  s.layout === "32" ||
                  s.layout === "matrix"
                  ? 2
                  : 3,
                columns.length,
              ) +
              ",1fr)",
          }}
        >
          {columns.map((c) => (
            <div key={c}>
              <span>
                {s.layout === "normal" ||
                s.layout === "matrix" ||
                s.layout === "hands"
                  ? c
                  : s.scheme.slice(-1) + "　" + c}
              </span>
            </div>
          ))}
        </div>
        {status && <strong>{status}</strong>}
        <footer>
          <button onClick={() => play(!playing)}>
            {playing ? "暂停" : "播放"}
          </button>
          <button aria-label="上一帧" onClick={() => seek(s.t - 1 / 60)}>
            −1
          </button>
          <button aria-label="下一帧" onClick={() => seek(s.t + 1 / 60)}>
            +1
          </button>
          <input
            type="range"
            min="0"
            max={duration}
            step=".001"
            value={s.t}
            onChange={(e) => seek(+e.target.value)}
          />
          <output>{s.t.toFixed(3)} s</output>
          <select value={speed} onChange={(e) => rate(+e.target.value)}>
            {[0.1, 0.25, 0.5, 1].map((v) => (
              <option key={v} value={v}>
                {v}×
              </option>
            ))}
          </select>
        </footer>
      </article>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
