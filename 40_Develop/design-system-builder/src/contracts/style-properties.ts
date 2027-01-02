/**
 * スタイルの属性。
 *
 * @responsibility 属性ごとの Token の型・列挙値・範囲・None の意味・公開入力が受ける値を、一か所で決める。値の形は token-types.ts が、描き方は renderers/web/bindings.ts が持つ。
 * @trace ARCH-000003
 */
import { must } from "./must.ts";
import { rootPart } from "./root.ts";
import {
  isSize,
  type Open,
  readSource,
  relativeUnits,
  type Size,
  type Solid,
  type TokenType,
  tokenTypes,
  type Unit,
  type Value,
} from "./token-types.ts";
/** 公開入力が、同じ型の Token の ID に加えて受ける値。 */
export type Rule = {
  zero?: true;
  none?: true;
  /** 間隔の段階（UI の共通の役割が決める）。 */
  steps?: true;
  units?: readonly Unit[];
  choices?: readonly (string | boolean)[];
  /** 色の Token の単色（solid）。 */
  solid?: true;
  /** 数を直接書ける。 */
  number?: true;
  /** 置いた場所に任せる指定（Auto）。 */
  auto?: true;
  /** 時間を直接書ける。 */
  time?: true;
  /** 値の並びを直接書ける。 */
  list?: true;
};
/** 公開入力の規則。名前は、生成する公開型の名前にも使う。 */
export const inputRules = {
  /** 部品の根の固定寸法。素材や見本の大きさのように Token にない寸法は px で渡せる。 */
  Size: { zero: true, units: [...relativeUnits, "px"] },
  Length: { zero: true, units: relativeUnits },
  /** 上限・下限。None は、上限では制限なし、下限では 0。 */
  Limit: { zero: true, none: true, units: relativeUnits },
  /** 間隔。None と 0 は間隔なし。 */
  Spacing: { zero: true, none: true, steps: true },
  TokenOrZero: { zero: true },
  TokenOrNone: { none: true },
  /** None は塗りなし。 */
  FillInput: { none: true, solid: true },
  /** 置いた親に対する位置。負の値も書ける。 */
  Shift: { zero: true, units: [...relativeUnits, "px"] },
  /** 辺からの距離。None は未指定で、0 と区別する。 */
  Inset: { zero: true, none: true, units: [...relativeUnits, "px"] },
  /** 描いた後の移動量。 */
  Move: { zero: true, units: ["px"] },
  Amount: { zero: true, number: true },
  Order: { zero: true, number: true, auto: true },
  Time: { zero: true, time: true },
  /** 動かす属性の並び。None は動かさない。 */
  Movement: { none: true, list: true },
  TokenOnly: {},
  Stroke: { choices: ["solid", "dashed"] },
  Flag: { choices: [true, false] },
  /** 属性の列挙値（choices）だけを受ける。 */
  Choice: {},
} as const satisfies Record<string, Rule>;
export type RuleName = keyof typeof inputRules;
type Spec = {
  type: TokenType;
  input: RuleName;
  /** 部品の根の部位でだけ使う規則。 */
  rootInput?: RuleName;
  /** 値の範囲。寸法は、負を許すもの以外は 0 以上。 */
  min?: number;
  max?: number;
  /** 定義が標準値に、置いた場所で決まる寸法を書ける。 */
  relative?: true;
  /** 型の空の値と違う None。 */
  none?: Value;
  choices?: readonly string[];
  /** None を「指定なし」として読み分ける属性。公開契約に、標準が指定なしかを残す。 */
  optional?: true;
};
const unlimited: Size = { value: 0, unit: "none" },
  zero: Size = { value: 0, unit: "px" };
const length = {
    type: "dimension",
    input: "Length",
    min: 0,
    relative: true,
  } as const,
  limit = {
    type: "dimension",
    input: "Limit",
    min: 0,
    relative: true,
    none: unlimited,
  } as const,
  spacing = { type: "dimension", input: "Spacing", min: 0 } as const,
  plain = { type: "dimension", input: "TokenOrZero", min: 0 } as const,
  shift = { type: "dimension", input: "Shift", relative: true } as const,
  inset = {
    type: "dimension",
    input: "Inset",
    relative: true,
    none: unlimited,
    optional: true,
  } as const,
  move = { type: "dimension", input: "Move" } as const,
  amount = { type: "number", input: "Amount" } as const,
  time = { type: "duration", input: "Time" } as const,
  keyword = { type: "keyword", input: "Choice" } as const;
/** 9つの基準点。 */
const points = [
  "TopLeft",
  "Top",
  "TopRight",
  "Left",
  "Center",
  "Right",
  "BottomLeft",
  "Bottom",
  "BottomRight",
] as const;
/** 属性。レイアウトの列挙値の描き方（CSS の値など）は出力先が持つ。Width・Height（固定寸法）と WidthMode・HeightMode（伸縮の方法）は別の属性。
 *  - WidthMode・HeightMode：Hug は中身に合わせ、Fill は親の残りを埋め、Fixed は利用側の寸法に固定する。Auto は伸縮を指定せず、置いた場所の並べ方に任せる。
 *  - WidthWeight・HeightWeight は、並びの向きと同じ軸の Fill が、残りを分け合う相対比。合計に決まりはなく、3 対 7 と 30 対 70 は同じ。交わる軸と、Fill 以外の方式には効かない。
 *    0 は残りを受け取らず、下限（なければ 0）の大きさになる。場所ごと取り除く指定（Visibility の Collapsed）とは違い、間隔は残る。
 *  - Visibility は、実体を残したままの見せ方。Hidden は場所だけを残し、Collapsed は場所も間隔も空ける。どちらも、操作・Tab の移動・読み上げの対象から外れる。
 *  - Direction は子を並べる向き。Horizontal は横（文字の進む向き）、Vertical は縦。
 *  - Align は並びと交わる軸、Justify は並びの軸の揃え。Direction を変えると、どちらの軸を指すかも変わる。SpaceBetween は両端に寄せ、間を等しく空ける。
 *  - Scroll は動かせる方向（溢れたときだけ動く）、Scrollbar はバーの見せ方。Hidden はバーを描かないだけで、スクロールは止めない。
 *  - Placement は帯の中の領域の置き方。Inline は同じ行に並べ、Below は他の領域の後の行を幅いっぱいに使う。End は行の末尾へ寄せ、次の行へ折り返しても末尾にそろえる。
 *  - Flow は領域そのものの置かれ方。Block は一行を占め、Inline は文の流れの中に置く。Text は、中身を並べずに文の流れのまま置く。InlineText は、文の流れの中に、中身も文の流れのまま置く。Overflow の Clip は、領域からはみ出した中身を描かない。
 *  - TextAlign は中の文字の揃え、Numeric の Tabular は数字の幅をそろえる。Fit は画像の収め方。
 *  - Corners は、丸める角。Start・End は、文字の進む向きの始まり・終わりの側だけを丸める。
 *  - ItemWidth は、並べる子それぞれの目安の幅。入り切らない子は折り返し、余りは子どうしで分け合う。
 *  - WidthBasis は、WidthMode の Fill が並びの残りを分け合う前の、目安の幅。折り返す並びでは、この幅が入らないと次の行へ回る。並びがこれより狭いときは縮む。
 *  - Columns は項目を同じ幅でそろえる一行の数。Auto は項目の中身の幅に任せる。
 *  - Position は並びへの参加。Sticky は並びの中に置いたまま、送る枠の端から指定した距離に留める。Auto は親の並びに従い、Static は加えて、中の Absolute の基準にならない。Absolute は並びから外れて、直近の置き場所の内側（枠線の内側、余白を含む）を基準に置く。Anchor・X・Y・Left〜Bottom は Absolute のときだけ効く。
 *  - Anchor は、親と自身を合わせる点。X・Y はそこからのずれで、正の値は、左・上・中央では右・下へ、右・下では内側へ動く。
 *  - Left・Right・Top・Bottom は辺からの距離。None は未指定で、0 と違う。指定した軸では Anchor と X（Y）を使わず、両端を指定した軸は伸縮する。両端と上限・下限が両立しないときは、左・上を守る。
 *  - ZIndex は重なり順。Auto は置いた場所の順に従う。整数は、Absolute のときと、並びの中に直接置いたときに効く。
 *  - ScaleX・ScaleY（倍率）、Rotate（度。時計回り）、TranslateX・TranslateY（親の軸に沿う移動）は、この順に適用する。並びの中で占める場所は変えない。TransformOrigin は拡縮と回転の中心で、自身の9点から選ぶ。
 *  - Target（動かす属性）・Duration・Delay・Easing は、部位 Motion が持つ。Target に挙げた属性だけが、状態と表示の出入りの間を補う。Duration が 0 のときと、利用者が動きを減らす設定のときは、Delay も待たずに切り替わる。
 *  - 部位 Presence の属性は、現れる前（Enter）と消えた後（Exit）の姿を、表示中の姿との差で書く。Opacity と Scale は掛け、移動と回転は足す。Target に挙げた属性だけが効く。
 *  - Material は、面の塗りの上・子の下に重ねる質感。部位 Plane だけが持つ。
 *  - Width・Height・Min〜・Max〜 の相対値：% の基準は置いた親の寸法（親の寸法が決まらないときは制限なし）。 */
export const properties = {
  Fill: { type: "fill", input: "FillInput" },
  Opacity: { ...amount, min: 0, max: 1 },
  Width: { ...length, rootInput: "Size" },
  Height: { ...length, rootInput: "Size" },
  MinWidth: limit,
  MinHeight: limit,
  MaxWidth: limit,
  MaxHeight: limit,
  Position: { ...keyword, choices: ["Auto", "Absolute", "Sticky", "Static"] },
  Anchor: { ...keyword, choices: points },
  X: shift,
  Y: shift,
  Left: inset,
  Right: inset,
  Top: inset,
  Bottom: inset,
  ZIndex: { type: "order", input: "Order" },
  TranslateX: move,
  TranslateY: move,
  Rotate: amount,
  ScaleX: amount,
  ScaleY: amount,
  TransformOrigin: { ...keyword, choices: points },
  PaddingInline: spacing,
  PaddingBlock: spacing,
  PaddingInlineStart: spacing,
  PaddingInlineEnd: spacing,
  PaddingBlockStart: spacing,
  PaddingBlockEnd: spacing,
  MarginInline: { type: "dimension", input: "Spacing" },
  MarginBlock: { type: "dimension", input: "Spacing" },
  Gap: spacing,
  RowGap: spacing,
  ColumnGap: spacing,
  Radius: plain,
  FontSize: plain,
  LetterSpacing: { type: "dimension", input: "TokenOrZero" },
  FontFamily: { type: "fontFamily", input: "TokenOnly" },
  FontWeight: { type: "fontWeight", input: "TokenOnly" },
  LineHeight: { type: "number", input: "TokenOrZero" },
  Style: { type: "strokeStyle", input: "Stroke" },
  Shadow: { type: "shadow", input: "TokenOrNone" },
  Blur: plain,
  Material: { type: "material", input: "TokenOrNone" },
  Offset: { type: "dimension", input: "TokenOrZero" },
  WidthMode: { ...keyword, choices: ["Auto", "Hug", "Fill", "Fixed"] },
  HeightMode: { ...keyword, choices: ["Auto", "Hug", "Fill", "Fixed"] },
  WidthWeight: { ...amount, min: 0 },
  HeightWeight: { ...amount, min: 0 },
  Visibility: { ...keyword, choices: ["Visible", "Hidden", "Collapsed"] },
  Direction: { ...keyword, choices: ["Horizontal", "Vertical"] },
  Align: {
    ...keyword,
    choices: ["Start", "Center", "End", "Stretch", "Baseline"],
  },
  Justify: {
    ...keyword,
    choices: ["Start", "Center", "End", "SpaceBetween"],
  },
  Wrap: { type: "boolean", input: "Flag" },
  Scroll: { ...keyword, choices: ["None", "Vertical", "Horizontal", "Both"] },
  Scrollbar: { ...keyword, choices: ["Auto", "Always", "Hidden"] },
  Placement: { ...keyword, choices: ["Inline", "Below", "End"] },
  ItemWidth: { ...length, input: "Size" },
  WidthBasis: { ...length, input: "Size" },
  Flow: { ...keyword, choices: ["Block", "Inline", "Text", "InlineText"] },
  Overflow: { ...keyword, choices: ["Visible", "Clip"] },
  TextAlign: { ...keyword, choices: ["Start", "Center", "End"] },
  Numeric: { ...keyword, choices: ["Normal", "Tabular"] },
  Fit: { ...keyword, choices: ["Contain", "Cover"] },
  Corners: { ...keyword, choices: ["All", "Start", "End"] },
  Columns: { ...keyword, choices: ["Auto", "Two", "Three", "Four"] },
  Target: { type: "movement", input: "Movement", optional: true },
  Duration: time,
  Delay: time,
  Easing: {
    ...keyword,
    choices: ["Linear", "EaseIn", "EaseOut", "EaseInOut"],
  },
} as const satisfies Record<string, Spec>;
export type Property = keyof typeof properties;
export const isProperty = (name: string): name is Property =>
  Object.hasOwn(properties, name);
const specOf = (property: Property): Spec => properties[property];
/** 属性の Token の型。 */
export const typeOf = (property: Property): TokenType => specOf(property).type;
/** None が「指定なし」を表し、0 と読み分ける属性か。 */
export const optional = (property: Property): boolean =>
  !!specOf(property).optional;
/** 属性が受ける列挙値の一覧。列挙値の属性でなければ空。 */
export const choicesOf = (property: string): readonly string[] =>
  (isProperty(property) && specOf(property).choices) || [];
/** 列挙値を持つ属性。 */
export const keywordProperties: readonly Property[] = (
  Object.keys(properties) as Property[]
).filter((p) => typeOf(p) === "keyword");
/** 共通の役割の末尾の名前が決める型。型の名前（Color など）と、属性と同じ名前はその型を持ち、ほかの名前（Size など）は寸法。 */
export function roleType(suffix: string): TokenType {
  const named = (Object.keys(tokenTypes) as TokenType[]).find(
      (t) => must(t[0]).toUpperCase() + t.slice(1) === suffix,
    ),
    type = named ?? (isProperty(suffix) ? typeOf(suffix) : undefined);
  return type && tokenTypes[type].shared ? type : "dimension";
}
/** 値が属性の範囲の外にある理由。範囲の中なら undefined。属性に登録のない名前（共通の役割の Size など）の寸法は 0 以上。 */
export function outside(
  property: string,
  type: string,
  value: unknown,
): string | undefined {
  const { min, max }: Partial<Spec> = isProperty(property)
      ? specOf(property)
      : type === "dimension"
        ? { min: 0 }
        : {},
    v = type === "dimension" ? (value as Size)?.value : value;
  if (typeof v !== "number") return;
  if (type === "dimension" && min === 0 && v < 0) return "負の寸法";
  if ((min !== undefined && v < min) || (max !== undefined && v > max))
    return `${property} の範囲外（${min ?? ""}〜${max ?? ""}）`;
  return;
}
/** 標準の値を持たず、ブランドかテーマが必ず決める指定。共通の役割の required と同じ意味で、足りないテーマは値の解決で止まる。 */
export const supplied = "Value.Theme";
/** 所有者が定義に書く型付きの直接値（Value.〜）。直接値でなければ undefined。実色はテーマ・ブランドのファイルだけが持つ。公開入力が受ける値は inputRule が決め、ここでは広げない。 */
export function literal(
  property: Property,
  source: string,
): { $type: TokenType; $value: Value } | undefined {
  if (!source.startsWith("Value.")) return;
  const raw = source.slice(6),
    own = specOf(property),
    { type } = own,
    kind: { none?: Value; literal?: (raw: string) => unknown } =
      tokenTypes[type],
    amount =
      own.relative &&
      RegExp(`^(-?\\d{1,3}(?:\\.\\d+)?)(${relativeUnits.join("|")})$`).exec(
        raw,
      ),
    value = own.choices
      ? own.choices.find((x) => x === raw)
      : raw === "None"
        ? (own.none ?? kind.none)
        : amount
          ? { value: Number(amount[1]), unit: must(amount[2]) as Unit }
          : (kind.literal?.(raw) as Value | undefined);
  if (value === undefined)
    throw Error(`直接値が属性の型に合わない ${property} ${source}`);
  const why = outside(property, type, value);
  if (why) throw Error(`${why} ${property} ${source}`);
  return { $type: type, $value: value };
}
/** 定義に書いた指定（Base.〜・式・Value.〜）を、解く前の値にする。どの書き方でもなければ undefined。 */
export const declared = (property: Property, source: string): unknown => {
  const direct = literal(property, source);
  return direct ? direct.$value : readSource(typeOf(property), source);
};
/** 部位の属性が受ける公開入力の規則。根の部位の固定寸法だけが px を受ける。 */
export function inputRule(
  property: Property,
  part: string,
): Rule & { name: RuleName; type: TokenType } {
  const own = specOf(property),
    name = (part === rootPart && own.rootInput) || own.input,
    rule: Rule = inputRules[name];
  return {
    ...rule,
    ...(own.choices ? { choices: own.choices } : {}),
    name,
    type: own.type,
  };
}
/** 公開入力の単色。色の Token だけを受け、直接の色・式・層の並びは受けない。 */
export const isSolid = (value: unknown): value is Solid<string> => {
  const v = value as Partial<Solid> | null;
  return (
    !!v &&
    typeof v === "object" &&
    v.kind === "solid" &&
    isToken(v.color) &&
    Object.keys(v).length === 2
  );
};
export const isToken = (value: unknown): value is string =>
  typeof value === "string" && value.startsWith("Semantic.");
/** 公開入力が受けられる値か。known は、その型・属性の Token があるか。step は、間隔の段階の名前か。 */
export function accepts(
  property: Property,
  part: string,
  value: unknown,
  known: (id: string, type: TokenType) => boolean,
  step: (name: string) => boolean,
): boolean {
  const rule = inputRule(property, part);
  if (isToken(value)) return known(value, rule.type);
  if (rule.choices) return rule.choices.includes(value as string | boolean);
  if (value === 0) return !!rule.zero;
  if (typeof value === "number")
    return (
      !!rule.number &&
      !tokenTypes[rule.type].wrong(value) &&
      !outside(property, rule.type, value)
    );
  if (value === "None") return !!rule.none;
  if (rule.list || (rule.time && typeof value === "object"))
    return !tokenTypes[rule.type].wrong(value);
  if (value === "Auto" && rule.auto) return true;
  if (typeof value === "string") return !!rule.steps && step(value);
  if (rule.solid) return isSolid(value) && known(value.color, "color");
  return (
    !!rule.units &&
    isSize(value, rule.units) &&
    !outside(property, rule.type, value)
  );
}
/** 検証済みの公開入力を、参照する Token の ID（id）か、型の値（value）にする。既定値と同じ変換で描き、同じ値として示すために使う。 */
export function given(
  property: Property,
  value: unknown,
  steps: Readonly<Record<string, string>>,
): { id: string } | { value: Open } {
  const own = specOf(property),
    kind: { none?: Value } = tokenTypes[own.type];
  if (isToken(value)) return { id: value };
  if (own.choices) return { value: value as string };
  if (isSolid(value))
    return { value: [{ kind: "solid", color: `{${value.color}}` }] };
  if (value === "Auto" && own.type === "order") return { value: "auto" };
  if (value === "None") return { value: own.none ?? kind.none ?? zero };
  if (typeof value === "string" && Object.hasOwn(steps, value))
    return { id: must(steps[value]) };
  if (value === 0 && own.type === "dimension") return { value: zero };
  if (value === 0 && own.type === "duration")
    return { value: { value: 0, unit: "ms" } };
  return { value: value as Value };
}
