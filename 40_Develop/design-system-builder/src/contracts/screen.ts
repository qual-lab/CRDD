/**
 * 画面の定義（SCR の definition.ts）の形。
 *
 * @responsibility 画面の公開入力・通知・処理・構成を受ける。画面を置く UI と、所属する UI は、ここには書かない。
 * @trace ARCH-000003
 */
import type { Composed } from "./composition.ts";
import { checkComposed } from "./ui.ts";
export type ScreenDefinition = Composed & {
  id: string;
  /** 生成する描画の名前。 */
  name: string;
};
export function checkScreen(
  value: unknown,
  id: string,
  file: string,
): ScreenDefinition {
  const wrong = (why: string): never => {
    throw Error(`画面の定義が不正 ${file} ${why}`);
  };
  if (!value || typeof value !== "object" || Array.isArray(value))
    return wrong("default で定義を公開していない");
  const d = value as Readonly<Record<string, unknown>>;
  checkComposed(d, wrong);
  if (d.id !== id) wrong(`ID がフォルダーと違う ${String(d.id)}`);
  return value as ScreenDefinition;
}
