/**
 * 生成を止めない注意の収集。
 *
 * @responsibility 意味が決まり生成もできるが、確かめたほうがよい書き方を、所有者・位置・対象・理由と一緒に集める。同じ原因は一度だけ数え、解釈できない定義の誤りはここへ回さない。
 * @trace ARCH-000003
 */
/** unused は使っていない候補、idle は今の条件では効かない値、reason は理由の記載不足、unsettled は定義からは判定できないこと、untranslated は訳のない文言の件数。 */
export type NoticeKind =
  | "unused"
  | "idle"
  | "reason"
  | "unsettled"
  | "untranslated";
export type Warning = {
  kind: NoticeKind;
  /** 所有者。部品は技術名、UI・画面は ID。 */
  owner: string;
  /** 定義の中の位置。 */
  at: string;
  /** 対象の名前。 */
  name: string;
  why: string;
  /** 影響する条件（ブランド・テーマ・狭い幅など）。同じ原因の条件は、一件にまとめる。 */
  under: readonly string[];
};
const found = new Map<string, Warning>();
export function warn(
  kind: NoticeKind,
  owner: string,
  at: string,
  name: string,
  why: string,
  under?: string,
): void {
  const key = [kind, owner, at, name, why].join("\n"),
    old = found.get(key),
    list = old?.under ?? [];
  found.set(key, {
    kind,
    owner,
    at,
    name,
    why,
    under:
      under === undefined || list.includes(under) ? list : [...list, under],
  });
}
/** 別のプロセスで集めた注意を加える。共通の部品は製品ごとに調べるため、同じ注意が重なる。 */
export function gather(list: readonly Warning[]): void {
  for (const w of list)
    for (const under of w.under.length ? w.under : [undefined])
      warn(w.kind, w.owner, w.at, w.name, w.why, under);
}
/** ここまでに集めた注意。 */
export const warnings = (): readonly Warning[] => [...found.values()];
/** 集めた注意を取り出して、空に戻す。 */
export function taken(): readonly Warning[] {
  const all = warnings();
  found.clear();
  return all;
}
const kinds: Readonly<Record<NoticeKind, string>> = {
  unused: "使っていない",
  idle: "今は効かない",
  reason: "理由の記載がない",
  unsettled: "判定できない",
  untranslated: "翻訳が済んでいない",
};
/** 子プロセスが、集めた注意を親へ渡すファイル。 */
export const noticesOf = (area: string, id: string): string =>
  `${area}/${id}-notices.json`;
/** 注意を一行で示す。 */
export const warningText = (w: Warning): string =>
  `${kinds[w.kind]} ${w.owner} ${w.at} ${w.name}：${w.why}${w.under.length ? `（${w.under.join("・")}）` : ""}`;
