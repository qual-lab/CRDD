/**
 * Coordinatorが発行した不透明な参照と、その用途別の内部値を扱う。
 * @responsibility 元参照の照合、一回消費と、同じ操作に属する参照の失効を管理する。
 * @trace ARCH-000008
 * @boundary プロセス内だけ。現在の認可・永続化・外部処置は各所有者が判断する。
 */

type CapabilityEntry = Readonly<{
  value: object;
  lifetime: CapabilityLifetime | undefined;
}>;

// 管理参照など、一つの参照が複数の用途を持つ。用途ごとの欄を上書きしない。
const capabilities = new WeakMap<object, Map<symbol, CapabilityEntry>>();

/** 同じ操作に属する参照の失効状態。別名の一覧は保持しない。 */
export class CapabilityLifetime {
  #revoked = false;

  get revoked(): boolean {
    return this.#revoked;
  }

  revoke(): void {
    this.#revoked = true;
  }
}

function isReference(value: unknown): value is object {
  return (
    (value !== null && typeof value === "object") || typeof value === "function"
  );
}

/** 発行元に固有の用途を作る。型が同じでも別の用途の値は取得できない。 */
export function createCapabilityKind<T extends object>() {
  const kind = Symbol();

  function entry(reference: unknown): CapabilityEntry | undefined {
    if (!isReference(reference)) return undefined;
    const current = capabilities.get(reference)?.get(kind);
    return current?.lifetime?.revoked ? undefined : current;
  }

  function revoke(reference: unknown): boolean {
    if (!isReference(reference)) return false;
    const entries = capabilities.get(reference);
    if (!entries?.delete(kind)) return false;
    if (entries.size === 0) capabilities.delete(reference);
    return true;
  }

  return {
    issue(reference: object, value: T, lifetime?: CapabilityLifetime): void {
      const entries =
        capabilities.get(reference) ?? new Map<symbol, CapabilityEntry>();
      const scope = entries.get(kind)?.lifetime ?? lifetime;
      // 同じ欄への更新も失効を戻さず、発行時とは別の操作へ移さない。
      if (scope?.revoked || (lifetime !== undefined && scope !== lifetime))
        throw Error("coordinator_capability_lifetime_invalid");
      entries.set(kind, { value, lifetime: scope });
      capabilities.set(reference, entries);
    },
    read(reference: unknown): T | undefined {
      return entry(reference)?.value as T | undefined;
    },
    take(reference: unknown, matches: (value: T) => boolean): T | undefined {
      const current = entry(reference);
      if (!current) return undefined;
      const value = current.value as T;
      // 照合から再入して消費・失効・差替えされた場合は取得しない。
      if (!matches(value) || entry(reference) !== current || !revoke(reference))
        return undefined;
      return value;
    },
    revoke,
  };
}
