import { mark } from "./startup/trace";
import { createRoot } from "react-dom/client";
import { useEffect, useRef, useState } from "react";
import { start } from "./core";
function App() {
  const canvas = useRef<HTMLCanvasElement>(null),
    panel = useRef<HTMLElement>(null),
    stats = useRef<HTMLDivElement>(null);
  const phone = useRef<HTMLButtonElement>(null);
  const watch = useRef<HTMLButtonElement>(null),
    notice = useRef<HTMLSpanElement>(null);
  const hint = useRef<HTMLButtonElement>(null);
  const [error, fail] = useState("");
  const [visit, retry] = useState(0);
  useEffect(() => {
    mark("mount");
    try {
      return start(
        canvas.current!,
        panel.current!,
        stats.current!,
        hint.current!,
        watch.current!,
        phone.current!,
        notice.current!,
        fail,
      );
    } catch (e) {
      fail(String(e));
    }
  }, [visit]);
  return (
    <>
      <canvas ref={canvas} aria-label="临水小屋 · 拖动环视，R 复位" />
      {!error && (
        <div className="loading" role="status">
          <strong>鱼来</strong>
          <span>准备木料与织物</span>
        </div>
      )}
      <span className="reticle" aria-hidden="true" />
      <button className="action" hidden ref={hint} />
      <button
        ref={watch}
        className="watch"
        hidden
        title="查看腕表 · T"
        aria-label="查看腕表 · T"
        aria-pressed="false"
      >
        <svg
          viewBox="0 0 24 24"
          width="25"
          height="25"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="7.2" />
          <path d="M7.7 6.2 8.6 1.5h6.8l.9 4.7m0 11.6-.9 4.7H8.6l-.9-4.7M12 8v4l2.7 1.6M21 11v2" />
        </svg>
      </button>
      <button
        ref={phone}
        className="phone"
        hidden
        title="查看手机 · B"
        aria-label="查看手机 · B"
        aria-pressed="false"
      >
        <svg
          viewBox="0 0 24 24"
          width="24"
          height="24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <rect x="5" y="1.7" width="14" height="20.6" rx="3.2" />
          <path d="M10 4.5h4M10.5 19.35h3" />
        </svg>
      </button>
      <div className="tea-actions" hidden>
        <button>喝一口 · E</button>
        <button>放回 · Esc</button>
      </div>
      <span className="notice" ref={notice} role="status" />
      <aside hidden ref={panel}>
        <div ref={stats} />
        {[
          "复位 R",
          "自由 F",
          "昼夜 N",
          "台灯 L",
          "开合 O",
          "画质 P",
          "落叶 G",
          "碰撞 C",
          "隐藏 H",
        ].map((label) => (
          <button key={label} value={"Key" + label.slice(-1)}>
            {label}
          </button>
        ))}
        <div>
          点击物件　拖动环视　M 锁定鼠标　E 交互　WASD 行走　自由模式 Q/E 升降
        </div>
      </aside>
      {error && (
        <aside role="alert">
          暂时无法进入小屋。
          <button
            onClick={() => {
              fail("");
              retry((n) => n + 1);
            }}
          >
            重新进入
          </button>
        </aside>
      )}
    </>
  );
}
mark("react");
createRoot(document.getElementById("root")!).render(<App />);
