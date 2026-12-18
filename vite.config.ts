import { defineConfig } from "vite";
export default defineConfig({
  // 预先解析离线素材工具，避免首次导出时由依赖重建触发页面刷新。
  optimizeDeps: {
    entries: [
      "index.html",
      "hands-lab.html",
      "environment-lab.html",
      "trees.html",
      "src/lab/harvest.js",
    ],
  },
  build: {
    rollupOptions: {
      input: ["index.html", "hands-lab.html", "environment-lab.html"],
      output: {
        manualChunks(id) {
          if (id.endsWith("/three/build/three.core.js")) return "three-core";
          if (id.endsWith("/three/build/three.module.js")) return "three-webgl";
          if (id.includes("/node_modules/react-dom/")) return "react-dom";
        },
      },
    },
  },
});
