/**
 * 部品の目録。
 *
 * @responsibility 定義の目録（ID・技術名・所属）に、ページの名前・分類・所在・読み方を合わせる。閲覧画面はこの一覧だけを使う。
 * @trace ARCH-000003
 */
import { catalog as parts } from "@product/catalog";
import { reading } from "@product/reading";
export const catalog = parts.map((p) => ({ ...p, ...reading[p.key] }));
