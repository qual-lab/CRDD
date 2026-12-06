/**
 * 元のオブジェクトだけに結び付く内部証拠と一回限りの予約。
 * @trace ARCH-000008
 * @boundary 外から見える値や認可を作らない。対象と現在認可の判定は各所有者に残す。
 */

/** 証拠を複製可能な結果本文に含めず、読む側に必要な投影を求める。 */
export function createWorkEvidence<E extends object>() {
  const entries = new WeakMap<object, E>();
  return {
    seal(result: object, evidence: E) {
      entries.set(result, evidence);
    },
    reveal<T>(result: object, project: (evidence: E) => T): T | undefined {
      const evidence = entries.get(result);
      return evidence === undefined ? undefined : project(evidence);
    },
  };
}

/** 対象が合う元の予約だけを、使う前に一度消費する。 */
export function createWorkReservation<R extends object>() {
  const issued = new WeakMap<object, R>();
  return {
    reserve(value: R) {
      const token = Object.freeze({});
      issued.set(token, value);
      return token;
    },
    take(token: object, matches: (value: R) => boolean): R | undefined {
      const value = issued.get(token);
      if (!value || !matches(value) || !issued.delete(token)) return undefined;
      return value;
    },
  };
}
