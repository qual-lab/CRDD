/**
 * 閲覧画面と、枠の中の試行・画面との受け渡し。
 *
 * @responsibility 中の画面が公開した条件と操作（read / apply / run）だけを扱い、入力の中身は読まない。
 * @trace ARCH-000003
 */
import { must } from "../../contracts/must.ts";
export type Field = {
  id: string;
  label: string;
  value: string;
  base: string;
  options: Record<string, string>;
  local: string[];
};
export type TrialState = {
  fields: Field[];
  actions: Record<string, string>;
  dirty?: boolean;
  hint?: string;
};
export type Host = {
  read: () => TrialState;
  apply: (
    values: Record<string, string>,
    restoring: boolean,
  ) => string | undefined;
  run: (action: string) => string | undefined;
};
export const connectMessage = "visual-design:connect",
  readyMessage = "visual-design:ready";
/** 枠の中の窓口が、合図を待ち始めた。枠の読込みが終わった後に用意できたときも、つなぎ直せるように知らせる。 */
const waitingMessage = "visual-design:waiting";
/** file: は同じ null origin になる。 */
export const trusted = (origin: string): boolean =>
  origin === location.origin ||
  (location.protocol === "file:" && origin === "null");
const record = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" &&
  x !== null &&
  Object.getPrototypeOf(x) === Object.prototype;
// 条件の宣言は列挙値だけ。表示もイベント処理も枠単位で分離する。
export function validState(state: unknown): state is TrialState {
  const token = (s: unknown): s is string =>
    typeof s === "string" && /^[A-Za-z0-9_-]{1,48}$/.test(s);
  const label = (s: unknown) =>
    typeof s === "string" && s.length > 0 && s.length <= 120;
  const entries = (x: unknown) =>
    record(x) && Object.entries(x).every(([k, v]) => token(k) && label(v));
  if (!record(state) || !Array.isArray(state.fields) || !entries(state.actions))
    return false;
  const fields: unknown[] = state.fields;
  return (
    new Set(fields.map((f) => (record(f) ? f.id : undefined))).size ===
      fields.length &&
    fields.every((f) => {
      if (!record(f)) return false;
      const { id, label: name, options, value, base, local } = f;
      return (
        token(id) &&
        label(name) &&
        entries(options) &&
        token(value) &&
        Object.hasOwn(options as object, value) &&
        token(base) &&
        Object.hasOwn(options as object, base) &&
        Array.isArray(local) &&
        local.every(token)
      );
    })
  );
}
/** 枠の中の画面が呼ぶ窓口。URL の test.* を条件へ戻し、親との専用の通信路だけで状態を知らせる。 */
export function installTrialSettings({ read, apply, run }: Host): void {
  const query = new URLSearchParams(location.search),
    initial = read();
  if (!validState(initial)) throw Error("試作条件の定義を確認してください");
  const values: Record<string, string> = {};
  for (const f of initial.fields) {
    const key = `test.${f.id}`,
      value = query.get(key);
    if (
      value !== null &&
      query.getAll(key).length === 1 &&
      Object.hasOwn(f.options, value) &&
      !f.local.includes(value)
    )
      values[f.id] = value;
  }
  if (Object.keys(values).length) apply(values, true);
  if (window === parent) return;
  // つなぎ直されたときは、新しい通信路だけを使う。
  let port: MessagePort | undefined,
    previous = "";
  function notify(result?: string) {
    if (!port) return;
    const state = read(),
      key = JSON.stringify(state);
    if (result !== undefined || key !== previous)
      port.postMessage({ state, result });
    previous = key;
  }
  function connect(e: MessageEvent) {
    const next = e.ports[0];
    if (
      e.source !== parent ||
      !trusted(e.origin) ||
      e.data !== connectMessage ||
      !next
    )
      return;
    port?.close();
    port = next;
    previous = "";
    port.onmessage = ({ data }) => {
      const { fields, actions } = read();
      if (data?.action && Object.hasOwn(actions, data.action))
        return notify(run(data.action) || "操作を実行しました。");
      if (
        record(data?.values) &&
        Object.entries(data.values).every(([k, v]) =>
          fields.some(
            (f) =>
              f.id === k &&
              typeof v === "string" &&
              Object.hasOwn(f.options, v),
          ),
        )
      )
        return notify(
          apply(data.values as Record<string, string>, false) ||
            "条件を適用しました。",
        );
      notify("対象の状態が変わりました。設定を開き直してください。");
    };
    notify();
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const sync = () => {
    clearTimeout(timer);
    timer = setTimeout(() => notify(), 0);
  };
  for (const event of ["input", "change", "click", "close", "keyup"])
    document.addEventListener(event, sync, true);
  addEventListener("message", connect);
  parent.postMessage(waitingMessage, "*");
}
/** 枠の中の画面へ、この枠だけの通信路を渡す。 */
export function openChannel(
  frame: HTMLIFrameElement,
  receive: (data: { state?: unknown; result?: string } | undefined) => void,
): MessagePort {
  const channel = new MessageChannel();
  channel.port1.onmessage = ({ data }) => receive(data);
  must(frame.contentWindow).postMessage(connectMessage, "*", [channel.port2]);
  return channel.port1;
}
export type Draft = {
  name: string;
  dirty: () => boolean | undefined;
  stop: () => void;
};
/** 接続した枠。 */
export type Linked = Draft & {
  /** 枠の中の見本へ、作り直さずに条件を渡すか、操作を頼む。まだつながっていなければ false。 */
  send: (
    data: { values: Record<string, string> } | { action: string },
  ) => boolean;
};
/** 接続した見本から、未保存の有無と、見本が公開した条件・知らせを受け取る。 */
export function watchDraft(
  frame: HTMLIFrameElement,
  name: string,
  tell?: (state: TrialState | undefined) => void,
): Linked {
  let port: MessagePort | undefined,
    open = false,
    dirty = false;
  const leave = (e: BeforeUnloadEvent) => {
    if (dirty) e.preventDefault();
  };
  window.addEventListener("beforeunload", leave);
  const link = () => {
    port?.close();
    open = false;
    port = openChannel(frame, (data) => {
      if (record(data?.state) && typeof data.state.dirty === "boolean")
        dirty = data.state.dirty;
      open = validState(data?.state);
      tell?.(validState(data?.state) ? data.state : undefined);
    });
  };
  const waiting = (e: MessageEvent) => {
    if (e.source === frame.contentWindow && e.data === waitingMessage) link();
  };
  window.addEventListener("message", waiting);
  frame.onload = link;
  return {
    name,
    dirty: () => dirty,
    send(data) {
      if (open) port?.postMessage(data);
      return open;
    },
    stop() {
      window.removeEventListener("beforeunload", leave);
      window.removeEventListener("message", waiting);
      frame.onload = null;
      port?.close();
    },
  };
}
export function mayReplace(
  items: readonly Pick<Draft, "name" | "dirty">[],
): boolean {
  const dirty = items.filter((f) => f.dirty()).map((f) => f.name);
  return (
    !dirty.length ||
    confirm(
      dirty.join("、") +
        " の未保存の入力と下書きを破棄して開き直しますか？\nこの操作で実際のデータは変更されません。",
    )
  );
}
