import { finish } from "./finish";
import { training } from "./sport";
import type { Profile } from "../../character-core";
export const angler: Profile = {
  url: "/art/figure/angler.glb",
  prepare: finish,
  training,
  skin: 0xffffff,
  outfit: "clothed",
  accessories: ["watch"],
  preferred: "idle",
  dimensions: {
    height: 1.8,
    shoulder: 0.356,
    chest: 1,
    pelvis: 1,
    upper: 0.296,
    fore: 0.254,
    thigh: 0.445,
    shin: 0.439,
    palm: 0.09642,
    eye: [0, 1.699, 0.121],
  },
  seatHeight: 0.4465,
};
export const tall: Profile = {
  ...angler,
  url: "/art/figure/runtime/tall.glb",
  skin: 0xfff3ee,
  training: () => training(true),
  preferred: "extend",
  supportOffset: -0.00058,
  seatFit: { base: -0.0011, lean: -0.000105 },
  accessories: [],
  dimensions: {
    height: 1.85,
    shoulder: 0.366,
    chest: 0.981,
    pelvis: 0.982,
    upper: 0.305,
    fore: 0.262,
    thigh: 0.46549,
    shin: 0.456,
    palm: 0.09696,
    eye: [0, 1.749, 0.121],
  },
};
export const balanced: Profile = {
  ...angler,
  url: "/art/figure/runtime/balanced.glb",
  fixedOutfit: true,
};
