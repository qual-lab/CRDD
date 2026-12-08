/**
 * Serverと手動検証が使うNodeの対応版を判定する。
 * @responsibility 版文字列の形式とServerの最低対応版を照合する。
 * @trace ARCH-000012
 */
export function isSupportedNodeVersion(value: string): boolean {
  const version = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/u.exec(value);
  if (version === null) return false;
  const [major, minor, patch] = version.slice(1).map(Number);
  return (
    [major, minor, patch].every(Number.isSafeInteger) &&
    ((major ?? -1) > 24 || (major === 24 && (minor ?? -1) >= 12))
  );
}
