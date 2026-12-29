/**
 * 閲覧中の製品の目次と相対位置。
 *
 * @responsibility ページどうしのリンクを、現在のページからの相対位置で作る。
 * @trace ARCH-000003
 */
import { here, type Page, urlOf } from "../common/index.ts";

export type { Page };
export const pages: readonly Page[] = here?.product.pages ?? [];
/** 製品の出力フォルダーの先頭。 */
export const rootPath = urlOf(here?.product.base ?? "");
/** 部品の見本へのリンク。目次にない名前は出さない。 */
export function partLink(key: string) {
  const p = pages.find((x) => x.id === key);
  return (
    p && (
      <a key={key} href={rootPath + p.path}>
        {p.name} <small>{key}</small>
      </a>
    )
  );
}
