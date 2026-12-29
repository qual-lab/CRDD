/**
 * 素材の参照。
 *
 * @responsibility Web の描画は「名前空間/種別/ファイル」の論理参照だけを持ち、所在（URL）への変換は、組み込む側が起動時に渡す。
 * @trace ARCH-000003
 */
let locate = (ref: string): string => {
  throw Error(`素材の所在が渡されていない ${ref}`);
};
/** 論理参照を URL へ変える関数を渡す。描画を始める前に一度だけ呼ぶ。 */
export function provideAssets(find: (ref: string) => string): void {
  locate = find;
}
export const assetUrl = (ref: string): string => locate(ref);
