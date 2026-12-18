import type { SkinnedMesh } from "three";
import type { Rig } from "./rig";
import type { solve } from "./motion";
// 编译一次网格与修正通道的对应关系。每个实例保留自己的权重数组。
export function corrections(meshes: SkinnedMesh[], r: Rig) {
  const channels = meshes.flatMap((m) =>
    Object.entries(m.morphTargetDictionary ?? {}).map(([name, i]) => ({
      name,
      i,
      s: name.slice(-1),
      values: m.morphTargetInfluences!,
    })),
  );
  return (state: ReturnType<typeof solve>, pose: number, enabled = true) => {
    for (const { name, i, s, values } of channels) {
      values[i] = !enabled
        ? 0
        : name === "Flex"
          ? Number([4, 14, 15].includes(pose))
          : name === "Check"
            ? state.check * state.check
            : name === "Raise45"
              ? state.low
              : name === "Raise120"
                ? state.high
                : name === "Raise"
                  ? state.raise
                  : name === "Grip"
                    ? Number(state.limbs.R.shape === 2)
                    : name.startsWith("Radial")
                      ? state.radial[s]
                      : name.startsWith("Reach")
                        ? (state.reach[s] ?? 0)
                        : name === "Seated"
                          ? state.sit
                          : name.startsWith("Bend")
                            ? r.delta["Upper" + s].angleTo(
                                r.delta["Fore" + s],
                              ) / 2.2
                            : 0;
    }
  };
}
