/**
 * 画面遷移と Message の一覧の表示。
 *
 * @responsibility 定義から求めた場面と移動を、図・一覧・選んだ経路の詳細で示す。表示する範囲（幅・確認・外への要求）だけを選ばせ、関係を足したり消したりしない。
 * @trace ARCH-000003
 */
import type { FlowBook, Shown, ShownScene } from "../../build/flow.ts";
import { must } from "../../contracts/must.ts";
import type { Move, Scene, Width } from "../../flow/scenes.ts";
import { create, field, find } from "../common/dom.ts";

export type FlowPage = FlowBook & {
  names: Readonly<Record<string, string>>;
  /** 定義書のページ。 */
  pages: Readonly<Record<string, string>>;
  /** 見本を開く所。 */
  samples: Readonly<Record<string, readonly { name: string; path: string }[]>>;
};
const widthNames: Readonly<Record<Width, string>> = {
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
    entry: "入口だけの行き先",
    outside: "外への要求",
  },
  moves: Readonly<Record<Move["kind"], string>> = {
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
  },
  grades: Readonly<Record<Move["grade"], string>> = {
    confirmed: "定義から確定",
    conditional: "条件による候補",
    outside: "続きは外が決める",
  };
const svg = <K extends keyof SVGElementTagNameMap>(
  tag: K,
  parent: Element,
  attrs: Readonly<Record<string, string>>,
): SVGElementTagNameMap[K] => {
  const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  parent.append(e);
  return e;
};
const tidy = (id: string) => encodeURIComponent(id).replaceAll("%", "_");
export function flow(root: HTMLElement): void {
  const book = JSON.parse(
      find("script.flowData", root).textContent ?? "",
    ) as FlowPage,
    tools = find("[data-flow-tools]", root),
    board = find("[data-flow-board]", root),
    detail = find("[data-flow-detail]", root),
    list = find("[data-flow-list]", root),
    limits = find("[data-flow-limits]", root),
    rows = find("[data-flow-messages]", root),
    query = new URLSearchParams(location.search);
  type Placed = ShownScene & { flow: Shown };
  const scenes = new Map<string, Placed>();
  // 画面そのものは、置いた UI の側と画面の側の両方に出る。画面の側の記録を使う。
  for (const f of book.flows)
    for (const s of f.scenes)
      if (!scenes.has(s.id) || (s.id === f.id && f.kind === "screen")) {
        const { up } = scenes.get(s.id) ?? s;
        scenes.set(s.id, { ...s, ...(up ? { up } : {}), flow: f });
      }
  const all = book.flows.flatMap((f) =>
      f.moves.map((m, i) => ({ ...m, flow: f, id: `${f.id}-${i}` })),
    ),
    start = book.flows.find((f) => f.kind === "ui") ?? book.flows[0];
  type Item = (typeof all)[number];
  const width = field(
      tools,
      "width",
      "表示幅",
      { wide: widthNames.wide, narrow: widthNames.narrow },
      query.get("width") ?? "wide",
      () => draw(),
    ),
    check = (label: string, on: boolean) => {
      const box = create("label", tools),
        input = create("input", box, { type: "checkbox", checked: on });
      box.append(` ${label}`);
      input.onchange = () => draw();
      return input;
    },
    withMessages = check("確認・重ねた表示", true),
    withOutside = check("外への要求", false);
  const opened = new Set<string>(),
    from = query.get("scene") ?? "";
  let selected: string | undefined = scenes.has(from) ? from : undefined;
  for (let at = selected; at; at = scenes.get(at)?.up) opened.add(at);
  if (!selected) opened.add(must(start).id);
  const label = (id: string) =>
      id === "origin" ? "元の場面" : (scenes.get(id)?.label ?? id),
    fits = (x: { widths: readonly Width[] }) =>
      !x.widths.length || x.widths.includes(width.value as Width),
    parentOf = (s: Scene) => (s.up && scenes.has(s.up) ? s.up : undefined),
    trail = (id: string): readonly string[] => {
      const up = scenes.get(id) && parentOf(must(scenes.get(id)));
      return up ? [...trail(up), id] : [id];
    },
    over = (s: Scene) => s.kind === "overlay" || s.kind === "message",
    shown = (s: Scene) =>
      fits(s) &&
      (withMessages.checked || !over(s)) &&
      (withOutside.checked || s.kind !== "outside");
  /** 閉じた場面の中は、いちばん内側の見えている場面にまとめる。 */
  const visible = (id: string): string | undefined => {
    const s = scenes.get(id);
    if (!s || !shown(s)) return;
    for (const x of trail(id).slice(0, -1)) if (!opened.has(x)) return x;
    return id;
  };
  /** 図の一本の線にまとめた移動。 */
  let lines: { from: string; to: string; items: Item[] }[] = [];
  const boxes = new Map<string, HTMLElement>();
  function draw() {
    const ids = [...scenes.values()].filter(shown);
    board.replaceChildren();
    boxes.clear();
    const paper = svg("svg", board, {
        class: "flowLines",
        "aria-hidden": "true",
      }),
      columns = create("div", board, { className: "flowColumns" });
    const box = (s: Placed, parent: Element): void => {
      const children = ids.filter((x) => parentOf(x) === s.id),
        inner = children.filter((x) => !over(x)),
        tops = children.filter(over),
        on = opened.has(s.id),
        e = create("div", parent, { className: `flowBox ${s.kind}` });
      e.dataset.scene = s.id;
      boxes.set(s.id, e);
      const head = create("div", e, { className: "flowHead" });
      const b = create(
        "button",
        head,
        { type: "button", onclick: () => pick(s.id) },
        s.label,
      );
      b.dataset.pick = s.id;
      if (s.id === selected) b.setAttribute("aria-current", "true");
      create("small", head, {}, s.kind === "view" ? s.id : kinds[s.kind]);
      if (s.start.includes(width.value as Width) && s.kind === "stage")
        create("small", head, { className: "flowStart" }, "最初に見える");
      if (children.length) {
        const fold = create(
          "button",
          head,
          {
            type: "button",
            className: "flowFold",
            ariaLabel: `${s.label} の中を${on ? "閉じる" : "開く"}`,
            onclick: () => {
              if (on) opened.delete(s.id);
              else opened.add(s.id);
              draw();
              board
                .querySelector<HTMLElement>(
                  `[data-scene="${CSS.escape(s.id)}"] .flowFold`,
                )
                ?.focus();
            },
          },
          on ? "−" : `＋ ${children.length}`,
        );
        fold.setAttribute("aria-expanded", String(on));
      }
      if (!on || !children.length) return;
      const body = create("div", e, { className: "flowBody" });
      if (inner.length) {
        const stages = inner.every((x) => x.kind === "stage"),
          area = create("div", body, {
            className: stages ? "flowStages" : "flowInner",
          });
        for (const x of inner) box(x, area);
      }
      if (tops.length) {
        const area = create("div", body, { className: "flowOver" });
        for (const x of tops) box(x, area);
      }
    };
    const group = (title: string, list: readonly Placed[], name: string) => {
      if (!list.length) return;
      const area = create("div", columns, { className: `flowColumn ${name}` });
      create("h3", area, {}, title);
      for (const s of list) box(s, area);
    };
    const tops = ids.filter((s) => !parentOf(s));
    group(
      "UI と画面",
      tops.filter((s) => s.kind === "view"),
      "views",
    );
    group(
      "入口だけの行き先",
      tops.filter((s) => s.kind === "entry"),
      "entries",
    );
    group(
      "外への要求",
      tops.filter((s) => s.kind === "outside"),
      "outsides",
    );
    // 同じ始点と終点の移動を、一本の線にする。
    const by = new Map<string, (typeof lines)[number]>();
    for (const m of all) {
      if (!fits(m) || m.to === "origin") continue;
      const a = visible(m.from),
        b = visible(m.to);
      if (!a || !b || a === b) continue;
      const key = `${a}\n${b}`,
        line = by.get(key) ?? { from: a, to: b, items: [] };
      by.set(key, line);
      line.items.push(m);
    }
    lines = [...by.values()];
    route(paper);
    describe();
    if (book.messages.length) tell();
  }
  /** 線を引く。含む側と中身の間は、囲みで分かるので引かない。 */
  function route(paper: SVGSVGElement) {
    paper.replaceChildren();
    const area = board.getBoundingClientRect(),
      defs = svg("defs", paper, {});
    paper.setAttribute("width", String(board.scrollWidth));
    paper.setAttribute("height", String(board.scrollHeight));
    for (const n of ["", "on"]) {
      const mark = svg("marker", defs, {
        id: `flowArrow${n}`,
        viewBox: "0 0 8 8",
        refX: "7",
        refY: "4",
        markerWidth: "7",
        markerHeight: "7",
        orient: "auto-start-reverse",
        class: n,
      });
      svg("path", mark, { d: "M0 0 8 4 0 8z" });
    }
    const at = (id: string) => {
      const e = must(boxes.get(id)),
        r = (e.querySelector(":scope>.flowHead") ?? e).getBoundingClientRect(),
        whole = e.getBoundingClientRect();
      return {
        left: whole.left - area.left + board.scrollLeft,
        right: whole.right - area.left + board.scrollLeft,
        top: r.top - area.top + board.scrollTop,
        y: r.top + r.height / 2 - area.top + board.scrollTop,
      };
    };
    const used = new Map<string, number>(),
      next = (id: string) => {
        const n = used.get(id) ?? 0;
        used.set(id, n + 1);
        return (n % 5) * 5 - 6;
      };
    for (const l of lines) {
      if (trail(l.to).includes(l.from) || trail(l.from).includes(l.to))
        continue;
      const a = at(l.from),
        b = at(l.to),
        y1 = a.y + next(l.from),
        y2 = b.y + next(l.to),
        on =
          selected !== undefined &&
          [l.from, l.to].some((x) => trail(x).includes(must(selected)));
      let d: string;
      if (a.right <= b.left) {
        const m = Math.max(18, (b.left - a.right) / 2);
        d = `M${a.right} ${y1}C${a.right + m} ${y1} ${b.left - m} ${y2} ${b.left} ${y2}`;
      } else if (b.right <= a.left) {
        const m = Math.max(18, (a.left - b.right) / 2);
        d = `M${a.left} ${y1}C${a.left - m} ${y1} ${b.right + m} ${y2} ${b.right} ${y2}`;
      } else {
        const x = Math.max(a.right, b.right),
          m = 26 + Math.min(40, Math.abs(y2 - y1) / 8);
        d = `M${a.right} ${y1}C${x + m} ${y1} ${x + m} ${y2} ${b.right} ${y2}`;
      }
      const sure = l.items.some((m) => m.grade === "confirmed"),
        out = l.items.every((m) => m.grade === "outside"),
        // 閉じた場面の中の確認・重ねた表示へ出るだけで、その場面へは移らない。
        within = l.items.every((m) => {
          const s = scenes.get(m.to);
          return s && m.to !== l.to && over(s);
        });
      svg("path", paper, {
        d,
        class: `flowLine ${out ? "out" : sure ? "sure" : "maybe"}${within ? " within" : ""}${on ? " on" : selected ? " off" : ""}`,
        "marker-end": `url(#flowArrow${on ? "on" : ""})`,
      });
    }
  }
  function pick(id: string) {
    selected = selected === id ? undefined : id;
    if (selected) opened.add(selected);
    if (selected) query.set("scene", selected);
    else query.delete("scene");
    query.set("width", width.value);
    history.replaceState(null, "", `${location.pathname}?${query}`);
    draw();
    board
      .querySelector<HTMLElement>(`[data-pick="${CSS.escape(id)}"]`)
      ?.focus({ preventScroll: true });
  }
  const line = (
    parent: Element,
    title: string,
    text: string | readonly string[],
  ) => {
    const texts = typeof text === "string" ? [text] : text;
    if (!texts.length || !texts[0]) return;
    create("dt", parent, {}, title);
    const dd = create("dd", parent);
    for (const t of texts) create("div", dd, {}, t);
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
  /** 閉じている所・隠している種類も開いて、場面を示す。 */
  function reveal(id: string) {
    const s = scenes.get(id);
    if (!s) return;
    if (!fits(s)) width.value = must(s.widths[0]);
    if (over(s)) withMessages.checked = true;
    if (s.kind === "outside") withOutside.checked = true;
    for (const x of trail(id)) opened.add(x);
    selected = undefined;
    pick(id);
    boxes.get(id)?.scrollIntoView({ block: "center", inline: "center" });
  }
  /** 一つの操作。行き先が分かれるときは、同じ操作の中に並べる。 */
  function entry(parent: Element, items: readonly Item[]) {
    const m = must(items[0]),
      e = create("details", parent, { className: "flowMove" }),
      s = create("summary", e);
    create("strong", s, {}, m.by.label);
    if (m.through) create("span", s, {}, `（${m.through.label} の中）`);
    for (const x of items)
      create(
        "span",
        s,
        { className: x.grade },
        `${moves[x.kind]} → ${label(x.to)}`,
      );
    if (m.need.length) {
      const d = create("dl", e);
      line(d, "操作できる条件", m.need);
    }
    for (const x of items) result(create("dl", e), x);
    const d = create("dl", e);
    line(d, "幅", m.widths.map((w) => widthNames[w]).join("・"));
    line(d, "判断の根拠", [
      `操作の配置 ${m.by.at}`,
      `通知 ${m.by.event}`,
      ...(m.through ? [`入口 ${m.through.at}`] : []),
    ]);
  }
  function result(d: Element, m: Item) {
    create("dt", d, {}, "移動先");
    const to = create("dd", d);
    jump(to, m.to);
    for (const x of m.lands)
      if (x !== m.to) {
        to.append("　最初に見える所：");
        jump(to, x);
      }
    line(d, "表示方法", `${moves[m.kind]}（${grades[m.grade]}）`);
    if (m.answer)
      line(d, "応答", m.answer === "cancel" ? "取消" : `実行（${m.answer}）`);
    line(
      d,
      "この行き先になる条件",
      m.when.map((t) => t.join("　かつ　")),
    );
    if (m.args) line(d, "渡す値", m.args);
    for (const r of m.relay ?? []) {
      create("dt", d, {}, `${r.ui} での続き`);
      const dd = create("dd", d);
      jump(dd, r.to);
      for (const t of r.when)
        create("div", dd, {}, `条件：${t.join("　かつ　")}`);
    }
    line(d, "移った後の焦点", m.focus);
    const target = scenes.get(m.to);
    line(
      d,
      "取消・復帰",
      target && over(target)
        ? "取り消すと、元の場面へ戻る"
        : all
            .filter((x) => x.from === m.to && x.kind === "back" && fits(x))
            .map((x) => `${x.by.label}（${label(x.to)}）`),
    );
  }
  /** 同じ所の、同じ操作ごとに分ける。 */
  const operations = (items: readonly Item[]): readonly (readonly Item[])[] => {
    const by = new Map<string, Item[]>();
    for (const m of items) {
      const key = [m.from, m.by.at, m.by.event, m.by.label, m.through?.at].join(
        "\n",
      );
      by.set(key, [...(by.get(key) ?? []), m]);
    }
    return [...by.values()];
  };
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
  function describe() {
    detail.replaceChildren();
    list.replaceChildren();
    const s = selected ? scenes.get(selected) : undefined;
    if (s) {
      create("h3", detail, {}, `${s.label}（${kinds[s.kind]}）`);
      const d = create("dl", detail);
      line(d, "場面とした根拠", s.basis);
      line(d, "配置", s.at);
      line(d, "この場面にいる間の条件", s.need);
      line(d, "見える幅", s.widths.map((w) => widthNames[w]).join("・"));
      for (const a of s.flow.arrangements)
        if (a.scene === s.id && fits(a))
          line(
            d,
            "中の並べ方",
            `${a.count} 通り（同じ場面の中の配置として数え、場面は分けない）　${a.at}`,
          );
      for (const x of s.flow.merged)
        if (x.scene === s.id)
          line(d, "一つにまとめた表示", [x.reason, ...x.at]);
      const view = trail(s.id)
        .slice()
        .reverse()
        .find((x) => scenes.get(x)?.kind === "view");
      links(detail, view ?? s.flow.id);
    }
    const inSelected = (id: string) =>
        !!selected && trail(id).includes(selected),
      mine = all.filter(
        (m) =>
          fits(m) &&
          (withOutside.checked ||
            scenes.get(m.to)?.kind !== "outside" ||
            !!selected) &&
          (withMessages.checked || !["issue", "open"].includes(m.kind)),
      ),
      out = selected
        ? mine.filter((m) => inSelected(m.from))
        : mine.filter((m) => !["cancel", "close"].includes(m.kind)),
      into = selected
        ? mine.filter((m) => m.to === selected && !inSelected(m.from))
        : [];
    const section = (title: string, items: readonly Item[]) => {
      if (!items.length) return;
      create("h3", list, {}, `${title}（${operations(items).length}）`);
      const by = new Map<string, Item[]>();
      for (const m of items) by.set(m.from, [...(by.get(m.from) ?? []), m]);
      for (const [id, some] of by) {
        const box = create("section", list, { className: "flowGroup" }),
          h = create("h4", box);
        h.append("始まり：");
        jump(h, id);
        // 共通の切替は一つの組にして、専用の近道と分ける。
        const tabs = some.filter((m) => m.kind === "switch"),
          rest = some.filter((m) => m.kind !== "switch");
        if (tabs.length) {
          const g = create("details", box, { className: "flowTabs" });
          create(
            "summary",
            g,
            {},
            `主表示の切替：${tabs.map((m) => m.by.label).join("・")}（どの主表示からも選べる）`,
          );
          for (const x of operations(tabs)) entry(g, x);
        }
        for (const x of operations(rest)) entry(box, x);
      }
    };
    section(selected ? `ここから移る` : "すべての移動", out);
    section("ここへ来る", into);
    if (!out.length && !into.length)
      create("p", list, {}, "この条件で示す移動はありません。");
    const names = s
      ? book.terms[s.flow.id]
      : Object.assign({}, ...Object.values(book.terms));
    if (names && Object.keys(names).length) {
      const g = create("details", list, { className: "flowTerms" });
      create("summary", g, {}, "条件に出てくる名前");
      const d = create("dl", g);
      for (const [k, v] of Object.entries(names as Record<string, string>))
        line(d, k, v);
    }
  }
  function tell() {
    rows.replaceChildren();
    for (const m of book.messages) {
      const issued = all.filter((x) => x.to === m.kind),
        answers = all.filter(
          (x) => x.from === m.kind && !["open", "issue"].includes(x.kind),
        ),
        e = create("details", rows, {
          className: "flowMessage",
          id: tidy(m.kind),
        }),
        s = create("summary", e);
      create("strong", s, {}, m.strings[0]?.text ?? m.kind);
      create("code", s, {}, m.kind);
      create(
        "small",
        s,
        {},
        `${m.modal ? "確認（応答するまで操作を止める）" : "知らせ（操作を止めない）"} ・ ${m.priority} / ${m.level}`,
      );
      const d = create("dl", e);
      if (m.note) line(d, "出す場面", m.note);
      create("dt", d, {}, "所有元");
      const own = create("dd", d),
        page = book.pages[m.owner];
      own.append(`${book.names[m.owner] ?? m.owner}（${m.owner}）　`);
      if (page)
        create(
          "a",
          own,
          { href: `${page}#${m.key.toLowerCase()}` },
          `設計根拠 ${m.key}`,
        );
      else own.append(m.key);
      line(d, "優先順位", `${m.priority}　同じ順位の中の順 ${m.level}`);
      if (m.duration) line(d, "見せておく時間", `${m.duration / 1000} 秒`);
      line(d, "表示構成", m.of);
      line(
        d,
        "引数",
        m.args.map((a) => `${a.name}：${a.type}`),
      );
      line(
        d,
        "文言",
        m.strings.map((x) => `${x.text}　（${x.id}）`),
      );
      line(
        d,
        "表示先",
        m.places.map(
          (p) =>
            `${p.view} の${p.common ? "共通の位置" : "画面の中"}（${p.at}）`,
        ),
      );
      create("dt", d, {}, "発行する操作");
      const by = create("dd", d);
      if (!issued.length)
        by.append(
          "画面の操作からは出ない。外の結果を受けて、組み込む側が出す。",
        );
      for (const from of new Set(issued.map((x) => x.from))) {
        const row = create("div", by),
          names = new Set(
            issued.filter((x) => x.from === from).map((x) => x.by.label),
          );
        jump(row, from);
        row.append(`：${[...names].join("、")}`);
      }
      create("dt", d, {}, "応答と行き先");
      const to = create("dd", d);
      for (const x of answers) {
        const row = create("div", to);
        row.append(
          `${x.kind === "cancel" ? "Esc など" : x.by.label}${x.answer ? `（${x.answer}）` : ""} → `,
        );
        jump(row, x.to);
        for (const t of x.when) row.append(`　条件：${t.join(" かつ ")}`);
      }
      if (!answers.length)
        to.append(
          m.events
            .map((x) => `${x.name}${x.note ? `：${x.note}` : ""}`)
            .join("、"),
        );
      const sample = create("p", e, { className: "flowLinks" });
      // 共通の位置は、UI を含む見本にだけある。
      for (const p of m.places)
        for (const x of book.samples[p.common ? m.owner : p.view] ?? [])
          if (!p.common || x.name !== "画面だけ")
            create("a", sample, { href: x.path }, `見本（${x.name}）`);
    }
  }
  for (const f of book.flows) {
    if (!f.unresolved.length && !f.folded.length) continue;
    const e = create("section", limits);
    create("h3", e, {}, `${book.names[f.id] ?? f.id}（${f.id}）`);
    const u = create("ul", e);
    for (const x of f.unresolved) {
      const li = create("li", u);
      if (scenes.has(x.at)) jump(li, x.at);
      else create("code", li, {}, x.at);
      li.append(`　${x.reason}`);
    }
    if (f.folded.length) {
      create(
        "p",
        e,
        {},
        "次の表示は、中の文字がすべて操作の名前なので、場面にせず入口として扱う。選んだ先は残している。",
      );
      const g = create("ul", e);
      for (const x of f.folded) create("li", g, {}, `${x.label}　${x.at}`);
    }
  }
  if (!book.messages.length)
    rows.textContent = "この製品には、名前を付けた確認・知らせがありません。";
  addEventListener("resize", () => {
    const paper = board.querySelector("svg");
    if (paper) route(paper as SVGSVGElement);
  });
  draw();
  void document.fonts.ready.then(() => {
    const paper = board.querySelector("svg");
    if (paper) route(paper as SVGSVGElement);
  });
}
