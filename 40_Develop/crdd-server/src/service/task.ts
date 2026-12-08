/**
 * Task詳細を公開する時点の書込み権限を操作案内に反映する。
 * @packageDocumentation
 * @responsibility Task定義の読取りとは分けて、開始の操作案内を現在の書込み権限で制御する。
 * @trace ARCH-000012
 */

/** 定義の読取り権限は操作案内の表示可否と区別する。 @trace ARCH-000012 */
export function confirmTaskStartActions<
  Value extends {
    availableActions?: readonly "start"[];
  },
>(value: Value, canStart: () => boolean) {
  return canStart() ? value : { ...value, availableActions: [] as const };
}
