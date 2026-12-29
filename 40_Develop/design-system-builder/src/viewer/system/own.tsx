/**
 * 製品の案内のページに差し込む実物。
 *
 * @responsibility ページの名前から、案内の JSON が挙げたものだけを描く。
 * @trace ARCH-000003
 */
import { AreaMap, TourPage } from "./areas.tsx";
import { guide } from "./guide.ts";
import { Icons } from "./icons.tsx";
import { Placed } from "./placed.tsx";
import { Mount, Slot } from "./sample.tsx";
import { defaultMode } from "./system.ts";
import { Traces } from "./traces.tsx";

/** 図柄の一覧のページの名前。目次がすべての製品に足す（build/pages.ts）。 */
const iconsPage = "Icons";
export const hasOwn = (page: string): boolean =>
  !!guide.slots?.[page] ||
  !!guide.traces?.[page] ||
  !!guide.tours?.[page] ||
  guide.map === page ||
  (page === iconsPage && !!guide.icons);
export function Own({ page }: { page: string }) {
  const tour = guide.tours?.[page],
    traces = guide.traces?.[page];
  return (
    <>
      {page === iconsPage && guide.icons && <Icons file={guide.icons} />}
      {tour && <TourPage file={tour} />}
      {guide.map === page && <AreaMap />}
      {traces && <Traces list={traces} />}
      {Object.entries(guide.slots?.[page] ?? {}).map(([name, list]) => (
        <Slot key={name} name={name}>
          <Mount id={defaultMode} flow>
            {list.map((use) => (
              <Placed key={JSON.stringify(use)} use={use} />
            ))}
          </Mount>
        </Slot>
      ))}
    </>
  );
}
