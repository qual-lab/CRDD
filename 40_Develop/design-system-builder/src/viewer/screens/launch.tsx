/**
 * 画面の見本の起動。
 *
 * @responsibility 同じ画面定義を、単体か、置く側の UI を含む表示で開く。UI を含む表示では UI そのものを動かし、枠や Application を写さない。
 * @trace ARCH-000003
 */
import type { ReactNode } from "react";
import {
  createRoot,
  DesignRoot,
  requested,
  type ScreenSample,
  sayIn,
  useNarrow,
} from "../system/opening.ts";
import { useShown } from "./seen.ts";

type Values = Readonly<Record<string, unknown>>;
/** 置く側の UI から表示する経路。sample がないのは、UI に見本の起動がないとき。 */
export type Way = {
  key: string;
  from: string;
  at: string;
  when?: string;
  start?: Values;
  sample?: ScreenSample;
};
function Alone({ children }: { children: ReactNode }) {
  const { brand, theme, locale } = requested();
  return (
    <DesignRoot
      size="Viewport"
      brand={brand}
      theme={theme}
      locale={locale}
      narrow={useNarrow()}
    >
      {children}
    </DesignRoot>
  );
}
/** 開けない・表示されない理由。別の画面や空の表示を、成功に見せない。 */
const Lack = ({ children }: { children: ReactNode }) => (
  <div role="alert">{children}</div>
);
/** 置く側の見本。対象の画面が出るまで、経路と条件を示す。 */
function Placed({
  way,
  of,
  children,
}: {
  way: Way;
  of: string;
  children: ReactNode;
}) {
  const shown = useShown(of);
  return (
    <>
      {!shown && (
        <Lack>
          いまの見本の状態では、対象の画面を表示していません。
          <details>
            <summary>表示される条件</summary>
            {`経路：${way.from} の ${way.at}。` +
              (way.when ? `条件：${way.when}。` : "") +
              `見本の操作で開くか、開いた状態の開始値を ${way.from}/Samples の starts に書きます。`}
          </details>
        </Lack>
      )}
      {children}
    </>
  );
}
/** 選べる条件を、操作の一覧へ渡す。名前は、いまのブランドとロケールの文言を使う。 */
function offer(box: Element, { axes = [] }: ScreenSample): void {
  const main = box.closest<HTMLElement>("main.product"),
    { brand, locale } = requested();
  if (!main) return;
  main.dataset.sampleAxes = JSON.stringify(sayIn(brand, locale)(axes));
}
export function open(
  own: ScreenSample,
  ways: readonly Way[],
  of: string,
): void {
  const asked = new URLSearchParams(location.search).get("view"),
    way = asked === null ? ways[0] : ways.find((w) => w.key === asked),
    box = document.getElementById("screen");
  if (!box) throw Error("見本を置く場所（#screen）がない");
  offer(box, own);
  const root = createRoot(box),
    lack = (key: string, why: string) => {
      box.dataset.missing = key;
      root.render(<Lack>{why}</Lack>);
    };
  if (!way) {
    if (asked !== null && asked !== "single")
      lack(
        asked,
        `表示の指定（view=${asked}）に当たる配置がありません。選べる表示：${[...ways.map((w) => w.key), "single"].join("・")}。`,
      );
    else
      root.render(
        <Alone>
          <own.View start={{}} />
        </Alone>,
      );
    return;
  }
  const start = way.sample?.starts?.[way.at] ?? way.start;
  if (!way.sample || !start) {
    lack(
      way.key,
      `${way.from} を含む表示を開けません。配置：${way.at}。` +
        (way.sample
          ? `不足：表示の条件${way.when ? `（${way.when}）` : ""}に当たる開始値（${way.from}/Samples の starts）。`
          : `不足：UI の見本（${way.from}/Samples）。`),
    );
    return;
  }
  root.render(
    <Placed way={way} of={of}>
      <way.sample.View start={start} of={of} />
    </Placed>,
  );
}
