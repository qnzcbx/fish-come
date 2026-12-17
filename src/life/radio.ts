import * as T from "three";
import { box, group, rod, batch } from "../model";
import { paint, type Kit } from "../rendering/palette";
export type Dial = "power" | "volume" | "tune";
export function controls(body: T.Object3D, k: Kit) {
  const dial = (name: Dial, x: number, y: number) => {
    const knob = group(body, name, x, y, 0.169);
    rod(knob, k.brass, [0, 0, -0.028], [0, 0, 0.016], 0.031, 0.028, 48);
    rod(knob, k.bronze, [0, 0, 0.016], [0, 0, 0.017], 0.024, 0.024, 48);
    rod(knob, k.brass, [0, 0, 0.017], [0, 0, 0.018], 0.022, 0.022, 48);
    box(knob, k.ink, 0, 0.016, 0.019, 0.003, 0.014, 0.0015);
    batch(knob);
    return knob;
  };
  const volume = dial("volume", -0.166, 0.09),
    tune = dial("tune", 0.166, 0.09);
  const power = group(body, "power", 0, 0.038, 0.159);
  box(power, k.bronze, 0, 0, 0, 0.071, 0.029, 0.023, 0.005);
  box(power, k.brass, 0, 0, 0.012, 0.057, 0.019, 0.006, 0.002);
  const pilot = paint(0x673d19);
  pilot.emissive.setHex(0xff8727);
  const light = group(body, "radioLight", -0.103, 0.091, 0.153);
  rod(light, pilot, [0, 0, 0], [0, 0, 0.003], 0.005);
  const needle = box(
    body,
    paint(0xe9783b),
    0,
    0.092,
    0.156,
    0.003,
    0.033,
    0.002,
  );
  const data = { on: false, volume: 3, channel: 1 };
  function pose(v = data.volume, c = data.channel, press = 0) {
    volume.rotation.z = 1.98 - 0.66 * v;
    tune.rotation.z = 1.2 - 1.2 * c;
    needle.position.x = (c - 1) * 0.081;
    power.position.z = 0.159 - 0.006 * press;
    pilot.emissiveIntensity = data.on ? 1.7 : 0.04;
  }
  pose();
  return { power, tune, volume, data, pose, needle, body };
}
