/**
 * 継承元から製品の順に重ねた案内。
 *
 * @responsibility 後の UI が同じ項目・同じ名前の場面を置き換える。
 * @trace ARCH-000003
 */
import { guides } from "@product/samples";
import type { GuideFile } from "../../contracts/guide.ts";
import type { Sample } from "./sample.tsx";

const list = guides.map((g) => g.data);
export const guide: GuideFile = Object.assign({}, ...list, {
  slots: Object.assign({}, ...list.map((g) => g.slots ?? {})) as NonNullable<
    GuideFile["slots"]
  >,
});
export const scenes: Readonly<Record<string, Sample>> = Object.assign(
  {},
  ...guides.map((g) => g.scenes),
);
