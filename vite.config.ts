import { defineConfig } from "vite";
export default defineConfig({
  // 预先解析离线素材工具，避免首次导出时由依赖重建触发页面刷新。
  optimizeDeps: {
    entries: [
      "index.html",
      "hands-lab.html",
      "environment-lab.html",
      "fish-lab.html",
      "pond-lab.html",
      "rod-lab.html",
      "trees.html",
      "src/lab/harvest.js",
    ],
  },
  build: {
    rollupOptions: {
      input: [
        "index.html",
        "hands-lab.html",
        "environment-lab.html",
        "fish-lab.html",
        "pond-lab.html",
        "rod-lab.html",
      ],
      output: {
        manualChunks(id) {
          // 各入口均依赖 Three。把新增入口拆出的预载兼容脚本并入共用包，避免小屋多发一次请求。
          if (
            id.includes("vite/modulepreload-polyfill") ||
            id.endsWith("/three/build/three.core.js")
          )
            return "three-core";
          if (id.endsWith("/three/build/three.module.js")) return "three-webgl";
          if (id.includes("/node_modules/react-dom/")) return "react-dom";
        },
      },
    },
  },
});
