import { journalZ } from "../life/layout";
import * as T from "three";
import {
  group,
  box,
  surface,
  pi,
  random,
  lathe,
  ring,
  tube,
  oval,
  batch,
  type P,
} from "../model";
import { contact, canvasMap, paint, type Kit } from "../rendering/palette";
import { deskY } from "../plan";
// 同侧内页共用纸张底纹。首对纸页绘制后保留底图，页中文字和墨迹仍独立生成。
const paperGround = new Map<boolean, HTMLCanvasElement>();
export function clearPaper() {
  paperGround.clear();
}
export function leafPrint(left: boolean, spread = 0) {
  return canvasMap(896, 1152, (c) => {
    const r = random(left ? 31 : 17);
    const ground = paperGround.get(left);
    if (ground) {
      c.drawImage(ground, 0, 0);
      for (let i = 0; i < 27000 * 5; i++) r();
    } else {
      const grad = c.createLinearGradient(0, 0, 896, 0);
      grad.addColorStop(0, left ? "#ddc59c" : "#96775b");
      grad.addColorStop(0.12, "#f3e4c8");
      grad.addColorStop(0.83, "#f2e3ca");
      grad.addColorStop(1, left ? "#9e7958" : "#dfc29b");
      c.fillStyle = grad;
      c.fillRect(0, 0, 896, 1152);
      for (let i = 0; i < 27000; i++) {
        c.fillStyle = "rgba(115,74,34," + r() * 0.22 + ")";
        c.fillRect(r() * 896, r() * 1152, r() * 4, r() * 2);
      }
      const base = document.createElement("canvas");
      base.width = 896;
      base.height = 1152;
      base.getContext("2d")!.drawImage(c.canvas, 0, 0);
      paperGround.set(left, base);
    }
    const draw = (d: string, fill = false) => {
      const path = new Path2D(d);
      if (fill) c.fill(path);
      c.stroke(path);
    };
    c.strokeStyle = "#564537";
    c.lineWidth = 2;
    function fish(x: number, y: number, s: number) {
      c.save();
      c.translate(x, y);
      c.scale(s, s);
      c.lineWidth = 2.1;
      c.fillStyle = "#bca887";
      for (const d of [
        "M211 78 L275 1 Q339 18 387 68Z",
        "M310 193 L392 240 L388 183Z",
        "M430 176 L489 207 L475 165Z",
        "M510 110 Q595 88 661 46 Q606 112 663 192 Q585 167 510 145Z",
      ])
        draw(d, true);
      for (let i = 0; i < 16; i++) {
        draw(
          "M" + (231 + i * 8) + " 74 l" + (46 - i * 2) + " " + (-65 + i * 3),
        );
        draw("M536 126 L" + (616 + Math.abs(i - 8) * 4) + " " + (59 + i * 8));
      }
      const body =
        "M6 138 Q68 84 166 62 C342 11 424 97 542 104 L544 144 C386 173 259 267 80 181 Q13 168 6 138 Z";
      const g = c.createLinearGradient(0, 48, 0, 211);
      g.addColorStop(0, "#453733");
      g.addColorStop(0.59, "#857863");
      g.addColorStop(1, "#ecdec3");
      c.fillStyle = g;
      draw(body, true);
      c.save();
      c.clip(new Path2D(body));
      c.globalAlpha = 0.75;
      c.lineWidth = 1.45;
      for (let j = 0; j < 12; j++)
        for (let i = 0; i < 26; i++) {
          const u = 164 + i * 16 + (j % 2) * 8,
            v = 44 + j * 14 + Math.sin(i * 0.22) * -4;
          draw(
            "M" +
              u +
              " " +
              v +
              "q19 7 1 15 M" +
              u +
              " " +
              (v + 2) +
              "q14 6 0 11",
          );
        }
      for (let i = 0; i < 390; i++)
        draw("M" + (i + 68) + " " + (50 + r() * 60) + "l-17 24");
      c.restore();
      c.fillStyle = "#ad9c81";
      draw(
        "M10 141 Q39 148 57 132 M97 87 Q168 141 95 179 M137 75 Q186 145 143 195 M156 144 Q332 118 532 130",
      );
      draw("M147 148 Q192 147 247 181 Q202 199 147 148Z", true);
      for (let i = 0; i < 10; i++)
        draw("M151 151l" + (90 - i * 3) + " " + (23 + i * 2));
      for (const [rad, color] of [
        [16, "#efe3c8"],
        [10, "#493e31"],
        [3, "#fbefd7"],
      ] as const) {
        c.fillStyle = color;
        c.beginPath();
        c.arc(74, 122, rad, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      }
      c.restore();
    }
    c.fillStyle = "#423429";
    c.font = "36px KaiTi, serif";
    if (spread) {
      const plants = spread === 1;
      c.font = "43px KaiTi,serif";
      c.fillText(
        (plants
          ? ["六月  ·  睡莲", "午后的芦苇"]
          : ["七月  ·  阵雨", "岸边  /  随记"])[left ? 0 : 1],
        86,
        108,
      );
      draw("M82 136 L798 133");
      if (plants && left) {
        c.fillStyle = "#a8ad84";
        draw(
          "M435 488L236 647 C-126 389 397 86 677 289 C933 501 496 796 284 678Z",
          true,
        );
        for (let a = -2.1; a < 3.1; a += 0.28) {
          c.beginPath();
          c.moveTo(435, 488);
          c.lineTo(435 + Math.sin(a) * 252, 488 + Math.cos(a) * 177);
          c.stroke();
        }
        c.translate(530, 369);
        for (let j = 0; j < 22; j++) {
          c.rotate(2.4);
          c.scale(0.96, 0.96);
          c.fillStyle = j > 17 ? "#e7c177" : "#f7eadc";
          draw("M0 0Q-81 -72 0 -171Q75 -88 0 0Z", true);
        }
        c.resetTransform();
      } else if (plants) {
        for (let j = 0; j < 6; j++) {
          c.save();
          c.translate(410 + j * 24, 708);
          c.rotate((j - 2.5) * 0.21);
          draw("M0 0Q-10 -155 0 -390");
          c.fillStyle = "#adb38a";
          draw("M-4 -126 Q-45 -282 -134 -304 Q-41 -221 -4 -126", true);
          c.fillStyle = "#b49c76";
          draw("M0 -375Q-39 -417 7 -496Q28 -410 0 -375", true);
          for (let h = 0; h < 18; h++)
            draw("M0 " + (-373 - h * 6) + "l" + (h % 2 ? 22 : -23) + " -25");
          c.restore();
        }
      } else if (left) {
        for (let j = 0; j < 25; j++) {
          const x = 182 + r() * 537,
            y = 310 + r() * 350;
          c.beginPath();
          c.ellipse(x, y, 30 + r() * 74, 7 + r() * 14, 0, 0, pi * 2);
          c.stroke();
          c.beginPath();
          c.moveTo(x, y - 10);
          c.lineTo(x + 29, y - 108);
          c.stroke();
        }
      } else {
        c.strokeStyle = "#b49c76";
        for (let j = 0; j < 13; j++) draw("M96 " + (245 + 60 * j) + "h700");
      }
      c.fillStyle = "#423429";
      c.font = "38px KaiTi,serif";
      const lines = plants
        ? left
          ? ["花瓣次第展开，叶尖还沾着露。", "一阵风过，水珠滚进叶心。"]
          : ["风从东岸来，苇梢倒向窗前。", "听见翅膀拂过芦叶的声音。"]
        : left
          ? ["骤雨敲在水面上。", "圈纹一层追一层，直到天晴。"]
          : [];
      lines.forEach((line, i) => c.fillText(line, 91, 838 + 78 * i));
      c.font = "italic 24px Georgia";
      c.fillText("—  " + (24 + spread * 2 + Number(!left)) + "  —", 383, 1109);
      return;
    }
    c.fillText(left ? "芦湾水记   ·   五月" : "浅水岸边   /   清晨", 91, 112);
    draw("M82 136 L798 133");
    if (left) {
      fish(80, 219, 1.08);
      fish(102, 737, 0.43);
      for (let i = 0; i < 6; i++)
        for (let j = 0; j < 4; j++)
          draw(
            "M" +
              (504 + i * 39 + (j % 2) * 20) +
              " " +
              (708 + j * 37) +
              "q-4 61 39 0 m-35 1 q-3 48 30 1",
          );
    } else {
      fish(246, 161, 0.78);
      fish(118, 465, 0.56);
    }
    c.fillStyle = "#3d3021";
    c.font = "32px KaiTi, serif";
    const notes = left
      ? [
          "鲫  Carassius auratus     约十八厘米",
          "背青灰，鳞缘深，水草间成群。",
          "尾鳍浅叉",
          "鳞片细部     × 4",
        ]
      : [
          "晨雾散尽后，浮萍下面有了动静。",
          "两尾小鱼沿石岸游向芦苇丛。",
          "水深约一尺，底为细沙。",
          "微风吹过，水面起了细纹。",
        ];
    notes.forEach((s, i) => {
      c.save();
      c.translate(86, left ? [581, 640, 951, 1030][i] : 744 + i * 71);
      c.rotate(-0.018);
      c.fillText(s, 0, 0);
      c.restore();
    });
    c.font = "italic 24px Georgia";
    c.fillText(left ? "—  24  —" : "—  25  —", 383, 1109);
  });
}
export function journal(scene: P, k: Kit) {
  const book = group(scene, "journal", 1.906, deskY, journalZ);
  book.rotation.y = 0.024;
  const hide = k.worn(0x5e3423),
    paper = paint(0xddc59e, 0.87),
    edge = paint(0xb2946b);
  paper.side = edge.side = T.DoubleSide;
  contact(book, 0, 0, 0, 0.782, 0.512);
  box(book, hide, 0, 0.005, 0, 0.493, 0.01, 0.327, 0.005);
  const sheet = (u: number, v: number) =>
    0.015 +
    0.014 * (1 - Math.exp(-u * 14)) +
    0.01 * Math.sin(u * pi * 1.36) +
    0.0012 * Math.sin(v * 9 + u * 6);
  for (const s of [-1, 1]) {
    const stack = group(book, "folio" + s);
    const pos = (u: number, v: number, t: number): [number, number, number] => [
      s * (0.0004 + u * (0.233 - t * 0.006)),
      0.01 + (sheet(u, v) - 0.01) * t,
      (0.5 - v) * (0.309 - t * 0.005) + 0.001 * Math.sin(u * 8),
    ];
    for (let j = 0; j < 13; j++) {
      const t = j / 13;
      surface(stack, j % 4 ? paper : edge, 28, 6, (u, v) => pos(u, v, t));
      for (const z of [0, 1])
        surface(stack, j % 4 ? paper : edge, 32, 1, (u, v) =>
          pos(u, z, t + v / 13),
        );
      surface(stack, j % 4 ? paper : edge, 8, 1, (u, v) =>
        pos(1, u, t + v / 13),
      );
    }
    batch(stack);
    const page = group(book, "page" + s);
    const print = paint(0xe7ddcc, 0.99, 0, leafPrint(s < 0));
    print.side = T.DoubleSide;
    print.bumpMap = k.fleck;
    print.bumpScale = 0.00012;
    surface(page, print, 52, 18, (u, v) => pos(s < 0 ? 1 - u : u, v, 1));
  }
  tube(
    book,
    hide,
    [
      [0, 0.011, -0.163],
      [0, 0.013, 0],
      [0, 0.011, 0.163],
    ],
    0.004,
  );
  const pen = group(book, "pen", 0.143, 0.0397, 0.079);
  pen.rotation.order = "YXZ";
  pen.rotation.y = -0.475;
  pen.rotation.z = -pi / 2 - 0.132;
  const resin = k.worn(0x102a26, 0.23, 0.14, 0.00001);
  lathe(pen, resin, [
    [0, -0.058],
    [0.004, -0.058],
    [0.005, -0.055],
    [0.0058, -0.033],
    [0.007, -0.028],
    [0.0074, 0.04],
    [0.0063, 0.068],
    [0.0058, 0.071],
    [0, 0.072],
  ]);
  for (const y of [-0.055, -0.031, -0.027, 0.008, 0.011, 0.062, 0.068])
    ring(
      pen,
      k.brass,
      0,
      y,
      0,
      y < -0.04 ? 0.005 : y > 0.04 ? 0.0064 : 0.007,
      0.00077,
      28,
    );
  const nib = k.brass.clone();
  nib.side = T.DoubleSide;
  surface(pen, nib, 14, 16, (u, v) => {
    const x = (u - 0.5) * 2;
    return [
      (0.00042 + 0.005 * Math.sin(v * 2.3)) * x,
      -0.079 + 0.022 * v,
      0.0025 * (1 - x * x) * v + 0.001,
    ];
  });
  tube(
    pen,
    k.ink,
    [
      [0, -0.078, 0.0012],
      [0, -0.072, 0.002],
      [0, -0.066, 0.0027],
    ],
    0.00023,
    8,
  );
  oval(pen, k.ink, 0, -0.066, 0.0027, 0.00084);
  tube(
    pen,
    k.brass,
    [
      [0, 0.065, 0.006],
      [0, 0.06, 0.009],
      [0, 0.025, 0.009],
      [0, 0.022, 0.007],
    ],
    0.0012,
  );
  group(pen, "grip", 0, -0.038, 0);
  // 钢笔置于书本近侧桌面，保留笔尖、笔夹和独立抓点。
  batch(pen);
  pen.rotation.set(0, -0.06, -pi / 2, "YXZ");
  pen.position.set(0.016, 0, 0.197);
  book.updateWorldMatrix(true, true);
  pen.position.y = deskY - new T.Box3().setFromObject(pen, true).min.y;
  return { book, sheet };
}
