/**
 * キャンバスに置かれた見本の側。
 *
 * @responsibility 描き終わった見本の静止した写しを一度だけ渡すか、操作を終える合図を伝える。中の画面の内容と、キャンバスの側の配置は知らない。
 * @trace ARCH-000003
 */
/** still は写しを渡す。live は、利用者が操作する。 */
export type Pose = "still" | "live";
export const poseKey = "pose",
  stillMessage = "design-canvas:still",
  leaveMessage = "design-canvas:leave";
/** html が空なら、写しを作れなかった。 */
export type Still = { type: typeof stillMessage; html: string };

const frame = () => new Promise(requestAnimationFrame);
/** 変化が続かなくなるまで待つ。動き続ける見本でも、上限で打ち切る。 */
function settled(quiet = 60, most = 1500): Promise<void> {
  return new Promise((done) => {
    let timer = setTimeout(end, quiet);
    const watch = new MutationObserver(() => {
        clearTimeout(timer);
        timer = setTimeout(end, quiet);
      }),
      limit = setTimeout(end, most);
    watch.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    });
    function end() {
      clearTimeout(timer);
      clearTimeout(limit);
      watch.disconnect();
      done();
    }
  });
}
const dataUrl = async (url: string): Promise<string> => {
  const blob = await (await fetch(url)).blob();
  return new Promise((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result));
    reader.onerror = () => fail(reader.error);
    reader.readAsDataURL(blob);
  });
};
/** いまの表示を、スクリプトなしで同じに見える文書にする。 */
async function copy(): Promise<string> {
  const own = [...document.querySelectorAll("*")],
    page = document.documentElement.cloneNode(true) as HTMLElement,
    twins = [page, ...page.querySelectorAll("*")];
  own.forEach((e, i) => {
    const to = twins[i];
    // 入力された値は、属性に出ない。
    if (e instanceof HTMLInputElement) {
      to?.setAttribute("value", e.value);
      to?.toggleAttribute("checked", e.checked);
    } else if (e instanceof HTMLTextAreaElement && to) to.textContent = e.value;
    else if (e instanceof HTMLOptionElement)
      to?.toggleAttribute("selected", e.selected);
    else if (e instanceof HTMLLinkElement) to?.setAttribute("href", e.href);
    else if (e instanceof HTMLImageElement) to?.setAttribute("src", e.src);
  });
  for (const x of page.querySelectorAll("script")) x.remove();
  let html = `<!doctype html>${page.outerHTML}`;
  // この文書だけで有効な画像は、文書を捨てると消える。
  for (const url of new Set(html.match(/blob:[^"'()\s&]+/g)))
    html = html.replaceAll(url, await dataUrl(url));
  return html;
}
export function pose(as: string | null): void {
  if (window === parent) return;
  if (as === "still") {
    const send = async () => {
      await document.fonts.ready;
      await settled();
      await frame();
      await frame();
      const still: Still = {
        type: stillMessage,
        html: await copy().catch(() => ""),
      };
      parent.postMessage(still, "*");
    };
    if (document.readyState === "complete") void send();
    else addEventListener("load", () => void send(), { once: true });
  } else if (as === "live") {
    // 見本の中の重ねた表示を閉じる Esc では、操作を終えない。
    let covered = false;
    addEventListener(
      "keydown",
      () => {
        covered = !!document.querySelector("dialog[open],:popover-open");
      },
      true,
    );
    addEventListener("keydown", (e) => {
      if (
        e.key === "Escape" &&
        !e.defaultPrevented &&
        !e.isComposing &&
        !covered
      )
        parent.postMessage(leaveMessage, "*");
    });
  }
}
