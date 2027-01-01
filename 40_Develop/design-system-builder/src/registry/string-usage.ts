/**
 * 文言の利用箇所の収集と検査。
 *
 * @responsibility 定義に書いた意味 ID の参照を、配置・条件・既定値・算出値・処理から集め、辞書と照らす。関数は実行せず、本文に直に書いた参照だけを読む。読み取れない書き方は、場所と理由を知らせる。描画は読まない。
 * @trace ARCH-000003
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Definition } from "../contracts/attributes.ts";
import {
  conditionText,
  isMarker,
  isStr,
  type Test,
  type Value,
} from "../contracts/composition.ts";
import { warn } from "../contracts/notice.ts";
import type { Plan, Subject } from "../contracts/placement.ts";
import { type InputSpec, type Shape, specOf } from "../contracts/shape.ts";
import type { ParameterType, Strings } from "../contracts/strings.ts";
import type { Product } from "./collect.ts";
import { placeable, viewsOf } from "./compositions.ts";
export type StringUse = {
  id: string;
  /** 参照を書いた CMP・UDC・UI・SCR の ID。 */
  owner: string;
  /** 配置と項目、または算出値・処理の名前。 */
  at: string;
  /** 書いた場所の区分。 */
  kind: "composition" | "initial" | "property" | "method";
  /** 表示する条件。 */
  when?: string;
};
export type StringReport = {
  uses: readonly StringUse[];
  /** 定義に直に書いた文字のうち、文言かもしれないもの。 */
  literals: readonly { owner: string; at: string; text: string }[];
};
type Found = {
  id: string;
  params: readonly string[] | undefined;
  /** 引数に書いた、構成だけが解く接続。関数の中では解かれない。 */
  connected?: string;
};
type Token = { kind: "name" | "text" | "sign"; text: string };
/** 本文を、名前・文字・記号に分ける。注釈を除き、テンプレート文字列の中の式も読む。 */
function tokensOf(text: string): readonly Token[] {
  const out: Token[] = [],
    /** テンプレート文字列の式を抜けた後に戻る、波括弧の深さ。 */
    back: number[] = [];
  let i = 0,
    depth = 0;
  const template = (): void => {
    while (i < text.length) {
      if (text[i] === "\\") i += 2;
      else if (text[i] === "`") {
        i++;
        return;
      } else if (text.startsWith("${", i)) {
        i += 2;
        out.push({ kind: "sign", text: "{" });
        back.push(depth++);
        return;
      } else i++;
    }
  };
  while (i < text.length) {
    const rest = text.slice(i, i + 2),
      c = text[i] ?? "";
    if (rest === "//") i = (text.indexOf("\n", i) + 1 || text.length + 1) - 1;
    else if (rest === "/*") i = text.indexOf("*/", i) + 2 || text.length + 2;
    else if (c === '"' || c === "'") {
      const from = i++;
      while (i < text.length && text[i] !== c) i += text[i] === "\\" ? 2 : 1;
      out.push({ kind: "text", text: text.slice(from, ++i) });
    } else if (c === "`") {
      i++;
      out.push({ kind: "sign", text: "`" });
      template();
    } else if (/[A-Za-z_$]/.test(c)) {
      const from = i;
      while (/[\w$]/.test(text[i] ?? "")) i++;
      out.push({ kind: "name", text: text.slice(from, i) });
    } else if (/\s/.test(c)) i++;
    else if (
      c === "/" &&
      /^(?:[=(,:?[!&|{};]|=>|return|)$/.test(out.at(-1)?.text ?? "")
    ) {
      // 値を置ける位置の / は、正規表現の始まり。
      let set = false;
      i++;
      while (i < text.length && (set || text[i] !== "/")) {
        if (text[i] === "\\") i++;
        else if (text[i] === "[") set = true;
        else if (text[i] === "]") set = false;
        i++;
      }
      i++;
      out.push({ kind: "sign", text: "/" });
    } else {
      i++;
      if (c === "{") depth++;
      if (c === "}") depth--;
      out.push({ kind: "sign", text: c });
      if (c === "}" && back.at(-1) === depth) {
        back.pop();
        template();
      }
    }
  }
  return out;
}
const literal = (t: Token | undefined): string | undefined => {
  if (t?.kind !== "text") return;
  const body = t.text.slice(1, -1);
  return body.includes("\\") ? undefined : body;
};
/** 構成が解く接続を作る関数。 */
const connecting = /^(?:bind|choose|concat|repeat|raised|nodes)$/;
/** 接続を作る関数の、このファイルでの名前。同じ名前の別の関数は含めない。 */
function connectorsIn(tokens: readonly Token[]): readonly string[] {
  return tokens.flatMap((t, i) => {
    if (t.text !== "import" || tokens[i + 1]?.text !== "{") return [];
    const end = closes(tokens, i + 1);
    if (literal(tokens[end + 2]) !== "@crdd/design") return [];
    return tokens.slice(i + 2, end).flatMap((x, k, all) => {
      if (!connecting.test(x.text) || all[k - 1]?.text === "as") return [];
      return [all[k + 1]?.text === "as" ? (all[k + 2]?.text ?? "") : x.text];
    });
  });
}
/** 本文に書いた文言の参照。読み取れないものは undefined の ID で返す。 */
function referencesIn(
  tokens: readonly Token[],
  connectors: ReadonlySet<string> = new Set(),
): readonly (Found | undefined)[] {
  return tokens.flatMap((t, i): (Found | undefined)[] => {
    if (
      t.kind !== "name" ||
      t.text !== "str" ||
      tokens[i - 1]?.text === "." ||
      tokens[i + 1]?.text !== "("
    )
      return [];
    const id = literal(tokens[i + 2]),
      next = tokens[i + 3]?.text;
    if (id === undefined || (next !== ")" && next !== ",")) return [undefined];
    if (next === ")") return [{ id, params: [] }];
    let at = i + 4;
    if (tokens[at]?.text === ")") return [{ id, params: [] }];
    if (tokens[at]?.text !== "{") return [{ id, params: undefined }];
    const params: string[] = [],
      connected = tokens
        .slice(at, closes(tokens, at))
        .find(
          (x, k, all) =>
            x.kind === "name" &&
            connectors.has(x.text) &&
            all[k + 1]?.text === "(" &&
            all[k - 1]?.text !== ".",
        )?.text,
      more = connected ? { connected } : {};
    // as の後の <…> は、型の引数。
    for (
      let depth = 1, key = true, typed = false, angle = 0;
      depth > 0 && ++at < tokens.length;
    ) {
      const now = tokens[at] as Token;
      if (now.kind === "sign") {
        // 展開した引数と、計算した名前は読めない。
        if (depth === 1 && key && (now.text === "." || now.text === "["))
          return [{ id, params: undefined, ...more }];
        if ("{[(".includes(now.text)) depth++;
        else if ("}])".includes(now.text)) depth--;
        else if (typed && now.text === "<") angle++;
        else if (typed && now.text === ">" && tokens[at - 1]?.text !== "=")
          angle--;
        else if (now.text === "," && depth === 1 && !angle) {
          key = true;
          typed = false;
        }
      } else if (depth === 1 && key) {
        params.push(literal(now) ?? now.text);
        key = false;
      } else if (now.text === "as") typed = true;
    }
    return [{ id, params, ...more }];
  });
}
/** 波括弧などの対になる終わり。 */
const closes = (tokens: readonly Token[], from: number): number => {
  let depth = 0;
  for (let i = from; i < tokens.length; i++) {
    const t = tokens[i] as Token;
    if (t.kind !== "sign") continue;
    if ("([{".includes(t.text)) depth++;
    else if (")]}".includes(t.text) && --depth <= 0) return i;
  }
  return tokens.length;
};
/** 式一つの終わり。 */
const expressionEnd = (tokens: readonly Token[], from: number): number => {
  for (let i = from; i < tokens.length; i++) {
    const t = tokens[i] as Token;
    if (t.kind !== "sign") continue;
    if ("([{".includes(t.text)) i = closes(tokens, i);
    else if (")]},;".includes(t.text)) return i;
  }
  return tokens.length;
};
/** 引数の並びの後の、本文の始まり。戻り値の型を読み飛ばす。関数でなければ undefined。 */
function bodyAt(tokens: readonly Token[], open: number): number | undefined {
  const close = closes(tokens, open),
    word =
      open <= 2 ||
      tokens[open - 1]?.text === "function" ||
      tokens[open - 2]?.text === "function",
    arrow = (i: number): boolean =>
      tokens[i]?.text === "=" && tokens[i + 1]?.text === ">";
  let i = close + 1;
  if (arrow(i)) return i + 2;
  if (word && tokens[i]?.text === "{") return i;
  // 条件式の ( … ) : は、戻り値の型ではない。
  if (tokens[i]?.text !== ":" || tokens[open - 1]?.text === "?") return;
  for (i++; i < tokens.length; i++) {
    const t = tokens[i] as Token;
    if (arrow(i)) return i + 2;
    if (word && t.text === "{" && /[\w$\]>]$/.test(tokens[i - 1]?.text ?? ""))
      return i;
    if (t.kind === "sign" && "([{".includes(t.text)) i = closes(tokens, i);
    else if (t.kind === "sign" && !/[<>|&.,]/.test(t.text)) return;
  }
  return;
}
/** 引数の並びで、受け取る名前の位置。既定値と型の中の名前は、外の名前を指す。 */
function parametersAt(
  tokens: readonly Token[],
  open: number,
): readonly number[] {
  const out: number[] = [],
    end = closes(tokens, open);
  for (let k = open + 1, depth = 0; k < end; k++) {
    const t = tokens[k] as Token;
    if (t.kind === "name") out.push(k);
    else if (t.kind !== "sign") continue;
    else if ("([{".includes(t.text)) depth++;
    else if (")]}".includes(t.text)) depth--;
    else if (t.text === "=") k = expressionEnd(tokens, k + 1) - 1;
    else if (t.text === ":" && !depth)
      for (let angle = 0; k + 1 < end; k++) {
        const x = tokens[k + 1] as Token,
          arrow = x.text === "=" && tokens[k + 2]?.text === ">";
        if (x.kind !== "sign") continue;
        if ("([{".includes(x.text)) k = closes(tokens, k + 1) - 1;
        else if (x.text === "<") angle++;
        else if (x.text === ">" && tokens[k]?.text !== "=") angle--;
        else if (!angle && (x.text === "," || (x.text === "=" && !arrow)))
          break;
      }
  }
  return out;
}
/** 最上位の宣言を指し得る名前。引数として受けた名前は、その関数の中では別のもの。 */
function namesIn(tokens: readonly Token[]): ReadonlySet<string> {
  const given: { name: string; from: number; to: number }[] = [];
  for (const [i, t] of tokens.entries()) {
    if (
      t.kind === "name" &&
      tokens[i + 1]?.text === "=" &&
      tokens[i + 2]?.text === ">"
    )
      given.push({ name: t.text, from: i, to: expressionEnd(tokens, i + 3) });
    if (t.kind !== "sign" || t.text !== "(") continue;
    const body = bodyAt(tokens, i);
    if (body === undefined) continue;
    const to =
      tokens[body]?.text === "{"
        ? closes(tokens, body)
        : expressionEnd(tokens, body);
    for (const k of parametersAt(tokens, i)) {
      given.push({ name: tokens[k]?.text ?? "", from: i, to });
    }
  }
  return new Set(
    tokens.flatMap((t, i) => {
      const before = tokens[i - 1]?.text ?? "",
        spread = before === "." && tokens[i - 2]?.text === ".",
        next = tokens[i + 1]?.text;
      return t.kind === "name" &&
        (before !== "." || spread) &&
        // { 名前: 値 } と { 名前() {…} } の名前は、値ではない。
        !(
          /^[{,;]$/.test(before) &&
          (next === ":" ||
            (next === "(" && tokens[closes(tokens, i + 1) + 1]?.text === "{"))
        ) &&
        !given.some((g) => g.name === t.text && g.from <= i && i <= g.to)
        ? [t.text]
        : [];
    }),
  );
}
/** 参照を str('…') の形で書いていない所があるか。 */
function indirect(tokens: readonly Token[]): boolean {
  let until = -1;
  return tokens.some((t, i) => {
    if (t.text === "import" && tokens[i + 1]?.text !== "(")
      until = tokens.findIndex((x, k) => k > i && x.text === "from");
    if (t.kind !== "name") return false;
    const next = tokens[i + 1]?.text;
    // 手で書いた { $: 'str' } も、辞書と照らせない。
    if (t.text === "$" && next === ":" && literal(tokens[i + 2]) === "str")
      return true;
    if (t.text !== "str") return false;
    if (i < until) return next === "as";
    return next !== ":" && (next !== "(" || tokens[i - 1]?.text === ".");
  });
}
type Declared = {
  names: readonly string[];
  tokens: readonly Token[];
};
/** 定義の最上位の宣言。 */
function declarationsOf(tokens: readonly Token[]): readonly Declared[] {
  const out: Declared[] = [];
  let depth = 0,
    from = 0;
  const cut = (to: number): void => {
    const list = tokens.slice(from, to);
    from = to;
    if (!list.length || list[0]?.text === "import") return;
    let inner = 0,
      start = 0,
      names: string[] = [],
      head = false;
    const push = (end: number): void => {
      out.push({ names, tokens: list.slice(start, end) });
    };
    for (const [i, t] of list.entries()) {
      if ("([{".includes(t.text) && t.kind === "sign") inner++;
      else if (")]}".includes(t.text) && t.kind === "sign") inner--;
      else if (inner) continue;
      else if (/^(?:const|let|var|function|class)$/.test(t.text)) {
        if (/^[[{]$/.test(list[i + 1]?.text ?? ""))
          // 分けて受ける宣言は、中の名前をすべて持つ。
          names.push(
            ...list
              .slice(i + 2, closes(list, i + 1))
              .flatMap((x) => (x.kind === "name" ? [x.text] : [])),
          );
        else names.push(list[i + 1]?.text ?? "");
        head = t.text !== "function" && t.text !== "class";
      } else if (
        t.text === "," &&
        head &&
        list[i + 1]?.kind === "name" &&
        // 型の引数の , とは、後に続く記号で分かれる。
        /^[:=]$/.test(list[i + 2]?.text ?? "")
      ) {
        // const a = …, b = … は、別々の宣言。
        push(i);
        start = i + 1;
        names = [list[i + 1]?.text ?? ""];
      }
    }
    push(list.length);
  };
  for (const [i, t] of tokens.entries()) {
    if (
      depth === 0 &&
      i > from &&
      t.kind === "name" &&
      (/^(?:export|import|function|class|type|interface)$/.test(t.text) ||
        /^(?:const|let|var)$/.test(t.text)) &&
      !/^(?:export|default|async|=|\||&|<|,|:|\?)$/.test(
        tokens[i - 1]?.text ?? "",
      )
    )
      cut(i);
    if (t.kind === "sign") {
      if ("([{".includes(t.text)) depth++;
      else if (")]}".includes(t.text)) depth--;
    }
  }
  cut(tokens.length);
  return out;
}
/** 調べる一件。 */
type StringSubject = Partial<
  Pick<
    Subject,
    | "composition"
    | "inputs"
    | "states"
    | "values"
    | "computed"
    | "typed"
    | "methods"
    | "asking"
    | "also"
  >
> & {
  id: string;
  dir: string;
};
const definitionFile = "definition.ts";
/** 値として使うとは限らない、配置の項目。 */
const technical =
  /^(?:part|slot|id|of|variant|identity|note|appearance|supports|each|when|initialFocus|type)$/;
/** 名前から、表示か読み上げに使うと分かる入力。 */
const spokenInput =
  /^(?:label|title|name|text|message|description|placeholder|alt|note|caption)$|Label$/;
export function stringUses(
  strings: Strings,
  subjects: readonly StringSubject[],
  /** その部品の入力が、選択肢のない文字を受けるか。 */
  accepts: (of: string, input: string) => boolean,
): StringReport {
  const wrong: string[] = [],
    uses: StringUse[] = [],
    literals: { owner: string; at: string; text: string }[] = [];
  const check = (
    { id, params, connected }: Found,
    where: string,
    add: Omit<StringUse, "id">,
  ): void => {
    const entry = Object.hasOwn(strings.entries, id)
      ? strings.entries[id]
      : undefined;
    if (!entry) {
      wrong.push(`${where}：意味 ID の定義がない ${id}`);
      return;
    }
    if (connected && add.kind !== "composition")
      wrong.push(
        `${where}：${id} の引数の ${connected} は、構成の中だけで使える`,
      );
    const wanted = Object.keys(entry.parameters);
    if (params === undefined)
      warn(
        "unsettled",
        add.owner,
        add.at,
        id,
        "文言の引数を名前で書いていないため、過不足を確かめられない",
      );
    else {
      const extra = params.filter((k) => !wanted.includes(k)),
        missing = wanted.filter((k) => !params.includes(k));
      if (extra.length)
        wrong.push(`${where}：${id} にない引数 ${extra.join("・")}`);
      if (missing.length)
        wrong.push(`${where}：${id} の引数がない ${missing.join("・")}`);
    }
    if (
      !uses.some(
        (u) =>
          u.id === id &&
          u.owner === add.owner &&
          u.at === add.at &&
          u.when === add.when,
      )
    )
      uses.push({ id, ...add });
  };
  for (const s of subjects) {
    const said = (
      v: unknown,
      at: string,
      kind: StringUse["kind"],
      when: readonly string[] = [],
      of?: string,
      path = "",
    ): void => {
      if (!v || typeof v !== "object") {
        const input = path.split(".")[0] ?? "";
        if (
          typeof v === "string" &&
          kind === "composition" &&
          /\p{L}{2}/u.test(v) &&
          (path === "value" ||
            (of !== undefined &&
              input === "props" &&
              spokenInput.test(path.slice(6)) &&
              accepts(of, path.slice(6))))
        )
          literals.push({ owner: s.id, at, text: v });
        return;
      }
      if (isStr(v)) {
        check(
          { id: v.id, params: Object.keys(v.params ?? {}) },
          `${s.id} ${at}`,
          {
            owner: s.id,
            at,
            kind,
            ...(when.length ? { when: when.join("、かつ ") } : {}),
          },
        );
        for (const [k, x] of Object.entries(v.params ?? {}))
          said(x, `${at} の引数 ${k}`, kind, when);
        return;
      }
      if (isMarker(v) && v.$ === "choose") {
        said(v.to, at, kind, [...when, conditionText(v.when)], of, path);
        said(
          v.other,
          at,
          kind,
          [...when, conditionText({ $: "not", of: v.when } as Test)],
          of,
          path,
        );
        return;
      }
      // 接続の名前は、表示する文字ではない。渡す値だけを見る。
      if (isMarker(v) && /^(?:bind|event|call)$/.test(v.$)) {
        said((v as { args?: unknown }).args, `${at} の引数`, kind, when);
        return;
      }
      if (Array.isArray(v)) {
        for (const x of v) said(x, at, kind, when, of, path);
        return;
      }
      const n = v as Record<string, unknown>,
        placed = ["part", "slot"].find((k) => typeof n[k] === "string"),
        name = placed ? String(n.id ?? n[placed]) : undefined,
        inside = isMarker(n.when as Value)
          ? [...when, conditionText(n.when as Test)]
          : when,
        base = name ?? (path ? at.slice(0, -path.length - 1) : at),
        to = typeof n.of === "string" ? n.of : placed ? undefined : of;
      for (const [k, x] of Object.entries(n)) {
        if (k === "$") continue;
        const below =
          k === "children" || k === "group" || k === "slots" || k === "nodes";
        if (below && k === "slots" && x && typeof x === "object")
          for (const [slot, list] of Object.entries(x))
            said(list, `${base} ${slot}`, kind, inside);
        else if (below) said(x, base, kind, inside);
        else if (typeof x !== "string" || !technical.test(k)) {
          const step = isMarker(v) ? path : path ? `${path}.${k}` : k;
          said(x, step ? `${base} ${step}` : base, kind, inside, to, step);
        }
      }
    };
    said(s.composition, "", "composition");
    for (const [k, x] of Object.entries(s.inputs ?? {}))
      said((x as InputSpec).default, `${k} の既定値`, "initial");
    for (const [k, x] of Object.entries(s.states ?? {}))
      said(x.default, `${k} の初期値`, "initial");
    for (const [k, x] of Object.entries(s.values ?? {})) said(x, k, "property");
    for (const [k, x] of Object.entries(s.also ?? {})) said(x, k, "property");
    // 関数の本文と、そこから名前でたどれる最上位の宣言を読む。
    const functions = [
      ...Object.entries(s.computed ?? {}).map(
        ([k, f]) => [k, "property", f] as const,
      ),
      ...Object.entries(s.states ?? {}).flatMap(([k, x]) =>
        x.initial ? [[`${k} の初期値`, "initial", x.initial] as const] : [],
      ),
      ...Object.entries(s.methods ?? {}).flatMap(([k, m]) =>
        m.run ? [[k, "method", m.run] as const] : [],
      ),
      ...(s.asking?.rules ?? []).map(([k, f]) => [k, "method", f] as const),
    ];
    const source = tokensOf(readFileSync(join(s.dir, definitionFile), "utf8")),
      declared = declarationsOf(source),
      connectors = new Set(connectorsIn(source)),
      reached = new Set<Declared>();
    for (const [name, kind, f] of functions) {
      const seen = new Set<Declared>(),
        look = (tokens: readonly Token[], from: string): void => {
          for (const r of referencesIn(tokens, connectors))
            if (r) check(r, `${s.id} ${from}`, { owner: s.id, at: name, kind });
            else
              warn(
                "unsettled",
                s.id,
                from,
                "str",
                "意味 ID を文字で直に書いていないため、利用箇所を特定できない",
              );
          if (
            kind === "property" &&
            s.typed?.[name] === undefined &&
            referencesIn(tokens).length
          )
            wrong.push(
              `${s.id} ${name}：文言を返す算出値には、型（type）を書く`,
            );
          const names = namesIn(tokens);
          for (const d of declared)
            if (!seen.has(d) && d.names.some((n) => names.has(n))) {
              seen.add(d);
              reached.add(d);
              look(
                d.tokens,
                `${name}（${definitionFile} ${d.names[0] ?? ""}）`,
              );
            }
        };
      look(tokensOf(String(f)), name);
    }
    // 構成の値を短く書く関数は、評価した構成から集めてある。関数だけが使う宣言で、どこからも届かないものを知らせる。
    const found = new Set(
      uses.filter((u) => u.owner === s.id).map((u) => u.id),
    );
    if (indirect(source))
      warn(
        "unsettled",
        s.id,
        definitionFile,
        "str",
        "str('…') の形で書いていない参照があり、確かめられない",
      );
    for (const d of declared)
      if (!reached.has(d))
        for (const r of referencesIn(d.tokens))
          if (r ? !found.has(r.id) : !d.names.includes("default"))
            if (r || d.names.length)
              warn(
                "unsettled",
                s.id,
                definitionFile,
                r?.id ?? "str",
                "どの配置・算出値・処理が使うかを特定できない",
              );
  }
  if (wrong.length)
    throw Error(`文言の参照が不正\n${[...new Set(wrong)].join("\n")}`);
  return { uses, literals };
}
/** 構成が文言へ渡す引数の型を、辞書の宣言と照らす。 */
export function checkParameters(
  strings: Strings,
  given: Plan["strings"],
): readonly string[] {
  const fits = (s: Shape, type: ParameterType): boolean =>
    !s.any.length ||
    (!s.optional &&
      s.any.every(
        (x) =>
          !!x.list === (type === "list") &&
          (type === "number"
            ? x.name === "number"
            : x.name === "text" || x.name === "str"),
      ));
  return given.flatMap(({ at, id, given: list }) =>
    Object.entries(list).flatMap(([k, s]) => {
      const p = strings.entries[id]?.parameters[k];
      if (p && !s.any.length)
        warn(
          "unsettled",
          at.split(" ")[0] ?? at,
          at,
          `${id}.${k}`,
          "渡す値の型を定義から決められない",
        );
      return !p || fits(s, p.type)
        ? []
        : [
            `${at}：${id} の引数 ${k} は ${p.type}${s.optional ? "（省略できる値を渡している）" : ""}`,
          ];
    }),
  );
}
/** 同じ文や、書き方だけが違う文の組。統合するかは人が決める。 */
export function similarStrings(strings: Strings): {
  same: readonly (readonly string[])[];
  near: readonly (readonly string[])[];
} {
  const by = (key: (text: string) => string) => {
      const groups = new Map<string, string[]>();
      for (const [id, e] of Object.entries(strings.entries)) {
        const k = key(e.draft);
        groups.set(k, [...(groups.get(k) ?? []), id]);
      }
      return [...groups.values()].filter((g) => g.length > 1);
    },
    same = by((t) => t);
  return {
    same,
    near: by((t) =>
      t
        .normalize("NFKC")
        .toLowerCase()
        .replace(/[\s\p{P}]/gu, ""),
    ).filter(
      (g) => new Set(g.map((id) => strings.entries[id]?.draft)).size > 1,
    ),
  };
}
/** 製品の範囲の、すべての定義。 */
function stringSubjects(
  product: Product,
  definitions: readonly Definition[],
): readonly StringSubject[] {
  const by = new Map(definitions.map((d) => [d.owner, d]));
  return [
    ...product.parts.flatMap(({ key, id, dir }): StringSubject[] => {
      const d = by.get(key);
      return d ? [{ ...(d as Partial<StringSubject>), id, dir }] : [];
    }),
    ...viewsOf(product).map(({ id, dir, subject }) => ({
      ...subject,
      id,
      dir,
      // 共通の位置へ出す Message は、置く UI の構成へ移っている。書いた画面の利用としても数える。
      also: {
        ...subject.also,
        ...Object.fromEntries(
          product.messages
            .filter((m) => m.owner === id && m.spec.common)
            .map((m) => [m.kind, m.spec.composition as unknown as Value]),
        ),
      },
    })),
  ];
}
/** 製品の範囲の、文言の利用箇所。 */
export function stringReport(
  strings: Strings,
  product: Product,
  definitions: readonly Definition[],
): StringReport {
  const entry = placeable(product, definitions);
  return stringUses(
    strings,
    stringSubjects(product, definitions),
    (of, input) => {
      const spec = entry(of)?.inputs?.[input];
      if (spec === undefined) return false;
      const { type, of: choices } = specOf(spec);
      return !choices && /^(?:text|str)\??$/.test(type);
    },
  );
}
