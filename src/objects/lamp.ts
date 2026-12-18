import * as T from "three";
import { group, lathe, ring, oval, rod, tube, type P } from "../model";
import { contact, paint, type Kit } from "../rendering/palette";
import { deskY } from "../plan";
export function lamp(p: P, k: Kit) {
  const base = group(p, "lamp", 1.231, deskY, 0.314),
    { brass: b, bronze: a } = k;
  contact(base, 0, 0, 0, 0.293, 0.293);
  lathe(base, b, [
    [0, 0],
    [0.091, 0],
    [0.093, 0.002],
    [0.093, 0.006],
    [0.09, 0.009],
    [0.088, 0.019],
    [0.085, 0.023],
    [0.079, 0.025],
    [0.067, 0.026],
    [0.062, 0.031],
    [0.061, 0.036],
    [0.053, 0.04],
    [0.041, 0.041],
    [0.026, 0.05],
    [0.02, 0.056],
    [0.017, 0.071],
    [0.013, 0.077],
    [0.012, 0.093],
    [0, 0.096],
  ]);
  for (const [r, y] of [
    [0.091, 0.008],
    [0.08, 0.024],
    [0.062, 0.032],
    [0.042, 0.041],
    [0.017, 0.067],
    [0.016, 0.079],
    [0.014, 0.093],
  ])
    ring(base, a, 0, y, 0, r, 0.0018);
  oval(base, b, 0, 0.098, 0, 0.018, 0.013, 0.018);
  tube(
    base,
    b,
    [
      [0, 0.105, 0],
      [-0.008, 0.15, 0],
      [-0.045, 0.22, 0],
      [-0.047, 0.251, 0],
      [-0.031, 0.314, 0],
      [0.012, 0.362, 0],
      [0.055, 0.378, 0],
      [0.076, 0.379, 0],
    ],
    0.0078,
    52,
    20,
  );
  for (const [x, y] of [
    [-0.047, 0.251],
    [0.076, 0.379],
  ]) {
    oval(base, b, x, y, 0, 0.016);
    rod(base, a, [x, y, -0.021], [x, y, 0.021], 0.01);
    oval(base, b, x, y, 0.022, 0.007, 0.007, 0.004);
    for (const dy of [-0.02, 0.02]) ring(base, a, x, y + dy, 0, 0.009, 0.002);
  }
  const neck = group(base, "socket", 0.076, 0.379, 0);
  neck.rotation.z = 0.206;
  lathe(neck, a, [
    [0, -0.051],
    [0.025, -0.051],
    [0.026, -0.04],
    [0.022, -0.035],
    [0.014, -0.034],
    [0.012, -0.015],
    [0.008, 0.001],
    [0.006, 0.023],
    [0, 0.024],
  ]);
  oval(neck, b, 0, 0.026, 0, 0.006);
  const enamel = k.worn(0x3e562e, 0.29, 0.36, 0.00002),
    inside = paint(0xffe4b7, 0.52);
  inside.side = T.DoubleSide;
  const profile = [
    [0.132, -0.135],
    [0.131, -0.118],
    [0.127, -0.099],
    [0.119, -0.081],
    [0.107, -0.066],
    [0.09, -0.054],
    [0.068, -0.046],
    [0.047, -0.042],
    [0.023, -0.04],
    [0, -0.04],
  ];
  lathe(neck, enamel, profile, 0, 0, 0, 96).scale.z = 0.71;
  lathe(
    neck,
    inside,
    profile.map(([x, y]) => [x * 0.982, y - 0.002]),
    0,
    0,
    0,
    96,
  ).scale.z = 0.71;
  ring(neck, b, 0, -0.136, 0, 0.131, 0.0028, 96).scale.y = 0.71;
  const glass = paint(0xffedbd, 0.15);
  const bulb = oval(neck, glass, 0, -0.111, 0, 0.043, 0.045, 0.043, 40);
  bulb.castShadow = false;
  const toggle = group(base, "switch", 0.05, 0.029, 0.034);
  rod(toggle, a, [0, 0, 0], [0, 0.009, 0], 0.006);
  oval(toggle, k.ink, 0, 0.01, 0, 0.005);
  const spot = new T.SpotLight(0xffc07c, 0, 2.5, 1.205, 0.78, 2);
  spot.position.set(0.098, 0.236, 0.003);
  spot.target.position.set(0.244, 0, 0.089);
  spot.castShadow = true;
  spot.shadow.mapSize.set(768, 768);
  spot.shadow.camera.near = 0.019;
  spot.shadow.bias = -0.00045;
  spot.shadow.normalBias = 0.001;
  const bounce = new T.PointLight(0xffb670, 0, 1.14);
  bounce.position.set(0.126, 0.182, 0.038);
  base.add(spot, spot.target, bounce);
  return (on: boolean, night: number) => {
    spot.intensity = on ? 0.115 + 0.495 * night : 0;
    bounce.intensity = on ? 0.068 + 0.038 * night : 0;
    glass.emissive.set(0xffb04c).multiplyScalar(on ? 4.5 : 0);
    inside.emissive.set(0xffb557).multiplyScalar(on ? 1.46 : 0);
    toggle.rotation.z = on ? 0.3 : -0.3;
  };
}
