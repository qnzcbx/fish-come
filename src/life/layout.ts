// 书、翻页热点及阅读机位共用近移量。钢笔及接触阴影跟随书本局部坐标。
export const journalR1 = 0.385;
export const journalShift = 0.215;
export const journalZ = journalR1 + journalShift;

// 茶具与交互热点共享同一组桌面坐标。角度绕竖直轴，负值让握柄朝向座位。
export const teaSeat = {
  cup: { x: 2.267, z: 0.567, yaw: -0.39 },
  pot: { x: 2.458, z: 0.451, yaw: -0.86 },
};
export const teaR1 = {
  cup: { x: 2.318, z: 0.421, yaw: 0 },
  pot: { x: 2.518, z: 0.277, yaw: 0.09 },
};
