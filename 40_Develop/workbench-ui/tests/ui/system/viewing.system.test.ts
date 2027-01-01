/**
 * @packageDocumentation
 * @responsibility 正式な定義の検査：生成した閲覧画面・試作・部品の見本を実際のブラウザーで開き、選択・復元・利用関係・描画を確かめる。
 * @trace ERB-ST-052
 * @level ST
 * @scope 04_UI/Design_System の試作・画面・部品の見本
 * @boundary 子プロセスとリポジトリ内の一時領域。通信は使わない
 */
import assert from "node:assert/strict";

import p from "node:path";
import { after, describe, test } from "node:test";
import { browserPath } from "../../../../design-system-builder/tests/support/browser.ts";
import {
  output,
  repository,
  type Free,
} from "../../../../design-system-builder/tests/support/official.ts";

import { viewing } from "../../../../design-system-builder/tests/support/viewing.ts";

const trialRoot = p.join(output, "Trials/UI-000021"),
  viewer = p.join(trialRoot, "index.html");
const skip = browserPath()
  ? false
  : "ブラウザーがない（CRDD_BROWSER で指定できる）";
const { session, close } = viewing("viewing-profile", viewer);
after(close);
const part = (page) => p.join(output, "Products/Workbench", page);
describe("正式な定義の閲覧", { skip, concurrency: 3 }, () => {
  test("固有の部品は、一回の操作を一回だけ外へ伝え、入力の更新だけで伝えない", () =>
    session(async ({ tab, open, run, waitFor }) => {
      // 配布物の描画の束だけを使い、利用側と同じ公開入力で載せる。
      await open(
        p.join(
          repository,
          "04_UI/Design_System/Products/Workbench/Components/WorkCard/work_card.html",
        ),
      );
      const mount = (name, props, events) =>
        run(
          (name, props, events) => {
            const { React, dom } = Design,
              w: Free = { log: [] };
            window.fired?.root.unmount();
            window.fired = w;
            document.querySelector("#fired")?.remove();
            const at = document.createElement("div");
            at.id = "fired";
            (
              document.querySelector("#preview .system") ?? document.body
            ).append(at);
            w.root = dom.createRoot(at);
            w.show = (more) =>
              w.root.render(
                React.createElement(Design[name], {
                  ...props,
                  ...more,
                  ...Object.fromEntries(
                    events.map((e) => [
                      e,
                      (x) =>
                        w.log.push([e, x?.nativeEvent ? "Press" : (x ?? null)]),
                    ]),
                  ),
                }),
              );
            w.show({});
          },
          name,
          props,
          events,
        );
      const log = () => run(() => structuredClone(window.fired.log)),
        update = (more) => run((more) => window.fired.show(more), more),
        shown = (text) =>
          waitFor(
            (text) =>
              document.querySelector("#fired")?.innerText.includes(text),
            text,
          ),
        press = (selector) =>
          run(
            (s) => [...document.querySelectorAll(s)].at(-1).click(),
            selector,
          );
      for (const [name, props, more, text] of [
        [
          "WorkCard",
          { identifier: "TSK-1", name: "作業", meta: "担当", selected: false },
          { name: "改めた作業", selected: true },
          "改めた作業",
        ],
        [
          "ChangedFileItem",
          { path: "src/a.ts", kind: "M", selected: false },
          { path: "src/b.ts", selected: true },
          "b.ts",
        ],
        [
          "CommitHistoryItem",
          {
            title: "件名",
            author: "山田",
            when: "今日",
            id: "abc",
            selected: false,
          },
          { title: "改めた件名", selected: true },
          "改めた件名",
        ],
        [
          "AttentionItem",
          { due: "Today", deadline: "17:00", title: "宿題" },
          { title: "改めた宿題" },
          "改めた宿題",
        ],
      ] as [string, object, object, string][]) {
        await mount(name, props, ["onSelect"]);
        await waitFor(() => !!document.querySelector("#fired button"));
        await update(more);
        await shown(text);
        assert.deepEqual(await log(), [], `${name} 入力の更新`);
        await press("#fired button");
        assert.deepEqual(
          (await log()).map(([event]) => event),
          ["onSelect"],
          name,
        );
      }
      const target = { workspace: "w1", task: "t1", attempt: "a1" };
      for (const narrow of [false, true]) {
        await mount(
          "ExecutionMonitor",
          {
            repository: "Atlas",
            workspaces: [{ key: "w1", name: "ui-perf" }],
            current: "w1",
            narrow,
            source: {
              status: "Ready",
              runs: [
                {
                  key: "r1",
                  workspace: "w1",
                  title: "描画を短縮",
                  state: "Running",
                  task: { key: "t1", display: "TSK-1" },
                  attempt: { key: "a1", display: "ATM-1" },
                  ai: "AI",
                  phase: "編集",
                  elapsed: "1 分",
                },
              ],
            },
          },
          ["onOpen"],
        );
        const row = "#fired .list-item-choice";
        await waitFor(() => !!document.querySelector("#fired button"));
        for (const _ of [1, 2]) {
          await run(() => document.querySelector("#fired button").click());
          await waitFor(
            (row) => document.querySelector(row)?.checkVisibility(),
            row,
          );
          assert.equal(
            await run(
              () => document.querySelector("#fired button").ariaExpanded,
            ),
            "true",
          );
          await press(row);
          await waitFor(
            (row) => !document.querySelector(row)?.checkVisibility(),
            row,
          );
        }
        assert.deepEqual(
          await log(),
          [
            ["onOpen", target],
            ["onOpen", target],
          ],
          `ExecutionMonitor ${narrow ? "狭い幅" : "PC"}`,
        );
      }
      await run(() => window.fired.root.unmount());
      assert.deepEqual(tab.errors, []);
    }));
  test("Accordion は、押す・キー・一括の操作で、狙った項目だけを開閉し、開いた中身と焦点を保つ", () =>
    session(async ({ tab, open, run, waitFor }) => {
      const state = () =>
          run(() =>
            [
              ...document.querySelectorAll(
                "#preview .accordion [aria-expanded]",
              ),
            ]
              .map((x) => (x.ariaExpanded === "true" ? "開" : "閉"))
              .join(""),
          ),
        is = (want) =>
          waitFor(
            (want) =>
              [
                ...document.querySelectorAll(
                  "#preview .accordion [aria-expanded]",
                ),
              ]
                .map((x) => (x.ariaExpanded === "true" ? "開" : "閉"))
                .join("") === want,
            want,
          ),
        focus = (i) =>
          run(
            (i) =>
              document
                .querySelectorAll("#preview .accordion [aria-expanded]")
                [i].focus(),
            i,
          ),
        click = (selector, i) =>
          run(
            (selector, i) => document.querySelectorAll(selector)[i].click(),
            selector,
            i,
          );
      for (const width of [1440, 390]) {
        await tab.size(width, 900);
        await open(part("Components/Accordion/accordion.html"));
        assert.equal(await state(), "閉開閉閉");
        await focus(0);
        await tab.key("Enter", 13);
        await is("開開閉閉");
        // 開閉しても、操作した見出しから焦点が離れない。
        assert.equal(
          await run(() => document.activeElement?.ariaExpanded),
          "true",
        );
        await click("#preview .accordion [aria-expanded]", 3);
        await is("開開閉開");
        // 無効の項目は、押しても開かない。
        await click("#preview .accordion [aria-expanded]", 2);
        assert.equal(await state(), "開開閉開");
        await run(() =>
          [...document.querySelectorAll("#preview button")]
            .find((x) => x.ariaLabel?.includes("折り畳"))
            .click(),
        );
        await is("閉閉閉閉");
      }
    }));
  test("コミットごとの送り位置は、別のコミットへ持ち越さず、戻ると復元する", () =>
    session(async ({ tab, run, paint, waitFor }) => {
      // 差分が収まらない高さで開く。
      await tab.size(1440, 520);
      await tab.open(
        p.join(output, "Screens/SCR-000021/index.html"),
        "?theme=default&brand=crdd&mode=preview&state=log&data=busy",
      );
      const rows = "[aria-label='コミット'] .list-item-choice";
      await waitFor((s) => document.querySelectorAll(s).length > 1, rows);
      const pick = async (n) => {
          await run((s, n) => document.querySelectorAll(s)[n].click(), rows, n);
          await paint();
          await paint();
        },
        side = (to?: number) =>
          run((to) => {
            const area = document.querySelector("[aria-label='差分の内容']");
            if (to !== null) area.scrollTop = to;
            return Math.round(area.scrollTop);
          }, to ?? null);
      await pick(0);
      const kept = await side(40);
      assert.ok(kept > 0);
      await paint();
      await pick(1);
      assert.equal(await side(), 0);
      await pick(0);
      assert.equal(await side(), kept);
      assert.deepEqual(tab.errors, []);
    }));
  test("渡した中身だけが、決めた並びで描かれ、区切りは隣の領域があるときだけ付く", () =>
    session(async ({ open, run, waitFor }) => {
      await open(part("Components/Tabs/tabs.html"));
      await waitFor(() => !!window.Design?.dom?.createRoot);
      const drawn = (owner, variant, given, on) =>
        run(
          async (owner, variant, given, on) => {
            const D = window.Design,
              h = D.React.createElement,
              host = document.createElement("div");
            host.className = "system";
            host.dataset.brand = "crdd";
            host.dataset.mode = "default";
            document.body.append(host);
            const has = (name) => (given.includes(name) ? name : undefined);
            const [props, body] = {
              Container: () => [
                { variant, header: has("Header"), footer: has("Footer") },
                "Content",
              ],
              ListItem: () => [
                {
                  variant,
                  leading: has("Leading"),
                  trailing: has("Trailing"),
                  chevron: given.includes("Chevron"),
                  ...(variant === "Base" ? {} : { title: "Title" }),
                  ...(variant === "Detailed"
                    ? { overline: has("Overline") }
                    : {}),
                  ...(variant === "Primary" || variant === "Detailed"
                    ? { supporting: has("SupportingText") }
                    : {}),
                },
                variant === "Base" ? "Content" : undefined,
              ],
              AccordionItem: () => [
                {
                  title: "Title",
                  supplement: has("Supplement"),
                  count: given.includes("Count") ? 3 : undefined,
                  actions: has("Actions"),
                  footer: has("Footer"),
                  expanded: on.includes("Expanded"),
                },
                "Body",
              ],
              Application: () => [
                {
                  narrow: on.includes("Narrow"),
                  titleBar: "TitleBar",
                  functionBar: has("FunctionBar"),
                },
                "Main",
              ],
            }[owner]();
            const root = D.dom.createRoot(host);
            root.render(h(D[owner], props, body));
            await new Promise((ok) => setTimeout(ok, 60));
            const seen = [];
            for (const e of host.querySelectorAll("*")) {
              if (!e.getClientRects().length) continue;
              if (e.classList.contains("divider")) seen.push("—");
              else if (e.classList.contains("list-item-chevron"))
                seen.push("Chevron");
              else if (e.classList.contains("accordion-item-icon"))
                seen.push("Disclosure");
              else
                for (const n of e.childNodes)
                  if (n.nodeType === 3 && n.data) seen.push(n.data);
            }
            root.unmount();
            host.remove();
            return seen;
          },
          owner,
          variant,
          given,
          on,
        );
      let layouts = 0;
      /** 期待する並び。省ける領域は given にあるときだけ残し、区切り（—）は隣の領域と一緒に付く。 */
      const agree = async (owner, variant, given, expected, on = []) => {
        layouts++;
        assert.deepEqual(
          await drawn(owner, variant, given, on),
          expected,
          [owner, variant, given, on].join(" / "),
        );
      };
      const only = (given, ...names) => names.filter((x) => given.includes(x));
      for (const variant of ["Base", "Card", "Panel"])
        for (const given of [[], ["Header"], ["Footer"], ["Header", "Footer"]])
          await agree("Container", variant, given, [
            ...(given.includes("Header") ? ["Header", "—"] : []),
            "Content",
            ...(given.includes("Footer") ? ["—", "Footer"] : []),
          ]);
      for (const variant of ["Base", "Primary", "Compact", "Detailed"])
        for (const given of [
          [],
          ["Leading", "Overline", "SupportingText", "Trailing", "Chevron"],
          ["SupportingText"],
          ["Chevron"],
        ])
          await agree("ListItem", variant, given, [
            ...only(given, "Leading"),
            ...(variant === "Detailed" ? only(given, "Overline") : []),
            variant === "Base" ? "Content" : "Title",
            ...(variant === "Primary" || variant === "Detailed"
              ? only(given, "SupportingText")
              : []),
            ...only(given, "Trailing", "Chevron"),
          ]);
      for (const on of [[], ["Expanded"]])
        for (const given of [
          [],
          ["Supplement", "Count", "Actions", "Footer"],
          ["Footer"],
        ])
          await agree(
            "AccordionItem",
            "Primary",
            given,
            [
              "Title",
              ...only(given, "Supplement"),
              ...(given.includes("Count") ? ["3"] : []),
              ...only(given, "Actions"),
              "Disclosure",
              "—",
              ...(on.length
                ? ["Body", ...(given.includes("Footer") ? ["—", "Footer"] : [])]
                : []),
            ],
            on,
          );
      for (const on of ["Wide", "Narrow"])
        for (const given of [[], ["FunctionBar"]])
          await agree(
            "Application",
            "Base",
            given,
            [
              "TitleBar",
              // 狭い幅では、下から開く一覧が受け持つ。
              ...(on === "Narrow" ? [] : only(given, "FunctionBar")),
              "Main",
            ],
            [on],
          );
      assert.equal(layouts, 38);
    }));
  test("Container の外で送る領域も、スクロールバーの太さを Token の値で描く", () =>
    session(async ({ run, open }) => {
      await open(
        p.join(
          output,
          "Products/Standard/Components/CodeViewer/code_viewer.html",
        ),
      );
      const seen = await run(() =>
        [...document.querySelectorAll(".code-viewer-container")]
          .filter((e) => !e.closest(".container-container"))
          .map((e) => [
            getComputedStyle(e, "::-webkit-scrollbar").width,
            getComputedStyle(e)
              .getPropertyValue(
                "--Semantic-Components-ScrollBar-Vertical-Container-Width",
              )
              .trim(),
          ]),
      );
      assert.ok(seen.length);
      for (const [drawn, token] of seen) assert.equal(drawn, token);
    }));
  test("面の質感を持つテーマは、大きな面を伸ばして、小さな操作を面の大きさで描き、描けなくても操作の種類と状態を見分けられる", () =>
    session(async ({ tab, run, open, waitFor }) => {
      const screen = `${p.join(output, "Screens/SCR-000021/index.html")}?mode=preview&brand=crdd&theme=onyx&scope=ui`,
        routes = () =>
          run(() => {
            const faces = [
              ...document.querySelectorAll("#screen [data-material-kind]"),
            ].map((e) => ({
              route: e.dataset.material,
              panel: e.classList.contains("container-container"),
              sliced: getComputedStyle(e).borderImageSource.startsWith("url"),
              ground: getComputedStyle(e).backgroundColor,
              look: [
                getComputedStyle(e).backgroundImage,
                getComputedStyle(e).borderColor,
              ].join("|"),
              on: !!e.closest("[aria-current],[aria-pressed=true]"),
              kind: e.matches("button.button") && e.dataset.variant,
              fill: getComputedStyle(e).backgroundImage,
            }));
            return faces;
          }),
        all = (to) =>
          waitFor((to) => {
            const e = [
              ...document.querySelectorAll("#screen [data-material-kind]"),
            ];
            return e.length > 10 && e.every((x) => x.dataset.material === to);
          }, to);
      await open(screen);
      await all("Overlay");
      const drawn = await routes();
      assert.ok(drawn.some((x) => x.panel) && drawn.some((x) => !x.panel));
      for (const x of drawn) assert.equal(x.sliced, x.panel);
      assert.deepEqual(tab.errors, []);
      await tab.inject(
        "{const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(k,...a){return k==='webgl'?null:get.call(this,k,...a)}}",
      );
      await open(screen);
      await all("Base");
      const plain = await routes();
      for (const x of plain)
        assert.match(x.ground, /^(rgb\(|color\(srgb [^/]*\)$)/);
      const on = new Set(plain.filter((x) => x.on).map((x) => x.look)),
        off = new Set(plain.filter((x) => !x.on).map((x) => x.look));
      assert.ok(on.size);
      for (const x of on) assert.ok(!off.has(x), "選んだ操作を見分けられる");
      // 主な操作・補助の操作・警告を、塗りと線のどちらでも見分けられる。
      const kinds = await run(() =>
        ["Primary", "Secondary", "Danger"].map((kind) => {
          const e = [
            ...document.querySelectorAll(
              `#screen button.button[data-variant=${kind}]`,
            ),
          ].find((e) => !e.disabled);
          return e && getComputedStyle(e).borderColor;
        }),
      );
      assert.ok(kinds.every(Boolean));
      assert.notEqual(kinds[1], kinds[2], "警告の線");
      const fills = new Map(plain.map((x) => [x.kind, x.fill]));
      assert.notEqual(fills.get("Primary"), fills.get("Secondary"), "主の塗り");
    }));
  test("依存関係の図は、仕事の名前・番号・状態の上からつかんで動かせ、選択は押したときだけ変わる", () =>
    session(async ({ tab, run, open, waitFor }) => {
      await open(
        `${p.join(output, "Screens/SCR-000025/index.html")}?mode=preview&brand=crdd&theme=default&scope=ui`,
      );
      await waitFor(() => document.querySelector("#screen [role=tab]"));
      const tabOf = (name) =>
        run(
          (name) =>
            [...document.querySelectorAll("#screen button,#screen [role=tab]")]
              .find((e) => e.textContent.trim() === name)
              .click(),
          name,
        );
      await tabOf("依存関係");
      await waitFor(() => document.querySelector(".ui-canvas button"));
      await waitFor(() => {
        const c = document.querySelector(".ui-canvas");
        return c.scrollWidth > c.clientWidth + 100;
      });
      const mouse = (type, x, y) =>
        tab.input("Mouse", {
          type,
          x,
          y,
          button: "left",
          buttons: type === "mouseReleased" ? 0 : 1,
          clickCount: 1,
        });
      const state = () =>
        run(() => {
          const c = document.querySelector(".ui-canvas");
          return {
            left: c.scrollLeft,
            picked: String(getSelection()),
            on: [
              ...c.querySelectorAll(
                "[aria-pressed=true],[aria-selected=true],[aria-current=true]",
              ),
            ].map((e) => e.textContent),
          };
        });
      // 札の中の文字を、上から順に一つずつつかむ。
      const spots = () =>
        run(() => {
          const c = document.querySelector(".ui-canvas"),
            b = c.getBoundingClientRect(),
            card = [...c.querySelectorAll("button")].find((e) => {
              const r = e.getBoundingClientRect();
              return r.left > b.left && r.right < b.right;
            });
          return [...card.querySelectorAll("*")]
            .filter((e) => !e.children.length && e.textContent.trim())
            .map((e) => {
              const r = e.getBoundingClientRect();
              return [r.x + Math.min(r.width, 40) / 2, r.y + r.height / 2];
            });
        });
      const count = (await spots()).length;
      assert.ok(count >= 2);
      const first = await state();
      for (let i = 0; i < count; i++) {
        await run(() => document.querySelector(".ui-canvas").scrollTo(60, 0));
        const [x, y] = (await spots())[i];
        await mouse("mousePressed", x, y);
        await mouse("mouseMoved", x - 20, y + 20);
        await mouse("mouseMoved", x - 40, y + 30);
        await mouse("mouseReleased", x - 40, y + 30);
        const now = await state();
        assert.deepEqual(now, { left: 100, picked: "", on: first.on });
      }
      const [x, y] = (await spots())[0];
      await mouse("mousePressed", x, y);
      await mouse("mouseReleased", x, y);
      await waitFor(
        (was) =>
          JSON.stringify(
            [
              ...document.querySelectorAll(
                ".ui-canvas :is([aria-pressed=true],[aria-selected=true],[aria-current=true])",
              ),
            ].map((e) => e.textContent),
          ) !== was,
        JSON.stringify(first.on),
      );
      assert.deepEqual(tab.errors, []);
    }));
  test("未保存の入力は、確認の後の移動が受け付けられなければ残り、作業領域を替えたときだけ消える", () =>
    session(async ({ tab, run, paint, waitFor }) => {
      await tab.open(
        p.join(output, "Screens/SCR-000021/index.html"),
        "?mode=preview&data=standard&theme=default&brand=crdd&state=tree",
      );
      await waitFor(() => !!document.querySelector("[role=tab]"));
      const press = async (name, last = false) => {
          await waitFor(
            (n) =>
              [
                ...document.querySelectorAll(
                  "button,[role=option],[role=menuitem],[role=menuitemradio]",
                ),
              ].some(
                (e) =>
                  e.checkVisibility() &&
                  (e.getAttribute("aria-label") ?? e.textContent).includes(n),
              ),
            name,
          );
          await run(
            (n, last) => {
              [
                ...document.querySelectorAll(
                  "button,[role=option],[role=menuitem],[role=menuitemradio]",
                ),
              ]
                .filter(
                  (e) =>
                    e.checkVisibility() &&
                    (e.getAttribute("aria-label") ?? e.textContent).includes(n),
                )
                .at(last ? -1 : 0)
                .click();
            },
            name,
            last,
          );
          await paint();
        },
        seen = () =>
          run(() => ({
            draft: document.querySelector("textarea")?.value,
            space: [...document.querySelectorAll("button")]
              .map((e) => e.getAttribute("aria-label"))
              .find((x) => x?.startsWith("作業領域：")),
            told: [...document.querySelectorAll("output,[role=status]")].some(
              (e) => e.textContent.includes("作業先は変えていません"),
            ),
          }));
      if (!(await run(() => !!document.querySelector("textarea"))))
        await press("コミット ⌃");
      await run(() => {
        const e = document.querySelector("textarea");
        Object.getOwnPropertyDescriptor(
          HTMLTextAreaElement.prototype,
          "value",
        ).set.call(e, "書きかけ");
        e.dispatchEvent(new Event("input", { bubbles: true }));
      });
      // 見本の spec-draft は、確認の後に断られる。取り消しても、破棄して続けても、入力は残る。
      for (const answer of ["キャンセル", "破棄して移る"]) {
        await press("作業領域：");
        await press("spec-draft", true);
        await press(answer);
        const now = await seen();
        assert.equal(now.draft, "書きかけ", answer);
        assert.equal(now.told, answer !== "キャンセル", answer);
      }
      await press("作業領域：");
      await press("メイン", true);
      assert.equal((await seen()).draft, "書きかけ");
      await press("破棄して移る");
      await waitFor(
        () =>
          !![...document.querySelectorAll("button")].find(
            (e) => e.getAttribute("aria-label") === "作業領域：メイン",
          ),
      );
      const moved = await seen();
      assert.equal(moved.draft || undefined, undefined);
      // 前の作業領域で受け付けられなかった理由は、替えた先へ持ち越さない。
      assert.equal(moved.told, false);
      assert.deepEqual(tab.errors, []);
    }));
  test("Tree Grid の列は、幅を決めても省いても見出しと行でそろい、行は中身より低く詰まらない", () =>
    session(async ({ open, run }) => {
      await open(part("Components/WorkTreeItem/work_tree_item.html"));
      const look = () =>
        run(() => {
          const grid = document.querySelector("[role=treegrid]"),
            left = (e) => e.getBoundingClientRect().left,
            head = [...grid.querySelectorAll("[role=columnheader]")]
              .slice(1)
              .map(left);
          return [...grid.querySelectorAll("[role=row][aria-level]")].map(
            (row) => {
              const cells = [...row.querySelectorAll("[role=gridcell]")];
              return [
                Math.max(
                  ...cells.slice(1).map((c, i) => Math.abs(left(c) - head[i])),
                ) < 0.6,
                row.clientHeight + 0.6 >= cells[0].offsetHeight,
              ];
            },
          );
        });
      const set = await look();
      assert.ok(set.length > 2);
      await run(() => {
        for (const e of document.querySelectorAll(
          ".tree-grid-value,[role=columnheader]",
        ))
          e.style.width = "";
      });
      for (const rows of [set, await look()])
        assert.deepEqual(
          rows,
          rows.map(() => [true, true]),
        );
      // 先頭の列の幅を決めても、面と見出しの帯は端まで描き、揃えは幅の有無によらず効く。
      const made = await run(async () => {
        const D = Design,
          sys = document.querySelector(".system").cloneNode(false),
          out = {};
        sys.style.cssText += ";display:block;width:460px";
        document.querySelector("main").prepend(sys);
        for (const [align, width, first] of [
          ["end", undefined, 120],
          ["end", 110, 120],
          ["center", undefined, 120],
          ["center", 110, 120],
          ["end", undefined, undefined],
        ]) {
          const box = document.createElement("div");
          sys.append(box);
          D.dom.createRoot(box).render(
            D.React.createElement(D.TreeGrid, {
              label: "列",
              items: [
                { id: "a", label: "長い名称".repeat(12) },
                { id: "b", label: "短い" },
              ],
              columns: [
                {
                  id: "n",
                  label: "名称",
                  width: first,
                  render: ({ row }) => row.node.label,
                },
                {
                  id: "v",
                  label: "とても長い見出し",
                  align,
                  width,
                  render: ({ row }) => (row.id === "a" ? "1234567" : "5"),
                },
              ],
              onSelect() {},
            }),
          );
          await new Promise((r) => setTimeout(r, 200));
          const at = (e) => {
              const r = document.createRange();
              r.selectNodeContents(e);
              const q = r.getBoundingClientRect();
              return align === "end" ? q.right : (q.left + q.right) / 2;
            },
            head = [...box.querySelectorAll("[role=columnheader]")],
            size = (e) => e.getBoundingClientRect().width;
          out[String(align) + (width ?? "") + (first ? "" : "残り")] = {
            lead: [...box.querySelectorAll("[role=row][aria-level]")].map((r) =>
              Math.round(size(r.querySelector("[role=gridcell]"))),
            ),
            wide: [...box.querySelectorAll("[role=row]")]
              .map((e) => Math.round(size(box) - size(e)))
              .every((x) => x < 3),
            even: [...box.querySelectorAll(".tree-grid-value")].every(
              (e) => Math.abs(at(e) - at(head[1])) < 1,
            ),
          };
        }
        sys.remove();
        return out;
      });
      const right = { lead: [120, 120], wide: true, even: true };
      assert.deepEqual(made, {
        end: right,
        end110: right,
        center: right,
        center110: right,
        end残り: { ...right, lead: made.end残り.lead },
      });
      assert.ok(made.end残り.lead.every((x) => x > 200));
    }));
  test("Tree の項目は、記号や日本語だけが違う ID でも、別の要素の ID になる", () =>
    session(async ({ open, run }) => {
      await open(part("Components/Tree/tree.html"));
      const [ids, owns] = await run(async () => {
        const D = Design,
          box = document.createElement("div");
        document.querySelector(".system").append(box);
        D.dom.createRoot(box).render(
          D.React.createElement(D.Tree, {
            variant: "Base",
            label: "木",
            items: ["設計", "実装", "a/b", "a.b"].map((id) => ({
              id,
              label: id,
            })),
            onSelect() {},
            folds: ["設計", "実装", "a/b", "a.b"],
            below: () => "中身",
            render: ({ row }) => row.node.label,
          }),
        );
        await new Promise((r) => setTimeout(r, 200));
        return [
          [...box.querySelectorAll("[role=treeitem]")].map((e) => e.id),
          box.querySelector("[role=tree]").getAttribute("aria-owns").split(" "),
        ];
      });
      assert.equal(new Set(ids).size, 4);
      assert.deepEqual(owns, ids);
    }));
  test("Breadcrumb は、狭い幅で開いたときも、幅を変えたときも、現在地を残して祖先を畳む", () =>
    session(async ({ tab, open, run, paint, waitFor }) => {
      const look = () =>
        run(() => {
          const nav = document.querySelector("nav.breadcrumb"),
            list = nav.querySelector(".breadcrumb-list"),
            here = nav
              .querySelector(".breadcrumb-current")
              .getBoundingClientRect();
          return {
            fits: list.scrollWidth <= list.clientWidth + 1,
            more: !!nav.querySelector(".breadcrumb-more"),
            here:
              here.width > 20 &&
              here.right <= list.getBoundingClientRect().right + 1,
          };
        });
      const folded = { fits: true, more: true, here: true };
      await tab.size(320, 900);
      await open(part("Components/Breadcrumb/breadcrumb.html"));
      await waitFor(() => !!document.querySelector("nav.breadcrumb"));
      await paint();
      assert.deepEqual(await look(), folded);
      await tab.size(1440, 900);
      await open(part("Components/Breadcrumb/breadcrumb.html"));
      await waitFor(() => !!document.querySelector("nav.breadcrumb"));
      for (const width of ["200px", "160px"]) {
        await run((w) => {
          document.querySelector("nav.breadcrumb").style.width = w;
        }, width);
        await paint();
        await paint();
        assert.deepEqual(await look(), folded, width);
      }
      // 祖先が多くても、描画を繰り返しすぎて表示を失わない。
      const many = await run(async () => {
        const D = Design,
          box = document.createElement("div"),
          sys = document.querySelector(".system").cloneNode(false),
          out = [];
        document.querySelector("main").prepend(sys);
        sys.append(box);
        for (const wide of ["220px", "1200px"]) {
          box.style.width = wide;
          const root = D.dom.createRoot(box);
          root.render(
            D.React.createElement(D.Breadcrumb, {
              parents: Array.from({ length: 120 }, (_, i) => ({
                label: `階層 ${i}`,
                onSelect() {},
              })),
              current: "現在地",
            }),
          );
          await new Promise((r) => setTimeout(r, 200));
          box.style.width = "220px";
          await new Promise((r) => setTimeout(r, 200));
          const list = box.querySelector(".breadcrumb-list");
          out.push(
            !!list &&
              list.scrollWidth <= list.clientWidth + 1 &&
              !!list.querySelector(".breadcrumb-more") &&
              list.textContent.includes("現在地"),
          );
          root.unmount();
        }
        // 現在地まで省いた後に、ちょうど全部が入る幅へ戻すと、すべてを出す。
        const root = D.dom.createRoot(box),
          wait = () => new Promise((r) => setTimeout(r, 200));
        box.style.width = "1200px";
        root.render(
          D.React.createElement(D.Breadcrumb, {
            parents: ["階層0", "階層1"].map((label) => ({
              label,
              onSelect() {},
            })),
            current: "現在地の長い名称",
          }),
        );
        await wait();
        const list = box.querySelector(".breadcrumb-list"),
          own = list.lastElementChild,
          need =
            [...list.children]
              .filter((e) => e !== own)
              .reduce((n, e) => n + e.getBoundingClientRect().width, 0) +
            own.querySelector(".breadcrumb-current").scrollWidth,
          rest = box.clientWidth - list.clientWidth;
        for (const width of [60, Math.ceil(need + rest) + 2]) {
          box.style.width = `${width}px`;
          await wait();
          out.push(!!box.querySelector(".breadcrumb-more"));
        }
        root.unmount();
        sys.remove();
        return out;
      });
      assert.deepEqual(many, [true, true, true, false]);
      assert.deepEqual(tab.errors, []);
    }));
});
