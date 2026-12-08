/**
 * 作業記録を開く処理と、開示する直前の確認をそろえる。
 * @responsibility 入口で捕捉した認可と物理保存先を結合し、読取り結果を同じ対象に限って開示する。
 * @trace ARCH-000008
 * @boundary 元の保存先と認可を照合する。保存効果・回復・ロック解放は扱わない。
 */
import type { WorkRecordAuthority } from "./lock.ts";
import type { WorkRecordLocations } from "./observation.ts";

type WorkReadResult = Readonly<{ status: string; reason?: string }>;
const unavailable = {
  status: "blocked",
  reason: "storage_unavailable",
} as const;
const denied = { status: "blocked", reason: "not_authorized" } as const;

type WorkRecordStore = Pick<WorkRecordLocations, "binding" | "check">;
type WorkRecordAccessStatus =
  | "allowed"
  | "not_authorized"
  | "storage_unavailable";

export type WorkRecordAccess = Readonly<{
  admission: () => WorkRecordAccessStatus;
  effect: () => boolean;
  cleanup: () => boolean;
  disclose: () => WorkRecordAccessStatus;
}>;

/** 元の認可と保存先の観測を、処置の段階ごとの判定に分ける。 */
export function bindWorkRecordAccess(
  authorize: () => boolean,
  observeStorage: () => boolean,
): WorkRecordAccess {
  const effect = () => authorize() === true;
  const cleanup = () => {
    try {
      return observeStorage() === true;
    } catch {
      return false;
    }
  };
  const evaluate = () =>
    !effect()
      ? "not_authorized"
      : cleanup()
        ? "allowed"
        : "storage_unavailable";
  return {
    admission: evaluate,
    effect,
    cleanup,
    disclose: evaluate,
  };
}

/** 認可をキャッシュせず、一度開いた保存先だけを各判定に束縛する。 */
function captureWorkRecords<Store extends WorkRecordStore>(
  authority: WorkRecordAuthority,
  openStore: (root: string) => Store,
) {
  const store = openStore(authority.repositoryRoot);
  const access = bindWorkRecordAccess(
    authority.revalidate,
    () => store.binding === authority.repositoryBinding && store.check(),
  );
  return { store, access };
}

/** 読取りには同じ認可と保存先を確認する関数を渡す。 */
export function bindWorkRecords<Store extends WorkRecordStore>(
  authority: WorkRecordAuthority,
  openStore: (root: string) => Store,
) {
  const binding = captureWorkRecords(authority, openStore);
  return binding.store.binding === authority.repositoryBinding &&
    binding.access.admission() === "allowed"
    ? binding
    : null;
}

/** 書込みへ渡す物理保存先は入口で一度だけ開く。処置・回復・結果の分類は各所有者が行う。 */
export function withWorkRecordWrite<Store extends WorkRecordStore, T>(
  authority: WorkRecordAuthority,
  openStore: (root: string) => Store,
  perform: (store: Store, access: WorkRecordAccess) => T,
) {
  let binding: ReturnType<typeof captureWorkRecords<Store>>;
  try {
    binding = captureWorkRecords(authority, openStore);
    const admission = binding.access.admission();
    if (admission === "not_authorized") return denied;
    if (admission !== "allowed") return unavailable;
  } catch {
    return unavailable;
  }
  return perform(binding.store, binding.access);
}

/** 元の実体と認可が揃う間にだけ読み、投影後も確認できなければ内容を返さない。 */
export function withWorkRecordRead<
  Store extends WorkRecordStore,
  T extends WorkReadResult,
>(
  authority: WorkRecordAuthority,
  openStore: (root: string) => Store,
  read: (store: Store, canDisclose: () => boolean) => T,
  checks?: Readonly<{
    reportObservation?: () => boolean;
    projectionIsCurrent?: () => boolean;
  }>,
) {
  try {
    const binding = bindWorkRecords(authority, openStore);
    if (!binding) return unavailable;
    const { store, access } = binding;
    const canDisclose = () => access.disclose() === "allowed";
    const result = read(store, canDisclose);
    if (result.status === "blocked" && result.reason === "not_authorized")
      return denied;
    const canReturn = () =>
      canDisclose() && (checks?.projectionIsCurrent?.() ?? true);
    if (!canReturn()) return unavailable;
    if (
      result.status === "available" &&
      checks?.reportObservation?.() &&
      !canReturn()
    )
      return unavailable;
    return result;
  } catch {
    return unavailable;
  }
}
