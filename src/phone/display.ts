import * as T from "three";
import { random } from "../model";
import { categories, products, type Apps } from "./apps";
export const W = 340,
  H = 720;
const ink = "#1b3835",
  mint = "#246459",
  red = "#c25432",
  paper = "#faf7ed";
function surface() {
  const c = document.createElement("canvas");
  c.width = W * 2;
  c.height = H * 2;
  const g = c.getContext("2d")!;
  g.scale(2, 2);
  return g;
}
function lake() {
  const g = surface(),
    rng = random(107);
  const grad = g.createLinearGradient(0, 0, 0, H);
  for (const [y, c] of [
    [0, "#b0d7d3"],
    [0.38, "#ffeaca"],
    [0.56, "#94b7ab"],
    [1, "#143f40"],
  ] as const)
    grad.addColorStop(y, c);
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  g.fillStyle = "#fffbe5";
  g.beginPath();
  g.arc(230, 233, 32, 0, Math.PI * 2);
  g.fill();
  for (let i = 0; i < 4; i++) {
    g.fillStyle = ["#c5c4ac", "#92afa3", "#5c8d84", "#356b63"][i];
    g.beginPath();
    g.moveTo(0, 348);
    let noise = 0;
    for (let x = 0; x <= W; x++) {
      noise = noise * 0.87 + (rng() - 0.5) * 3;
      const y =
        252 +
        24 * i +
        23 * Math.sin(x * 0.017 + i * 2.2) +
        9 * Math.sin(x * 0.054 + i * 2) +
        noise;
      g.lineTo(x, y);
      if (i >= 2 && rng() < 0.38) {
        const h = 4 + rng() * 17;
        g.lineTo(x + 2, y - h);
        g.lineTo(x + 5, y);
      }
    }
    g.lineTo(W, 351 - i * 4);
    g.closePath();
    g.fill();
  }
  for (let i = 0; i < 530; i++) {
    const y = 338 + rng() * 362;
    g.fillStyle = i % 3 ? "#efeed636" : "#2a5d5a33";
    g.fillRect(rng() * W, y, rng() * 41, 0.4 + rng());
    if (i < 65) {
      g.fillStyle = "#fff0bf88";
      g.fillRect(
        225 + (rng() - 0.5) * 44,
        340 + rng() * 78,
        3 + rng() * 14,
        1.1,
      );
    }
  }
  // 近岸松树与水面剪影，壁纸只绘制一次。
  for (let i = 0; i < 21; i++) {
    const x = rng() * 102 - 30,
      s = 1.2 - x * 0.007 + rng() * 0.32,
      y = 434 - x * 0.6 + rng() * 19;
    g.fillStyle = i % 2 ? "#1c4b46" : "#28574f";
    g.fillRect(x, y - 140 * s, 2, 145 * s);
    for (let j = 0; j < 16; j++) {
      const a = y - 142 * s + j * 7 * s,
        w = (3 + j * 0.94) * s;
      g.beginPath();
      g.moveTo(x, a);
      g.lineTo(x - w, a + 22 * s);
      g.lineTo(x + w, a + 22 * s);
      g.fill();
    }
  }
  g.fillStyle = "#173e3c";
  g.beginPath();
  g.moveTo(0, 387);
  g.quadraticCurveTo(56, 367, 137, 404);
  g.lineTo(0, 413);
  g.fill();
  for (let i = 0; i < 3; i++) {
    g.strokeStyle = ink;
    g.lineWidth = 1.6;
    g.beginPath();
    const x = 69 + i * 18,
      y = 214 - 8 * Math.sin(i * 2);
    g.moveTo(x, y);
    g.lineTo(x + 5, y + 3);
    g.lineTo(x + 10, y - 1);
    g.stroke();
  }
  for (let i = 0; i < 18000; i++) {
    g.fillStyle = i % 2 ? "#ffefcf0e" : "#0f372f0c";
    g.fillRect(W * rng(), H * rng(), 1, 1);
  }
  return g.canvas;
}
type Zone = { key: string; x: number; y: number; w: number; h: number };
const paths = [
  "M7 14h26l-2 21H9z M14 14V9h12v5 M15 26q4-9 11 0q-7 9-11 0",
  "M6 24q10-18 25-15q2 15-13 23z M12 27l12-13 M16 29l11-10",
  "M6 20h29q-4 14-15 14T6 20 M10 16q4-13 9-3q6-8 12 3",
  "M6 34Q10 4 33 6v21q0 9-6 3 M7 30l2-6",
  "M10 36L30 4 M15 31Q11 18 25 11Q29 22 15 31",
  "M5 35l12-14 M15 21Q10 5 27 6Q42 12 30 24Q21 27 15 21 M16 14l12 8",
  "M6 12h23v9q0 12-12 12T6 21z M29 16q14-2 4 10h-4 M11 6v2m7-2v2",
  "M6 12l20-5l8 22l-20 5z M12 13l6 19 M18 12l6 19",
  "M9 6h22v28H9z M14 6v28 M18 14h8 M18 20h8",
];
export function display(app: Apps) {
  const g = surface(),
    wall = lake();
  const texture = new T.CanvasTexture(g.canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = T.LinearFilter;
  const zones: Zone[] = [];
  let version = -1,
    minute = -1,
    debug = false,
    px = -1,
    py = -1,
    uploads = 0,
    paint = 0;
  function box(
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    c: string,
  ) {
    g.fillStyle = c;
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fill();
  }
  function text(
    s: string,
    x: number,
    y: number,
    size: number,
    c = ink,
    center = false,
    bold = 500,
  ) {
    g.font = bold + " " + size + 'px "Microsoft YaHei",system-ui,sans-serif';
    g.fillStyle = c;
    g.textAlign = center ? "center" : "left";
    g.textBaseline = "middle";
    g.fillText(s, x, y);
  }
  function path(d: string, x: number, y: number, s: number, c: string) {
    g.save();
    g.translate(x - 20 * s, y - 20 * s);
    g.scale(s, s);
    g.strokeStyle = c;
    g.lineWidth = 2.3;
    g.lineJoin = g.lineCap = "round";
    g.stroke(new Path2D(d));
    g.restore();
  }
  function zone(key: string, x: number, y: number, w: number, h: number) {
    zones.push({ key, x, y, w, h });
  }
  function paragraph(s: string, y: number) {
    let line = "";
    for (const ch of s) {
      if (line.length === 13) {
        text(line, 27, y, 21);
        line = "";
        y += 34;
      }
      line += ch;
    }
    text(line, 27, y, 21);
  }
  const pad = (n: number) => String(n).padStart(2, "0");
  const hm = (t: Date) => pad(t.getHours()) + ":" + pad(t.getMinutes());
  function draw() {
    const now = app.now(),
      m = Math.floor(now / 60000);
    const { page, detail, category, messages, offset, version: v } = app.state;
    if (v === version && minute === m) return;
    const t = performance.now(),
      date = new Date(now);
    zones.length = 0;
    version = v;
    minute = m;
    const home = page === "home",
      shop = page === "shop",
      unread = app.unread();
    box(0, 0, W, H, 0, "#f2f2e8");
    if (home) {
      g.drawImage(wall, 0, 0, W, H);
      text(hm(date), 170, 120, 76, ink, true, 500);
      text(
        date.getMonth() +
          1 +
          "月" +
          date.getDate() +
          "日　星期" +
          "日一二三四五六"[date.getDay()],
        170,
        183,
        20,
        ink,
        true,
      );
      for (let i = 0; i < 2; i++) {
        const x = i ? 254 : 93,
          y = 481;
        box(x - 39, y - 39, 78, 78, 25, i ? "#e6aa68" : paper);
        path(
          i
            ? "M7 14h26l2 21H5z M13 17V10a7 7 0 0 1 14 0v7 M14 24q6 8 12 0"
            : "M5 29h30l-4-7V16a11 11 0 0 0-22 0v6z M16 34q4 5 8 0 M20 3v3",
          x,
          y,
          1.24,
          i ? "#503623" : ink,
        );
        text(i ? "商城" : "通知", x, 545, 23, "#fffdf2", true, 600);
        zone(i ? "shop" : "inbox", x - 60, y - 56, 120, 137);
      }
      if (unread) {
        box(108, 431, 34, 34, 17, red);
        text(String(Math.min(99, unread)), 125, 448, 19, "white", true, 700);
      }
    } else {
      text(hm(date), 27, 28, 17);
      path("M26 7L12 20L26 33", 32, 78, 0.8, ink);
      text(shop ? "湖畔商店" : "通知", 61, 78, 29, ink, false, 650);
      zone("back", 0, 49, 162, 62);
      if (detail) {
        const item = products[category].find((p) => p.id === detail),
          msg = messages.find((n) => n.id === detail);
        if (shop && item) {
          box(19, 128, 302, 194, 28, "#dce7d7");
          path(paths[item.icon], 170, 225, 3.6, mint);
          text(item.name, 26, 377, 29, ink, false, 650);
          paragraph(item.description, 439);
          box(26, 573, 288, 57, 19, "#dedfd4");
          text("购买暂未开放", 170, 601, 20, "#586860", true);
        } else if (msg) {
          text(msg.source + "　" + hm(new Date(msg.time)), 27, 156, 18, mint);
          text(msg.title, 27, 215, 25, ink, false, 650);
          paragraph(msg.body, 280);
        }
      } else {
        const top = shop ? 176 : 112;
        if (shop) {
          for (let i = 0; i < 3; i++) {
            const x = [15, 106, 197][i],
              width = i === 2 ? 128 : 84;
            if (i === category) box(x, 112, width, 48, 20, mint);
            text(
              categories[i],
              x + width / 2,
              136,
              20,
              i === category ? paper : ink,
              true,
            );
            zone("tab" + i, x, 108, width, 55);
          }
        } else if (!messages.length) {
          text("暂时没有通知", 170, 341, 23, mint, true);
        } else
          text(unread ? unread + " 条未读" : "全部已读", 240, 81, 17, mint);
        g.save();
        g.beginPath();
        g.rect(0, top, W, 654 - top);
        g.clip();
        const rows = shop ? products[category] : messages;
        rows.forEach((o, i) => {
          const y = top + i * 119 - offset;
          if (y > 654 || y + 109 < top) return;
          box(14, y, 312, 108, 19, paper);
          if ("icon" in o) {
            box(
              24,
              y + 14,
              79,
              79,
              16,
              ["#f4e1bd", "#dae9e4", "#e2e5ce"][o.category],
            );
            path(paths[o.icon], 63, y + 53, 1.55, mint);
            text(o.name, 117, y + 35, 23, ink, false, 600);
            text(o.description.slice(0, 9) + "…", 117, y + 74, 17, "#526863");
          } else {
            if (!o.read) box(27, y + 24, 12, 12, 6, red);
            text(o.source, 47, y + 30, 17, mint);
            text(hm(new Date(o.time)), 248, y + 30, 16, mint);
            text(o.title, 27, y + 70, 22, ink, false, o.read ? 450 : 650);
          }
          const y0 = Math.max(y, top);
          zone("item:" + o.id, 14, y0, 312, Math.min(654, y + 109) - y0);
        });
        g.restore();
      }
    }
    for (let i = 0; i < 4; i++)
      box(252 + i * 6, 34 - 4 * i, 4, 4 + i * 4, 1, ink);
    box(282, 23, 26, 14, 4, ink);
    box(308, 27, 3, 6, 1, ink);
    box(285, 26, 18, 8, 2, paper);
    if (home) text("鱼 来", 24, 30, 16, ink, false, 600);
    else {
      zone("home", 52, 654, 236, 66);
      path("M6 19L20 6L34 19V34H6z M17 34V24h6v10", 170, 678, 0.72, mint);
    }
    box(124, 704, 92, 5, 3, home ? paper : ink);
    if (debug) {
      g.lineWidth = 1;
      g.strokeStyle = "#e56c22";
      for (const o of zones) g.strokeRect(o.x, o.y, o.w, o.h);
      box(px - 7, py - 7, 14, 14, 7, "#eb3c26");
      text(
        "UV  " + (px / W).toFixed(3) + "   " + (1 - py / H).toFixed(3),
        170,
        392,
        18,
        "#e83919",
        true,
        700,
      );
    }
    texture.needsUpdate = true;
    uploads++;
    paint += performance.now() - t;
  }
  return {
    draw,
    texture,
    app,
    zones,
    stats: () => ({ uploads, paint, minute }),
    mark(x: number, y: number, on = true) {
      debug = on;
      px = x;
      py = y;
      version = -1;
    },
    hit(x: number, y: number) {
      return zones.find(
        (o) => x >= o.x && y >= o.y && x < o.x + o.w && y < o.y + o.h,
      )?.key;
    },
  };
}
