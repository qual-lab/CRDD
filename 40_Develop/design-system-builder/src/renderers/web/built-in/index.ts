/**
 * 組み込みの描画要素の公開入口。構成から生成した描画だけが使う。
 *
 * @packageDocumentation
 * @responsibility 契約（contracts/built-in.ts）の5種を、Web の要素で描く。
 * @trace ARCH-000003
 */

export { Image } from "./image.tsx";
export { Input } from "./input.tsx";
export { Region } from "./region.tsx";
export { Shape } from "./shape.tsx";
export type { Look } from "./surface.ts";
export { Text } from "./text.tsx";
