/**
 * 試行の選択と比較。
 *
 * @responsibility 案・テーマ・ブランド・単体の切替、枠の条件、組立検証を扱う。案の数や名前は登録内容だけから決まる。
 * @trace ARCH-000003
 */
import { must } from "../../contracts/must.ts";
import {
  type Draft,
  mayReplace,
  readyMessage,
  watchDraft,
} from "../common/channel.ts";
import { chooseFrom } from "../common/choice.ts";
import { type Choices, cluster, create, field, find } from "../common/dom.ts";
import { type Axes, axesEvent, here, urlOf, usable } from "../common/index.ts";
import { bindPan, fitFrame, zooms } from "../common/stage.ts";
import {
  restoreViewport,
  type ViewportState,
  viewportField,
  viewportOf,
} from "../common/viewport.ts";
import { checkTrials, type Plan, type Trials } from "./catalog.ts";
import { describe } from "./notes.ts";
import { trialSettings } from "./settings.ts";

type Mode = "plan" | "theme" | "brand" | "single";
type Pick = ViewportState & {
  mode: Mode;
  brand: string;
  plan: string;
  theme: string;
  screen: string;
  data: string;
  layout: string;
  zoom: string;
  percent: number;
  first?: string | undefined;
  second?: string | undefined;
};
type Key =
  | "plan"
  | "brand"
  | "theme"
  | "screen"
  | "data"
  | "layout"
  | "first"
  | "second";
type Frame = Draft & { area: HTMLElement; box: HTMLElement; size: () => void };
type Assembly = Draft & { observer: ResizeObserver; update: () => void };
type Back = { state: Pick; y: number; pos: [number, number][] };
const modes: Readonly<Record<Mode, string>> = {
  plan: "案比較",
  theme: "テーマ比較",
  brand: "ブランド比較",
  single: "単体表示",
};
const first = (o: Choices) => Object.keys(o)[0] ?? "";
export function trials(root: HTMLElement): void {
  const bar = find(".trialTools", root),
    grid = find(".trialGrid", root),
    note = find(".trialNote", root),
    product = must(here).product;
  let u: Trials;
  try {
    u = checkTrials(
      JSON.parse(find("script.trialSources", root).textContent ?? ""),
    );
  } catch (e) {
    bar.replaceChildren();
    note.textContent = e instanceof Error ? e.message : String(e);
    return;
  }
  const query = new URLSearchParams(location.search),
    plans = u.plans,
    names: Choices = Object.fromEntries(plans.map((p) => [p.id, p.name])),
    themes = u.themes,
    available = usable(product);
  const defaults = (): Pick => ({
    mode: "plan",
    brand: product.defaultBrand,
    plan: plans[0]?.id ?? "",
    theme: first(themes),
    screen: first(u.screens),
    data: first(u.datasets),
    layout: "all",
    width: "desktop",
    custom: { w: 1440, h: 900 },
    zoom: "fit",
    percent: 100,
  });
  let st: Pick = {
      ...defaults(),
      ...restoreViewport(query),
      brand: query.get("brand") || product.defaultBrand,
      theme: chooseFrom(themes, query.get("theme"), first(themes)).value,
    },
    back: Back | null = null;
  const frames: Frame[] = [],
    assemblies: Assembly[] = [],
    conditions = new Map<string, string>();
  const allowRender = () => mayReplace([...frames, ...assemblies]);
  const tell = () =>
    window.dispatchEvent(new CustomEvent("sample-theme", { detail: st.theme }));
  const scale = () => (st.zoom === "custom" ? st.percent / 100 : st.zoom);
  function resize() {
    for (const f of frames) f.size();
    for (const item of assemblies) item.update();
  }
  function change(name: Key, value: string, target?: HTMLSelectElement) {
    if (!allowRender()) {
      if (target) target.value = st[name] ?? "";
      if (name === "theme") tell();
      return;
    }
    st[name] = value;
    if (name === "first" && st.second === value) delete st.second;
    render();
    if (name === "theme") tell();
    if (target)
      bar
        .querySelector<HTMLElement>(`[name="${name}"]`)
        ?.focus({ preventScroll: true });
  }
  function switchMode(mode: Mode, pick?: Pick) {
    if (mode === st.mode || !allowRender()) return;
    const saved = back?.state.mode === mode ? back : null;
    if (saved) {
      st = saved.state;
      back = null;
    } else {
      back =
        mode === "single" && pick
          ? {
              state: { ...st },
              y: scrollY,
              pos: frames.map((f) => [f.area.scrollLeft, f.area.scrollTop]),
            }
          : null;
      st = { ...(pick ?? st), mode };
      delete st.first;
      delete st.second;
    }
    render();
    bar
      .querySelector<HTMLElement>('[aria-selected="true"]')
      ?.focus({ preventScroll: true });
    if (saved) {
      frames.forEach((f, i) => {
        f.area.scrollTo(...(saved.pos[i] ?? [0, 0]));
      });
      window.scrollTo(0, saved.y);
    } else if (pick) bar.scrollIntoView({ block: "start" });
  }
  const supported = (plan: Plan | undefined) =>
    plan?.brands ?? [product.defaultBrand];
  const subset = (list: readonly (Plan | undefined)[]): Choices =>
    Object.fromEntries(
      Object.entries(available).filter(([id]) =>
        list.every((p) => supported(p).includes(id)),
      ),
    );
  // 選定後の組立検証。試行の対象・案・比較軸には加えない。
  function mountAssembly(group: HTMLDetailsElement) {
    const target = find(".assembly-pair", group);
    target.replaceChildren();
    group.hidden = st.mode === "theme";
    const mount = () => {
      if (group.hidden || !group.open || target.childElementCount) return;
      if (!(group.dataset.datasets?.split(" ") ?? []).includes(st.data)) {
        create(
          "p",
          target,
          {},
          "この検証データは組立未対応です。共通の検証データセットを変更してください。",
        );
        return;
      }
      for (const link of group.querySelectorAll<HTMLAnchorElement>(
        "a[data-example]",
      )) {
        const url = new URL(link.href),
          name = link.textContent ?? "";
        url.searchParams.set("theme", st.theme);
        url.searchParams.set("data", st.data);
        const box = create("section", target, { className: "viewer" }),
          head = create("div", box, { className: "controls" });
        create("strong", head, {}, `${name} · ${themes[st.theme]}`);
        const pan = create("button", head, { type: "button" }, "Pan");
        create(
          "a",
          head,
          { href: url.href, target: "_blank", rel: "noopener" },
          "別タブ ↗",
        );
        const output = create("small", head),
          area = create("div", box, {
            className: "stage",
            tabIndex: 0,
            ariaLabel: name,
          }),
          paper = create("div", area, { className: "paper" }),
          frame = create("iframe", paper, { title: name, src: url.href });
        bindPan(area, pan);
        const update = () =>
            fitFrame(
              area,
              paper,
              frame,
              output,
              viewportOf(st.width, st.custom),
              scale(),
            ),
          observer = new ResizeObserver(update);
        observer.observe(area);
        assemblies.push({ observer, update, ...watchDraft(frame, name) });
      }
    };
    group.ontoggle = mount;
    mount();
  }
  function render() {
    for (const f of frames.splice(0)) f.stop();
    for (const item of assemblies.splice(0)) {
      item.observer.disconnect();
      item.stop();
    }
    bar.replaceChildren();
    grid.replaceChildren();
    note.replaceChildren();
    const selected = plans.find((p) => p.id === st.plan),
      common = subset(plans);
    let brand = subset(st.mode === "plan" ? plans : [selected]);
    const possible: Record<Mode, boolean> = {
      plan: plans.length > 1 && Object.keys(common).length > 0,
      theme: Object.keys(themes).length > 1,
      brand: Object.keys(subset([selected])).length > 1,
      single: true,
    };
    if (!possible[st.mode]) {
      note.textContent =
        "共通の比較候補が不足しているため単体表示に戻りました。";
      st.mode = "single";
      brand = subset([selected]);
    }
    st.brand = chooseFrom(brand, st.brand, product.defaultBrand).value;
    const single = st.mode === "single",
      options: Choices =
        st.mode === "plan"
          ? names
          : st.mode === "theme"
            ? themes
            : st.mode === "brand"
              ? brand
              : {};
    for (const group of root.querySelectorAll<HTMLDetailsElement>(
      "details[data-assembly]",
    ))
      mountAssembly(group);
    for (const section of root.querySelectorAll<HTMLElement>(".trialRecord")) {
      const { log } = section.dataset;
      section.hidden = log ? !single || log !== st.plan : st.mode !== "plan";
    }
    const missing: string[] = [];
    function select(
      row: Element,
      key: Key,
      label: string,
      values: Choices,
      fixed = "",
    ) {
      const n = Object.keys(values).length;
      if (!n) missing.push(label);
      const shown = !n
        ? { "": key === "brand" ? "利用できる設定がありません" : "未登録" }
        : fixed
          ? { "": fixed }
          : values;
      const el = field(row, key, label, shown, st[key], () =>
        change(key, el.value, el),
      );
      el.disabled = n < 2 || !!fixed;
      return el;
    }
    const head = cluster(bar, "subject", "対象とモード");
    field(
      head,
      "unit",
      "対象",
      { [u.id]: `${u.id}：${u.name}` },
      u.id,
      () => {},
    );
    const tabs = create("div", head, {
      className: "modeTabs",
      role: "tablist",
      ariaLabel: "表示モード",
    });
    for (const [id, name] of Object.entries(modes) as [Mode, string][]) {
      const tab = create(
        "button",
        tabs,
        {
          type: "button",
          role: "tab",
          tabIndex: id === st.mode ? 0 : -1,
          disabled: !possible[id],
          onclick: () => switchMode(id),
        },
        name,
      );
      tab.setAttribute("aria-selected", String(st.mode === id));
      tab.onkeydown = (e) => {
        const keys = (Object.keys(modes) as Mode[]).filter((k) => possible[k]),
          i = keys.indexOf(id);
        const next = (
          {
            ArrowLeft: (i + keys.length - 1) % keys.length,
            ArrowRight: (i + 1) % keys.length,
            Home: 0,
            End: keys.length - 1,
          } as Record<string, number>
        )[e.key];
        if (next !== undefined) {
          e.preventDefault();
          switchMode(must(keys[next]));
        }
      };
    }
    const row = cluster(bar, "conditions", "プレビュー条件"),
      remark = (text: string) => create("small", row, {}, text);
    select(
      row,
      "plan",
      "案",
      names,
      st.mode === "plan" && plans.length > 1 ? "全案" : "",
    );
    select(
      row,
      "brand",
      "ブランド",
      brand,
      st.mode === "brand" ? "全ブランド" : "",
    );
    select(
      row,
      "theme",
      "テーマ",
      themes,
      st.mode === "theme" ? "全テーマ" : "",
    );
    select(row, "screen", "画面", u.screens);
    select(row, "data", "検証データセット", u.datasets);
    if (!possible.theme) remark("テーマ比較には2件以上必要です");
    if (plans.length === 1) remark("案比較には2案以上必要です");
    if (plans.length > 1 && !possible.plan)
      remark("全案に共通のブランドがありません。単体で案を選んでください。");
    if (!possible.brand && st.brand)
      remark(
        supported(selected).length === 1
          ? "この試行はブランド固定"
          : "ブランド比較には2件以上必要です",
      );
    const control = cluster(bar, "position", "表示操作");
    let keys = single ? [] : Object.keys(options);
    const lay = select(
      control,
      "layout",
      "並べ方",
      keys.length > 2 ? { all: "すべて", pair: "2つ選ぶ" } : { all: "すべて" },
      single ? "適用なし" : "",
    );
    if (!lay.disabled && st.layout === "pair") {
      const pair = cluster(control, "pair", "並べ方の指定");
      if (!st.first || !keys.includes(st.first)) st.first = must(keys[0]);
      const rest: Record<string, string> = { ...options };
      delete rest[st.first];
      if (!st.second || !Object.hasOwn(rest, st.second))
        st.second = first(rest);
      select(pair, "first", "左", options);
      select(pair, "second", "右", rest);
      keys = [st.first, st.second];
    }
    const width = viewportField(control, st, resize),
      zoom = field(
        control,
        "zoom",
        "倍率",
        { ...zooms, custom: "指定" },
        st.zoom,
        updateZoom,
      );
    const custom = create(
        "label",
        control,
        { hidden: st.zoom !== "custom" },
        "％",
      ),
      percent = create("input", custom, {
        type: "number",
        min: "10",
        max: "300",
        required: true,
        value: String(st.percent),
        ariaLabel: "倍率（10〜300%）",
        onchange: updateZoom,
      });
    function updateZoom() {
      custom.hidden = zoom.value !== "custom";
      if (!custom.hidden && !percent.checkValidity()) {
        percent.reportValidity();
        return;
      }
      st.zoom = zoom.value;
      st.percent = Number(percent.value) || 100;
      resize();
    }
    create(
      "button",
      control,
      {
        type: "button",
        onclick: () => {
          if (!allowRender()) return;
          conditions.clear();
          st = defaults();
          back = null;
          // 単独で開いたページの指定も外し、読み直したときに初期化の前へ戻らないようにする。
          if (location.search && !query.has("embed"))
            history.replaceState(
              history.state,
              "",
              location.pathname + location.hash,
            );
          render();
          tell();
          window.scrollTo(0, 0);
        },
      },
      "初期化",
    );
    if (missing.length) {
      note.textContent = `${missing.join("・")}が未登録です。`;
      width.disabled = zoom.disabled = true;
      return;
    }
    const picks = single ? [st] : keys.map((id) => ({ ...st, [st.mode]: id }));
    grid.dataset.count = String(picks.length);
    let unsupported = false;
    for (const pick of picks) {
      const plan = must(plans.find((p) => p.id === pick.plan));
      if (!show(pick, plan, single)) unsupported = true;
      if (single) describe(grid, u, plan, urlOf(product.base));
    }
    if (unsupported && st.data !== first(u.datasets)) {
      note.textContent =
        u.screens[st.screen] +
        " で「" +
        u.datasets[st.data] +
        "」を表示できない枠があります。";
      create(
        "button",
        note,
        {
          onclick: () => {
            if (!allowRender()) return;
            st.data = first(u.datasets);
            render();
          },
        },
        "標準に戻す",
      );
    }
  }
  function show(
    pick: Pick,
    plan: Plan,
    single: boolean,
    replace?: HTMLElement,
  ): boolean {
    const entry = plan.previews[pick.screen],
      scene = typeof entry === "string" ? entry : entry?.[pick.data],
      name = `${plan.name} · ${themes[pick.theme]}`;
    const box = create("section", grid, { className: "viewer" });
    replace?.replaceWith(box);
    const row = create("div", box, { className: "caption" }),
      title = create("div", row, { className: "trialTitle" });
    create(
      "h2",
      title,
      {},
      (st.mode === "brand"
        ? available[pick.brand]
        : st.mode === "theme"
          ? themes[pick.theme]
          : plan.name) ?? "",
    );
    if (single && plan.revision)
      create("small", title, {}, `試行版 ${plan.revision}`);
    const actions = create("div", row, { className: "controls" }),
      failure = (why: string) =>
        create("p", box, { className: "unavailable", role: "status" }, why);
    // データセットを戻しても、この案には画面自体がない。
    if (entry === undefined) {
      failure("画面無し");
      return true;
    }
    if (!single)
      create(
        "button",
        actions,
        { onclick: () => switchMode("single", pick) },
        "単体表示",
      );
    if (!scene) {
      failure(
        (scene === null ? "該当なし" : "未試作") +
          "　" +
          u.screens[pick.screen] +
          " / " +
          u.datasets[pick.data] +
          " はこの案に" +
          (scene === null ? "該当しません。" : "登録されていません。"),
      );
      return false;
    }
    const url = new URL(plan.entry, location.href);
    url.searchParams.set("scene", scene);
    url.searchParams.set("data", pick.data);
    if ((plan.brands?.length ?? 0) > 1)
      url.searchParams.set("brand", pick.brand);
    url.searchParams.set("mode", "preview");
    url.searchParams.set("theme", pick.theme);
    const pan = create("button", actions, { type: "button" }, "Pan"),
      key = url.href,
      launch = new URL(url);
    if (conditions.has(key)) launch.search = must(conditions.get(key));
    const open = create(
      "a",
      actions,
      {
        href: launch.href,
        target: "_blank",
        rel: "noopener",
        ariaLabel: `${name} を別タブで開く`,
      },
      "別タブ ↗",
    );
    const area = create("div", box, {
        className: "stage",
        tabIndex: 0,
        ariaLabel: name,
      }),
      paper = create("div", area, { className: "paper" }),
      output = create("output", box),
      frame = create("iframe", paper, {
        title: `${name} ${u.screens[pick.screen]}`,
      });
    bindPan(area, pan);
    const size = () =>
      fitFrame(
        area,
        paper,
        frame,
        output,
        viewportOf(st.width, st.custom),
        scale(),
      );
    // file: の埋め込みでは読込エラーでも load が届く。対象自身の起動通知を照合する。
    let problem: HTMLElement | undefined;
    const timer = setTimeout(() => {
      if (problem) return;
      area.hidden = output.hidden = pan.disabled = true;
      problem = failure(
        "読込失敗　試作の起動を確認できません。別タブで確認してください。",
      );
    }, 8000);
    function ready(e: MessageEvent) {
      if (e.source !== frame.contentWindow || e.data !== readyMessage) return;
      clearTimeout(timer);
      problem?.remove();
      area.hidden = output.hidden = pan.disabled = false;
      window.removeEventListener("message", ready);
      settings.connect();
      size();
    }
    const settings = trialSettings({
      frame,
      box,
      pan,
      open,
      name,
      url,
      save: (search) => conditions.set(key, search),
      reset() {
        if (!mayReplace([item])) return;
        conditions.delete(key);
        item.stop();
        const index = frames.indexOf(item);
        show(pick, plan, single, box);
        frames[index]?.area.focus({ preventScroll: true });
      },
    });
    const observer = new ResizeObserver(size);
    const item: Frame = {
      area,
      size,
      box,
      name,
      dirty: settings.dirty,
      stop() {
        settings.stop();
        clearTimeout(timer);
        window.removeEventListener("message", ready);
        observer.disconnect();
      },
    };
    window.addEventListener("message", ready);
    frame.src = launch.href;
    observer.observe(area);
    size();
    const at = replace ? frames.findIndex((f) => f.box === replace) : -1;
    if (at < 0) frames.push(item);
    else frames[at] = item;
    return true;
  }
  window.addEventListener(axesEvent, (e) => {
    const { brand, theme } = (e as CustomEvent<Axes>).detail;
    if (theme && theme !== st.theme && Object.hasOwn(themes, theme))
      change("theme", theme);
    if (
      brand &&
      brand !== st.brand &&
      Object.hasOwn(
        subset(
          st.mode === "plan" ? plans : [plans.find((p) => p.id === st.plan)],
        ),
        brand,
      )
    )
      change("brand", brand);
  });
  function reveal() {
    const target = location.hash
        ? document.getElementById(location.hash.slice(1))
        : null,
      box = target?.closest<HTMLDetailsElement>("details");
    if (box && !box.hidden) box.open = true;
    if (target) target.scrollIntoView({ block: "start" });
  }
  render();
  window.addEventListener("hashchange", reveal);
  reveal();
}
