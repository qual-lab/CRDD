/**
 * 元の値に結び付く一回限りの内部予約を扱う。
 * @responsibility 元の予約の受渡しと一回だけの消費を管理する。
 * @trace ARCH-000008
 * @boundary 対象と現在認可の判定は呼出し側に残す。
 */

type Reservation = Readonly<{ kind: symbol; value: object }>;

// パッケージ内の予約発行元で一つの表を共有する。値は発行した用途でだけ読む。
const issued = new WeakMap<object, Reservation>();

/** 対象が合う元の予約だけを、使う前に一度消費する。 */
export function createWorkReservation<R extends object>() {
  const kind = Symbol();
  return {
    issue(value: R) {
      const token = Object.freeze({});
      issued.set(token, { kind, value });
      return token;
    },
    take(token: object, matches: (value: R) => boolean): R | undefined {
      const reservation = issued.get(token);
      if (reservation?.kind !== kind) return undefined;
      const value = reservation.value as R;
      if (!matches(value) || !issued.delete(token)) return undefined;
      return value;
    },
  };
}
