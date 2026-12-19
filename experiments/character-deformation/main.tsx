import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { studio, type Studio } from "./studio";
import { defaults, modes, limits, neutral, type State } from "./pose";
import "./style.css";
const plans: Record<string, string> = {
  A: "现行基线",
  B: "分区权重",
  C: "体积修正",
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
    key: "style" | "focus" | "view" | "scheme" | "layout" | "side",
    items: Record<string, string>,
  ) {
    return (
      <div className="tabs">
        {Object.entries(items).map(([k, v]) => (
          <button
            key={k}
            aria-pressed={s[key] === k}
            onClick={() => {
              if (key === "layout" && k !== "normal") {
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
                  ...(["view", "focus", "style", "scheme"].includes(key)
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
  const manual = s.mode === "joint" || s.mode === "cycle";
  const columns =
    s.layout === "normal"
      ? [...s.scheme].map((k) => k + "　" + plans[k])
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
              onChange={(e) => patch({ height: +e.target.value })}
            >
              {[185, 180].map((h) => (
                <option key={h} value={h}>
                  {h} cm
                </option>
              ))}
            </select>
          </h3>
          {choose("scheme", {
            A: "A",
            B: "B",
            C: "C",
            AB: "A B",
            AC: "A C",
            BC: "B C",
            ABC: "全部",
          })}
          {choose("layout", { normal: "同步", 25: "25 俯视", 26: "26 侧视" })}
          <div className="row">
            {(["shape", "helper", "ground"] as const).map((k, i) => (
              <label key={k}>
                <input
                  type="checkbox"
                  checked={s[k]}
                  onChange={() => patch({ [k]: !s[k] })}
                />
                {["形态", "辅助骨", "裸足校准"][i]}
              </label>
            ))}
          </div>
        </section>
        <section>
          <h3>观察</h3>
          {choose("style", styles)}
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
                layout: "normal",
                t:
                  mode === "next" || mode === "prev"
                    ? 1.64
                    : mode === "cycle"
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
                  L: { ...neutral, knee: 120, elbow: 140 },
                  R: { ...neutral, knee: 120, elbow: 140 },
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
              Math.min(s.layout === "26" ? 2 : 3, columns.length) +
              ",1fr)",
          }}
        >
          {columns.map((c) => (
            <div key={c}>
              <span>{s.layout === "normal" ? c : s.scheme + "　" + c}</span>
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
