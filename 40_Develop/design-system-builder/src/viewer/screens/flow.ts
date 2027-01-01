/**
 * 画面遷移と Message の一覧の表示。
 *
 * @responsibility 四つの見方・選んだ画面・絞り込みを持ち、切り替えても保つ。図は共通のキャンバスへ渡し、選んだものの移動を一覧で示す。確認・通知と、定義だけでは決まらない所の一覧も示す。関係を足したり消したりしない。
 * @trace ARCH-000003
 */
import { must } from "../../contracts/must.ts";
import {
  beyond,
  type Grade,
  type Outcome,
  overlaid,
  type SceneKind,
  type Width,
} from "../../flow/model.ts";
import type { Chosen } from "../canvas/board.ts";
import { desk } from "../canvas/desk.ts";
import { create, field, find } from "../common/dom.ts";
import {
  axesEvent,
  type Axes,
  here,
  products,
  themesOf,
  usable,
} from "../common/index.ts";
import { viewports } from "../common/viewport.ts";
import { panels } from "./flow-detail.ts";
import { type Drawn, drawings, type Scope } from "./flow-drawing.ts";
import { type FlowPage, grades, indexOf, type Item } from "./flow-book.ts";
import { details, widthNames } from "./flow-entry.ts";

const modes = {
  whole: "全体",
  between: "画面の間",
  control: "共通の制御",
  inside: "画面の中",
} as const;
type Mode = keyof typeof modes;
const leads: Readonly<Record<Mode, string>> = {
  whole:
    "どんな画面があり、どこから移れるかを示します。線は主な導線だけです。画面か線を選ぶと、出入りする移動をすべて示します。",
  between:
    "画面の間の個別の移動です。枠のどこからでも移れる共通の操作は、枠か移る先を選ぶと、まとめて示します。",
  control:
    "いくつもの操作が通る、移動の入口・離れる前の確認・後始末です。着く画面への線は、規則を選ぶと示します。",
  inside:
    "一つの画面の中の場面と、その間の移動です。置く側が続きを決める要求への線は、選ぶと示します。",
};
/** 見本を描く大きさ。 */
const sheets: Readonly<Record<Width, { width: number; height: number }>> = {
  wide: { width: must(viewports.desktop).w, height: must(viewports.desktop).h },
  narrow: { width: must(viewports.mobile).w, height: must(viewports.mobile).h },
};
const tidy = (id: string) => encodeURIComponent(id).replaceAll("%", "_");
export function flow(root: HTMLElement): void {
  const book = JSON.parse(
      find("script.flowData", root).textContent ?? "",
    ) as FlowPage,
    index = indexOf(book),
    { scenes, rules, moves: all, label, viewOf } = index,
    [limits, rows] = ["limits", "messages"].map((x) =>
      find(`[data-flow-${x}]`, root),
    ) as [HTMLElement, HTMLElement],
    query = new URLSearchParams(location.search),
    d = details(index, (id) => reveal(id)),
    { jump, line } = d,
    draw4 = drawings(index),
    panel = panels(index, d),
    place = desk(find("[data-flow-desk]", root), {
      chosen: (now) => select(now),
      search: () => draw(),
      hint: "画面・操作・渡す値",
    }),
    { board, search, filters, tools, detail } = place;

  // 見方・選択・絞り込み。URL に残し、見方を替えても保つ。
  const start = must(book.flows.find((f) => f.kind === "ui") ?? book.flows[0]),
    asked = query.get("scene") ?? "",
    named = query.get("rule") ?? "";
  /** 選んだ画面か、その中の場面。 */
  let scene: string | undefined = scenes.has(asked) ? asked : undefined,
    rule: string | undefined = rules.has(named) ? named : undefined,
    view = (scene && viewIn(scene)) ?? (rule && viewIn(rule)) ?? start.id,
    mode: Mode = Object.hasOwn(modes, query.get("mode") ?? "")
      ? (query.get("mode") as Mode)
      : scene && scene !== view
        ? "inside"
        : rule
          ? "control"
          : "whole",
    drawn: Drawn | undefined,
    scope: Scope | undefined;
  function viewIn(id: string): string | undefined {
    return rules.get(id)?.flow.id ?? viewOf(id);
  }
  search.value = query.get("q") ?? "";

  const width = field(
      tools,
      "width",
      "表示幅",
      { wide: widthNames.wide, narrow: widthNames.narrow },
      // 手元の画面が狭いときは、見本もその幅で始める。
      query.get("width") ??
        (matchMedia("(max-width:800px)").matches ? "narrow" : "wide"),
      () => draw(),
    ),
    product = here?.product ?? products.find((p) => p.id === start.id),
    brands = product ? usable(product) : {},
    brand = field(
      tools,
      "brand",
      "見本のブランド",
      brands,
      query.get("brand") ?? product?.defaultBrand,
      () => retheme(),
    ),
    theme = field(tools, "theme", "見本のテーマ", {}, undefined, () => draw()),
    ground = field(
      tools,
      "ground",
      "背景",
      { light: "明るい", dark: "暗い" },
      query.get("ground") ?? "light",
      () => draw(),
    );
  function themes(wanted: string | null) {
    const list = product ? themesOf(product, brand.value) : {};
    theme.replaceChildren();
    for (const [id, name] of Object.entries(list))
      theme.add(new Option(name, id));
    theme.value =
      wanted && Object.hasOwn(list, wanted)
        ? wanted
        : (product?.brands[brand.value]?.defaultTheme ?? "");
    theme.disabled = Object.keys(list).length < 2;
  }
  const retheme = () => {
    themes(theme.value);
    draw();
  };
  themes(query.get("theme"));
  // 枠の外で選んだ製品のテーマは、見本にだけ効く。
  window.addEventListener(axesEvent, (e) => {
    const axes = (e as CustomEvent<Axes>).detail;
    if (axes.brand && Object.hasOwn(brands, axes.brand))
      brand.value = axes.brand;
    themes(axes.theme ?? theme.value);
    draw();
  });

  const hidden = new Set((query.get("hide") ?? "").split(",")),
    check = (parent: Element, name: string, text: string, on: boolean) => {
      const box = create("label", parent),
        input = create("input", box, { type: "checkbox", name, checked: on });
      box.append(" ", create("span", box, {}, text));
      input.onchange = () => draw();
      return input;
    },
    narrowing = create("details", filters, {
      open: !!query.get("hide"),
    });
  create("summary", narrowing, {}, "示すものを絞る");
  const withOver = check(
      narrowing,
      "over",
      "確認・重ねた表示",
      !hidden.has("over"),
    ),
    withOutside = check(
      narrowing,
      "outside",
      "外への要求",
      !hidden.has("outside"),
    ),
    group = create("fieldset", narrowing, { className: "flowGrades" });
  create("legend", group, {}, "分かり方");
  const picked = new Map(
    (Object.keys(grades) as Grade[]).map((g) => {
      const input = check(group, `grade-${g}`, grades[g], !hidden.has(g));
      must(input.nextElementSibling).className = `flowGrade ${g}`;
      return [g, input] as const;
    }),
  );
  place.modes.setAttribute("aria-label", "画面遷移の見方");
  const buttons = new Map(
    (Object.keys(modes) as Mode[]).map((m) => {
      const b = create(
        "button",
        place.modes,
        {
          type: "button",
          title: leads[m],
          onclick: () => {
            sheet(undefined);
            turn(m);
          },
        },
        modes[m],
      );
      b.dataset.mode = m;
      return [m, b] as const;
    }),
  );
  /** いまの見方で、選んだ画面・規則を指す項目。 */
  const target = (): string | undefined =>
    mode === "control" ? rule : mode === "inside" ? scene : scene && view;
  function turn(to: Mode) {
    mode = to;
    draw();
    const id = target();
    // 絞り込みで図にない項目は選ばない。選ぶと、関係のない項目がすべて薄くなる。
    if (
      id &&
      drawn?.drawing.sections.some((s) => s.items.some((x) => x.id === id))
    ) {
      board.choose({ kind: "item", id }, true);
      board.show({ kind: "item", id });
      tell();
      place.tell();
    }
  }

  const fits = (x: { widths: readonly Width[] }) =>
      !x.widths.length || x.widths.includes(width.value as Width),
    words = (m: Item): string =>
      [
        m.by.label,
        m.by.at,
        label(m.from),
        ...[m, ...(m.relay ?? [])].flatMap((x) => [
          x.to,
          label(x.to),
          ...index.spelled(x.args ?? []),
          ...x.via.map(label),
        ]),
        ...(m.also ?? []).map((x) => `${x.label} ${x.value ?? ""}`),
        label(m.flow.id),
      ]
        .join("\n")
        .toLowerCase(),
    texts = new Map(all.map((m) => [m.id, words(m)]));
  const kindOf = (x: { kind: SceneKind }) =>
    (withOver.checked || !overlaid(x.kind)) &&
    (withOutside.disabled || withOutside.checked || !beyond(x.kind));
  /** 見本の所在。枠そのものは、中に置いた画面のうち最初のものを映した姿で示す。 */
  const preview: Scope["preview"] = (id) => {
    const own = book.samples[id]?.find((x) => x.alone),
      within =
        own || scenes.get(id)?.flow.kind !== "ui"
          ? undefined
          : index.families
              .flatMap((f) => (f.direct ? [f.root] : []))
              .flatMap((x) => book.samples[x] ?? [])
              .find((x) => !x.alone),
      sample = own ?? within;
    if (!sample) return;
    const url = new URL(sample.path, location.href);
    for (const [k, v] of [
      ["mode", "preview"],
      ["brand", brand.value],
      ["theme", theme.value],
    ] as const)
      if (v) url.searchParams.set(k, v);
    return { url: url.href, ...sheets[width.value as Width] };
  };
  /** 開いている見方か一覧を、切替に示す。 */
  function lit() {
    const open = [...flips].find(([k]) => !find(`#${k}`, root).hidden)?.[0];
    for (const [k, b] of [...buttons, ...flips])
      if (k === (open ?? mode)) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
  }
  function draw() {
    // 外への要求は行き先の画面を持たないので、画面の間と共通の制御では絞り込まない。
    withOutside.disabled = mode === "between" || mode === "control";
    const q = search.value.trim().toLowerCase(),
      said = (m: Item) => fits(m) && (!q || must(texts.get(m.id)).includes(q)),
      /** 枠での続きは、画面の側の要求とは別に、続きそのものの区分と幅で絞る。 */
      stays = (x: Outcome) => {
        const to = scenes.get(x.to);
        return (
          fits(x) && must(picked.get(x.grade)).checked && (!to || kindOf(to))
        );
      },
      moves = all.filter((m) => said(m) && stays(m));
    scope = {
      moves,
      passages: index.passages.filter((p) => said(p.item) && stays(p.as)),
      uses: (id) =>
        index
          .uses(id)
          .filter(
            (m) =>
              said(m) &&
              [m, ...(m.relay ?? [])].some(
                (x) => x.via.includes(id) && stays(x),
              ),
          ),
      view,
      fits,
      kinds: kindOf,
      matches: (id) =>
        !q ||
        `${id} ${label(id)}`.toLowerCase().includes(q) ||
        moves.some((m) => m.flow.id === id),
      preview,
    };
    lit();
    must(find(".cvBoard", root)).dataset.ground = ground.value;
    drawn = draw4[mode](scope);
    place.set(drawn.drawing);
    tell();
    remember();
  }
  /** キャンバスか一覧で選んだ。 */
  function select(now: Chosen | undefined) {
    if (now?.kind === "item") {
      if (rules.has(now.id)) rule = now.id;
      else if (mode !== "control") {
        // 画面の中では、移る先の画面を選んでも、見ている画面を替えない。
        if (mode !== "inside") view = must(viewIn(now.id));
        scene = now.id;
      }
    } else if (!now) {
      if (mode === "control") rule = undefined;
      else scene = undefined;
    }
    tell();
    place.tell();
    remember();
  }
  /** 選んだものの詳細。 */
  function tell() {
    const s = must(scope),
      { drawing, behind } = must(drawn),
      now = board.chosen;
    detail.replaceChildren();
    if (!now) {
      create("p", detail, { className: "flowLead" }, leads[mode]);
      if (mode === "inside") {
        d.scene(detail, view);
        panel.swaps(detail, view, s);
        d.listing(
          detail,
          "この画面の操作",
          s.moves.filter((m) => m.flow.id === view),
        );
        d.terms(detail, view);
      } else if (mode === "control") {
        const elsewhere = book.flows
          .filter((f) => f.kind === "screen" && f.id !== view)
          .flatMap((f) => f.rules)
          .filter((r) => s.uses(r.id).length).length;
        if (elsewhere)
          create(
            "p",
            detail,
            { className: "flowNote" },
            `ほかの画面が中で使う規則 ${elsewhere} 件は、その画面を選ぶと示します。`,
          );
      } else {
        panel.summary(detail, s);
        panel.table(detail, s);
        if (search.value.trim()) d.listing(detail, "言葉に合う操作", s.moves);
      }
      return;
    }
    if (now.kind === "link") {
      const link = must(drawing.links?.find((x) => x.id === now.id));
      panel.link(detail, link, drawing, behind.get(now.id) ?? []);
    } else if (now.kind === "section")
      panel.section(detail, now.id, drawing, s);
    else if (rules.has(now.id)) panel.rule(detail, now.id, s);
    else if (mode === "inside") {
      const mine = s.moves.filter((m) => m.flow.id === view);
      d.scene(detail, now.id);
      if (now.id === view) {
        panel.swaps(detail, view, s);
        d.listing(detail, "この画面の操作", mine);
        d.terms(detail, view);
        return;
      }
      d.listing(
        detail,
        "ここから始まる操作",
        mine.filter((m) => m.from === now.id),
      );
      d.listing(
        detail,
        "ここへ来る操作",
        mine.filter((m) => m.to === now.id),
      );
      d.terms(detail, view);
    } else if (viewOf(now.id) === now.id) {
      const row = create("p", detail, { className: "flowLinks" });
      create(
        "button",
        row,
        {
          type: "button",
          className: "flowJump",
          onclick: () => {
            view = now.id;
            scene = undefined;
            turn("inside");
          },
        },
        "この画面の中を見る",
      );
      panel.screen(detail, now.id, s);
    } else {
      d.scene(detail, now.id);
      d.listing(
        detail,
        "ここから始まる操作",
        s.moves.filter((m) => m.from === now.id),
      );
      d.listing(
        detail,
        "ここへ来る操作",
        s.moves.filter((m) => m.to === now.id),
      );
    }
  }
  function remember() {
    const set = (k: string, v: string) => {
      if (v) query.set(k, v);
      else query.delete(k);
    };
    set("mode", mode);
    set("scene", scene ?? (mode === "inside" ? view : ""));
    set("rule", rule ?? "");
    set("width", width.value);
    set("brand", brand.value);
    set("theme", theme.value);
    set("ground", ground.value === "light" ? "" : ground.value);
    set("q", search.value.trim());
    set(
      "hide",
      [
        ...(withOver.checked ? [] : ["over"]),
        ...(withOutside.checked ? [] : ["outside"]),
        ...[...picked].flatMap(([g, x]) => (x.checked ? [] : [g])),
      ].join(","),
    );
    history.replaceState(
      null,
      "",
      `${location.pathname}?${query}${location.hash}`,
    );
  }
  /** 場面・規則を、それを示す見方で開く。隠している種類も示す。 */
  function reveal(id: string) {
    const s = scenes.get(id);
    sheet(undefined);
    if (rules.has(id)) {
      const { flow: owner } = must(rules.get(id));
      // 画面が持つ規則は、その画面を選んだときだけ示す。枠の規則なら、選んだ画面を変えない。
      if (owner.kind === "screen" && owner.id !== view) {
        view = owner.id;
        scene = undefined;
      }
      rule = id;
      turn("control");
      return;
    }
    if (!s) return;
    if (!fits(s)) width.value = must(s.widths[0]);
    if (overlaid(s.kind)) withOver.checked = true;
    if (beyond(s.kind)) withOutside.checked = true;
    // いまの図にあれば、見方を替えずに示す。
    if (
      !drawn?.drawing.sections.some((x) => x.items.some((y) => y.id === id))
    ) {
      view = must(viewIn(id));
      scene = id;
      turn(id === view && mode === "between" ? "between" : "inside");
      return;
    }
    draw();
    board.choose({ kind: "item", id });
    board.show({ kind: "item", id });
  }
  /** 図の代わりに示す一覧。 */
  const notes = { messages: "確認・通知の一覧", limits: "決まらない所" },
    flips = new Map(
      (Object.keys(notes) as (keyof typeof notes)[]).map((k) => {
        const b = create(
          "button",
          place.modes,
          {
            type: "button",
            onclick: () => sheet(find(`#${k}`, root).hidden ? k : undefined),
          },
          notes[k],
        );
        b.dataset.sheet = k;
        return [k, b] as const;
      }),
    );
  function sheet(now: keyof typeof notes | undefined) {
    for (const k of flips.keys()) find(`#${k}`, root).hidden = k !== now;
    lit();
    const hash = now ? `#${now}` : "";
    if (location.hash !== hash)
      history.replaceState(null, "", `${location.pathname}?${query}${hash}`);
    if (now) find(`#${now}`, root).focus();
  }
  function messages() {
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
          if (!p.common || !x.alone)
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
  if (!limits.childNodes.length)
    limits.textContent = "読み取れなかった所はありません。";
  if (book.messages.length) messages();
  const sheets4 = () => {
    const at = location.hash.slice(1);
    sheet(
      Object.hasOwn(notes, at)
        ? (at as keyof typeof notes)
        : at && rows.querySelector(`[id="${CSS.escape(at)}"]`)
          ? "messages"
          : undefined,
    );
  };
  window.addEventListener("hashchange", sheets4);
  turn(mode);
  sheets4();
}
