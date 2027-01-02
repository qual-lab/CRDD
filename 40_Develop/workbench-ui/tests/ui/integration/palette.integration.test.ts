/**
 * @packageDocumentation
 * @responsibility 正式な定義の検査：テーマごとの Color Palette と、色の組の評価を確かめる。
 * @trace ERB-IT-051
 * @level IT
 * @scope 04_UI/Definitions の全部品・全テーマ
 * @boundary リポジトリ内の一時領域。ブラウザー・Provider・通信は使わない
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  withProbe,
  patch,
  theme,
  color,
  read,
  write,
} from "../../../../design-system-builder/tests/support/theme.ts";
import {
  load,
  product,
} from "../../../../design-system-builder/tests/support/official.ts";
const { resolve } = await load("resolver/resolve");
const { roles } = await load("@product/roles");
const { settle } = await load("contracts/color");
const { palette, contrasts, contrast, over, distance } =
  await load("resolver/palette");

// Color Palette の集計。画面と同じ関数の結果を、別の数え方と突き合わせる。
const input = resolve(),
  themes = Object.keys(input.semantic.crdd),
  of = (t, r = input) => palette(r, "crdd", t),
  B = "Semantic.Base.";

test("今の配色では、評価できる文字と図柄がすべて基準に届く", () => {
  for (const t of themes)
    assert.deepEqual(
      contrasts(of(t))
        .pairs.filter((x) => x.ratio !== null && x.ratio < x.need)
        .map((x) => `${x.place} ${x.ratio.toFixed(2)}`),
      [],
      t,
    );
});
test("選択中は左の線で見分けられ、面も、ポインターを重ねると変わる", () => {
  for (const t of themes) {
    const k = (n) => input.semantic.crdd[t].tokens[`${B + n}.Color`].$value,
      panel = over(k("Structural.PanelSurface"), k("Structural.Canvas")),
      [hover, chosen, both] = ["ItemHover", "Selected", "SelectedHover"].map(
        (n) => over(k(`Interactive.${n}`), panel),
      );
    // ホバーと選択は、面ではなく線で見分ける。線は図柄の基準に届かせる。
    for (const face of [chosen, both])
      assert(contrast(k("Interactive.Indicator"), face) >= 3, t);
    for (const [name, a, b, least] of [
      ["ホバー", panel, hover, 0.02],
      ["選択", panel, chosen, 0.02],
      ["選択中のホバー", chosen, both, 0.007],
      ["ホバーと選択中のホバー", hover, both, 0.01],
    ] as const)
      assert(distance(a, b) >= least, `${t} ${name} ${distance(a, b)}`);
  }
});
test("進み具合の棒は、全テーマで溝と3以上の対比を持ち、足りているテーマでは元の割合のままにする", () => {
  for (const t of themes) {
    const m = input.semantic.crdd[t],
      value = (n) => m.tokens[`${B + n}.Color`].$value,
      // 画面に出る 8 ビットの色で比べる。
      shown = (c) => ({
        ...c,
        components: c.components.map((v) => Math.round(v * 255) / 255),
      }),
      ratio = (c) => contrast(shown(c), shown(track)),
      bar = value("Data.Progress"),
      track = over(value("Data.ProgressTrack"), value("Structural.Canvas")),
      { against, ...plain } = m.formulas[`${B}Data.Progress.Color`],
      first = settle(plain, (id) => m.tokens[id].$value).color;
    assert.equal(against.least, 3, t);
    assert(ratio(bar) >= 3, `${t} ${ratio(bar)}`);
    if (ratio(first) >= 3) assert.deepEqual(bar, first, t);
    else assert.notDeepEqual(bar, first, t);
  }
});
test("強調文字を変えても、文字色として参照する場所のほかは変わらない", () => {
  const id = `${B}Structural.Strong.Color`;
  for (const t of themes) {
    const m = input.semantic.crdd[t],
      next = resolve(patch({ [theme(t)]: { [id]: color(0.5, 0.2, 0.8) } }))
        .semantic.crdd[t];
    for (const k of Object.keys(m.tokens))
      if (JSON.stringify(m.tokens[k]) !== JSON.stringify(next.tokens[k])) {
        let at = k;
        while (
          typeof m.links[at] !== "undefined" &&
          m.links[at].length === 1 &&
          at !== id
        )
          at = m.links[at][0];
        assert(at === id && (k === id || !k.startsWith(B)), `${t} ${k}`);
      }
    assert.notDeepEqual(next.tokens[id], m.tokens[id]);
  }
});
test("資料に書いた、テーマを足すときに必ず書く項目は、実際に必要な項目と一致する", () => {
  const html = readFileSync(
    join(product.chain[0].dir, "Guidelines/tokens.html"),
    "utf8",
  );
  const load = (drop) => (file) => {
    if (file === "Standard/Brands/crdd/Themes/probe.tokens.json") {
      const d = structuredClone(read(theme("snow")));
      if (drop) write(d, `Semantic.Base.${drop}`, undefined);
      return d;
    }
    const d = read(file);
    return d;
  };
  const probe = (drop?) => withProbe(() => resolve(load(drop)), "snow");
  assert.doesNotThrow(() => probe());
  // テーマが必ず決める役割は、共通の Token の定義の required が決める。資料はその場所を案内する。
  assert(html.includes("<code>required</code>"));
  const base = JSON.parse(
      readFileSync(
        join(product.chain[0].dir, "Tokens/semantic-base.tokens.json"),
        "utf8",
      ),
    ),
    needed = Object.keys(roles).filter(
      (id) =>
        id.split(".").reduce((at, k) => at[k], base.Semantic.Base).$extensions
          .design.required === "theme",
    );
  assert(needed.length > 20);
  for (const id of needed)
    assert.throws(
      () => probe(id),
      (e: Error) => /必須の値がない/.test(e.message),
      id,
    );
});
