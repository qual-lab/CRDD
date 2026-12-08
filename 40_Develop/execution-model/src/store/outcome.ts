/**
 * 分割保存の内部結果と、確認できず保全した情報を分ける。
 * @responsibility 確定、競合、拒否、未確認を区別し、元のロックと書込み段階を搬送する。
 * @trace ARCH-000008
 * @boundary 保存・回復の権限ではない。外部へ返す結果には各操作が認可と投影を適用する。
 */
import type { LockReference } from "@qual-lab/crdd-lock";

export type PublicationState = "not_issued" | "unconfirmed" | "confirmed";
export type IdentifiedRecoveryRecord = Readonly<{
  id: string;
  status: "confirmed" | "identified_pending";
}>;

export type Retained<
  L extends readonly LockReference[] = readonly LockReference[],
> = Readonly<{
  locks: L;
  item?: Readonly<{ taskId: string; attemptId: string; workspaceId?: string }>;
  publication: PublicationState;
  recoveryId?: string;
}>;

export type Done<T> = Readonly<{ status: "done"; value: T }>;
export type Busy<R extends string> = Readonly<{ status: "busy"; reason: R }>;
export type Blocked<R extends string> = Readonly<{
  status: "blocked";
  reason: R;
}>;

class UnconfirmedOutcome<
  R extends string,
  V,
  L extends readonly LockReference[],
> {
  readonly #retained: Retained<L>;
  readonly status = "unconfirmed";
  readonly reason: R;
  readonly value: V;

  constructor(reason: R, retained: Retained<L>, value: V) {
    this.reason = reason;
    this.#retained = Object.freeze(retained);
    this.value = value;
  }

  get retained(): Retained<L> {
    return this.#retained;
  }
}

export type Unconfirmed<
  R extends string,
  V,
  L extends readonly LockReference[] = readonly LockReference[],
> = UnconfirmedOutcome<R, V, L>;

export type Outcome<
  T,
  B extends string,
  R extends string,
  U extends Unconfirmed<string, unknown>,
> = Done<T> | Busy<B> | Blocked<R> | U;

export function done<T>(value: T): Done<T> {
  return { status: "done", value };
}

export function busy<R extends string>(reason: R): Busy<R> {
  return { status: "busy", reason };
}

export function blocked<R extends string>(reason: R): Blocked<R> {
  return { status: "blocked", reason };
}

/** 回復参照には保存側で所在を確認した確定版か、識別できた途中版だけを渡す。 */
export function unconfirmed<
  R extends string,
  V,
  const L extends readonly LockReference[],
>(
  reason: R,
  { locks, item, publication }: Omit<Retained<L>, "recoveryId">,
  value: V,
  record?: IdentifiedRecoveryRecord,
): Unconfirmed<R, V, L> {
  return new UnconfirmedOutcome(
    reason,
    {
      locks,
      publication,
      ...(item && { item }),
      ...(record && { recoveryId: record.id }),
    },
    value,
  );
}

/** 認可が失効した結果から、内部の回復参照や理由を落とす。 */
export function redactUnauthorizedWrite(isBlocked: boolean) {
  return isBlocked
    ? ({ status: "blocked", reason: "not_authorized" } as const)
    : ({ status: "unconfirmed" } as const);
}
