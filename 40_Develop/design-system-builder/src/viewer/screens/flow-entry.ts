/**
 * 一つの操作・場面・規則の詳細の表示。
 *
 * @responsibility 操作の仕方・条件・渡す値・行き先・置く側での続き・区分の理由を、記録にあるとおりに示す。関係を足したり消したりしない。
 * @trace ARCH-000003
 */
import { must } from "../../contracts/must.ts";
import {
  type MoveKind,
  type Outcome,
  partName,
  type Scene,
  type Width,
} from "../../flow/model.ts";
import { create } from "../common/dom.ts";
import { grades, type Index, type Item, operations } from "./flow-book.ts";

export const widthNames: Readonly<Record<Width, string>> = {
    wide: "広い幅",
    narrow: "狭い幅",
  },
  kinds: Readonly<Record<Scene["kind"], string>> = {
    view: "画面",
    main: "主表示",
    stage: "段（一つずつ見せる領域）",
    overlay: "重ねた表示",
    message: "確認",
    section: "本文の中の節",
    entry: "行き先を外が決める入口",
    outside: "外への要求",
    unknown: "続きを読めない操作",
  };
const moves: Readonly<Record<MoveKind, string>> = {
    go: "移る",
    switch: "切り替える",
    advance: "進む",
    back: "一つ戻る",
    open: "重ねて開く",
    issue: "確認を出す",
    answer: "応答して閉じる",
    cancel: "取り消して閉じる",
    close: "閉じる",
    section: "節へ送る",
    ask: "外へ頼む",
    resume: "待たせた処理を続ける",
  },
  causes = {
    Key: "キー",
    Follow: "操作に伴う変化",
    Drawing: "描画の更新",
    Time: "時間の経過",
    Response: "外からの応答",
  } as const,
  reasons: Readonly<Record<Outcome["grade"], string>> = {
    certain: "定義だけで決まる",
    conditional: "示した条件が成り立つとき",
    candidate: "値を一つに決められず、あり得る行き先の一つ",
    outside: "組み込む側か、要求の答えが決める",
    unresolved: "定義の書き方を読み取れなかった",
  };
type By = Item["by"] | NonNullable<Item["also"]>[number];
/** 操作の仕方。 */
const means = (x: By): string =>
  x.cause === "Key"
    ? `キー ${x.value ?? "（ほかのキー）"}`
    : x.cause
      ? causes[x.cause]
      : x.value
        ? `${x.event}（${x.value}）`
        : "クリック・タッチなどの操作";

export function details(index: Index, reveal: (id: string) => void) {
  const { label, scenes, moves: all, book } = index;
  /** 条件や値の文。名前に替えた長い部分は、押すとその場で開く。 */
  const words = (parent: Element, text: string) => {
    let from = 0;
    for (const m of text.matchAll(partName)) {
      parent.append(text.slice(from, m.index));
      from = m.index + m[0].length;
      const body = book.parts[must(m[1])] ?? "",
        b = create(
          "button",
          parent,
          { type: "button", className: "flowJump" },
          `式${m[1]}`,
        );
      b.setAttribute("aria-expanded", "false");
      b.onclick = () => {
        const next = b.nextElementSibling;
        if (next?.classList.contains("flowPart")) next.remove();
        else {
          const box = create("span", parent, { className: "flowPart" });
          words(box, body);
          b.after(box);
        }
        b.setAttribute(
          "aria-expanded",
          String(!next?.classList.contains("flowPart")),
        );
      };
    }
    parent.append(text.slice(from));
  };
  const line = (
    parent: Element,
    title: string,
    text: string | readonly string[],
  ) => {
    const texts = typeof text === "string" ? [text] : text;
    if (!texts.length || !texts[0]) return;
    create("dt", parent, {}, title);
    const dd = create("dd", parent);
    for (const t of texts) words(create("div", dd), t);
  };
  const jump = (parent: Element, id: string) => {
    if (id === "origin") {
      parent.append("元の場面");
      return;
    }
    create(
      "button",
      parent,
      { type: "button", className: "flowJump", onclick: () => reveal(id) },
      label(id),
    );
  };
  const mark = (parent: Element, grade: Outcome["grade"]) =>
    create(
      "span",
      parent,
      { className: `flowGrade ${grade}`, title: reasons[grade] },
      grades[grade],
    );
  /** 条件の組。どれか一組が成り立てばよい。 */
  const conditions = (d: Element, title: string, sets: Outcome["when"]) =>
    line(
      d,
      title,
      sets.flatMap((t, i) => [
        ...(i ? ["または"] : []),
        ...t.map((x) => `・${x}`),
      ]),
    );
  const to = (d: Element, x: Outcome, title: string) => {
    create("dt", d, {}, title);
    const dd = create("dd", d);
    jump(dd, x.to);
    dd.append(`　${moves[x.kind]}　`);
    mark(dd, x.grade);
    for (const y of x.lands)
      if (y !== x.to) {
        dd.append("　最初に見える所：");
        jump(dd, y);
      }
    return dd;
  };
  const routes = (d: Element, x: Outcome) => {
    if (x.via.length) {
      create("dt", d, {}, "通る共通の規則");
      const dd = create("dd", d);
      x.via.forEach((r, i) => {
        if (i) dd.append(" → ");
        jump(dd, r);
      });
    }
    if (x.guarded)
      line(d, "離れる前の確認", "入力が残っていれば、確認に同意した後に移る");
  };
  function result(d: Element, m: Item) {
    to(d, m, "行き先");
    if (m.answer)
      line(d, "応答", m.answer === "cancel" ? "取消" : `実行（${m.answer}）`);
    if (m.asked) line(d, "この確認を出した操作", m.asked);
    line(d, "操作できる条件", m.need);
    conditions(d, "この行き先になる条件", m.when);
    if (m.args) line(d, "渡す値", m.args);
    routes(d, m);
    line(d, "区分の理由", reasons[m.grade]);
    if (m.relay && !m.relay.length)
      line(d, "置く側での続き", "置く側が受け取る。画面は移らない");
    for (const r of m.relay ?? []) {
      const dd = to(d, r, `${label(r.ui)} での続き`);
      for (const t of r.when)
        words(create("div", dd), `条件：${t.join("　かつ　")}`);
      routes(d, r);
    }
    line(d, "移った後の焦点", m.focus);
    line(d, "操作の仕方", [
      `${means(m.by)}`,
      ...(m.also ?? []).map(
        (x) =>
          `${means(x)}${x.at === m.by.at ? "" : `（${x.label} で）`}${x.when.length ? `　条件：${x.when.map((t) => t.join(" かつ ")).join(" または ")}` : ""}`,
      ),
    ]);
    line(d, "幅", m.widths.map((w) => widthNames[w]).join("・"));
  }
  /** 一つの操作。行き先が分かれるときは、同じ操作の中に並べる。 */
  function entry(parent: Element, items: readonly Item[]) {
    const m = must(items[0]),
      e = create("details", parent, { className: "flowMove" }),
      s = create("summary", e);
    create("strong", s, {}, m.by.label);
    if (m.by.cause || m.by.value) create("small", s, {}, means(m.by));
    if (m.asked) create("small", s, {}, `「${m.asked}」の確認`);
    if (m.through) create("span", s, {}, `（${m.through.label} の中）`);
    for (const x of items) {
      const one = create("span", s, {}, `${moves[x.kind]} → ${label(x.to)} `);
      mark(one, x.grade);
    }
    // 中身は、開いたときに作る。数が多くても、一覧がすぐに開く。
    e.addEventListener(
      "toggle",
      () => {
        for (const x of items) result(create("dl", e), x);
        line(create("dl", e), "定義の場所", [
          `配置 ${m.by.at}`,
          `通知 ${m.by.event}`,
          ...(m.through ? [`入口 ${m.through.at}`] : []),
        ]);
      },
      { once: true },
    );
  }
  /** 一度に並べる操作の数。 */
  const most = 150;
  /** 操作の一覧。始まりの場面ごとに分ける。 */
  function listing(parent: Element, title: string, items: readonly Item[]) {
    const ops = operations(items);
    if (!ops.length) return;
    create("h3", parent, {}, `${title}（${ops.length} 件の操作）`);
    const by = new Map<string, (readonly Item[])[]>();
    for (const o of ops.slice(0, most)) {
      const { from } = must(o[0]);
      by.set(from, [...(by.get(from) ?? []), o]);
    }
    for (const [id, some] of by) {
      const box = create("section", parent, { className: "flowGroup" }),
        h = create("h4", box);
      h.append("始まり：");
      jump(h, id);
      for (const x of some) entry(box, x);
    }
    if (ops.length > most)
      create(
        "p",
        parent,
        { className: "flowRest" },
        `残りの ${ops.length - most} 件は、画面を選ぶか、言葉で絞り込むと表示します。`,
      );
  }
  function links(parent: Element, id: string) {
    const page = book.pages[id],
      box = create("p", parent, { className: "flowLinks" });
    if (page) create("a", box, { href: page }, "画面定義・設計根拠");
    for (const s of book.samples[id] ?? [])
      create("a", box, { href: s.path }, `見本（${s.name}）`);
    if (book.basis[id]?.length)
      create(
        "span",
        box,
        {},
        `定義書が挙げる上流：${book.basis[id]?.join("・")}`,
      );
    if (!box.childNodes.length) box.remove();
  }
  /** 選んだ場面の説明。 */
  function scene(parent: Element, id: string) {
    const s = scenes.get(id);
    if (!s) return;
    create("h3", parent, {}, `${label(id)}（${kinds[s.kind]}）`);
    const d = create("dl", parent);
    line(d, "場面とした根拠", s.basis);
    line(d, "配置", s.at);
    line(d, "この場面にいる間の条件", s.need);
    line(d, "見える幅", s.widths.map((w) => widthNames[w]).join("・"));
    for (const x of s.flow.merged)
      if (x.scene === id) line(d, "一つにまとめた表示", [x.reason, ...x.at]);
    links(parent, index.viewOf(id) ?? s.flow.id);
  }
  function terms(parent: Element, id: string) {
    const names = book.terms[id] ?? {};
    if (!Object.keys(names).length) return;
    const g = create("details", parent, { className: "flowTerms" });
    create("summary", g, {}, "条件に出てくる名前");
    const d = create("dl", g);
    for (const [k, v] of Object.entries(names)) line(d, k, v);
  }
  return {
    all,
    line,
    words,
    jump,
    mark,
    to,
    entry,
    listing,
    links,
    scene,
    terms,
  };
}
export type Details = ReturnType<typeof details>;
