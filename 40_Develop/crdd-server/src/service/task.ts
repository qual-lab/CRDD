/**
 * Task詳細を公開する時点の書込み権限を操作案内に反映する。
 * @packageDocumentation
 * @responsibility Task定義の読取りとは分けて、操作案内を現在の書込み権限で制御する。
 * @trace ARCH-000012
 */

/** 定義の読取り権限は操作案内の表示可否と区別する。 @trace ARCH-000012 */
export function confirmTaskDefinitionActions<
  Value extends {
    availableActions?: readonly ("start" | "rename" | "update" | "delete")[];
  },
>(value: Value, canOfferActions: () => boolean, dispatchAvailable: boolean) {
  if (!canOfferActions()) return { ...value, availableActions: [] as const };
  if (dispatchAvailable || !value.availableActions?.includes("start"))
    return value;
  return {
    ...value,
    availableActions: value.availableActions.filter(
      (action) => action !== "start",
    ),
  };
}
