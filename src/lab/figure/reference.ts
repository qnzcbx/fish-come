export function reference(update: (width: number) => void) {
  const by = (id: string) => document.getElementById(id) as HTMLInputElement;
  const ref = document.querySelector<HTMLSelectElement>("#ref")!,
    box = by("reference"),
    img = box.querySelector("img")!,
    split = by("divider");
  const names = [
    "01-character",
    "02-relaxed",
    "03-seated",
    "04-fishing",
    "05-first-person",
    "06-clothing",
    "07-base-mesh",
    "08-hand-contact",
    "09-watch-check",
    "10-shoulder-clay",
    "11-lower-body-clay",
    "12-bilateral-reach",
    "13-overhead-clay-vs-shirt",
    "14-arm-abduction",
    "15-bilateral-reach-clay",
    "16-seated-watch-check",
    "17-seated-phone",
    "18-seated-watch-three-views",
    "19-seated-phone-three-views",
    "20-page-turn-六帧动作分镜",
    "21-seated-page-turn-three-views",
    "22-page-turn-hand-contact",
    "23-watch-overhead-forward-reach",
    "24-page-turn-seating-dual-view",
    "25-page-turn-overhead-clothed-vs-clay",
  ];
  [
    "关闭",
    "01 全身",
    "02 放松",
    "03 坐姿",
    "04 钓鱼",
    "05 第一人称",
    "06 衣料",
    "07 人体",
    "08 手势",
    "09 看表",
    "10 肩胸",
    "11 下肢",
    "12 双臂前伸",
    "13 俯视肩线",
    "14 外展四视图",
    "15 白模前伸",
    "16 坐姿看表",
    "17 坐姿手机",
    "18 看表三视图",
    "19 手机三视图",
    "20 翻页分镜",
    "21 翻页三视图",
    "22 指腹接触",
    "23 看表前伸俯视",
    "24 阅读双视图",
    "25 翻页成衣和白模",
  ].forEach((n) => ref.add(new Option(n)));
  let ratio = 0.48,
    x = 0,
    y = 0,
    z = 1;
  const transform = () =>
    (img.style.transform =
      "translate(" + x + "px," + y + "px) scale(" + z + ")");
  function size() {
    const overlay = by("overlay").checked;
    box.hidden = !ref.selectedIndex;
    box.style.width = overlay ? "100%" : ratio * 100 + "%";
    box.style.opacity = overlay ? by("opacity").value : "1";
    split.hidden = overlay;
    update(Math.round(innerWidth * (box.hidden || overlay ? 1 : 1 - ratio)));
  }
  const reset = () => {
    x = y = 0;
    z = 1;
    transform();
  };
  ref.onchange = () => {
    if (ref.selectedIndex)
      img.src =
        "/tasks/assets/character/" + names[ref.selectedIndex - 1] + ".png";
    reset();
    size();
  };
  by("overlay").onchange = by("opacity").oninput = size;
  img.ondblclick = reset;
  img.onwheel = (e) => {
    z = Math.max(0.25, Math.min(8, z * Math.exp(-e.deltaY * 0.001)));
    transform();
  };
  for (const node of [img, split] as HTMLElement[]) {
    node.onpointerdown = (e) => node.setPointerCapture(e.pointerId);
    node.onpointermove = (e) => {
      if (!node.hasPointerCapture(e.pointerId)) return;
      if (node === split) {
        ratio = Math.max(0.12, Math.min(0.8, 1 - e.clientX / innerWidth));
        size();
      } else {
        x += e.movementX;
        y += e.movementY;
        transform();
      }
    };
  }
  return size;
}
