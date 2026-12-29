/**
 * 枠ごとの試作設定。
 *
 * @responsibility 試行が公開した条件と操作だけを並べ、適用・一度だけの実行・初期化を依頼する。
 * @trace ARCH-000003
 */
import { must } from "../../contracts/must.ts";
import { openChannel, type TrialState, validState } from "../common/channel.ts";
import { create, field } from "../common/dom.ts";

type Parts = {
  frame: HTMLIFrameElement;
  box: HTMLElement;
  pan: HTMLElement;
  open: HTMLAnchorElement;
  name: string;
  url: URL;
  reset: () => void;
  save: (search: string) => void;
};
/** 設定のない試作には入口を作らない。製品のHTMLや入力内容は取得しない。 */
export function trialSettings({
  frame,
  box,
  pan,
  open,
  name,
  url,
  reset,
  save,
}: Parts): {
  connect: () => void;
  dirty: () => boolean | undefined;
  stop: () => void;
} {
  let port: MessagePort | undefined,
    state: TrialState | undefined,
    button: HTMLButtonElement | undefined,
    panel: HTMLElement | null = null,
    warning: HTMLElement | undefined;
  const caption = () => must(box.querySelector(".caption"));
  function close() {
    panel?.remove();
    panel = null;
    button?.setAttribute("aria-expanded", "false");
    button?.focus({ preventScroll: true });
  }
  function toggle() {
    if (panel) return close();
    const { fields, actions, hint } = must(state);
    must(button).setAttribute("aria-expanded", "true");
    panel = create("section", box, {
      className: "trialSettings",
      ariaLabel: `試作設定 · ${name}`,
    });
    caption().after(panel);
    const header = create("div", panel, { className: "caption" });
    create("h3", header, {}, `${name} の試作設定`);
    const shut = create(
      "button",
      header,
      { type: "button", onclick: close },
      "閉じる",
    );
    panel.onkeydown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
      }
    };
    const row = create("div", panel, { className: "trialChoices" }),
      inputs = fields.map(
        (f) =>
          [f, field(row, f.id, f.label, f.options, f.value, () => {})] as const,
      );
    if (hint) create("p", panel, {}, hint);
    const controls = create("div", panel, { className: "controls" });
    if (inputs.length)
      create(
        "button",
        controls,
        {
          className: "trialApply",
          onclick: () => {
            const values = Object.fromEntries(
              inputs
                .filter(([f, s]) => s.value !== f.value)
                .map(([f, s]) => [f.id, s.value]),
            );
            if (Object.keys(values).length) port?.postMessage({ values });
            else close();
          },
        },
        "適用",
      );
    create("button", controls, { onclick: close }, "キャンセル");
    const once = create("div", panel, { className: "controls trialOnce" });
    create("strong", once, {}, "一度だけ実行");
    for (const [action, label] of Object.entries(actions))
      create(
        "button",
        once,
        { onclick: () => port?.postMessage({ action }) },
        label,
      );
    create("button", once, { onclick: reset }, "この枠を初期化");
    create(
      "p",
      panel,
      {},
      "別タブには適用済みの条件のみ渡します。一度だけの操作・入力・閲覧位置は引き継ぎません。初期化はこの枠を現在のデータセットで開き直します。",
    );
    (inputs[0]?.[1] ?? shut).focus({ preventScroll: true });
  }
  function receive(data: { state?: unknown; result?: string } | undefined) {
    if (!validState(data?.state)) return;
    state = data.state;
    if (!state.fields.length && !Object.keys(state.actions).length) return;
    if (!button) {
      button = create(
        "button",
        must(pan.parentElement),
        {
          type: "button",
          className: "trialSetup",
          onclick: toggle,
          ariaLabel: `${name} の試作設定`,
        },
        "試作設定",
      );
      button.setAttribute("aria-expanded", "false");
      pan.before(button);
      warning = create("p", box, { className: "trialMessage", role: "status" });
      caption().after(warning);
    }
    const dest = new URL(url),
      local: string[] = [],
      applied: string[] = [];
    for (const f of state.fields) {
      if (f.value === f.base) continue;
      applied.push(`${f.label}：${f.options[f.value]}`);
      if (f.local.includes(f.value)) local.push(must(f.options[f.value]));
      else dest.searchParams.set(`test.${f.id}`, f.value);
    }
    button.title = applied.join(" ／ ");
    button.classList.toggle("configured", !!applied.length);
    if (local.length) {
      open.removeAttribute("href");
      open.setAttribute("aria-disabled", "true");
    } else {
      open.href = dest.href;
      open.removeAttribute("aria-disabled");
    }
    save(dest.search);
    if (panel && data.result !== undefined) close();
    must(warning).textContent = local.length
      ? "「" +
        local.join("・") +
        "」はこの枠の操作履歴が必要です。別タブでは再現できないため、他の条件を選んでください。"
      : data.result || "";
    must(warning).hidden = !must(warning).textContent;
  }
  return {
    connect() {
      port?.close();
      port = openChannel(frame, receive);
    },
    dirty: () => state?.dirty,
    stop: () => port?.close(),
  };
}
