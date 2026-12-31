/**
 * 画面の見本が、閲覧画面とやり取りする入口。
 *
 * @responsibility 未保存の状態の知らせ、離れる前の確認、同じ見本を別に開く URL だけを扱う。画面の中身と、置く側の UI の名前は持たない。
 * @trace ARCH-000003
 */

import { type Str, useUnloadGuard } from "@crdd/design/web";
import { type ComponentType, useEffect, useRef } from "react";
import type { Field, Host } from "../common/channel.ts";

export { DesignRoot, useNarrow } from "@crdd/design/web";
export { createRoot } from "react-dom/client";
export { requested, sayIn } from "./system.ts";
/** 画面・UI の見本。条件と模擬の応答だけを持ち、構成は定義が持つ。 */
export type ScreenSample = {
  /** start は、UI を起点に画面を表示するときの、UI の公開入力の値。画面だけの見本では空。 */
  View: ComponentType<{
    start: Readonly<Record<string, unknown>>;
    /** 見る対象の画面。UI の見本では、この画面が持ち込んだ条件だけを選べる。 */
    of?: string;
  }>;
  /** 構成の条件だけでは決まらない開始値。キーは、配置の名前の並び（「.」でつなぐ）。 */
  starts?: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
  /** 選べる条件。live は、画面を作り直さずに渡せるもの。 */
  axes?: readonly ScreenAxis[];
};
export type ScreenAxis = {
  key: string;
  label: string;
  choices: Readonly<Record<string, string | Str>>;
  live: boolean;
};
/** 閲覧画面とつなぐ。小さな画面は、窓口を用意するスクリプトより先に描き終わるため、読み終わるのを待つ。 */
function connect(host: Host): void {
  if (window.installTrialSettings) window.installTrialSettings(host);
  else
    document.addEventListener(
      "DOMContentLoaded",
      () => window.installTrialSettings?.(host),
      { once: true },
    );
}
/** 未保存の有無に加え、作り直さずに替えられる条件と、始めの状態へ戻す操作を、閲覧画面へ公開する。 */
export function useSampleHost(host: {
  unsaved: () => boolean;
  hint: () => string | undefined;
  fields: () => Field[];
  apply: (values: Record<string, string>) => void;
  reset: () => void;
}): void {
  const now = useRef(host);
  now.current = host;
  useUnloadGuard(host.unsaved, window === parent);
  useEffect(() => {
    if (window === parent) return;
    connect({
      read: () => {
        const hint = now.current.hint();
        return {
          fields: now.current.fields(),
          actions: { reset: "見本を初期化" },
          dirty: now.current.unsaved(),
          ...(hint ? { hint } : {}),
        };
      },
      apply: (values) => {
        now.current.apply(values);
        return undefined;
      },
      run: () => {
        now.current.reset();
        return undefined;
      },
    });
  }, []);
}
/** 今の見本を、条件を足して別のタブで開く。開いた後は独立する。 */
export function openAgain(
  details: readonly { key: string; value: string }[],
): void {
  const next = new URL(location.pathname.split("/").pop() ?? "", location.href),
    now = new URLSearchParams(location.search);
  for (const key of ["brand", "data", "locale", "mode", "theme", "view"]) {
    const value = now.get(key);
    if (value !== null) next.searchParams.set(key, value);
  }
  for (const { key, value } of details) next.searchParams.set(key, value);
  window.open(next.href, "_blank", "noopener");
}
