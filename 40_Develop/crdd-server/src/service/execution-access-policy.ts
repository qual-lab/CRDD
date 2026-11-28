/**
 * 実行中の外部認可の再確認間隔と観測結果の有効期間。
 * @packageDocumentation
 * @trace ARCH-000012
 */

/** 実行中の現在認可を再確認する間隔。 */
export const executionAccessCheckIntervalMs = 15_000;

/** 対話照会で最後の認可観測を使える上限。 */
export const executionAccessObservationLifetimeMs = 25_000;
