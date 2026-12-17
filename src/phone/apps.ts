export type Message = {
  id: string;
  source: string;
  title: string;
  body: string;
  time: number;
  read: boolean;
};
export const categories = ["鱼饵", "渔具", "生活用品"];
export type Product = {
  id: string;
  category: number;
  name: string;
  icon: number;
  description: string;
};
const rows = [
  [
    ["烘香麦粒", "麦香清淡，颗粒饱满。密封罐装，适合带到浅水岸边。"],
    ["甜玉米", "一小罐嫩玉米，清甜柔软。"],
    ["米糠团", "掺入细碎谷壳，入水后缓慢散开。"],
    ["莲子粉", "磨细的莲子和米粉，气味清淡。"],
    ["红薯块", "蒸熟后切丁，留有自然甜味。"],
    ["发酵麦麸", "细小的麦麸碎屑，带有谷物酸香。"],
  ],
  [
    ["竹节手竿", "细竹分节打磨，握柄绕有棉线。轻便的短竿，适合坐在池边使用。"],
    ["芦苇浮漂", "自然芦苇制成，朱红漂尾便于观察。"],
    ["棉线抄网", "柔软网目，搭配短木柄。"],
    ["柳条鱼篓", "手编柳条，留有透气的网眼。"],
    ["细线轮", "黄铜轴心，配棉布收纳袋。"],
    ["浮漂盒", "带软木衬里的长盒，便于分类收纳。"],
  ],
  [
    ["粗陶茶杯", "釉色像池边的青苔。杯底留有一圈素胎，握在手里温润厚实。"],
    ["亚麻方巾", "晾干后质地轻软，适合随身携带。"],
    ["手记本", "浅色布面，内页采用米白纸。"],
    ["搪瓷水壶", "暖白搪瓷，提手包着一层木皮。"],
    ["棉麻坐垫", "柔软的棉麻面料，带系绳。"],
    ["木柄小刷", "圆润木柄，适合清理窗台上的浮尘。"],
  ],
];
export const products: Product[][] = rows.map((row, category) =>
  row.map(([name, description], i) => ({
    id: category + "-" + i,
    category,
    name,
    icon: category * 3 + (i % 3),
    description,
  })),
);
export type DeliveryNotice = {
  orderId: string;
  productId: string;
  message: Message;
};
export function apps(now: () => number, onUnread: (n: number) => void) {
  const messages: Message[] = [
    [
      "小屋",
      "欢迎来到湖畔",
      "窗前可以看见整片池塘。收起手机后，朝窗外空处按 E 起身，沿屋外小径走到水边。",
    ],
    [
      "湖畔商店",
      "新到一批竹节手竿",
      "在商城的渔具分类里可以查看竹节手竿。小店正在整理货架，目前只开放浏览。",
    ],
    [
      "小屋",
      "腕表与手机",
      "腕表和手机共用本地时间。按 T 看表，按 B 收回或取出手机。",
    ],
    [
      "湖畔商店",
      "谷物小罐上架",
      "麦粒、玉米与米糠团已摆上货架，打开鱼饵分类看看。",
    ],
    [
      "小屋",
      "沿着小径走一圈",
      "台阶下的小径通往池塘两侧，从另一边绕回来也能找到小屋。",
    ],
    ["湖畔商店", "日用器具", "茶杯、亚麻方巾和手记本已整理在生活用品分类。"],
  ].map(([source, title, body], i) => ({
    id: "local-" + i,
    source,
    title,
    body,
    time: now() - (i + 1) * 3600000,
    read: i >= 2,
  }));
  let page: "home" | "inbox" | "shop" = "home",
    detail = "",
    category = 0,
    offset = 0,
    version = 0;
  const unread = () => messages.filter((m) => !m.read).length;
  function changed() {
    version++;
    onUnread(unread());
  }
  changed();
  function list() {
    return page === "shop" ? products[category] : messages;
  }
  function scroll(d: number) {
    if (page === "home" || detail) return;
    const next = Math.max(
      0,
      Math.min(offset + d, list().length * 119 - (page === "shop" ? 478 : 542)),
    );
    if (offset !== next) {
      offset = next;
      version++;
    }
  }
  function run(key: string) {
    if (key === "home" || (key === "back" && !detail)) {
      page = "home";
      detail = "";
      offset = 0;
    } else if (key === "back") detail = "";
    else if (key === "inbox" || key === "shop") {
      page = key;
      detail = "";
      offset = 0;
    } else if (key.startsWith("tab")) {
      category = +key.slice(3);
      offset = 0;
    } else if (key.startsWith("item:")) {
      const id = key.slice(5);
      if (!list().some((v) => v.id === id)) return;
      detail = id;
      if (page === "inbox") messages.find((m) => m.id === id)!.read = true;
    } else return;
    changed();
  }
  function add(m: Message) {
    if (messages.some((v) => v.id === m.id)) return;
    messages.unshift({ ...m });
    changed();
  }
  return {
    run,
    scroll,
    now,
    unread,
    get state() {
      return { page, category, detail, offset, version, messages };
    },
    add,
    // 供后续订单模块订阅送达事件时使用，本地目录不创建订单。
    onDelivery: (event: DeliveryNotice) => add(event.message),
    clear() {
      messages.length = 0;
      if (page === "inbox") {
        offset = 0;
        detail = "";
      }
      changed();
    },
  };
}
export type Apps = ReturnType<typeof apps>;
