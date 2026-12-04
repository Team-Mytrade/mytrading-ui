import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import svgr from "vite-plugin-svgr";

//const basePath = process.env.VITE_BASE_PATH || "./";
const basePath = "/myTrading/";

// Pages that work without a connection
const OFFLINE_PAGES = ["src/pages/Inventory/StockCount.tsx", "src/pages/purchase-service/receive/ReceiveGoods.tsx", "src/pages/Sales/PointOfSale.tsx"];

/**
 * Writes the service worker (pwa/sw.js) into the build with the files of this build: CORE, what the start page and the
 * pages that work without a connection need (their scripts, the chunks those import and their styles; so they open
 * offline right after an update too), and the name of every file. Its id is made from them, so a
 * build with nothing changed isn't a new version.
 */
const serviceWorker = (): Plugin => ({
  name: "mytrade-service-worker",
  apply: "build",
  enforce: "post",
  generateBundle(_options, bundle) {
    const core = new Set<string>();
    const add = (fileName: string) => {
      const chunk = bundle[fileName];
      if (!chunk || chunk.type !== "chunk" || core.has(fileName)) return;
      core.add(fileName);
      chunk.viteMetadata?.importedCss.forEach((css) => core.add(css));
      chunk.imports.forEach(add);
    };
    Object.values(bundle).forEach((output) => {
      if (output.type === "chunk" && (output.isEntry || OFFLINE_PAGES.some((page) => output.facadeModuleId?.replace(/\\/g, "/").endsWith(page)))) add(output.fileName);
    });
    const template = readFileSync(new URL("./pwa/sw.js", import.meta.url), "utf8");
    const files = Object.keys(bundle).filter((fileName) => fileName.startsWith("assets/")).sort();
    let hash = 0;
    const page = bundle["index.html"];
    const version = template + files.join("|") + (page?.type === "asset" ? page.source : "");
    for (const char of version) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0;
    this.emitFile({
      type: "asset",
      fileName: "sw.js",
      source: template
        .replace("__CORE__", () => JSON.stringify([...core].sort()))
        .replace("__FILES__", () => JSON.stringify(files))
        .replace('"__BASE__"', () => JSON.stringify(basePath))
        .replace("__BUILD__", () => hash.toString(36)),
    });
  },
});

export default defineConfig({
  // Relative by default so the build can be deployed below any URL prefix.
  // Set VITE_BASE_PATH (for example, /app/) when the hosting path is known.
  base: basePath,
  plugins: [
    {
      name: "base-aware-public-images",
      enforce: "pre",
      transform(source, id) {
        if (!/\.(?:[jt]sx?|css)$/.test(id)) return null;

        // JSX string literals that point into `public` are not rewritten by
        // Vite automatically. Make those URLs follow the configured base.
        const code = source.replace(
          /(["'])\/images\//g,
          `$1${basePath}images/`,
        );
        return code === source ? null : { code, map: null };
      },
    },
    serviceWorker(),
    react(),
    svgr({
      svgrOptions: {
        icon: true,
        exportType: "named",
        namedExport: "ReactComponent",
      },
    }),
  ],
  server: {
    port: 5173,
    proxy: {
      // Proxy only the API calls (/v1/api/...) to the backend. The app itself, under /myTrading/,
      // must be served by Vite: proxying it sent the page request to the gateway, which answered 401.
      "/v1/api": {
       		//target: process.env.API_TARGET || "http://localhost:9595",
			//target: process.env.API_TARGET || "http://193.181.209.14/myTrading",
			target: process.env.API_TARGET || "http://localhost:9595/myTrading",
        changeOrigin: true,
        secure: false,
      },
    },
  },
});