/**
 * 閲覧画面の起動。
 *
 * @responsibility ページの名前（data-part）から描くものを決める。
 * @trace ARCH-000003
 */

import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { must } from "../../contracts/must.ts";
import { catalog } from "./catalog.ts";
import { Catalog } from "./catalog-page.tsx";
import { Detail } from "./detail.tsx";
import { BrandGuidePage, Comparisons, Home, Structure } from "./guides.tsx";
import { LocaleScope } from "./locale.tsx";
import { hasOwn, Own } from "./own.tsx";
import { PaletteBook } from "./palette-book.tsx";
import { pageTools } from "./sample.tsx";
import { SemanticBook } from "./semantic-book.tsx";
import { StringBook } from "./string-book.tsx";

const current = document.body.dataset.part ?? "",
  item = catalog.find((c) => c.key === current);
/** どの製品にもある案内。UI が差し込む実物は、この後に重ねる。 */
const common: Readonly<Record<string, () => ReactNode>> = {
  Guidelines: Home,
  Structure,
  Brand: BrandGuidePage,
  Combinations: Comparisons,
  Palette: PaletteBook,
  Semantic: SemanticBook,
  Strings: StringBook,
  Components: Catalog,
};
const mount = document.getElementById("gallery");
must(document.querySelector("main")).prepend(pageTools);
if (item) must(document.querySelector(".lead")).textContent = item.lead;
function Page() {
  if (item) return <Detail item={item} />;
  const Common = common[current];
  return (
    <>
      {Common && <Common />}
      <Own page={current} />
    </>
  );
}
if (mount)
  createRoot(mount).render(
    <LocaleScope pick={!!item || hasOwn(current)}>
      <Page />
    </LocaleScope>,
  );
