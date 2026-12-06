import { createHash } from "node:crypto";
import type { BigIntStats } from "node:fs";

/** 受付・スキーマが共有する識別子の文字列形式。存在や認可は判定しない。 @trace ARCH-000012 */
export const RESOURCE_ID_SOURCE = "[A-Za-z0-9][A-Za-z0-9._-]{0,127}";
export const RESOURCE_ID = new RegExp(`^${RESOURCE_ID_SOURCE}$`, "u");

export const UUID_V4_SOURCE =
  "[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
export const UUID_V4 = new RegExp(`^${UUID_V4_SOURCE}$`, "u");
// 受付時の起動ID・作業領域IDは書式を確認し、バージョンまでは要求しない。
export const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/u;
export const GIT_OBJECT_ID = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u;

/** 観測済みディレクトリの実体を識別する。リンク追跡と観測不能の扱いは呼出し元が決める。 @trace ARCH-000012 */
export function identifyDirectory(stat: BigIntStats): string | null {
  return stat.isDirectory() && stat.ino !== 0n
    ? `${stat.dev}:${stat.ino}:${stat.birthtimeNs}`
    : null;
}

/** 利用者が登録した実体と検証済みOriginを、URL自体を保存せず巡回に結ぶ。 @trace ARCH-000012 */
export function deriveWorkObservationBinding(
  storageBinding: string,
  origin: string,
) {
  return createHash("sha256")
    .update("crdd-work-observation/v1\0")
    .update(JSON.stringify([storageBinding, origin]))
    .digest("hex");
}
