// 只读取本机已授权的项目。全部人体字节、辅助骨响应表和编辑器截图均留在项目外。
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";
const home = resolve(
  process.env.H185_HOME || join(process.env.LOCALAPPDATA, "Humanoit"),
);
const source = join(home, "source"),
  out = join(home, "research");
const get = (f) => import(pathToFileURL(join(source, f)));
const req = createRequire(join(source, "package.json"));
process.env.HUMANOIT_HOME ||= join(home, "data");
process.env.HUMANOIT_PACKAGES_ROOT ||= join(
  process.env.HUMANOIT_HOME,
  "PrivateAssets",
  "Companion",
  "Packages",
);
const { companionPaths } = await get("services/humanoit-home.mjs");
const { readMountedFile } = await get("services/package-store.mjs");
const { loadEpic } = await get("src/epic/index.js");
const { loadPoseSkin } = await get("src/posing/skin.js");
const { neutralState } = await get("src/rig/schema.js");
const { calculate } = await get("src/app/models.js");
const { root, pack } = companionPaths();
const read = (key) => readMountedFile("Runtime/" + key, pack, root);
const B = await loadEpic({
  bytes: await read("epic/form-v1.bin"),
  poseSkin: await loadPoseSkin({ bytes: await read("posing/skin-v1.bin") }),
});
await B.enableReference();
await B.enableHead({ bytes: await read("head/model-v1.bin") });
const { unzipSync } = req("fflate");
const doc = JSON.parse(
  new TextDecoder().decode(
    unzipSync(readFileSync(join(out, "H185-fit.humanoit")))["project.json"],
  ),
);
const state = neutralState(doc);
const r = calculate(B, state);
const { jointNames, parents, triangles, anchor } = B;
const joint = [
  "upperarm_l",
  "lowerarm_l",
  "hand_l",
  "middle_01_l",
  "thigh_l",
  "calf_l",
  "foot_l",
].map((n) => {
  const i = jointNames.indexOf(n) * 3;
  return Array.from(r.restJoints.slice(i, i + 3));
});
// 截面测量仅用进程间管道，不写单独的人体文件。
if (process.argv.includes("--measure")) {
  process.stdout.write(
    Buffer.from(new Float32Array([...joint.flat(), ...r.restPositions]).buffer),
  );
}
const counts = {};
for (let i = 1; i < r.skin.offsets.length; i++) {
  const n = r.skin.offsets[i] - r.skin.offsets[i - 1];
  counts[n] = (counts[n] || 0) + 1;
}
if (!process.argv.includes("--measure"))
  console.log(
    "H185",
    r.stature,
    counts,
    joint.map((x) => x.map((v) => v.toFixed(3)).join()).join("/"),
  );

// 仅向实验室的回环源提供当前人体，不开放静态目录和写入接口。
if (process.argv.includes("--serve")) {
  const { default: tables } = await get("src/epic/tables.js");
  const keys = { "posing/solver-data.js": tables["posing/solver-data.js"] };
  const bundle = await req("esbuild").build({
    absWorkingDir: source,
    stdin: {
      contents: 'export {createPoser} from "./src/posing/index.js"',
      resolveDir: source,
    },
    bundle: true,
    format: "esm",
    write: false,
    minify: true,
    target: "es2022",
    plugins: [
      {
        name: "local",
        setup(api) {
          api.onLoad({ filter: /epic[\\/]tables\.js$/ }, () => ({
            contents: "export default " + JSON.stringify(keys),
          }));
        },
      },
    ],
  });
  const arrays = {
    parents,
    triangles,
    anchor,
    positions: r.restPositions,
    joints: r.restJoints,
    rotations: r.restRotations,
    globals: r.globals,
    ...r.skin,
  };
  const blocks = [],
    layout = {};
  let offset = 0;
  for (const [k, a] of Object.entries(arrays)) {
    const v = ArrayBuffer.isView(a) ? a : new Float32Array(a);
    layout[k] = [v.constructor.name, offset, v.length];
    const pad = -v.byteLength & 7;
    blocks.push(
      Buffer.from(v.buffer, v.byteOffset, v.byteLength),
      Buffer.alloc(pad),
    );
    offset += v.byteLength + pad;
  }
  const bin = Buffer.concat(blocks);
  const routes = new Map([
    ["/pose.mjs", ["text/javascript", bundle.outputFiles[0].contents]],
    [
      "/layout",
      ["application/json", JSON.stringify({ layout, jointNames, counts })],
    ],
    ["/mesh", ["application/octet-stream", bin]],
  ]);
  const origin = process.env.H185_ORIGIN || "http://127.0.0.1:5184";
  if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin))
    throw Error("仅开放本机实验室");
  createServer((request, response) => {
    const data = routes.get(request.url);
    if (
      !data ||
      request.method !== "GET" ||
      request.headers.host !== "127.0.0.1:5869" ||
      request.headers.origin !== origin
    ) {
      response.writeHead(403);
      response.end();
      return;
    }
    response.writeHead(200, {
      "content-type": data[0],
      "cache-control": "no-store",
      "access-control-allow-origin": origin,
    });
    response.end(data[1]);
  }).listen(5869, "127.0.0.1", () => console.log("H185 ready", origin, offset));
}
