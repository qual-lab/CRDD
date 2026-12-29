/**
 * Node で定義と Builder のコードを読むときの参照解決。
 *
 * @responsibility 表は context.ts の一つだけを使う。
 * @trace ARCH-000003
 */
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";
import { locateModule } from "./context.ts";
export function register(modules: Readonly<Record<string, string>>): void {
  registerHooks({
    resolve(name, context, next) {
      if (!/^@(product|ui|crdd\/design)(\/|$)/.test(name))
        return next(name, context);
      const file = locateModule(modules, name);
      if (!file)
        throw Error(`参照先がない ${name} ← ${context.parentURL ?? ""}`);
      return { url: pathToFileURL(file).href, shortCircuit: true };
    },
  });
}
