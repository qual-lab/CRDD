/**
 * 閲覧画面の入口。
 *
 * @responsibility ページの種類は本文が持つ印で決め、製品・案・画面の名前では分けない。
 * @trace ARCH-000003
 */
import "./viewer.css";
import { installTrialSettings } from "./common/channel.ts";
import { definition } from "./screens/definition.ts";
import { flow } from "./screens/flow.ts";
import { usage } from "./screens/usage.ts";
import { page } from "./shell/page.ts";
import { shell } from "./shell/shell.ts";
import { trials } from "./trials/compare.ts";

window.installTrialSettings = installTrialSettings;
const preview = new URLSearchParams(location.search).get("mode") === "preview";
const start = <T extends HTMLElement>(
  selector: string,
  run: (root: T) => void,
) => {
  const root = document.querySelector<T>(selector);
  if (root) run(root);
};
if (document.body.hasAttribute("data-visual-design")) shell();
else {
  start("main.product[data-id]", definition);
  if (!preview) {
    start(".trialPanel", trials);
    start("[data-usage-index]", usage);
    start("[data-flow]", flow);
    page();
  }
}
