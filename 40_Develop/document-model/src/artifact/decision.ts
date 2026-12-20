/**
 * DiscoveryとUXで、成果物の判断状態を可視のヘッダーと台帳から読み取る。
 * @responsibility 値の識別に限定し、採用の根拠や下流への移行を判断しない。
 * @trace ARCH-000008
 */
import { captureDocumentSections } from "./markdown.ts";
import type { ArtifactSource } from "./types.ts";

export const definitionStates = ["候補", "採用", "保留", "棄却"] as const;
export const explorationStates = ["探索中", "完了", "保留", "棄却"] as const;

/**
 * 台帳の範囲は次の見出しの手前までとする。行番号と他の成果物の節解釈を保つ。
 * @trace ARCH-000008
 */
export function registerSections(visible: ArtifactSource, title: string) {
  const content = visible.content.replace(
    /^ {0,3}(#{1,6})(?:[ \t]+|$)/gmu,
    (_, marker: string) => (marker === "##" ? "## " : "## /"),
  );
  return captureDocumentSections({ ...visible, content }, title);
}

/**
 * 状態欄の有無と重複は、箇条書きや区切りの表記が違っていても検出する。
 * @trace ARCH-000008
 */
export function stateFields(visible: string) {
  return [
    ...visible.matchAll(
      /^[ \t]*(?:(?:[-+*]|\d+[.)])[ \t]*)?状態[ \t]*[:：].*$/gmu,
    ),
  ];
}

/**
 * 判断対象の状態を、先頭の一意な箇条書きから読み取る。
 * @trace ARCH-000008
 * @input visible: コメントとコードを除いた本文。states: この成果物の状態値。
 * @returns 欠落、重複、節内だけの記載、未知の値はnull。
 * @effect N/A: 文字列だけを照合する。
 */
export function parseDecisionState<T extends string>(
  visible: string,
  states: readonly T[],
): T | null {
  const declarations = stateFields(visible);
  const field = declarations[0];
  if (
    declarations.length !== 1 ||
    !field ||
    /^ {0,3}#{2,6}(?:[ \t]|$)/mu.test(visible.slice(0, field.index))
  )
    return null;
  return (
    states.find((value) => field[0].trimEnd() === `- 状態: ${value}`) ?? null
  );
}

/**
 * 台帳の先頭セルから単独のIDを取り出す。長い番号の先頭だけを採らない。
 * @trace ARCH-000008
 */
export function registerIdentity(
  cell: string | undefined,
  prefix: "EXP" | "REQ" | "UC" | "UX",
): string | undefined {
  const id =
    /^(?:\[([A-Z]+-\d{6})\]\([^\s()]+\)|\x60([A-Z]+-\d{6})\x60|([A-Z]+-\d{6}))$/u.exec(
      cell?.trim() ?? "",
    );
  const value = id?.[1] ?? id?.[2] ?? id?.[3];
  return value?.startsWith(`${prefix}-`) ? value : undefined;
}
