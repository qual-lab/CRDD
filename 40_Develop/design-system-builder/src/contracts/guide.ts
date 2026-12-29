/**
 * 案内のページへ差し込む実物（各 UI の Samples/sample.json の guide）の形と検査。
 *
 * @responsibility 何を置き、どの役割・部品・値を読むかだけを決める。計測・注釈・切替の処理は閲覧画面が持つ。部品・製品の名前は持たない。
 * @trace ARCH-000003
 */
import type { Stage } from "./policy.ts";
import type { Choices, Find, Patch, SampleFile } from "./sample.ts";

/** 置く実物。案内の場面（scene）か、部品の見本（part は部品の ID）。choices は選んでおく選択肢、card は一覧用の見本。 */
export type Use = { choices?: Choices; set?: Patch } & (
  | { scene: string; part?: never; card?: never }
  | { part: string; scene?: never; card?: true }
);
/** 画面の領域。parts は選べる枠・主領域・重ねる部品、examples は置く代表の部品（どちらも部品の ID）。 */
export type Area = {
  id: string;
  name: string;
  label: string;
  text: string;
  parts: readonly string[];
  examples: readonly string[];
  at?: readonly Find[];
  /** この領域がある構成。選択肢の名前 → 候補。省くと、すべての構成。 */
  when?: Readonly<Record<string, readonly string[]>>;
  /** 領域を示すときに合わせる、場面の選択肢。 */
  show?: { wide?: Choices; narrow?: Choices };
  /** 画面にない一時の表示を、注釈として重ねるときの文。 */
  overlay?: string;
};
/** 操作できる代表の場面。screen は構成を切り替える選択肢、narrow は幅の選択肢と、その候補（広い・狭い）。 */
export type Tour = {
  scene: string;
  screen: string;
  narrow: { option: string; wide: string; small: string };
  toggles?: readonly { option: string; off: string; on: string }[];
  note: string;
  /** 場面の中で選んだ外観を持つ値の名前。閲覧画面が、その外観で場面を描く。 */
  theme?: string;
  /** 構成の切替を示さず、設計判断の一覧と番号で対応させるページ。 */
  plain?: true;
  /** 狭い幅だけの実物を差し込む位置。 */
  slot?: string;
  /** 領域の構成図の所在（ページの ID）。 */
  map?: string;
  /** 注釈に使う、本文の設計判断一覧の ID。項目は data-area で領域と対応させる。 */
  decisions?: string;
};
/** 文字の役割と、読む場面。値はすべて共通の役割から取る。 */
export type TypeLine = {
  name: string;
  size: string;
  weight: string;
  line: string;
  text?: string;
  family?: string;
  figures?: true;
};
/** 部品を置く余白。inline・block は共通の役割の名前。 */
export type Measures = {
  type?: { text: string; lines: readonly TypeLine[]; use?: Use };
  spacing?: {
    boxes: readonly {
      name: string;
      role: string;
      inline: string;
      block: string;
      open?: true;
    }[];
    gaps: readonly { name: string; role: string; column?: true }[];
    note?: string;
  };
  sizes?: { control: string; row: string; use: Use; list?: Use; note?: string };
  shape?: {
    surface: string;
    control: string;
    lines: readonly { name: string; role: string }[];
    use: Use;
  };
  note?: string;
};
/** 値の解決経路。token は 部品.Variant.部位.属性、live は値が当たる実物。coarse は、粗い入力の条件を読む共通の役割。 */
export type Trace = {
  slot: string;
  token: string;
  use: Use;
  live: Find;
  coarse?: string;
  each?: "theme";
};
export type IconsFile = {
  use: Use;
  /** 図柄のキーを受ける値と、寸法を選ぶ選択肢。 */
  key: string;
  size: string;
  groups: Readonly<Record<string, readonly string[]>>;
  /** どの分類にも書いていない図柄の分類。 */
  other: string;
  brand?: {
    use: Use;
    name: string;
    choices: Readonly<Record<string, Choices>>;
  };
};
export type GuideFile = {
  /** 見本台の配色と、配色の評価で代表として見せる組。 */
  stage?: Stage;
  scenes?: Readonly<Record<string, SampleFile>>;
  /** 代表の場面。 */
  hero?: {
    use: Use;
    narrow?: Choices;
    caption: string;
    link?: { text: string; page: string; after: string };
    /** ブランド・テーマ・共通が受け持つ範囲。画面にあるものだけを囲む。 */
    marks?: {
      brand: readonly Find[];
      theme: readonly Find[];
      common: readonly Find[];
    };
  };
  /** 代表の場面で、ブランド・テーマ・共通が受け持つ範囲の説明。 */
  layers?: { lead: string; brand: string; theme: string; common: string };
  badge?: { use: Use; icon: string };
  palette?: Use;
  measures?: Measures;
  icons?: IconsFile;
  areas?: readonly Area[];
  tours?: Readonly<Record<string, Tour>>;
  /** 領域の構成図を描くページの名前。 */
  map?: string;
  traces?: Readonly<Record<string, readonly Trace[]>>;
  /** ページの名前 → 本文の差し込み位置 → 置く実物。 */
  slots?: Readonly<Record<string, Readonly<Record<string, readonly Use[]>>>>;
};
const keys = [
  "stage",
  "scenes",
  "hero",
  "layers",
  "badge",
  "palette",
  "measures",
  "icons",
  "areas",
  "tours",
  "map",
  "traces",
  "slots",
];
/** 案内の JSON のうち、場面・部品・ページの参照先を確かめる。 */
export function checkGuide(
  g: GuideFile,
  known: {
    where: string;
    /** 継承元までの場面の名前。 */
    scenes: ReadonlySet<string>;
    /** 部品の ID → 見本の選択肢。 */
    part: (
      id: string,
    ) => Readonly<Record<string, readonly string[]>> | undefined;
    scene: (name: string) => Readonly<Record<string, readonly string[]>>;
  },
): void {
  const wrong: string[] = [],
    off = Object.keys(g).filter((k) => !keys.includes(k)),
    partOf = (id: string, at: string) => {
      if (!known.part(id)) wrong.push(`${at}：部品の見本がない ${id}`);
    },
    look = (v: unknown, at: string): void => {
      if (Array.isArray(v))
        for (const [i, x] of v.entries()) look(x, `${at}.${i}`);
      if (!v || typeof v !== "object" || Array.isArray(v)) return;
      const u = v as Partial<Use> & Record<string, unknown>;
      if (typeof u.scene === "string" || typeof u.part === "string") {
        const options =
          typeof u.scene === "string"
            ? known.scenes.has(u.scene)
              ? known.scene(u.scene)
              : undefined
            : known.part(u.part as string);
        if (!options)
          wrong.push(`${at}：実物がない ${String(u.scene ?? u.part)}`);
        for (const [k, c] of Object.entries((u.choices as Choices) ?? {}))
          if (options && !options[k]?.includes(c))
            wrong.push(`${at}：選択肢がない ${k}=${c}`);
      }
      for (const [k, x] of Object.entries(u)) look(x, `${at}.${k}`);
    };
  if (off.length) wrong.push(`書けない項目 ${off.join("・")}`);
  const { scenes: _own, stage: _stage, ...rest } = g;
  look(rest, "guide");
  for (const a of g.areas ?? [])
    for (const id of [...a.parts, ...a.examples]) partOf(id, `areas.${a.id}`);
  for (const [page, t] of Object.entries(g.tours ?? {})) {
    if (!known.scenes.has(t.scene)) continue;
    const options = known.scene(t.scene),
      asked: [string, string][] = [
        [t.narrow.option, t.narrow.wide],
        [t.narrow.option, t.narrow.small],
        ...(t.toggles ?? []).flatMap((x): [string, string][] => [
          [x.option, x.off],
          [x.option, x.on],
        ]),
      ];
    if (!options[t.screen])
      wrong.push(`tours.${page}：選択肢がない ${t.screen}`);
    for (const [k, c] of asked)
      if (!options[k]?.includes(c))
        wrong.push(`tours.${page}：選択肢がない ${k}=${c}`);
  }
  if (wrong.length)
    throw Error(`${known.where}：案内の見本が不正\n${wrong.join("\n")}`);
}
/** 採寸と経路が読む共通の役割の名前。所在は、役割の定義と照合する。 */
export function rolesOf(g: GuideFile): readonly string[] {
  const { type, spacing, sizes, shape } = g.measures ?? {};
  return [
    ...(type?.lines.flatMap((x) => [
      `Typography.${x.size}.FontSize`,
      `Typography.${x.weight}.FontWeight`,
      `Typography.${x.line}.LineHeight`,
      ...(x.family ? [`Typography.${x.family}.FontFamily`] : []),
    ]) ?? []),
    ...(spacing?.boxes.flatMap((x) => [x.inline, x.block]) ?? []),
    ...(spacing?.gaps.map((x) => x.role) ?? []),
    ...(sizes ? [sizes.control, sizes.row] : []),
    ...(shape
      ? [shape.surface, shape.control, ...shape.lines.map((x) => x.role)]
      : []),
    ...Object.values(g.traces ?? {}).flatMap((l) =>
      l.flatMap((x) => (x.coarse ? [x.coarse] : [])),
    ),
  ];
}
export function checkRoles(
  g: GuideFile,
  roles: Readonly<Record<string, unknown>>,
  where: string,
): void {
  const off = [...new Set(rolesOf(g).filter((r) => !Object.hasOwn(roles, r)))];
  if (off.length) throw Error(`${where}：共通の役割がない ${off.join("・")}`);
}
