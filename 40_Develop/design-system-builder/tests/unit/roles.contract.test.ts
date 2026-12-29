/**
 * @packageDocumentation
 * @responsibility 属性の用途を部位の名前から決める標準と、定義に書いた用途の優先を確かめる。
 * @trace ERB-UT-046
 * @level UT
 * @scope 部位の名前からの用途と、明示した用途
 * @boundary N/A: 純粋な計算。架空の定義は専用の一時領域へ書く
 */
import { must } from "../../src/contracts/must.ts";
import assert from "node:assert/strict";
import { join } from "node:path";
import { after, test } from "node:test";
import type { Definition } from "../../src/contracts/attributes.ts";
import { compose } from "../../src/build/product.ts";
import { area, clean } from "../support/area.ts";
import { minimal, writeDefinitions } from "../support/minimal.ts";
// 型と計算は製品の役割の表を参照するため、架空の最小の定義で名前の解決を用意する。
const root = area("roles");
writeDefinitions(root, minimal());
await compose(join(root, "04_UI/Definitions"), "UI-000901", join(root, "work"));
const { attr, roleOf, structure } = await import(
  "../../src/contracts/attributes.ts"
);
after(clean);
const registered = new Map([["Sample", "Components"]]);
const roles = (...attributes: Definition["attributes"]) =>
  Object.fromEntries(
    [
      ...must(
        structure(
          [
            {
              kind: "Components",
              owner: "Sample",
              composition: { value: "x" },
              variants: ["Primary"],
              attributes,
            },
          ],
          registered,
          {},
        ).nodes.get("Sample.Primary"),
      ).slots,
    ].map(([path, s]) => [path, s.role]),
  );
test("用途を書かない属性は、部位の名前の規則で決まる", () => {
  assert.deepEqual(
    [
      "Border",
      "TopDivider",
      "RowLine",
      "FocusRing",
      "Background",
      "Track",
      "Caption",
    ].map((p) => roleOf(p, "Fill")),
    ["Line", "Line", "Line", "Ring", "Surface", "Surface", "Text"],
  );
  assert.deepEqual(
    ["Border", "FocusRing", "Icon"].map((p) => roleOf(p, "Width")),
    ["Line", "Ring", "Size"],
  );
});
test("定義に書いた用途は、部位の名前の規則より優先する", () => {
  const literal = (
    part: string,
    role?: Definition["attributes"][number]["role"],
  ) => attr(part, "Width", "Value.100%", role ? { role } : {});
  assert.deepEqual(roles(literal("Border"), literal("FocusRing")), {
    "Border.Width": "Line",
    "FocusRing.Width": "Ring",
  });
  assert.deepEqual(
    roles(literal("Border", "Size"), literal("FocusRing", "Line")),
    {
      "Border.Width": "Size",
      "FocusRing.Width": "Line",
    },
  );
});
