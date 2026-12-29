/**
 * 閲覧用の束の起動。
 *
 * @responsibility 素材の所在を、この束（system.js）の置き場所から決める。
 * @trace ARCH-000003
 */
import { provideAssets } from "../../renderers/web/assets.ts";

const here =
  (document.currentScript as HTMLScriptElement | null)?.src ??
  document.querySelector<HTMLScriptElement>('script[src$="/system.js"]')?.src;
if (!here) throw Error("system.js の所在を特定できない");
provideAssets((ref) => new URL(`../../Assets/${ref}`, here).href);
