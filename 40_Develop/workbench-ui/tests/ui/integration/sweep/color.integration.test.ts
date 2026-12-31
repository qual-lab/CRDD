/**
 * @packageDocumentation
 * @responsibility 正式な定義の網羅：共通の色の役割を、すべてのテーマで一つずつ変え、参照でつながる属性だけが変わることを、全属性の描く値で確かめる。
 * @trace ERB-IT-051
 * @level IT
 * @scope 04_UI/Definitions の全部品・全テーマ・全色役割
 * @boundary リポジトリ内の一時領域。ブラウザー・Provider・通信は使わない
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  B,
  base,
  env,
  ids,
  logicalType,
  reaches,
  run,
  themes,
  value,
  was,
} from "../../support/colors.ts";
import { load } from "../../../../../design-system-builder/tests/support/official.ts";
import {
  color,
  theme,
} from "../../../../../design-system-builder/tests/support/theme.ts";
const { routeOf } = await load("generator/design");
const { roles } = await load("@product/roles");
const conditions = [
  {},
  { narrow: true },
  { coarse: true },
  { narrow: true, coarse: true },
];
/** テーマごとの、属性から役割までの経路。 */
const paths = new Map(),
  routes = (t) => {
    if (!paths.has(t))
      paths.set(t, new Map(ids.map((x) => [x, routeOf(base, x, env(t))])));
    return paths.get(t);
  };
test("共通の役割を一つ変えると、参照でつながる属性はすべて新しい色になり、つながらない属性とほかのテーマは変わらない", () => {
  const token = color(0.123, 0.456, 0.789),
    want = JSON.stringify(token.$value);
  // 一つおきのテーマをまとめて変え、残りのテーマが変わらないことを同時に確かめる。
  for (const name of Object.keys(roles)
    .filter((k) => roles[k]?.type === "color")
    .map((k) => k.slice(0, -6)))
    for (const turn of [0, 1]) {
      const id = `${B + name}.Color`,
        on = themes.filter((_, i) => i % 2 === turn),
        r = run(Object.fromEntries(on.map((t) => [theme(t), { [id]: token }])));
      for (const t of themes.filter((t) => !on.includes(t)))
        assert.deepEqual(
          r.semantic.crdd[t],
          base.semantic.crdd[t],
          `${name} ${t}`,
        );
      for (const t of on)
        for (const c of name === "Accent.Default" ? conditions : [{}])
          for (const x of ids) {
            const v = value(r, x, t, c);
            if (routes(t).get(x).includes(id))
              assert.equal(v, want, [name, t, x].join(" "));
            else if (logicalType(x) !== "shadow" && v !== was(t, c).get(x))
              assert(reaches(base, x, id, t), [name, t, x].join(" "));
          }
    }
});
