/**
 * 閲覧画面の束。
 *
 * @responsibility 製品の定義・描画を含めず、生成した索引だけを読む一つのファイルにする。
 * @trace ARCH-000003
 */
import { resolve } from "node:path";
import { build } from "vite";

const home = resolve(import.meta.dirname, "../..");
export async function buildViewer(dir: string): Promise<void> {
  await build({
    root: home,
    configFile: false,
    publicDir: false,
    logLevel: "warn",
    plugins: [
      {
        name: "viewer-only",
        enforce: "pre",
        resolveId(name, importer) {
          if (/^(?:@product|@ui|@crdd|react|node:)/.test(name))
            throw Error(
              "閲覧画面の束に製品の描画・Node.js の処理が入る " +
                name +
                " ← " +
                importer,
            );
          return;
        },
      },
    ],
    build: {
      outDir: dir,
      emptyOutDir: false,
      copyPublicDir: false,
      modulePreload: false,
      target: "es2022",
      lib: {
        entry: resolve(home, "src/viewer/viewer.ts"),
        name: "Viewer",
        formats: ["iife"],
        fileName: () => "viewer.js",
        cssFileName: "viewer",
      },
    },
  });
}
