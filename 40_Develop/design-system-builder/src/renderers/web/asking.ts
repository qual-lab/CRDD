/**
 * 確認と、離れる前の確認の、実行時の共通の処理。
 *
 * @responsibility 確認の番号を発行し、待っている確認への最初の答えだけを使う。離れる前の確認は、未保存の入力がある配置へ一つずつ順に頼み、すべての同意を得てから元の処理を行う。何を確かめ、同意の後に何をするかは持たない。
 * @trace ARCH-000003
 */
type Request = {
  readonly id: string;
  readonly kind: string;
  readonly args?: unknown;
};
type Answer = {
  readonly id: string;
  readonly kind: string;
  readonly answer: string;
};
type Set<T> = (
  next: T | undefined | ((old: T | undefined) => T | undefined),
) => void;
type Rule = (scope: never, args: never) => unknown;
type Agreement = {
  readonly confirm?: Rule;
  readonly can?: Rule;
  readonly still?: Rule;
};
type Agreements = Readonly<Record<string, Agreement>>;
/** 順に確かめている処理。what は処理の引数、place はいま確かめている配置、agreed は同意を得た配置。 */
export type Leaving<T> = {
  readonly what: T;
  readonly turn: string;
  readonly place: string;
  readonly agreed: readonly string[];
};
let issued = 0;
/** 同じ理由の確認でも、出し直したことを見分ける番号。 */
const newId = (): string => {
  issued += 1;
  return `ask-${issued}`;
};
/** 答えを使った確認。表示へ反映する前に続けて届いた、二度目の答えを使わない。 */
const used = new WeakSet<object>();
const nameIn = (space: string, kind: string) => kind.slice(space.length + 1);
const agreementOf = (
  space: string,
  list: Agreements,
  request: Request,
): Agreement | undefined => {
  const name = nameIn(space, request.kind);
  return Object.hasOwn(list, name) ? list[name] : undefined;
};
/** 確認の要求を作る。 */
export const asked = (
  space: string,
  name: string,
  args?: unknown,
): Request => ({
  id: newId(),
  kind: `${space}.${name}`,
  ...(args === undefined ? {} : { args }),
});
/** 確認を出した後に、その対象が変わったか。 */
export const lapsing =
  (space: string, list: Agreements) =>
  (scope: { readonly request?: Request | undefined }): boolean => {
    const { request } = scope,
      still = request && agreementOf(space, list, request)?.still;
    return !!still && !still(scope as never, (request.args ?? {}) as never);
  };
/** 確認への答え。leave は、離れる前の確認の名前。 */
export const settling =
  (space: string, list: Agreements, leave?: string) =>
  (
    scope: {
      readonly request?: Request | undefined;
      readonly setRequest: (next: never) => void;
      readonly decideLeave?: (turn: string, go: boolean) => void;
    },
    to: Answer,
  ): void => {
    const { request, setRequest } = scope;
    if (!request || request.id !== to.id || used.has(request)) return;
    const own = agreementOf(space, list, request),
      args = (request.args ?? {}) as never,
      go = to.answer === "confirm";
    if (
      go &&
      ((own?.still && !own.still(scope as never, args)) ||
        (own?.can && !own.can(scope as never, args)))
    )
      return;
    used.add(request);
    // 描画へ反映する前に、別の確認を出していれば、そちらは残す。
    (setRequest as Set<Request>)((old) =>
      old?.id === request.id ? undefined : old,
    );
    if (nameIn(space, request.kind) === leave)
      scope.decideLeave?.((args as { turn: string }).turn, go);
    else if (go) own?.confirm?.(scope as never, args);
  };
type Supporter = {
  readonly place: string;
  readonly methods: {
    readonly unsaved: () => boolean;
    readonly confirmLeave: (turn: string, purpose: never) => void;
  };
};
type Passing<T> = {
  readonly leaving?: Leaving<T> | undefined;
  readonly setLeaving: Set<Leaving<T>>;
  readonly supporters: Readonly<Record<string, readonly Supporter[]>>;
  readonly afterUpdate: (run: () => void) => void;
};
/** 確かめてから行う処理。未保存の入力がある配置へ、置いた順に一つずつ確かめる。
 *  待つ間に同じ処理を頼み直したら、同じ配置から確かめ直し、確認を重ねない。 */
export function passing<S, T, P>(
  pact: string,
  purpose: (what: T) => P,
  run: (scope: S, what: T) => void,
): {
  start: (scope: S, what: T) => void;
  decide: (scope: S, turn: string, go: boolean) => void;
} {
  const next = (
    scope: S,
    what: T,
    agreed: readonly string[],
    first?: string,
  ): void => {
    const { supporters, setLeaving, afterUpdate } = scope as S & Passing<T>,
      shown = () => supporters[pact] ?? [],
      left = shown().filter(
        (x) => !agreed.includes(x.place) && x.methods.unsaved(),
      ),
      to = left.find((x) => x.place === first) ?? left[0];
    if (!to) {
      setLeaving(undefined);
      run(scope, what);
      return;
    }
    const turn = newId(),
      { place } = to;
    setLeaving({ what, turn, place, agreed });
    // 画面がすぐ答えても、待っている処理と照らせるよう、覚えた後に頼む。
    afterUpdate(() => {
      const found = shown().find((x) => x.place === place);
      // 確かめる画面が先に消えたら、答えは来ない。待たずにやめる。
      if (found) found.methods.confirmLeave(turn, purpose(what) as never);
      else setLeaving((old) => (old?.turn === turn ? undefined : old));
    });
  };
  return {
    start: (scope, what) => {
      const { leaving } = scope as S & Passing<T>;
      // 頼み直したら、前の番号への答えは、描画へ反映する前でも使わない。
      if (leaving) used.add(leaving);
      next(scope, what, [], leaving?.place);
    },
    decide: (scope, turn, go) => {
      const { leaving, setLeaving } = scope as S & Passing<T>;
      if (!leaving || leaving.turn !== turn || used.has(leaving)) return;
      used.add(leaving);
      if (go) next(scope, leaving.what, [...leaving.agreed, leaving.place]);
      // 描画へ反映する前に、別の処理を待ち始めていれば、そちらは残す。
      else setLeaving((old) => (old?.turn === turn ? undefined : old));
    },
  };
}
