/**
 * 画面定義の操作見本。
 *
 * @responsibility 定義の HTML が宣言した状態・データと、製品のブランド・テーマ・表示幅で見本を開く。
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
import {
  type Axes,
  axesEvent,
  here,
  themesOf,
  usable,
} from "../common/index.ts";
import { bindPan, fitFrame, zooms } from "../common/stage.ts";
import {
  restoreViewport,
  type ViewportState,
  viewportField,
  viewportOf,
} from "../common/viewport.ts";

type Fixed = "view" | "brand" | "theme" | "width" | "variant";
/** 見本が持つ条件は、名前を見本から受け取る。 */
type Axis = string;
type Choice = string;
type SampleAxis = {
  key: string;
  label: string;
  choices: Choices;
  live: boolean;
};
type Values = Record<Choice, string | undefined>;
type Setup = ViewportState & { values: Values };
type Stage = Draft & {
  viewport: ViewportState;
  values: () => Values;
  set: (key: Choice, value: string) => void;
};
const fixed: Readonly<Record<Fixed, string>> = {
  view: "表示",
  brand: "ブランド",
  theme: "テーマ",
  width: "表示幅",
  variant: "差分",
};
const query = new URLSearchParams(location.search);
/** 見本だけを開いたとき。閲覧用の説明を外し、選んだ条件を本文へ渡す。 */
function preview(main: HTMLElement, options: Partial<Record<Choice, Choices>>) {
  for (const [key, list] of Object.entries(options))
    main.dataset[key] = chooseFrom(
      must(list),
      query.get(key),
      key === "theme"
        ? must(must(here).product.brands[must(main.dataset.brand)]).defaultTheme
        : Object.keys(must(list))[0],
    ).value;
  document.querySelector(".doc")?.remove();
  main.hidden = false;
  if (parent !== window)
    addEventListener("load", () => parent.postMessage(readyMessage, "*"), {
      once: true,
    });
}
export function definition(main: HTMLElement): void {
  const product = must(here).product,
    brands = usable(product),
    brand = chooseFrom(brands, query.get("brand"), product.defaultBrand).value;
  const options: Partial<Record<Choice, Choices>> = {
      brand: brands,
      theme: themesOf(product, brand),
    },
    offered = JSON.parse(main.dataset.sampleAxes ?? "[]") as SampleAxis[],
    // 画面を作り直さずに渡せる条件。
    live = new Set(offered.filter((a) => a.live).map((a) => a.key)),
    labels: Record<Axis, string> = {
      ...fixed,
      ...Object.fromEntries(offered.map((a) => [a.key, a.label])),
    };
  for (const key of ["view", "variant"] as const) {
    const choices = main.dataset[`${key}Choices`];
    if (choices) options[key] = JSON.parse(choices) as Choices;
  }
  for (const a of offered) options[a.key] = a.choices;
  if (query.get("mode") === "preview") {
    preview(main, options);
    return;
  }
  const bar = find("#tools"),
    view = find("#views"),
    keys = Object.keys(options) as Choice[];
  const base: Setup = {
    ...restoreViewport(query),
    values: Object.fromEntries(
      keys.map((k) => [
        k,
        chooseFrom(
          must(options[k]),
          query.get(k),
          k === "brand"
            ? product.defaultBrand
            : k === "theme"
              ? must(product.brands[brand]).defaultTheme
              : Object.keys(must(options[k]))[0],
        ).value,
      ]),
    ),
  };
  const axes: Record<string, string> = { off: "比較しない" };
  for (const key of Object.keys(labels) as Axis[])
    if (key === "width" || Object.keys(options[key] ?? {}).length > 1)
      axes[key] = must(labels[key]);
  if (Object.keys(must(options.theme)).length > 2) axes.all = "全テーマ";
  // 置く側がなくても、画面だけで確かめられる。その理由と、ほかの製品の表示への道を示す。
  const alone = Object.keys(options.view ?? {}).length < 2,
    elsewhere = JSON.parse(main.dataset.elsewhere ?? "[]") as {
      name: string;
      path: string;
    }[],
    note = create("p", bar, { className: "note" });
  note.textContent =
    (alone && options.view
      ? "この製品には、この画面を配置する UI がないため、画面だけを表示します。"
      : "") +
    `${keys
      .filter((k) => !live.has(k))
      .map((k) => labels[k])
      .join(
        "・",
      )}を替えると、見本を最初から開き直します。入力の途中なら、先に確認します。${[
      labels.width,
      ...keys.filter((k) => live.has(k)).map((k) => labels[k]),
    ].join("・")}の変更では、入力を保ちます。`;
  for (const x of elsewhere) {
    note.append(" ");
    create("a", note, { href: x.path }, x.name);
  }
  let stages: Stage[] = [],
    active = "off";
  const compare = field(bar, "axis", "比較軸", axes, "off", () => {
    if (mayReplace(stages)) render();
    else compare.value = active;
  });
  for (const key of ["brand", "theme"] as const)
    if (Object.keys(must(options[key])).length === 1)
      create(
        "option",
        compare,
        { disabled: true, value: key },
        `${labels[key]}（1件のため比較不可）`,
      );
  const shared = create("div", bar, { className: "conditions" });
  create(
    "button",
    bar,
    {
      type: "button",
      onclick: () => {
        if (mayReplace(stages))
          location.replace(
            location.pathname + (query.has("embed") ? "?embed=1" : ""),
          );
      },
    },
    "初期化",
  );
  const tell = () => {
    for (const key of ["brand", "theme"] as const)
      window.dispatchEvent(
        new CustomEvent(`sample-${key}`, { detail: base.values[key] ?? "" }),
      );
  };
  function render() {
    // 比較に入る直前の条件を固定し、左右を別々に編集した値は基準へ逆流させない。
    const only = stages.length === 1 ? stages[0] : undefined;
    if (only && active === "off")
      Object.assign(base, {
        values: { ...base.values, ...only.values() },
        width: only.viewport.width,
        custom: only.viewport.custom,
      });
    active = compare.value;
    for (const item of stages) item.stop();
    view.replaceChildren();
    shared.replaceChildren();
    const missing = keys.filter((k) => !Object.keys(must(options[k])).length);
    if (missing.length) {
      for (const key of missing)
        field(
          view,
          key,
          must(labels[key]),
          { "": "利用できる設定がありません" },
          "",
          () => {},
        );
      return;
    }
    const axis = active === "off" ? null : (active as Axis | "all"),
      all = axis === "all";
    if (axis)
      for (const key of ["brand", "theme"] as const) {
        if (key === axis || (all && key === "theme")) continue;
        let applied = must(base.values[key]);
        const s = field(
          shared,
          key,
          must(labels[key]),
          must(options[key]),
          applied,
          () => {
            if (!mayReplace(stages)) {
              s.value = applied;
              return;
            }
            applied = s.value;
            for (const stage of stages) stage.set(key, applied);
          },
        );
      }
    shared.hidden = !shared.children.length;
    view.classList.toggle("pair", !!axis);
    view.classList.toggle("strip", all);
    const setups: Setup[] = all
      ? Object.keys(must(options.theme)).map((theme) => ({
          ...base,
          values: { ...base.values, theme },
        }))
      : axis
        ? (axis === "width"
            ? ["desktop", "mobile"]
            : Object.keys(must(options[axis as Choice]))
          )
            .slice(0, 2)
            .map((v) =>
              axis === "width"
                ? { ...base, width: v }
                : { ...base, values: { ...base.values, [axis]: v } },
            )
        : [{ ...base }];
    stages = setups.map((setup) =>
      stage(create("section", view, { className: "viewer" }), setup, axis),
    );
  }
  function stage(
    box: HTMLElement,
    initial: Setup,
    axis: Axis | "all" | null,
  ): Stage {
    const vp: ViewportState = { width: initial.width, custom: initial.custom },
      value: Values = { ...initial.values };
    const name = axis ? create("h2", box, { className: "viewName" }) : null,
      line = create("div", box, { className: "controls" });
    const conditions =
        axis === "all" ? null : cluster(line, "conditions", "見本条件"),
      position = cluster(line, "position", "表示操作");
    const selects = new Map<Choice, HTMLSelectElement>();
    if (conditions)
      for (const key of keys)
        if (!axis || axis === key) {
          const s = field(
            conditions,
            key,
            must(labels[key]),
            must(options[key]),
            value[key],
            () => pick(key, s.value),
          );
          selects.set(key, s);
        }
    if (!axis || axis === "width") viewportField(position, vp, size);
    const zoom = field(position, "zoom", "倍率", zooms, "fit", size);
    create(
      "button",
      position,
      {
        type: "button",
        onclick: () => {
          zoom.value = "1";
          size();
        },
      },
      "100%",
    );
    const pan = create("button", position, { type: "button" }, "Pan"),
      open = create(
        "a",
        position,
        { target: "_blank", rel: "noopener" },
        "全画面で開く ↗",
      ),
      readout = create("output", position);
    const area = create("div", box, {
        className: "stage",
        tabIndex: 0,
        ariaLabel: "見本。拡大時は矢印キーまたはPanで移動",
      }),
      paper = create("div", area, { className: "paper" }),
      frame = create("iframe", paper, { title: `${document.title} 見本` });
    bindPan(area, pan);
    const told = create("p", box, { className: "note" });
    told.setAttribute("role", "status");
    told.hidden = true;
    const guard = watchDraft(frame, document.title, (state) => {
      // 比べる条件をいまの表示が受けないとき、題だけが違う同じ画面を、違いとして読ませない。
      const inert =
        !!axis &&
        live.has(axis) &&
        !!state &&
        !state.fields.some((f) => f.id === axis);
      told.textContent = inert
        ? `いまの表示は「${labels[axis]}」を受けないため、この枠の題は画面の中身と一致しません。${value.view && value.view !== "single" ? "「比較しない」に戻し、「表示」を「画面だけ」にしてから比べてください。" : ""}`
        : (state?.hint ?? "");
      told.hidden = !told.textContent;
      // いまのデータで選べない条件は示さない。
      for (const [key, s] of selects)
        if (live.has(key) && state && s.parentElement)
          s.parentElement.hidden = !state.fields.some((f) => f.id === key);
    });
    if (offered.length)
      create(
        "button",
        position,
        {
          type: "button",
          onclick: () => {
            if (mayReplace([guard]) && !guard.send({ action: "reset" }))
              refresh();
          },
        },
        "見本を初期化",
      );
    function size() {
      fitFrame(
        area,
        paper,
        frame,
        readout,
        viewportOf(vp.width, vp.custom),
        zoom.value,
      );
    }
    function refresh() {
      if (name)
        name.textContent =
          (must(options.theme)[value.theme ?? ""] ?? "") +
          (axis === "all" || axis === "theme"
            ? ""
            : " · " +
              (axis === "width"
                ? viewportOf(vp.width, vp.custom).name
                : options[axis as Choice]?.[value[axis as Choice] ?? ""]));
      frame.src = open.href = address();
      area.scrollTo(0, 0);
      size();
    }
    function address(): string {
      const url = new URL(location.pathname, location.href);
      url.searchParams.set("mode", "preview");
      for (const key of keys)
        if (value[key]) url.searchParams.set(key, value[key]);
      // 文言のロケールは、画面の見せ方の選択とは別に、アドレスの指定を中へ渡す。
      const locale = query.get("locale");
      if (locale) url.searchParams.set("locale", locale);
      return url.href;
    }
    function pick(key: Choice, next: string) {
      const select = selects.get(key);
      if (live.has(key) && guard.send({ values: { [key]: next } })) {
        value[key] = next;
        if (!axis) Object.assign(base.values, value);
        open.href = address();
        return;
      }
      if (!mayReplace([guard])) {
        if (select) select.value = must(value[key]);
        if (!axis) tell();
        return;
      }
      value[key] = next;
      if (select) select.value = next;
      // ブランドによって持つテーマが変わる。ない組み合わせは既定へ戻す。
      if (key === "brand") {
        options.theme = themesOf(product, next);
        value.theme = chooseFrom(
          options.theme,
          value.theme,
          must(product.brands[next]).defaultTheme,
        ).value;
        const themes = selects.get("theme");
        if (themes) {
          themes.replaceChildren(
            ...Object.entries(options.theme).map(([k, v]) => new Option(v, k)),
          );
          themes.value = value.theme;
        }
      }
      if (!axis) {
        Object.assign(base.values, value);
        if (key === "brand" || key === "theme") tell();
      }
      refresh();
    }
    const observer = new ResizeObserver(size);
    observer.observe(area);
    refresh();
    return {
      ...guard,
      viewport: vp,
      values: () => value,
      set(key, next) {
        value[key] = next;
        const s = selects.get(key);
        if (s) s.value = next;
        refresh();
      },
      stop() {
        guard.stop();
        observer.disconnect();
      },
    };
  }
  window.addEventListener(axesEvent, (e) => {
    const wanted = (e as CustomEvent<Axes>).detail,
      next = (["brand", "theme"] as const).filter(
        (k) =>
          wanted[k] &&
          wanted[k] !== base.values[k] &&
          (k === "theme" || Object.hasOwn(brands, wanted[k])),
      );
    if (!next.length) return;
    if (!mayReplace(stages)) {
      tell();
      return;
    }
    for (const key of next)
      if (key === "brand") {
        base.values.brand = must(wanted.brand);
        options.theme = themesOf(product, base.values.brand);
      }
    if (wanted.theme)
      base.values.theme = chooseFrom(
        must(options.theme),
        wanted.theme,
        must(product.brands[must(base.values.brand)]).defaultTheme,
      ).value;
    // 基準を変えてから描き直す。いまの枠の値で上書きしないよう、先に枠を外す。
    for (const item of stages) item.stop();
    stages = [];
    render();
    tell();
  });
  render();
}
