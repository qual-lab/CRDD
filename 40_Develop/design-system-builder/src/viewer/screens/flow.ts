/**
 * 画面遷移と Message の一覧の表示。
 *
 * @responsibility 四つの見方・選んだ画面・絞り込みを持ち、切り替えても保つ。確認・通知と、定義だけでは決まらない所の一覧も示す。関係を足したり消したりしない。
 * @trace ARCH-000003
 */
import { must } from "../../contracts/must.ts";
import type { Grade, Outcome, Width } from "../../flow/model.ts";
import { create, field, find } from "../common/dom.ts";
import { type FlowPage, grades, indexOf, type Item } from "./flow-book.ts";
import { details, widthNames } from "./flow-entry.ts";
import { maps, type Scope } from "./flow-map.ts";

const modes = {
  whole: "全体",
  between: "画面の間",
  control: "共通の制御",
  inside: "画面の中",
} as const;
type Mode = keyof typeof modes;
const leads: Readonly<Record<Mode, string>> = {
  whole: "どんな画面があり、それぞれにいくつの場面と操作があるかを示します。",
  between:
    "選んだ画面に出入りする移動です。行き先を持たない外への要求は「画面の中」で示します。共通の規則で枠のどこからでも移れるものは、規則として一つにまとめ、個別の操作とは分けて示します。",
  control:
    "いくつもの操作が通る、移動の入口・離れる前の確認・後始末です。行き先の組み合わせへは広げず、規則を一度だけ示します。",
  inside:
    "選んだ画面の中の場面と、その間の移動です。囲みの中へ入る移動は囲みで分かるため、線を引きません。",
};
const tidy = (id: string) => encodeURIComponent(id).replaceAll("%", "_");
export function flow(root: HTMLElement): void {
  const book = JSON.parse(
      find("script.flowData", root).textContent ?? "",
    ) as FlowPage,
    index = indexOf(book),
    { scenes, rules, moves: all, label, trail, viewOf } = index,
    [tabs, tools, board, detail, list, limits, rows] = [
      "modes",
      "tools",
      "board",
      "detail",
      "list",
      "limits",
      "messages",
    ].map((x) => find(`[data-flow-${x}]`, root)) as [
      HTMLElement,
      HTMLElement,
      HTMLElement,
      HTMLElement,
      HTMLElement,
      HTMLElement,
      HTMLElement,
    ],
    query = new URLSearchParams(location.search),
    d = details(index, (id) => reveal(id)),
    { jump, line } = d,
    map = maps(index, d);

  // 見方・選択・絞り込み。URL に残し、見方を替えても保つ。
  const start = must(book.flows.find((f) => f.kind === "ui") ?? book.flows[0]),
    asked = query.get("scene") ?? "",
    // 規則は、選んだ画面・場面とは別に覚える。古い URL は、規則を scene に持つ。
    ruled = [query.get("rule") ?? "", asked].find((x) => rules.has(x));
  let scene: string | undefined = scenes.has(asked) ? asked : undefined,
    rule = ruled,
    view = (scene && viewIn(scene)) ?? (rule && viewIn(rule)) ?? start.id,
    mode: Mode = Object.hasOwn(modes, query.get("mode") ?? "")
      ? (query.get("mode") as Mode)
      : scene
        ? "inside"
        : rule
          ? "control"
          : "whole";
  function viewIn(id: string): string | undefined {
    return rules.get(id)?.flow.id ?? viewOf(id);
  }
  const opened = new Set<string>(book.flows.map((f) => f.id)),
    /** 開いている規則。 */
    unfolded = new Set<string>(rule ? [rule] : []);
  const open = (id: string) => {
    for (const x of trail(id)) opened.add(x);
  };
  if (scene) open(scene);
  // 画面そのものは、中の場面を選んでいない姿として示す。
  if (scene === view) scene = undefined;

  const search = create("input", create("label", tools, {}, "言葉で絞り込む"), {
      type: "search",
      name: "q",
      value: query.get("q") ?? "",
      placeholder: "画面・操作・渡す値",
      oninput: () => draw(),
    }),
    width = field(
      tools,
      "width",
      "表示幅",
      { wide: widthNames.wide, narrow: widthNames.narrow },
      query.get("width") ?? "wide",
      () => draw(),
    ),
    check = (parent: Element, name: string, text: string, on: boolean) => {
      const box = create("label", parent),
        input = create("input", box, { type: "checkbox", name, checked: on });
      box.append(" ", create("span", box, {}, text));
      input.onchange = () => draw();
      return input;
    },
    hidden = new Set((query.get("hide") ?? "").split(",")),
    withOver = check(tools, "over", "確認・重ねた表示", !hidden.has("over")),
    withOutside = check(tools, "outside", "外への要求", !hidden.has("outside")),
    group = create("fieldset", tools, { className: "flowGrades" });
  create("legend", group, {}, "分かり方");
  const chosen = new Map(
    (Object.keys(grades) as Grade[]).map((g) => {
      const input = check(group, `grade-${g}`, grades[g], !hidden.has(g));
      must(input.nextElementSibling).className = `flowGrade ${g}`;
      return [g, input] as const;
    }),
  );
  const buttons = new Map(
    (Object.keys(modes) as Mode[]).map((m) => {
      const b = create(
        "button",
        tabs,
        { type: "button", onclick: () => turn(m) },
        modes[m],
      );
      b.dataset.mode = m;
      return [m, b] as const;
    }),
  );
  function turn(to: Mode) {
    mode = to;
    draw();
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
  const kindOf = (x: { kind: string }) =>
    (withOver.checked || !/^(?:overlay|message)$/.test(x.kind)) &&
    (withOutside.disabled ||
      withOutside.checked ||
      !/^(?:outside|entry)$/.test(x.kind));
  function draw() {
    // 外への要求は行き先の画面を持たないので、画面の間と共通の制御では絞り込まない。
    withOutside.disabled = mode === "between" || mode === "control";
    const q = search.value.trim().toLowerCase(),
      said = (m: Item) => fits(m) && (!q || must(texts.get(m.id)).includes(q)),
      /** 枠での続きは、画面の側の要求とは別に、続きそのものの区分と幅で絞る。 */
      stays = (x: Outcome) => {
        const to = scenes.get(x.to);
        return (
          fits(x) && must(chosen.get(x.grade)).checked && (!to || kindOf(to))
        );
      },
      moves = all.filter((m) => said(m) && stays(m)),
      scope: Scope = {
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
        scene,
        fits,
        kinds: kindOf,
        matches: (id) =>
          !q ||
          `${id} ${label(id)}`.toLowerCase().includes(q) ||
          moves.some((m) => m.flow.id === id),
        opened,
        unfolded,
        fold: (id, on) => {
          // 描き直しで開いたままになる規則も知らせてくる。新しく開いたものだけを覚える。
          if (on && !unfolded.has(id)) {
            unfolded.add(id);
            rule = id;
          } else if (!on) {
            unfolded.delete(id);
            if (rule === id) rule = undefined;
          }
          remember();
        },
        pick,
        redraw: draw,
      };
    for (const x of [board, detail, list]) x.replaceChildren();
    for (const [m, b] of buttons)
      if (m === mode) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    create("p", board, { className: "flowLead" }, leads[mode]);
    let here = scene;
    if (mode === "whole") {
      map.whole(board, scope);
      if (q) d.listing(list, "言葉に合う操作", moves);
    } else if (mode === "between")
      d.listing(list, "この画面に出入りする操作", map.between(board, scope));
    else if (mode === "control") map.control(board, scope);
    else {
      const { chosen: on, items } = map.inside(board, scope);
      here = on;
      d.listing(list, on ? "選んだ場面の操作" : "この画面の操作", items);
    }
    if (mode !== "control") {
      d.scene(detail, mode === "inside" ? (here ?? view) : view);
      if (mode === "inside") d.terms(list, view);
    }
    remember();
  }
  function remember() {
    const set = (k: string, v: string) => {
      if (v) query.set(k, v);
      else query.delete(k);
    };
    set("mode", mode);
    set("scene", scene ?? view);
    set("rule", rule ?? "");
    set("width", width.value);
    set("q", search.value.trim());
    set(
      "hide",
      [
        ...(withOver.checked ? [] : ["over"]),
        ...(withOutside.checked ? [] : ["outside"]),
        ...[...chosen].flatMap(([g, x]) => (x.checked ? [] : [g])),
      ].join(","),
    );
    history.replaceState(null, "", `${location.pathname}?${query}`);
  }
  function pick(id: string) {
    if (rules.has(id)) {
      reveal(id);
      return;
    }
    const to = must(viewIn(id));
    scene = id === scene || id === to ? undefined : id;
    view = to;
    open(id);
    draw();
    board
      .querySelector<HTMLElement>(`[data-pick="${CSS.escape(id)}"]`)
      ?.focus({ preventScroll: true });
  }
  /** 場面・規則を、それを示す見方で開く。隠している種類も示す。 */
  function reveal(id: string) {
    const s = scenes.get(id);
    if (rules.has(id)) {
      const { flow: owner } = must(rules.get(id));
      // 画面が持つ規則は、その画面を選んだときだけ示す。枠の規則なら、選んだ画面を変えない。
      if (owner.kind === "screen" && owner.id !== view) {
        view = owner.id;
        scene = undefined;
      }
      rule = id;
      unfolded.add(id);
      mode = "control";
    } else {
      if (!s) return;
      view = must(viewIn(id));
      scene = id === view ? undefined : id;
      if (s && !fits(s)) width.value = must(s.widths[0]);
      if (s && /^(?:overlay|message)$/.test(s.kind)) withOver.checked = true;
      if (s && /^(?:outside|entry)$/.test(s.kind)) withOutside.checked = true;
      if (mode === "whole" || mode === "control" || scene) mode = "inside";
      open(id);
    }
    draw();
    const at = ["scene", "pick"]
      .map((x) =>
        board.querySelector<HTMLElement>(`[data-${x}="${CSS.escape(id)}"]`),
      )
      .find((x) => x);
    at?.scrollIntoView({ block: "center", inline: "center" });
    (at?.matches("button")
      ? at
      : at?.querySelector<HTMLElement>("summary,button")
    )?.focus({ preventScroll: true });
  }
  function tell() {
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
  if (!limits.childNodes.length)
    limits.textContent = "読み取れなかった所はありません。";
  if (book.messages.length) tell();
  draw();
}
