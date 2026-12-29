/**
 * 表示幅の既定値。
 *
 * @responsibility 見本を確かめるための代表の大きさ（CSS px）で、Breakpoint ではない（Guidelines の「レスポンシブ設計」）。
 * @trace ARCH-000003
 */
import { must } from "../../contracts/must.ts";
import { create, field } from "./dom.ts";
export type Viewport = {
  name: string;
  w: number;
  h: number;
  env?: string;
  purpose?: string;
};
export const viewports: Readonly<Record<string, Viewport>> = {
  "desktop-wide": {
    name: "Desktop Wide",
    w: 1920,
    h: 1080,
    env: "大きな外部モニター",
    purpose: "広い画面で行の長さと余白が間延びしないか",
  },
  desktop: {
    name: "Desktop",
    w: 1440,
    h: 900,
    env: "一般的なデスクトップ・ノートPC",
    purpose: "標準の見え方",
  },
  laptop: {
    name: "Laptop",
    w: 1280,
    h: 640,
    env: "小さめのノートPC・高さの低い窓",
    purpose: "高さが低いときに主要な操作が隠れないか",
  },
  "tablet-landscape": {
    name: "Tablet Landscape",
    w: 1024,
    h: 768,
    env: "タブレットの横向き・狭い窓",
    purpose: "広い画面の構成を保てるか",
  },
  "tablet-portrait": {
    name: "Tablet Portrait",
    w: 768,
    h: 1024,
    env: "タブレットの縦向き",
    purpose: "狭い幅の方法へ切り替わるか",
  },
  "mobile-large": {
    name: "Mobile Large",
    w: 430,
    h: 932,
    env: "大きめのスマートフォン",
    purpose: "狭い幅で一つの領域を読めるか",
  },
  mobile: {
    name: "Mobile",
    w: 390,
    h: 844,
    env: "標準的なスマートフォン",
    purpose: "狭い幅の標準の見え方",
  },
  "mobile-compact": {
    name: "Mobile Compact",
    w: 360,
    h: 800,
    env: "小さめのスマートフォン",
    purpose: "既定で最も狭い幅で省略・はみ出しがないか",
  },
};
export const customLimit = { w: [320, 3840], h: [320, 2160] } as const;
const widths = {
  ...Object.fromEntries(
    Object.entries(viewports).map(([k, v]) => [
      k,
      `${v.name} · ${v.w} × ${v.h}`,
    ]),
  ),
  custom: "Custom（数値で指定）",
};
export type Size = { w: number; h: number };
export type ViewportState = { width: string; custom: Size };
export const viewportOf = (width: string, custom: Size): Viewport =>
  viewports[width] ?? { name: "Custom", w: custom.w, h: custom.h };
/** URL の width は既定値の名前か幅の数値。既定値と同じ幅の数値はその既定値、ない数値は Custom として開き、高さは height（既定 900）。 */
export function restoreViewport(params: URLSearchParams): ViewportState {
  const width = params.get("width") ?? "",
    w = Number(width),
    h = Number(params.get("height"));
  const within = (n: number, [min, max]: readonly [number, number]) =>
    Number.isInteger(n) && n >= min && n <= max;
  const preset = Object.hasOwn(viewports, width)
    ? width
    : Object.keys(viewports).find(
        (k) => String(must(viewports[k]).w) === width,
      );
  if (preset)
    return {
      width: preset,
      custom: { w: must(viewports[preset]).w, h: must(viewports[preset]).h },
    };
  if (within(w, customLimit.w))
    return {
      width: "custom",
      custom: { w, h: within(h, customLimit.h) ? h : 900 },
    };
  return { width: "desktop", custom: { w: 1440, h: 900 } };
}
/** 表示幅の選択。Custom のときだけ幅と高さの数値の欄を出す。数値の欄は表示幅の一部で、操作の項目を増やさない。 */
export function viewportField(
  row: Element,
  state: ViewportState,
  change: () => void,
): { readonly value: string; disabled: boolean } {
  const select = field(row, "width", "表示幅", widths, state.width, update);
  const box = create("span", row, {
    className: "customSize",
    hidden: state.width !== "custom",
  });
  const input = (label: string, key: "w" | "h") =>
    create("input", create("label", box, {}, label), {
      type: "number",
      step: "1",
      min: String(customLimit[key][0]),
      max: String(customLimit[key][1]),
      required: true,
      value: String(state.custom[key]),
      ariaLabel: `表示の${label}（${customLimit[key].join("〜")}px）`,
      onchange: update,
    });
  const w = input("幅", "w"),
    h = input("高さ", "h"),
    about = create("small", row, { className: "viewportNote" });
  function describe() {
    const v = viewports[select.value];
    about.textContent = v
      ? `想定：${v.env}／確認：${v.purpose}`
      : "幅と高さを CSS px で指定";
    select.title = about.textContent;
  }
  function update(event: Event) {
    const before = viewports[state.width];
    if (event.target === select && select.value === "custom" && before) {
      w.value = String(before.w);
      h.value = String(before.h);
    }
    box.hidden = select.value !== "custom";
    describe();
    if (!box.hidden)
      for (const n of [w, h])
        if (!n.checkValidity()) {
          n.reportValidity();
          return;
        }
    state.width = select.value;
    state.custom = { w: Number(w.value), h: Number(h.value) };
    change();
  }
  describe();
  return {
    get value() {
      return state.width;
    },
    get disabled() {
      return select.disabled;
    },
    set disabled(x) {
      select.disabled = w.disabled = h.disabled = x;
    },
  };
}
/** 部品の Preview の枠の幅。'0' は自動（枠の幅を制限しない）。高さは使わない。 */
export function frameWidth(
  width: string | undefined,
  custom: string | undefined,
): number {
  const [min, max] = customLimit.w;
  if (width === "custom") {
    const w = Number(custom);
    return Number.isFinite(w) ? Math.min(max, Math.max(min, Math.round(w))) : 0;
  }
  return viewports[width ?? ""]?.w ?? 0;
}
