import * as T from "three";
import { clearPaper, leafPrint, type journal } from "../objects/journal";
import { mesh } from "../model";

export function pages({ book, sheet }: ReturnType<typeof journal>) {
  const base = (s: number) =>
    book.getObjectByName("page" + s)!.children[0] as T.Mesh<
      T.BufferGeometry,
      T.MeshStandardMaterial
    >;
  const left = base(-1),
    right = base(1);
  const maps = [
    left.material.map!,
    right.material.map!,
    leafPrint(true, 1),
    leafPrint(false, 1),
    leafPrint(true, 2),
    leafPrint(false, 2),
  ];
  clearPaper();
  const nx = 44,
    ny = 14;
  const moving = new T.Group();
  book.add(moving);
  moving.visible = false;
  moving.name = "turningLeaf";
  const front = mesh(
    moving,
    new T.PlaneGeometry(1, 1, nx, ny),
    right.material.clone(),
  );
  const back = mesh(moving, front.geometry.clone(), left.material.clone());
  const edge = mesh(
    moving,
    new T.PlaneGeometry(1, 1, ny, 1),
    new T.MeshStandardMaterial({ color: 0xb99863, side: T.DoubleSide }),
  );
  for (const o of [front, back, edge]) {
    o.frustumCulled = false;
    o.castShadow = false;
  }
  const uv = back.geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
  // 投影阴影跟随纸面移动，不刷新整间屋子的静态阴影图。
  const shade = mesh(
    moving,
    new T.PlaneGeometry(1, 1, nx, ny),
    new T.MeshBasicMaterial({
      color: 0x412819,
      transparent: true,
      side: T.DoubleSide,
      depthWrite: false,
    }),
  );
  shade.frustumCulled = false;
  const corner = new T.Vector3();
  // 沿近边读出实际切线和跨行差分。正面法线始终朝向原右页，反翻时改用背面。
  const tangent = new T.Vector3(),
    normal = new T.Vector3(),
    inward = new T.Vector3(),
    tmp = new T.Vector3();
  const frontPad = new T.Vector3(),
    backPad = new T.Vector3();
  const thickness = 0.00024;
  const contact = {
    corner,
    tangent,
    normal,
    inward,
    thickness,
    front: frontPad,
    back: backPad,
  };
  function world(dir: number) {
    book.updateWorldMatrix(true, false);
    tangent.transformDirection(book.matrixWorld);
    inward.transformDirection(book.matrixWorld);
    normal.crossVectors(tangent, inward).normalize();
    inward.crossVectors(normal, tangent);
    book.localToWorld(corner);
    frontPad.copy(corner).addScaledVector(normal, dir === 1 ? 0 : thickness);
    backPad.copy(corner).addScaledVector(normal, dir === 1 ? -thickness : 0);
    corner.lerpVectors(frontPad, backPad, 0.5);
    return corner;
  }
  let spread = 0,
    updates = 0;
  function rest(n: number) {
    spread = n;
    moving.visible = false;
    left.material.map = maps[2 * n];
    right.material.map = maps[2 * n + 1];
  }
  function turn(from: number, dir: number, t: number, lifted = false) {
    updates++;
    const target = from + dir;
    const p = dir === 1 ? t : 1 - t,
      idx = Math.min(from, target);
    moving.visible = true;
    left.material.map = maps[2 * idx];
    right.material.map = maps[2 * idx + 3];
    (front.material as T.MeshStandardMaterial).map = maps[2 * idx + 1];
    (back.material as T.MeshStandardMaterial).map = maps[2 * idx + 2];
    front.material.side = T.FrontSide;
    back.material.side = T.BackSide;
    const swing = Math.sin(p * Math.PI),
      a = p * Math.PI;
    // 食指先带动近侧自由角，纸面沿宽度传递弯曲。根部不偏移。
    const curl = lifted
      ? dir * 0.29 * Math.sin(Math.PI * Math.min(1, t / 0.46)) ** 2
      : 0;
    shade.material.opacity = 0.22 * Math.sqrt(swing);
    // 按弧长累加每条经线的切向量。近端页角先动，书脊保持在同一条线上。
    for (let j = 0; j <= ny; j++) {
      const v = 1 - j / ny;
      let x = 0.0004 * Math.cos(a),
        y = 0.015;
      for (let i = 0; i <= nx; i++) {
        const u = i / nx,
          mid = (i - 0.5) / nx;
        const bend =
          // 抓住的外缘随手掌回卷，避免自由边的切线先翻向手背。
          a +
          curl * mid ** 5 * (1 - v) ** 4 -
          (lifted ? dir * 0.99 : 0) * swing ** 2 * mid ** 6 * (1 - v) ** 2 +
          (lifted ? dir : 1) *
            swing *
            (0.95 * (mid - 0.52) + 0.42 * (1 - v) ** 3 * mid * mid);
        if (i) {
          x += (Math.cos(bend) * 0.227) / nx;
          y += (Math.sin(bend) * 0.227) / nx;
        }
        const z = (0.5 - v) * 0.304 + 0.001 * Math.sin(u * 8),
          h = y + sheet(u, v) - 0.015 + 0.00045;
        const m = j * (nx + 1) + i;
        front.geometry.attributes.position.setXYZ(m, x, h, z);
        back.geometry.attributes.position.setXYZ(
          m,
          x + thickness * Math.sin(bend),
          h - thickness * Math.cos(bend),
          z,
        );
        shade.geometry.attributes.position.setXYZ(
          m,
          x,
          sheet(Math.min(1, Math.abs(x) / 0.227), v) + 0.00065,
          z,
        );
        if (i === nx) {
          edge.geometry.attributes.position.setXYZ(j, x, h, z);
          edge.geometry.attributes.position.setXYZ(
            j + ny + 1,
            x + thickness * Math.sin(bend),
            h - thickness * Math.cos(bend),
            z,
          );
        }
        if (i === nx - 2 && j === ny) corner.set(x, h, z);
      }
    }
    for (const o of [front, back, edge, shade]) {
      o.geometry.attributes.position.needsUpdate = true;
      if (o !== shade) o.geometry.computeVertexNormals();
    }
    const attr = front.geometry.attributes.position,
      n = ny * (nx + 1) + nx - 2;
    tangent
      .fromBufferAttribute(attr, n + 1)
      .sub(tmp.fromBufferAttribute(attr, n - 1))
      .multiplyScalar(dir);
    inward.fromBufferAttribute(attr, n - nx - 1).sub(corner);
    return world(dir);
  }
  function atRest(dir: number) {
    const u = 1 - 2 / nx;
    corner.set(
      dir * (0.0004 + 0.227 * u),
      sheet(u, 0) + 0.00045,
      0.152 + 0.001 * Math.sin(8 * u),
    );
    const h = 1 / nx;
    tangent
      .set(
        dir * 0.227 * 2 * h,
        sheet(u + h, 0) - sheet(u - h, 0),
        0.001 * (Math.sin(8 * (u + h)) - Math.sin(8 * (u - h))),
      )
      .multiplyScalar(dir);
    inward.set(0, sheet(u, 1 / ny) - sheet(u, 0), -0.304 / ny);
    return world(dir);
  }
  return {
    contact,
    rest,
    turn,
    atRest,
    moving,
    corner,
    stats: () => ({ spread, updates }),
    maps,
    get spread() {
      return spread;
    },
    dispose: () => maps.forEach((m) => m.dispose()),
  };
}
