/**
 * 解決した値と接続からの CSS の組立。
 *
 * @responsibility ブランド・テーマ・条件の順で変数と宣言を書く。値の解決と部品ごとの描画先は持たない。
 * @trace ARCH-000003
 */

import { materials } from "@product/materials";
import { prefix } from "@product/roles";
import { declaredAt, idOf, within } from "../../contracts/attributes.ts";
import { aliasOf, isFormula, type RGBA } from "../../contracts/color.ts";
import { roleAt } from "../../contracts/materials.ts";
import { must } from "../../contracts/must.ts";
import { phases } from "../../contracts/root.ts";
import type { Property } from "../../contracts/style-properties.ts";
import {
  convert,
  movable,
  type Size,
  type Token,
} from "../../contracts/token-types.ts";
import {
  type Open,
  type Resolved,
  settled,
  thresholds,
} from "../../resolver/resolve.ts";
import {
  blurCSS,
  contourCSS,
  cssColor,
  faceCSS,
  layerable,
  materialGround,
  materialLayer,
  materialOwn,
  materialVariable,
  phaseVariable,
  planes,
  planesCSS,
  presenceVariable,
  transforms,
  variable,
} from "./bindings.ts";
import { structureCSS } from "./built-in/structure.ts";
import type { Connected } from "./connect.ts";
import { propertyAt, tokenCSS } from "./css.ts";
import { lineRules } from "./elements.ts";
import { stateful } from "./states.ts";

const syntaxes = { px: "<length>", deg: "<angle>", "": "<number>" } as const;
/** 変形・出入りの差の変数 → 差のない値。 */
const still = movable.map((x) => {
  const [name, value] = transforms[x] ?? ["", "1"];
  return { name, value, gap: presenceVariable(x) };
});
/** 残りの分け方・変形・動きの変数の型と合成。変数は子へ受け継がせず、変形か動きのある根だけが合成を持つ。
 *  部品の CSS が根を割合で寄せるときは、--anchor-〜 に書いて translate で使う。
 *  基準点の補正（--anchor-〜）・利用者の移動・出入りの差は足し、部品の CSS の transform には触れない。拡縮、回転、親の軸の移動の順に効く。
 *  出入りは、差の変数を data-presence の姿から差なしへ戻すことで描く。途中で向きが変わっても、今の値から続く。Duration が 0 なら Delay も待たない。 */
export const shapeCSS = [
  ...[
    ["--width-weight", "<number>", "1"],
    ["--height-weight", "<number>", "1"],
    ["--anchor-x", "<percentage>", "0%"],
    ["--anchor-y", "<percentage>", "0%"],
    ["--motion-duration", "<time>", "0ms"],
    ["--motion-delay", "<time>", "0ms"],
    ...still.flatMap(({ name, value, gap }) =>
      [name, gap, ...phases.map((p) => phaseVariable(p, gap))].flatMap((x) =>
        x
          ? [
              [
                x,
                syntaxes[value.replace(/^\d+/, "") as keyof typeof syntaxes],
                value,
              ],
            ]
          : [],
      ),
    ),
  ].map(
    ([name, syntax, value]) =>
      `@property ${name}{syntax:"${syntax}";inherits:false;initial-value:${value}}`,
  ),
  // 目安の幅は、書いた領域だけに効かせる。
  '@property --width-basis{syntax:"<length-percentage>";inherits:false;initial-value:0px}',
  ".system.system.system :is([data-transform],[data-motion]){translate:calc(var(--anchor-x) + var(--translate-x) + var(--presence-translate-x)) calc(var(--anchor-y) + var(--translate-y) + var(--presence-translate-y));rotate:calc(var(--rotate) + var(--presence-rotate));scale:calc(var(--scale-x) * var(--presence-scale-x)) calc(var(--scale-y) * var(--presence-scale-y))}",
  // 自身の透明度を描かない根でも、出入りの差を描く。透明度を描く根では、そちらの規則が優先する。
  `.system :where([data-motion]){opacity:var(${presenceVariable("Opacity")})}`,
  ".system.system.system [data-motion]{transition:var(--motion-easing) var(--motion-duration);transition-property:var(--motion-target);transition-delay:min(var(--motion-delay),calc(var(--motion-duration)*1000000))}",
  ...phases.map(
    (p) =>
      `.system.system.system [data-motion][data-presence=${p}]{${still.map(({ gap }) => `${gap}:var(${phaseVariable(p, gap)})`).join(";")}}`,
  ),
  // 現れる前の姿には、すぐに置く。
  ".system.system.system [data-motion][data-presence=Enter]{transition:none}",
  "@media(prefers-reduced-motion:reduce){.system.system.system [data-motion]{transition:none}}",
].join("\n");
/** 動かす属性が使う CSS の性質の、数の最大。 */
const most = still.length * 2;
/** 質感を描く面の共通の規則。質感の値と線の色の変化は、CSS の遷移が終わった知らせで描く処理へ伝える。動きを止める設定と、現れる前の姿でも、この知らせだけは残す。
 *  動きのある面では、質感を先頭に置き、動きの時間が質感の知らせへずれないようにする。 */
const notified = `transition:${materialVariable} 1ms allow-discrete,border-color 1ms`,
  after = (first: string, each: string) =>
    [first, ...Array.from({ length: most }, () => each)].join(",");
const materialCSS = (): string =>
  [
    ...[
      materialVariable,
      materialLayer,
      materialGround,
      materialOwn.fill,
      materialOwn.line,
    ].map((x) => `@property ${x}{syntax:"*";inherits:false}`),
    // 塗りの属性を持たない面にも、反射層を敷く。塗りを持つ面は、そちらの規則が層ごと書く。
    `.system [data-material]{background:var(${materialLayer},none) 0% 0%/100% 100% no-repeat border-box}`,
    `.system.system.system [data-material]{${notified}}`,
    `.system.system.system [data-material][data-motion]{transition-property:${materialVariable},border-color,var(--motion-target);transition-duration:${after("1ms,1ms", "var(--motion-duration)")};transition-timing-function:${after("linear,linear", "var(--motion-easing)")};transition-delay:${after("0ms,0ms", "min(var(--motion-delay),calc(var(--motion-duration)*1000000))")};transition-behavior:allow-discrete}`,
    `.system.system.system [data-material][data-motion][data-presence=Enter]{${notified}}`,
    `@media(prefers-reduced-motion:reduce){.system.system.system [data-material][data-motion]{${notified}}}`,
    // 描けないときの面。背後のぼかしをやめ、登録の不透明な塗りと線を下に敷く。状態と種類を見分けられるよう、部品自身の塗りと線の色は、その上に残す。
    ...Object.entries(materials).map(([kind, { fallback }]) => {
      const of = Object.fromEntries(
        fallback.tokens.map(({ part, source }) => [
          part,
          `var(${variable(prefix + must(roleAt(source)))})`,
        ]),
      );
      return `.system.system.system.system [data-material=Base][data-material-kind=${kind}]{background-color:${of.Background}!important;${materialGround}:linear-gradient(var(${materialOwn.fill},transparent) 0 0);${of.Border ? `border-color:rgb(from color-mix(in srgb,var(${materialOwn.line},transparent),${of.Border}) r g b/calc(alpha*2))!important;` : ""}backdrop-filter:none!important}`;
    }),
  ].join("\n");
/** data-lines を付けた文字の収め方。 */
const linesCSS = Object.entries(lineRules)
  .map(
    ([name, rules]) =>
      `.system.system [data-lines=${name}]{${rules.join(";")}}`,
  )
  .join("\n");
/** 値が層を持つことのある塗りか。 */
type Layered = (id: string) => boolean;
/** 標準の値が、どれかのテーマ・条件で層を持つ局所変数（状態を除く）。 */
export function layeredLocals(
  web: Connected,
  layered: Layered,
): ReadonlySet<string> {
  const s = web.structure;
  const found = new Set<string>();
  for (const node of s.nodes.values())
    for (const slot of node.slots.values()) {
      if (
        slot.type !== "fill" ||
        within(node, slot.path) ||
        !Object.keys(slot.cells).some((state) =>
          layered(idOf(node, slot.path, state)),
        )
      )
        continue;
      const { local, cssProperty } = web.at(node, slot);
      if (local && layerable(cssProperty)) found.add(local);
    }
  return found;
}
const filter = (property: string) => (property === "Blur" ? "-filter" : "");
/** 描画の規則。描画面は局所変数を読み、各 Variant の根が自身の Token を局所変数へ渡す。 */
export function bindings(
  web: Connected,
  /** 論理 ID → 同じ値を持つ、いちばん近い Token。 */
  near: Resolved["near"],
  layered: Layered = () => false,
  /** 塗りが持つ層の数の最大。0 なら、使う場所の指定も層を渡せない。 */
  depth = 0,
): string {
  const s = web.structure;
  const rules: string[] = [],
    roots = new Map<string, Map<string, string>>(),
    kept = layeredLocals(web, layered),
    nested = new Map<string, string[]>(),
    columned = new Set(
      s.definitions.flatMap((d) =>
        d.attributes.some((a) => a.property === "Columns") ? [d.owner] : [],
      ),
    );
  /** 接続先の要素の名前。 */
  const classesOf = (target: string): readonly string[] =>
      target.match(/\.[\w-]+/g) ?? [],
    clad = web.drawn.filter((x) => x.cssProperty === materialVariable),
    /** 質感を描く要素の塗りか。 */
    faces = (owner: string, target: string) =>
      clad.some(
        (x) =>
          x.owner === owner &&
          classesOf(x.target).some((c) => classesOf(target).includes(c)),
      );
  /** 使う場所が層を決めた根の条件。送りの棒の指定は、棒を持つ領域が受け取る。 */
  const barOwners = new Set(web.bars.map((x) => x.owner)),
    givenIn = (owner: string, name: string) =>
      barOwners.has(owner) ? "[data-bars]" : `[data-layers~="${name}"]`;
  for (const x of clad)
    if (
      !web.drawn.some(
        (y) =>
          layerable(y.cssProperty) &&
          y.owner === x.owner &&
          faces(x.owner, y.target),
      )
    )
      rules.push(`.system.system ${x.target}{${faceCSS()}}`);
  /** 局所変数へ渡す値。層を持つことのある場所では、層の変数も一緒に渡す。 */
  const pass = (
    name: string,
    base: string,
    id: string,
    property: Property,
  ): [string, string][] => [
    [name, `var(${variable(near(id))}${filter(property)})`],
    ...(kept.has(base)
      ? Object.entries(planesCSS(`{${near(id)}}`, layered)).map(
          ([p, v]): [string, string] => [`${name}-${p}`, v],
        )
      : []),
  ];
  // 根ごとの局所変数。属性を持たない Variant は局所変数を無効にし、外側の部品の値を受け継がない。
  for (const x of web.drawn) {
    const own = must(web.roots.get(x.owner)),
      shared = web.local(x.owner, "?", "P.P", "").includes("?");
    for (const state of x.states) {
      const target = x.on?.[state] ?? stateful(x.target, state),
        from = web.local(x.owner, must(x.list[0]), x.path, state),
        stack = layerable(x.cssProperty),
        held = kept.has(web.local(x.owner, must(x.list[0]), x.path, "")),
        clothed = clad.length > 0 && faces(x.owner, x.target),
        face = stack && clothed,
        color = stack
          ? materialOwn.fill
          : x.cssProperty === "borderColor"
            ? materialOwn.line
            : undefined,
        images = face
          ? faceCSS(from, depth)
          : planes.map((p) => `background-${p}:var(${from}-${p})`).join(";");
      rules.push(
        `.system.system ${target}{` +
          (stack
            ? "background-color"
            : x.cssProperty.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)) +
          // 出入りの差は、状態の透明度に掛ける。
          (x.cssProperty === "opacity"
            ? `:calc(var(${from}) * var(${presenceVariable("Opacity")}))`
            : `:${contourCSS(x.cssProperty, `var(${from})`)}`) +
          `${stack && held ? `;${images}` : face ? `;${faceCSS()}` : ""}` +
          (clothed && color ? `;${color}:var(${from})` : "") +
          // 同じ幅でそろえる並びは、項目の幅を間隔から求める。
          (/^(gap|columnGap)$/.test(x.cssProperty) && columned.has(x.owner)
            ? `;--column-gap:var(${from})`
            : "") +
          "}",
      );
      // 標準が一色だけの場所は、使う場所の指定が層を渡したときだけ層を描く。入れ子の同じ部品は、外側の層を受け継がない。
      if (depth && stack && !held) {
        const given = givenIn(x.owner, from),
          at = target.lastIndexOf("::"),
          cut = at < 0 ? target.length : at;
        rules.push(
          `.system.system ${target.slice(0, cut)}:is(${given},${given} *)${target.slice(cut)}{${images}}`,
        );
        const list = nested.get(x.owner) ?? [];
        nested.set(x.owner, [...list, from]);
      }
      for (const [v, root] of Object.entries(own)) {
        if (shared && !x.list.includes(v)) continue;
        const map = roots.get(root) ?? new Map<string, string>(),
          name = web.local(x.owner, v, x.path, state),
          node = must(s.nodes.get(`${x.owner}.${v}`)),
          slot = node.slots.get(x.path);
        if (slot?.cells[state] && web.by(slot).owner === x.owner)
          for (const [k, value] of pass(
            name,
            web.local(x.owner, v, x.path, ""),
            idOf(node, x.path, state),
            x.property,
          ))
            map.set(k, value);
        // 持たない Variant の根では、外側の同じ部品の指定が入れ子へ漏れないよう値を消す。描く先が持ち主の Variant の根に限られるときは漏れず、
        // 持ち主の部位が入れ子の中まで届くことを妨げないよう消さない。
        else if (
          !map.has(name) &&
          !x.list.some((l) => own[l] && x.target.startsWith(own[l]))
        ) {
          map.set(name, "initial");
          if (kept.has(web.local(x.owner, v, x.path, "")))
            map.set(`${name}-image`, "none");
        }
        roots.set(root, map);
      }
    }
  }
  // 擬似要素で描けないブラウザーは、標準の指定で色だけを合わせる。描けるブラウザーには指定しない（指定すると擬似要素が無視される）。
  for (const { owner, variant } of web.bars)
    rules.push(
      `@supports not selector(::-webkit-scrollbar){.system *{scrollbar-width:thin;scrollbar-color:var(${web.local(owner, variant, "Thumb.Fill", "Default")}) var(${web.local(owner, variant, "Track.Fill", "")})}}`,
    );
  for (const [owner, names] of nested) {
    const list = Object.values(must(web.roots.get(owner)));
    for (const name of new Set(names))
      rules.push(
        `.system.system ${givenIn(owner, name)} :is(${[...new Set(list)].join(",")}){${name}-image:none}`,
      );
  }
  for (const [root, list] of roots)
    rules.push(
      ".system.system :is(" +
        root +
        "){" +
        [...list].map(([k, v]) => `${k}:${v}`).join(";") +
        "}",
    );
  // 別の部品を土台にする派生先の根は継承元の根と重なる要素で、継承元の値より後に、詳細度を上げて自身の Token を渡す。
  for (const d of s.definitions)
    for (const v of d.variants ?? []) {
      const root = must(web.roots.get(d.owner))[v];
      if (!root) continue;
      const node = must(s.nodes.get(`${d.owner}.${v}`)),
        groups = new Map<string, string[]>();
      for (const slot of node.slots.values()) {
        if (
          slot.origin === "use" ||
          within(node, slot.path) ||
          web.by(slot).owner === d.owner
        )
          continue;
        const draw = web.at(node, slot);
        if (!draw.local) continue;
        const list = groups.get(must(draw.root)) ?? [];
        for (const state of Object.keys(slot.cells)) {
          // 継承元の根の規則が、同じ要素へ同じ Token をすでに渡している。
          if (
            near(idOf(node, slot.path, state)) ===
            near(declaredAt(s, web.by(slot), draw.path, state))
          )
            continue;
          list.push(
            ...pass(
              draw.local + (state ? `-${state}` : ""),
              draw.local,
              idOf(node, slot.path, state),
              slot.property,
            ).map(([k, value]) => `${k}:${value}`),
          );
        }
        if (list.length) groups.set(must(draw.root), list);
      }
      for (const [parentRoot, list] of groups)
        rules.push(
          ".system.system :is(" +
            parentRoot +
            "):is(" +
            root +
            "){" +
            list.join(";") +
            "}",
        );
    }
  return rules.join("\n");
}
type Base = Resolved["semantic"][string][string];
/** 塗りの層の変数。層を持つことのある塗りだけに添える。 */
const layers = (key: string, value: unknown, layered: Layered): string =>
  layered(key)
    ? Object.entries(planesCSS(value, layered))
        .map(([p, v]) => `;${variable(key)}-${p}:${v}`)
        .join("")
    : "";
/** 共通の役割か部品の一つの値。参照と式は変数のまま書き、元の値の変更へ追従させる。不透明に固定した混色と、面との対比で割合を決める混色だけは、CSS の式で表せないため解決した成分で書く。 */
function declaration(base: Base, mark: Token, key: string, layered: Layered) {
  const t = must(base.open[key]),
    $value = settled(
      t,
      (id) =>
        must(id === "brand.mark" ? mark : (base.tokens[id] ?? base.usage[id])),
      (f) => !!(f.opaque || f.against),
    ) as Token["$value"];
  return (
    written(key, { $type: t.$type, $value }) + layers(key, $value, layered)
  );
}
const written = (key: string, value: Token) => {
  const to = aliasOf(value.$value);
  return (
    `${variable(key)}:${to ? `var(${variable(to)})` : tokenCSS(value, key)}` +
    effect(key, to, value)
  );
};
/** ぼかしの量に添える、効果の変数の宣言。 */
const effect = (key: string, to: string | undefined, value: Token): string =>
  propertyAt(key) === "Blur"
    ? `;${variable(key)}-filter:${to ? `var(${variable(to)}-filter)` : blurCSS(value.$value as Size)}`
    : "";
/** 画面全体の属性の描き方。部品が自身の値を持たないときの標準になるため、詳細度を上げない。 */
const rootStyles: Readonly<
  Record<string, (value: string, token: string) => readonly [string, string]>
> = {
  "Background.Fill": (v, token) => [
    ".system",
    `background:${v}${["image", "size", "position", "repeat"].map((x) => `;background-${x}:var(${token}-${x})`).join("")}`,
  ],
  "Text.Fill": (v) => [".system", `color:${v}`],
  "Text.FontFamily": (v) => [".system", `font-family:${v}`],
  "Text.FontSize": (v) => [".system", `font-size:${v}`],
  "Text.FontWeight": (v) => [".system", `font-weight:${v}`],
  "Text.LineHeight": (v) => [".system", `line-height:${v}`],
  "FocusRing.Fill": (v) => [focused, `outline-color:${v}`],
  "FocusRing.Width": (v) => [
    focused,
    `outline-width:${v};outline-style:solid;outline-offset:-3px`,
  ],
};
const focused =
  ":where(.system) :where(:focus-visible,[data-state=focus],[data-focus=true])";
function rootCSS(styles: Readonly<Record<string, string>>): string {
  const rules = new Map<string, string[]>([
    [
      ".system",
      [
        "box-sizing:border-box",
        "overflow-wrap:anywhere",
        "font-synthesis:none",
        "font-variant-numeric:tabular-nums",
      ],
    ],
    [":where(.system) :where(*)", ["box-sizing:border-box"]],
    [".system [hidden]", ["display:none!important"]],
    [".system[data-root=Viewport]", ["height:100dvh", "overflow:hidden"]],
  ]);
  for (const [path, source] of Object.entries(styles)) {
    const token = variable(`Semantic.${source.replace(/^Solid\(|\)$/g, "")}`),
      [selector, body] = must(rootStyles[path])(`var(${token})`, token);
    rules.set(selector, [...(rules.get(selector) ?? []), body]);
  }
  return [...rules].map(([s, b]) => `${s}{${b.join(";")}}`).join("\n");
}
/** 画面の下地の明るさに合わせて、環境が描く部分（送りの棒・日付の選択など）の明暗を選ぶ。 */
const scheme = (canvas: Token | undefined): string => {
  const { components } = must(canvas).$value as RGBA,
    [r = 0, g = 0, b = 0] = components;
  return `color-scheme:${0.2126 * r + 0.7152 * g + 0.0722 * b > 0.5 ? "light" : "dark"}`;
};
export function stylesheet(
  r: Resolved,
  drawing: string,
  layered: Layered,
  root: { canvas: string; styles: Readonly<Record<string, string>> },
  /** 質感を描く部品があるか。 */
  clad = false,
): string {
  const sheets: string[] = [],
    after: string[] = [];
  for (const [brand, themes] of Object.entries(r.semantic)) {
    const own = `.system[data-brand="${brand}"]`;
    sheets.push(
      (brand === r.defaultBrand ? ".system," : "") +
        own +
        "{--brand-mark:" +
        cssColor(must(r.marks[brand]).$value as RGBA) +
        ";}",
    );
    for (const [theme, base] of Object.entries(themes)) {
      const used = new Set<string>();
      const tokens = Object.keys(base.open).map((key) => {
        const name = variable(key);
        if (used.has(name.toLowerCase())) throw Error(`CSS名衝突 ${key}`);
        used.add(name.toLowerCase());
        return declaration(base, must(r.marks[brand]), key, layered);
      });
      const selector =
        (brand === r.defaultBrand
          ? `.system:not([data-brand])[data-mode="${theme}"],`
          : "") +
        own +
        '[data-mode="' +
        theme +
        '"]';
      sheets.push(
        `${selector}{${[scheme(base.open[root.canvas] as Token | undefined), ...tokens].join(";")}}`,
      );
      // 同じ ID で条件の値と競合したときはテーマの差が優先する。条件の規則の後に、詳細度を上げて出し直す。
      const changed = Object.keys(
        must(must(r.differences[brand])[theme]),
      ).filter((key) => !key.startsWith(prefix));
      if (changed.length)
        after.push(
          ":is(" +
            selector.replaceAll(".system", ".system.system.system.system") +
            "){" +
            changed
              .map((key) =>
                declaration(base, must(r.marks[brand]), key, layered),
              )
              .join(";") +
            "}",
        );
    }
  }
  const narrow = `(max-width:${thresholds.narrow.maxWidth}px)`,
    coarse = `(pointer:${thresholds.coarse.pointer})`;
  /** 値の持ち主だけを条件の値へ置き換える。別名（Variant 間・状態間・継承）は、条件の後も参照のまま追従する。 */
  const conditional = (diff: Open) =>
    Object.entries(diff)
      .map(([key, t]) => {
        // 解決した成分で書く式は、条件ごとの色に追従できない。これらの式が使う色も、条件では変えない決まりとする。
        convert(
          t.$type,
          t.$value,
          (r) => `{${r.id}}`,
          (_, v) => {
            if (isFormula(v) && (v.opaque || v.against))
              throw Error(
                `幅・入力方式の条件の値には、opaque と against を書けない ${key}`,
              );
            return v;
          },
        );
        return written(key, t as Token) + layers(key, t.$value, layered);
      })
      .join(";");
  const media = (query: string, selector: string, diff: Open) =>
    `@media${query}{${selector}{${conditional(diff)}}}`;
  const preview = ".system.system.system[data-narrow=true]",
    { narrow: thin, coarse: touch } = r.conditions,
    both = { ...thin, ...touch };
  sheets.push(
    `${preview}{${conditional(thin)}}`,
    media(narrow, ".system.system.system", thin),
    media(coarse, ".system.system.system", touch),
    media(`${narrow} and ${coarse}`, ".system.system.system", both),
    media(coarse, preview, both),
  );
  sheets.push(
    ...after,
    rootCSS(root.styles),
    structureCSS,
    drawing,
    shapeCSS,
    ...(clad ? [materialCSS()] : []),
    linesCSS,
  );
  return sheets.join("\n");
}
