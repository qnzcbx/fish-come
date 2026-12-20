import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { studio, type Studio } from "./studio";
import { defaults, modes, tests, limits, neutral, type State } from "./pose";
import "./style.css";
const plans: Record<string, string> = {
  A: "现行基线",
  C: "原形变",
  D: "稳定基线",
  E: "肌肉形变",
  H: "原生 H185",
};
const views = {
  left: "左侧",
  right: "右侧",
  front: "正面",
  back: "背面",
  top: "正上",
  angle: "斜前",
  rear: "后俯",
  free: "自由",
  rodFront: "圈图前斜",
  rodLow: "圈图后仰",
  axilla: "腋间近景",
  incident: "问题机位",
  kneeSide: "右后斜视",
  eye: "第一人称",
};
const focus = {
  seat: "全身",
  torso: "半身",
  legs: "下肢",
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
  const [s, set] = useState(defaults),
    [status, msg] = useState("装配骨架…"),
    [duration, end] = useState(4),
    [speed, rate] = useState(0.5),
    [playing, play] = useState(false);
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
      | "match",
    items: Record<string, string>,
  ) {
    return (
      <div className="tabs">
        {Object.entries(items).map(([k, v]) => (
          <button
            key={k}
            aria-pressed={s[key] === k}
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
                  ...(key === "scheme" && k.includes("H")
                    ? { height: 185, style: "uniform" }
                    : {}),
                  ...(key === "scheme" ||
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
  const manual = tests.includes(s.mode);
  const columns =
    s.layout === "normal"
      ? [...s.scheme].map((k) => k + "　" + plans[k])
      : s.layout === "matrix"
        ? ["D　原动作", "E　原动作", "D　新动作", "E　新动作"]
        : s.layout === "pair"
          ? ["白模", "成衣"]
          : s.layout === "25"
            ? ["成衣", "白模"]
            : ["左侧 · 成衣", "右侧 · 成衣", "左侧 · 白模", "右侧 · 白模"];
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
                  scheme: s.scheme.includes("H") ? "DE" : s.scheme,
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
          <div className="tabs">
            {(["standPhone", "seatWatch"] as const).map((mode, i) => (
              <button
                key={mode}
                onClick={() => {
                  play(false);
                  set({
                    ...defaults,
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
            A: "A",
            C: "C",
            D: "D",
            AC: "A C",
            AD: "A D",
            CD: "C D",
            E: "E",
            DE: "D E",
            H: "H",
            DH: "D H",
            HE: "H E",
            DHE: "D H E",
          })}
          {s.scheme.includes("H") && (
            <>
              {choose("match", { joint: "匹配方向", contact: "匹配手脚" })}
              <small className="hint">H185 仅原生白模，道具保留共同目标</small>
            </>
          )}
          <div className="checks">
            {["前斜 · 腋下", "后仰 · 上臂", "腋间 · 背侧"].map((v, i) => (
              <button
                className="action"
                key={v}
                onClick={() => {
                  play(false);
                  set({
                    ...defaults,
                    scheme: s.scheme.includes("H") ? s.scheme : "DE",
                    style: s.scheme.includes("H") ? "uniform" : "clay",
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
                : "D 为稳定基线，E 为候选。圈图复现使用原动作。"}
          </small>
        </section>
        <section>
          <h3>观察</h3>
          {choose("style", styles)}
          {choose("light", { soft: "柔光", cross: "斜光", edge: "轮廓光" })}
          {choose("view", views)}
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
              {s.scheme.includes("H") && (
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
                view:
                  mode === "pot" || mode === "cup"
                    ? "front"
                    : mode === "settle" || mode === "extend"
                      ? "left"
                      : s.view === "incident"
                        ? "angle"
                        : s.view,
                focus:
                  mode === "settle"
                    ? "seat"
                    : mode === "extend"
                      ? "legs"
                      : mode === "pot" || mode === "cup"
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
                s.layout === "26" || s.layout === "matrix" ? 2 : 3,
                columns.length,
              ) +
              ",1fr)",
          }}
        >
          {columns.map((c) => (
            <div key={c}>
              <span>
                {s.layout === "normal" || s.layout === "matrix"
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
