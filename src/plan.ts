// 西北内角为原点，米。占地区间 x1,z1,x2,z2 也供净空检查使用。
export const deskY = 0.76,
  sillY = 0.87,
  center = 1.9;
export const deskLayout = {
  centerZ: 0.49,
  edge: 0.89,
  thickness: 0.066,
  drawerY: 0.594,
  drawerZ: 0.825,
  drawerTravel: 0.315,
  chairZ: 1.27,
  cushion: -0.027,
  pull: 0.184,
  reading: 0.12,
  limit: 0.22,
} as const;
export const chairSeat = {
  x: center,
  z: deskLayout.chairZ + deskLayout.cushion,
  height: 0.45,
};
// 椅垫中心、骨架原点与行走器视点各有固定偏置，沿同一条轨迹滑动。
export const occupiedZ = chairSeat.z + deskLayout.pull;
export const seatedRootZ = occupiedZ + 0.103;
export const seatedViewZ = occupiedZ - 0.009;
export const chairHandleZ = deskLayout.chairZ + 0.216;
export const footprints = {
  desk: [1, 0.09, 2.8, deskLayout.edge],
  chair: [1.665, deskLayout.chairZ - 0.235, 2.135, deskLayout.chairZ + 0.235],
  bed: [4.025, 0.94, 5.975, 1.84],
  nightstand: [5.54, 2.01, 5.97, 2.46],
  shelf: [5.08, 0.03, 5.89, 0.32],
  sideboard: [5.47, 2.8, 5.97, 4.45],
  bench: [0.03, 4.04, 0.35, 4.81],
  rods: [0.03, 1.88, 0.24, 2.75],
  boots: [0.04, 2.9, 0.36, 3.23],
} as const;

// 初始视角沿用窗景构图，给完整颈根留两厘米额外净空。
export const deskEyeZ = 1.398,
  tallEyeOffset = 0.013;

export const views = [
  [center, 1.163, seatedViewZ, 1.9, 0.814, 0, 51],
  [0.403, 1.29, 4.124, 3.164, 1.152, 1.372, 64],
  [1.83, 1.46, 1.205, 1.874, 0.838, 0.365, 50],
  [2.21, 1.055, 0.848, 2.437, 0.834, 0.334, 40],
  [7.75, 2.12, -8.52, 2.87, 1.42, 1, 46],
  [4.2, 1.54, 0.56, 1.32, 1.14, 3.42, 64],
  [1.61, 1.235, 0.894, 1.38, 0.94, 0.31, 45],
  [3.6, 2.15, 12, 2.8, 1.5, 4, 46],
  [3.91, 1.29, 3.85, 5.76, 1.13, 3.44, 43],
] as const;
