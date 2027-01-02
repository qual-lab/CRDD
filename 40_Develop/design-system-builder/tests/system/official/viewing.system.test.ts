/**
 * @packageDocumentation
 * @responsibility 正式な定義の検査：生成した閲覧画面・試作・部品の見本を実際のブラウザーで開き、選択・復元・利用関係・描画を確かめる。
 * @trace ERB-ST-052
 * @level ST
 * @scope 04_UI/Design_System の試作・画面・部品の見本
 * @boundary 子プロセスとリポジトリ内の一時領域。通信は使わない
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import p from "node:path";
import { after, describe, test } from "node:test";
import { browserPath } from "../../support/browser.ts";
import {
  definitionsRoot,
  load,
  output,
  repository,
  product,
  type Free,
} from "../../support/official.ts";
import { usageOf } from "../../../src/registry/usage.ts";
import { viewing } from "../../support/viewing.ts";
const { logical, valueAt } = await load("generator/design");
/** 定義から求めた利用関係。製品が使う部品の一覧と一致することは、製品側の試験が確かめる。 */
// 試作 D のページが置く名前。
declare const workDesk: Free;
const usage = usageOf(product, logical.definitions);
const { idOf } = await load("contracts/attributes");
const { blurCSS, valueCSS } = await load("renderers/web/bindings");
const { connected } = await load("renderers/web/compiler");
const { input } = await load("@product/runtime");
const wb = JSON.parse(
    fs.readFileSync(
      p.join(definitionsRoot, "UI-000021/Trials/trials.json"),
      "utf8",
    ),
  ),
  trialRoot = p.join(output, "Trials/UI-000021"),
  viewer = p.join(trialRoot, "index.html");
const skip = browserPath()
  ? false
  : "ブラウザーがない（CRDD_BROWSER で指定できる）";
const { session, close } = viewing("viewing-profile", viewer);
after(close);
/** 表示する 8 ビットの色。混色を値で持つか式で持つかで、小数の末尾だけが違うため、描く色で比べる。 */
const shown = (seen) =>
  JSON.parse(JSON.stringify(seen), (_, x) => {
    const found =
      typeof x === "string" && /^(rgba?|color)\((?:srgb )?([^)]*)\)$/.exec(x);
    if (!found) return x;
    const [r, g, b, a = 1] = found[2].match(/[\d.]+/g).map(Number),
      unit = found[1] === "color" ? 255 : 1;
    return [r * unit, g * unit, b * unit, a * 255].map(Math.round).join();
  });
const color = (v) => [...v.components.map((c) => c * 255), v.alpha].join(", ");
const part = (page) => p.join(output, "Products/Workbench", page);
describe("正式な定義の閲覧", { skip, concurrency: 3 }, () => {
  test("案の説明と、変更履歴の版が、実物の版と一致する", () => {
    for (const plan of wb.plans) {
      for (const k of [
        "intent",
        "flow",
        "returnPath",
        "tradeoff",
        "design",
        "layout",
        "hierarchy",
        "adaptation",
      ])
        assert(plan[k], `${plan.id} ${k}`);
      const source = fs.readFileSync(p.join(trialRoot, plan.entry), "utf8"),
        version = source.match(/data-version="([^"]+)"/)[1];
      if (plan.revision) assert.equal(version, plan.revision);
      assert(source.includes(`data-plan="${plan.id}"`));
      assert(
        plan.history[0][0].startsWith(`${version} · `),
        `${plan.id} 最新の変更履歴`,
      );
    }
  });
  test("定義と索引から入口へのリンクは、目次のページか、そのページの中の見出しに着く", () => {
    const text = fs.readFileSync(p.join(output, "index.js"), "utf8"),
      { products } = JSON.parse(
        /^window\.visualIndex=(.*?);?\s*$/s.exec(text)[1],
      ),
      // 目次の行き先。閲覧画面の nodesOf と同じ ID を、索引から求める。
      nodesOf = (x) => [
        ...x.pages.map((n) => ({ id: n.id, path: x.base + n.path })),
        ...x.trials.map((n) => ({ id: `trial-${n.id}`, path: n.path })),
        ...x.screens,
      ],
      wrong = [];
    let count = 0;
    for (const file of [
      p.join(repository, "04_UI/01_User_Interface.md"),
      ...fs
        .readdirSync(definitionsRoot, { recursive: true })
        .map((f) => p.join(definitionsRoot, f))
        .filter((f) => /\.(?:md|html)$/.test(f)),
    ])
      for (const [, hash] of fs
        .readFileSync(file, "utf8")
        .matchAll(/02_Visual_Design\.html#([^\s")]+)/g)) {
        count++;
        const [path, anchor] = decodeURIComponent(hash).split("~"),
          cut = path.indexOf("/"),
          named = products.find((x) => x.namespace === path.slice(0, cut)),
          id = named ? path.slice(cut + 1) : path,
          nodes = (named ? [named] : products).flatMap(nodesOf),
          node = nodes.find((x) => x.id === id && x.path);
        if (!node && !["trials", "screens"].includes(id)) {
          wrong.push(`${file} #${hash}`);
          continue;
        }
        if (
          anchor &&
          // 部品のページの章は、開いたときに描く。着くことは次の試験で確かめる。
          !(node.path.includes("/Components/") && anchor === "relationships") &&
          !new RegExp(`\\sid="${anchor}"`).test(
            fs.readFileSync(p.join(output, node.path), "utf8"),
          )
        )
          wrong.push(`${file} #${hash}（見出しがない）`);
      }
    assert.ok(count);
    assert.deepEqual(wrong, []);
  });
  test("定義書の利用関係へのリンクは、開いた部品のページの Relationships の章に着く", () =>
    session(async ({ open, run, waitFor }) => {
      for (const page of ["WorkCard/work_card.html", "Button/button.html"]) {
        await open(part(`Components/${page}?theme=default#relationships`));
        await waitFor(() => scrollY > 0);
        assert.deepEqual(
          await run(() => {
            const el = document.getElementById("relationships"),
              { top } = el.getBoundingClientRect();
            return [
              document.activeElement === el,
              top > 0 && top < innerHeight,
            ];
          }),
          [true, true],
          page,
        );
      }
    }));
  test("構造のページの実例は、描いた部品の計算値と一致する", () =>
    session(async ({ open, run, waitFor }) => {
      await open(part("Guidelines/structure.html"));
      await waitFor(
        () =>
          document.querySelectorAll("[data-live=background] tr[data-theme]")
            .length === 7 &&
          !!document.querySelector("[data-live=height] .gl-chain"),
      );
      assert.deepEqual(
        await run(() =>
          [
            ...document.querySelectorAll("[data-live=height] .gl-chain code"),
          ].map((c) => c.textContent),
        ),
        [
          "Semantic/Components/Button/Primary/Container/Height",
          "Semantic/Base/Interactive/Control/Height",
        ],
      );
      assert(
        await run(() =>
          [
            ...document.querySelectorAll(
              "[data-live=background] tr[data-theme] small",
            ),
          ].every((s) => s.textContent === "一致"),
        ),
      );
      assert.deepEqual(
        await run(() =>
          [
            ...document.querySelectorAll(
              "[data-live=background] tr[data-theme]",
            ),
          ].map((r) => r.dataset.theme),
        ),
        ["default", "cosmos", "holographic", "snow", "sky", "lagoon", "onyx"],
      );
    }));
  test("試作の表示と標本の指定は、互いに上書きしない", () =>
    session(async ({ open, run }) => {
      await open(`${trialRoot}/D/index.html?mode=preview&spacing=original`);
      assert.equal(
        await run(() => document.querySelector("main.product").dataset.density),
        "standard",
      );
      const workView = () =>
        run(() => document.querySelector(".ws-items").dataset.display);
      assert.equal(await workView(), "Explorer");
      for (const scene of ["explorer", "large", "graph", "timeline", "board"]) {
        await open(`${trialRoot}/D/index.html?mode=preview&scene=${scene}`);
        assert.equal(
          await workView(),
          scene === "large"
            ? "Explorer"
            : scene[0].toUpperCase() + scene.slice(1),
        );
      }
      for (const [scene, key] of Object.entries({
        busy: "busy",
        large: "load",
        running: "running",
        waiting: "waiting",
      })) {
        const url = `${trialRoot}/D/index.html?mode=preview&scene=${scene}`;
        await open(url);
        assert.equal(await run(() => workDesk.data().dataset), key);
        await open(`${url}&data=standard`);
        assert.equal(await run(() => workDesk.data().dataset), "standard");
      }
    }));
  test("試作の比較・設定・復元が働き、登録の誤りは理由を示して止まる", () =>
    session(async ({ tab, open, run, paint, press, sel, waitFor }) => {
      const signature = () =>
        run(() =>
          [
            ...document.querySelectorAll(
              ".trialTools label:has(select),.trialTools [role=tablist],.trialTools .position>button",
            ),
          ].map((n) => n.ariaLabel || n.firstChild.textContent),
        );
      const count = () =>
        run(() => document.querySelectorAll(".trialGrid .viewer").length);
      const note = () =>
        run(() => document.querySelector(".trialNote").textContent);
      const labels = [
        "対象",
        "表示モード",
        "案",
        "ブランド",
        "テーマ",
        "画面",
        "検証データセット",
        "並べ方",
        "表示幅",
        "倍率",
        "初期化",
      ];
      const fixed = async (n) => {
        assert.deepStrictEqual(await signature(), labels);
        assert.equal(await count(), n);
        assert.deepStrictEqual(
          await run(() =>
            Array.from(
              document.querySelectorAll(".modeTabs button"),
              (e) => e.innerText,
            ),
          ),
          ["案比較", "テーマ比較", "ブランド比較", "単体表示"],
        );
      };
      function inject(kind) {
        if (self !== top) return;
        document.addEventListener("readystatechange", () => {
          if (document.readyState !== "interactive") return;
          const node = document.querySelector(".trialSources"),
            u = JSON.parse(node.textContent);
          const d = u.plans.at(-1);
          if (kind === "unknown") u.toolbar = "製品固有の操作";
          if (kind === "duplicate") u.plans.push(d);
          if (kind === "version") d.versions = [{}];
          if (kind === "empty") u.plans.length = 0;
          if (kind === "broken") d.entry = "missing.html";
          if (kind === "add" || kind === "revision") {
            d.intent = "更新した案";
            if (kind === "add") {
              u.plans.push({ ...u.plans[0], id: "E", name: "E" });
              u.screens.extra = "追加画面";
              u.datasets.extra = "追加標本";
              u.themes.extra = "追加テーマ";
            }
          }
          node.textContent = JSON.stringify(u);
        });
      }
      async function fixture(kind) {
        const off = await tab.inject(`(${inject})(${JSON.stringify(kind)})`);
        try {
          await open(`${viewer}?fixture=${kind}`);
        } finally {
          await off();
        }
      }
      await open();
      const ready = (n) =>
        waitFor(
          (n) =>
            document.querySelectorAll(".trialGrid .trialSetup").length === n,
          n,
        );
      const setup = async (i = 0) => {
        await press("試作設定", i);
        await waitFor(() => !!document.querySelector(".trialSettings"));
      };
      const apply = async (key, value) => {
        await run(
          (key, value) => {
            const el = document.querySelector(
              `.trialSettings select[name="${key}"]`,
            );
            el.value = value;
            if (el.value !== value) throw Error(`${key}:${value}`);
            document.querySelector(".trialApply").click();
          },
          key,
          value,
        );
        await waitFor(() => !document.querySelector(".trialSettings"));
      };
      const scenario = () =>
        run(() =>
          [...document.querySelectorAll(".trialGrid .caption a")].map((a) =>
            new URL(a.href).searchParams.get("test.scenario"),
          ),
        );
      await ready(4);
      await setup(3);
      await apply("scenario", "offline");
      assert.deepStrictEqual(await scenario(), [null, null, null, "offline"]);
      await setup(3);
      await press("接続を復旧");
      assert.deepStrictEqual(await scenario(), [null, null, null, null]);
      await setup(3);
      await press("更新を模擬");
      assert(
        await run(() =>
          Array.from(document.querySelectorAll(".trialGrid .caption a")).every(
            (a) => !a.href.includes("test."),
          ),
        ),
      );
      await setup(3);
      await press("この枠を初期化");
      await ready(4);
      await press("テーマ比較");
      await sel("plan", "D");
      await ready(6);
      await setup(1);
      await apply("scenario", "offline");
      assert.deepStrictEqual(await scenario(), [
        null,
        "offline",
        null,
        null,
        null,
        null,
      ]);
      await setup(1);
      await press("接続を復旧");
      await paint();
      await press("単体表示", 6);
      await ready(1);
      await setup();
      await apply("scenario", "read");
      const independent = await run(
        () => document.querySelector(".trialGrid .caption a").href,
      );
      assert.equal(
        new URL(independent).searchParams.get("test.scenario"),
        "read",
      );
      await setup();
      await apply("scenario", "standard");
      assert.deepStrictEqual(await scenario(), [null]);
      await setup();
      await apply("entry", "login");
      await setup();
      await apply("loginAs", "developer");
      assert(
        await run(() =>
          document
            .querySelector(".trialGrid .caption a")
            .href.includes("test.loginAs=developer"),
        ),
      );
      await setup();
      await press("キャンセル");
      assert(await run(() => document.activeElement.matches(".trialSetup")));
      await open();
      await fixed(4);
      assert.deepStrictEqual(
        await run(() =>
          Array.from(
            document.querySelector("[name=screen]").options,
            (o: Free) => o.text,
          ),
        ),
        [
          "Summary",
          "Roadmap",
          "Work",
          "Topic",
          "SourceControl",
          "Files",
          "リポジトリ管理",
          "ワークスペース管理",
          "Action Items",
          "Meetings",
        ],
      );
      assert.equal(
        await run(() => document.querySelector("[name=screen]").value),
        "summary",
      );
      // 画面や検証データによって同じ案の古い実物へ戻らない。
      const paths = await run(() =>
        JSON.parse(
          document.querySelector(".trialSources").textContent,
        ).plans.map((plan) => plan.entry),
      );
      assert.deepStrictEqual(paths, [
        "A/index.html",
        "B/index.html",
        "C/index.html",
        "D/index.html",
      ]);
      assert(
        await run(
          () =>
            !document.querySelector(".trialGrid dialog,.trialNotes") &&
            [...document.querySelectorAll(".trialGrid iframe")].every((e) =>
              e.src.endsWith("theme=default"),
            ),
        ),
      );
      await sel("theme", "sky");
      await sel("layout", "pair");
      await sel("first", "D");
      await sel("zoom", "1");
      await run(() =>
        document.querySelector(".trialGrid .stage").scrollTo(112, 0),
      );
      await press("単体表示", 1);
      await fixed(1);
      assert.deepStrictEqual(
        await run(() =>
          Array.from(
            document.querySelectorAll(".viewer + .trialNotes h3"),
            (n) => n.innerText,
          ),
        ),
        ["設計意図", "デザインシステム案", "変更履歴"],
      );
      assert(
        await run(() =>
          [...document.querySelectorAll(".trialRecord:not([hidden])")].every(
            (n) => n.dataset.log === "D",
          ),
        ),
      );
      assert(
        await run(
          () =>
            !document.querySelector("[name=snapshot]") &&
            document.querySelector(".viewer a").href ===
              document.querySelector(".trialGrid iframe").src,
        ),
      );
      await press("案比較");
      assert(
        await run(
          () =>
            ![...document.querySelectorAll(".trialGrid iframe")].some((f) =>
              f.src.includes("/History/"),
            ),
        ),
      );
      assert(
        await run(
          () =>
            !!document.querySelector(
              ".trialRecord:not([hidden]):not([data-log])",
            ) &&
            !document.querySelector(".trialRecord[data-log]:not([hidden])"),
        ),
      );
      assert.equal(
        await run(() => document.querySelector(".trialGrid .stage").scrollLeft),
        112,
      );
      await press("テーマ比較");
      await sel("plan", "D");
      await sel("layout", "all");
      await sel("screen", "summary");
      await sel("data", "busy");
      await fixed(6);
      await press("単体表示", 6);
      assert.equal(
        await run(() =>
          new URL(
            document.querySelector(".trialGrid iframe").src,
          ).searchParams.get("data"),
        ),
        "busy",
      );
      assert(
        await run(() =>
          document
            .querySelector(".trialGrid iframe")
            .src.endsWith("theme=lagoon"),
        ),
      );
      await sel("data", "standard");
      await sel("screen", "work");
      assert(
        await run(() =>
          document
            .querySelector(".trialGrid iframe")
            .src.includes("D/index.html?scene=explorer&"),
        ),
      );
      await open(`${viewer}?theme=lagoon`);
      await press("初期化");
      assert(
        await run(
          () =>
            !location.search &&
            document
              .querySelector(".trialGrid iframe")
              .src.endsWith("theme=default"),
        ),
      );
      await sel("data", "busy");
      await press("初期化");
      assert.equal(
        await run(() => document.querySelector("[name=data]").value),
        "standard",
      );
      for (const data of Object.keys(wb.datasets)) {
        await sel("data", data);
        for (const screen of Object.keys(wb.screens)) {
          await sel("screen", screen);
          const entries = await run(() =>
            Array.from(
              document.querySelectorAll(".trialGrid .viewer"),
              (box) => {
                const frame = box.querySelector("iframe");
                if (!frame)
                  return box.querySelector(".unavailable")?.textContent;
                const url = new URL(frame.src);
                return [
                  url.pathname.split("/").at(-2),
                  url.searchParams.get("scene"),
                  url.searchParams.get("data"),
                  box.querySelector("a").href === url.href,
                ];
              },
            ),
          );
          assert.deepStrictEqual(
            entries,
            wb.plans.map((p) =>
              p.previews[screen]
                ? [p.id, p.previews[screen], data, true]
                : "画面無し",
            ),
          );
        }
      }
      await fixture("revision");
      await fixed(4);
      await press("単体表示", 4);
      assert(
        await run(() =>
          document
            .querySelector(".trialNotes")
            .innerText.includes("更新した案"),
        ),
      );
      await fixture("add");
      await fixed(5);
      await press("テーマ比較");
      await fixed(7);
      await fixture("empty");
      await fixed(0);
      assert.match(await note(), /未登録/);
      for (const [kind, reason] of Object.entries({
        unknown: /未定義/,
        duplicate: /重複/,
        version: /未定義/,
      })) {
        await fixture(kind);
        assert.match(await note(), reason);
        assert.equal(await count(), 0);
      }
      await assert.rejects(fixture("broken"), /missing\.html/);
      await new Promise((ok) => setTimeout(ok, 8500));
      assert.deepStrictEqual(
        await run(() =>
          Array.from(
            document.querySelectorAll(".trialGrid .unavailable"),
            (n) => n.innerText.slice(0, 4),
          ),
        ),
        ["読込失敗"],
      );
    }));
  test("UI と画面の利用部品を分けて示し、部品から、置く側と経路を逆引きする", () =>
    session(async ({ open, run, waitFor }) => {
      await open(p.join(output, "Screens/UI-000021/index.html"));
      const idOf = (key) => product.parts.find((x) => x.key === key).id;
      await waitFor(() => document.querySelector(".usage .users a"));
      const trace = await run(() => {
        const listed = (id, title) =>
          [...document.querySelectorAll(`#ref-${id} .children`)]
            .filter((x) => x.firstChild.textContent === title)
            .flatMap((x) => [...x.querySelectorAll("a")])
            .map((a) => a.hash.slice(5));
        return {
          direct: listed("SCR-000021", "この画面が使う部品"),
          frame: listed("UI-000021", "この UI が使う部品"),
          placed: listed("UI-000021", "この UI が配置する画面・UI"),
          above: [...document.querySelectorAll("#ref-SCR-000021 .children")]
            .find((x) => x.firstChild.textContent === "この画面を配置する UI")
            .querySelector("a").textContent,
          parts: [...document.querySelectorAll(".usage .part")].map((row) => ({
            id: row.id.slice(4),
            links: [...row.querySelectorAll(":scope>a")].map((a) =>
              a.getAttribute("href"),
            ),
            children: [...row.querySelectorAll(".children:not(.codes) a")].map(
              (a) => a.hash.slice(5),
            ),
            codes: [...row.querySelectorAll(".codes a")].map(
              (a) => `${a.hash.slice(5)} ${a.title}`,
            ),
            users: Object.fromEntries(
              [...row.querySelectorAll(".users a")].map((a) => [
                a.textContent.split(" ")[0],
                a.textContent.split("　").at(-1).split("・"),
              ]),
            ),
          })),
        };
      });
      assert.deepEqual(
        [...trace.direct].sort(),
        [...usage.screens.find((x) => x.id === "SCR-000021").parts].sort(),
      );
      assert.deepEqual(
        [...trace.frame].sort(),
        [...usage.views.find((x) => x.id === "UI-000021").parts].sort(),
      );
      // 向きは UI → 画面だけ。画面の側には、逆引きした配置と条件を示す。
      assert.deepEqual(
        [...trace.placed].sort(),
        fs
          .readdirSync(definitionsRoot)
          .filter((x) => x.startsWith("SCR-"))
          .sort(),
      );
      assert.equal(
        trace.above,
        'UI-000021 の SourceControl（access.stage が "Work" かつ current が "git" かつ sourceModel がある）',
      );
      const usersOf = (id) => trace.parts.find((x) => x.id === id).users;
      // UI と画面の両方が直接使う部品（Select）は、UI では画面を通る経路も分けて示す。
      const select = usersOf("CMP-000010");
      for (const by of ["直接", "SCR-000021 経由"])
        assert(select["UI-000021"].includes(by), by);
      assert(select["SCR-000021"].includes("直接"));
      // UI が直接使う部品（Badge）は、画面を通る利用と分けて示す。
      assert(usersOf("CMP-000036")["UI-000021"].includes("直接"));
      // 上下の境界は Split View が持つため、Splitter は画面の直接利用ではなく、Split View の構成部品として届く。
      const splitter = usersOf("CMP-000064")["SCR-000021"];
      assert(
        trace.direct.includes("CMP-000092") &&
          !trace.direct.includes("CMP-000064") &&
          splitter.includes("CMP-000092 経由"),
        splitter,
      );
      // Title Bar・Function Bar は Application / Workbench が組み立てるため、UI の直接の部品ではなく Application の構成部品として数える（二重に数えない）。
      // ログインの前だけは、Application / Base に、UI が Title Bar を直に置く。
      assert.deepEqual(usersOf("CMP-000067"), {
        "UI-000021": ["直接", "CMP-000093 経由"],
      });
      assert.deepEqual(usersOf("CMP-000068"), {
        "UI-000021": ["CMP-000093 経由"],
      });
      assert.deepEqual(usersOf("CMP-000093"), { "UI-000021": ["直接"] });
      assert(
        await run(() =>
          ["refresh", "search"].every((k, i) => {
            const node = document.querySelector(`[data-symbol="${k}"]`);
            return (
              // 図柄を受け取るだけの Icon Button は、図柄の利用元に数えない。
              !!node.querySelector('a[href="#ref-CMP-000009"]') === !!i &&
              !node.querySelector('a[href="#ref-CMP-000006"]') &&
              node.querySelector('a[href*="SCR-000021"]')
            );
          }),
        ),
      );
      const input = trace.parts.find((x) => x.id === "CMP-000009");
      assert(
        input.users["SCR-000021"].includes("CMP-000070 経由") &&
          !JSON.stringify(input.users).includes("CMP-000088"),
      );
      assert(
        await run(
          () =>
            !document.querySelector(
              '[data-symbol="search"] a[href="#ref-CMP-000088"]',
            ),
        ),
      );
      assert(
        await run(() =>
          ["copy-id", "expand-all", "collapse-all"].every((k) => {
            const el = document.querySelector(`[data-symbol="${k}"]`);
            // 一括の操作は Accordion（CMP-000066）から利用側へ移し、所有は Expansion Control（CMP-000085）に一つにした。旧所有が残らないことも確かめる（Accordion は、項目を通して内包するだけ）。
            return (
              el?.querySelector(
                `a[href="#ref-${k === "copy-id" ? "CMP-000015" : "CMP-000085"}"]`,
              ) &&
              !!el.querySelector('a[href*="SCR-000021/"]') &&
              !el.querySelector('a[href="#ref-CMP-000066"][title]')
            );
          }),
        ),
      );
      const unreached = [];
      for (const row of trace.parts) {
        assert.equal(row.links.length, 1);
        assert(
          fs.existsSync(p.join(output, "Screens/UI-000021", row.links[0])),
          row.links[0],
        );
        assert(
          fs
            .readFileSync(
              p.join(definitionsRoot, row.id, "component_definition.md"),
              "utf8",
            )
            .includes(row.links[0].replace(/^.*?Products\/\w+\//, "")),
          row.id,
        );
        if (trace.direct.includes(row.id))
          assert(row.users["SCR-000021"].includes("直接"));
        for (const child of row.children) {
          assert(trace.parts.some((x) => x.id === child));
          if (trace.direct.includes(row.id)) {
            const via = trace.parts
              .find((x) => x.id === child)
              .users["SCR-000021"]?.includes(`${row.id} 経由`);
            if (!via) unreached.push(`${row.id} ${child}`);
          }
        }
      }
      // 実装だけの共用は残っていない。
      assert.deepEqual(
        trace.parts.find((x) => x.id === idOf("TreeGrid")).codes,
        [],
      );
      // 画面が使わない Variant だけの部品には、経由を示さない。
      // 画面は Text Field の Search も直接置くため、Search だけが使う図柄と消去の操作にも経由を示す。
      assert.deepEqual(unreached, []);
      assert(
        await run(
          () =>
            document
              .querySelector("[data-materials]")
              .textContent.includes("refresh") &&
            document
              .getElementById("ref-CMP-000021")
              .querySelector(".users")
              .textContent.includes("経由"),
        ),
      );
      await open();
      await run(() => {
        document.querySelector("#assembly").open = true;
      });
      await waitFor(
        () => document.querySelectorAll("#assembly iframe").length === 2,
      );
      assert(
        await run(() =>
          [...document.querySelectorAll("#assembly iframe")].every(
            (f) => new URL(f.src).searchParams.get("theme") === "default",
          ),
        ),
      );
      assert(
        await run(() =>
          document
            .querySelector("#brand-proof a")
            .href.includes("combinations.html"),
        ),
      );
      assert(
        await run(
          () =>
            document.querySelector(".trialTools [name=brand]").disabled &&
            document.querySelector(".trialTools [name=brand]").value ===
              "crdd" &&
            document.querySelectorAll(".modeTabs button")[2].disabled,
        ),
      );
    }));
  test("選定した試作・画面・部品の見本で、同じ部品の色と太さが一致する", () =>
    session(async ({ tab, open, run, paint, waitFor }) => {
      async function detail(expected) {
        await waitFor(
          () => document.querySelectorAll(".relation-list dt").length === 5,
        );
        assert.deepEqual(
          await run(() => [
            [...document.querySelectorAll(".doc-section[id]")].map(
              (el) => el.id,
            ),
            [...document.querySelectorAll(".review-nav button")].map((el) =>
              el.textContent.trim(),
            ),
            [...document.querySelectorAll(".relation-list dt")].map(
              (el) => el.textContent,
            ),
            !!document.querySelector("#preview .review-controls"),
            !!document.querySelector(".anatomy-figure"),
          ]),
          [
            ["preview", "variants", "tokens", "interface", "relationships"],
            ["Preview", "Variations", "Tokens", "Interface", "Relationships"],
            [
              ...[
                "継承元",
                "構成部品",
                "使用している部品",
                "使用している Custom 部品",
              ].map((v, i) => `${v}（${expected[i]}）`),
              "構成",
            ],
            true,
            false,
          ],
        );
        for (const i of [1, 2, 3, 0]) {
          await run(
            (index) =>
              document.querySelectorAll(".review-nav button")[index].click(),
            i,
          );
          await paint();
          await paint();
          assert.deepEqual(
            await run(
              (index) => [
                document.querySelectorAll(".review-nav button")[index]
                  .ariaCurrent,
                document
                  .querySelectorAll(".doc-section")
                  [index].getBoundingClientRect().top >=
                  document.querySelector("#page-tools").getBoundingClientRect()
                    .bottom -
                    1,
              ],
              i,
            ),
            ["location", true],
            `章移動 ${i}`,
          );
        }
      }
      // 選定版・利用画面・単独見本の適用結果を比較する。テーマ値が同じでも継承や合成は違い得る。
      for (const theme of [
        "default",
        "cosmos",
        "holographic",
        "snow",
        "sky",
        "lagoon",
      ]) {
        const snapshot = async (target, trial) => {
          await open(`${p.join(output, target)}&theme=${theme}&data=standard`);
          await waitFor(
            () =>
              !!document.querySelector(
                ".rx-file[aria-pressed=true],.list-item-choice[aria-pressed=true]",
              ),
          );
          return run((trial) => {
            const row = document.querySelector(
              `${trial ? ".rx-file" : ".list-item-choice"}[aria-pressed=true]`,
            );
            const style = (el) => {
              const s = getComputedStyle(el),
                label = getComputedStyle(
                  el.querySelector(
                    '[data-text="BodyMedium"],.text[data-variant="BodyMedium"]',
                  ) ?? el,
                );
              return [label.color, s.backgroundColor, label.fontWeight];
            };
            const btn = (name) =>
              [...document.querySelectorAll("button")].find(
                (el) => el.textContent.trim() === name,
              );
            return {
              row: style(row),
              path: style(
                row.querySelector(
                  trial ? "small" : ".changed-file-item-path .text",
                ),
              ),
              mark: style(
                row.querySelector(
                  trial ? ".change-mark" : ".changed-file-item-status",
                ),
              ),
              primary: style(btn("＋ ステージ")),
              toggle: style(btn("折り返し")),
            };
          }, trial);
        };
        const trial = await snapshot(
          "Trials/UI-000021/D/index.html?mode=preview&scene=diff",
          true,
        );
        const screen = await snapshot(
          "Screens/SCR-000021/index.html?mode=preview",
          false,
        );
        // 面の塗りと文字の太さは選定版と比べる。文字の色と、選んだ行の面は選定の後に改めたため、今の役割の色と比べる。
        const expected = structuredClone(trial),
          value = (id) =>
            valueAt(input, `Semantic.${id}`, { brand: "crdd", theme }).$value,
          role = (id) => `rgba(${color(value(`Base.${id}.Color`))})`;
        expected.row[0] = expected.toggle[0] = role("Structural.Foreground");
        expected.row[1] = role("Interactive.Selected");
        // 一段の行は、ファイル名を中くらいの太さで示す。選定版は行そのものの太さを読む。
        expected.row[2] = "500";
        expected.path[0] = role("Structural.Secondary");
        expected.mark[0] = `rgba(${color(value("Components.ChangedFileItem.Primary.Status.Fill.Modified")[0].color)})`;
        if (theme === "default") {
          // 選定版の主操作の面は CSS の混色、画面は混ぜた後の色を不透明にした値。丸めと定義の値を区別する。
          const [before, after] = await run(() => {
            const el = document.createElement("span");
            document.body.append(el);
            const computed = (css) => {
              el.style.color = css;
              if (!el.style.color) throw Error(css);
              return getComputedStyle(el).color;
            };
            const w = 28 * 0.97;
            try {
              return [
                computed(
                  "color-mix(in srgb,rgb(70,210,255) 72%,rgba(236,248,255,.97))",
                ),
                computed(
                  `color(srgb ${[70, 210, 255].map((c, i) => (c * 72 + [236, 248, 255][i] * w) / ((72 + w) * 255)).join(" ")})`,
                ),
              ];
            } finally {
              el.remove();
            }
          });
          assert.equal(trial.primary[1], before);
          expected.primary[1] = after;
        }
        assert.deepEqual(shown(screen), shown(expected), theme);
        await open(part("Components/Button/button.html?theme=") + theme);
        await waitFor(() => !!document.querySelector(".review-controls"));
        assert.equal(
          await run(() =>
            document
              .querySelector(".doc-section .demo button")
              .getAttribute("data-variant"),
          ),
          "Secondary",
        );
        if (theme === "default") {
          // Button を使う Components は、Viewer 4件が内蔵のボタンを外したため 9 から 5 になった。
          // Button を使う Patterns は、Main Content / Base の狭い幅の「戻る」が加わり 1 から 2 になった。
          // その後 Dialog を Patterns から Components へ移した（D4）ため、Components は 6、Patterns は Main Content だけの 1 になった。
          // 構成部品を直接使う部品に限った（§5）ため、確認の操作の Button を画面が渡す Dialog が外れ、Components は 5 になった。
          // 日付と時刻の部品（Calendar・Time Picker・Date Field）が Button を置いたため、Components は 8 になった。
          await detail([1, 1, 8, 1]);
          await tab.size(390, 900);
          try {
            await paint();
            // 密度の切替は持たない。選択を持つ Toggle だけ OFF・ON の2行で、Variant の見出しは結合せず各行に示す。
            assert.equal(
              await run(
                () =>
                  document.querySelectorAll("#variants .vs-select button")
                    .length,
              ),
              0,
            );
            assert.deepEqual(
              await run(() =>
                [
                  ...document.querySelectorAll("#variants .vs-matrix tbody tr"),
                ].map((r) => [
                  r.querySelector("th")?.textContent ?? "",
                  r.querySelector("th")?.rowSpan ?? 0,
                  r.querySelector(".vs-selection")?.textContent,
                ]),
              ),
              [
                ["Primary", 1, "—"],
                ["Secondary", 1, "—"],
                ["Danger", 1, "—"],
                ["Toggle", 1, "OFF"],
                ["Toggle", 1, "ON"],
              ],
            );
            const labels = () =>
              [...document.querySelectorAll("#variants .vs-matrix tbody th")]
                .slice(-3)
                .map((e) => e.getBoundingClientRect().x);
            await run(() => {
              document.querySelector("#variants .vs-matrix").scrollLeft = 0;
            });
            const left = await run(labels);
            assert(left.every((x) => x === left[0]));
            assert(
              await run(() => {
                const el = document.querySelector("#variants .vs-matrix");
                el.scrollLeft = el.scrollWidth;
                return el.scrollLeft > 0;
              }),
            );
            await paint();
            assert.deepEqual(await run(labels), left, "Variant の見出しを固定");
            // 焦点は列にせず、切替で重ねる。無効の見本には描かない。
            assert.deepEqual(
              await run(() => {
                const box = document.querySelector("#variants .vs-focus input");
                box.click();
                return [
                  ...document.querySelectorAll("#variants .vs-matrix thead th"),
                ].map((e) => e.textContent);
              }),
              [
                "Variant",
                "選択状態",
                "Default",
                "Hover",
                "Pressed",
                "Disabled",
              ],
            );
            await paint();
            assert.equal(
              await run(
                () =>
                  document.querySelectorAll(
                    "#variants .vs-matrix [aria-disabled=true][data-focus=true]",
                  ).length,
              ),
              0,
            );
            assert(
              await run(
                () =>
                  document.querySelectorAll(
                    "#variants .vs-matrix [data-focus=true]",
                  ).length > 0,
              ),
            );
            await run(() =>
              document.querySelector("#variants .vs-focus input").click(),
            );
          } finally {
            await tab.size(1440, 900);
            await paint();
          }
        }
        await run(() => {
          const sel = document.querySelector(
            '#preview .review-controls select[aria-label="Variant"]',
          );
          sel.value = "Primary";
          sel.dispatchEvent(new Event("change", { bubbles: true }));
        });
        await waitFor(
          () =>
            !!document.querySelector(
              '.doc-section:first-child .demo [data-variant="Primary"]',
            ),
        );
        assert.deepEqual(
          await run(() => {
            const btn = document.querySelector(
                '.doc-section:first-child .demo [data-variant="Primary"]',
              ),
              label = getComputedStyle(
                btn.querySelector('.text[data-variant="BodyMedium"]'),
              );
            return [
              label.color,
              getComputedStyle(btn).backgroundColor,
              label.fontWeight,
            ];
          }),
          expected.primary,
          theme,
        );
        await run(() =>
          document.querySelector(".review-controls button").click(),
        );
        await waitFor(
          () =>
            !!document.querySelector(
              '.doc-section:first-child .demo [data-variant="Secondary"]',
            ),
        );
      }
    }));
  test("焦点の重ねは、操作できる見本の対象の要素だけに描く", () =>
    session(async ({ tab, open, run, paint, waitFor }) => {
      // 焦点の重ね：OFF は枠0、ON は操作できる見本ごとに枠1（対象の要素だけ）、無効は枠0。修正した不具合（Radio 0、Segmented 2、Split の左右同時、Identifier 0、Link 無効の Tab 到達）の回帰。
      const rings = async (page) => {
        await open(part(page));
        await waitFor(() => !!document.querySelector("#variants .vs-fixed"));
        const count = () =>
          run(() =>
            [...document.querySelectorAll("#variants td,#variants .vs-item")]
              .filter((td) => td.querySelector(".vs-fixed"))
              .map((td) => {
                const drawn = [
                  ...td.querySelectorAll("[data-focus=true]"),
                ].filter((e) => {
                  const c = getComputedStyle(e);
                  return (
                    c.outlineStyle !== "none" && parseFloat(c.outlineWidth) > 0
                  );
                });
                return {
                  off: !!td.dataset.nofocus,
                  marks: td.querySelectorAll("[data-focus=true]").length,
                  drawn: drawn.length,
                  where: drawn
                    .map(
                      (e) =>
                        e.tagName.toLowerCase() +
                        (e.closest("label")?.textContent ?? ""),
                    )
                    .join(),
                };
              }),
          );
        const off = await count();
        assert(
          off.every((c) => c.marks === 0),
          `${page} OFF`,
        );
        await run(() =>
          document.querySelector("#variants .vs-focus input").click(),
        );
        await paint();
        const on = await count();
        await run(() =>
          document.querySelector("#variants .vs-focus input").click(),
        );
        await paint();
        return on;
      };
      for (const page of [
        "Components/RadioButton/radio_button.html",
        "Components/Button/button.html",
        "Components/TextField/text_field.html",
        "Components/Select/select.html",
        "Components/Checkbox/checkbox.html",
        "Components/Link/link.html",
        "Components/TextArea/text_area.html",
        "Components/DateField/date_field.html",
        "Components/RadioGroup/radio_group.html",
        "Components/CheckboxGroup/checkbox_group.html",
        "Components/FormField/form_field.html",
        "Components/FormGroup/form_group.html",
      ]) {
        const on = await rings(page);
        for (const c of on)
          assert.deepEqual(
            [c.marks, c.drawn],
            c.off ? [0, 0] : [1, 1],
            `${page} ${JSON.stringify(c)}`,
          );
      }
      const segments = await rings(
        "Components/SegmentedControl/segmented_control.html",
      );
      // 図柄だけの項目は、文字を持たない label として数える。
      // 排他選択の枠は、選択中で有効な項目（選択中が無効なら最初の有効な項目）に一つだけ描く。
      assert.deepEqual(
        segments
          .filter((c) => !c.off)
          .map((c) => c.where)
          .filter((v, i, a) => a.indexOf(v) === i)
          .sort(),
        ["label", "label中", "label小", "label日", "label週"],
      );
      await run(() =>
        document.querySelector("#variants .vs-focus input").click(),
      );
      await paint();
      const stops = await run(() =>
        [...document.querySelectorAll("#variants .vs-fixed")].map((fx) => {
          const mark = fx.querySelector("[data-focus=true]"),
            inputs = [...fx.querySelectorAll("input[type=radio]")].filter(
              (i) => !i.disabled,
            ),
            stop = inputs.find((i) => i.checked) ?? inputs[0];
          return (
            !mark ||
            (!!stop &&
              (mark.contains(stop) || stop.parentElement.contains(mark)))
          );
        }),
      );
      await run(() =>
        document.querySelector("#variants .vs-focus input").click(),
      );
      await paint();
      assert(
        stops.length > 0 && stops.every(Boolean),
        `排他選択の枠の位置 ${JSON.stringify(stops)}`,
      );
      const split = await rings("Components/SplitButton/split_button.html");
      assert(
        split.every((c) =>
          c.off ? c.marks === 0 : c.marks === 1 && c.drawn === 1,
        ),
      );
      // Split Button：左の行は主操作、右の行はメニューを開くトリガーに枠を描き、開いたメニューは自分のセルの内側に収める。
      await run(() =>
        document.querySelector("#variants .vs-focus input").click(),
      );
      await paint();
      const splitCells = await run(() =>
        [...document.querySelectorAll("#variants td")]
          .filter((td) => td.querySelector(".vs-fixed"))
          .map((td) => {
            const mark = td.querySelector("[data-focus=true]"),
              menu = td.querySelector(".popover-container"),
              c = td.getBoundingClientRect(),
              m = menu?.getBoundingClientRect();
            let tr: Element = td.closest("tr");
            while (tr && !tr.querySelector("th.vs-target"))
              tr = tr.previousElementSibling;
            return {
              target:
                tr?.querySelector("th.vs-target")?.textContent.trim() ?? "",
              off: !!td.dataset.nofocus,
              side: !mark
                ? ""
                : mark.matches(".split-button>.button")
                  ? "main"
                  : mark.matches(".split-button-menu-button")
                    ? "menu"
                    : "other",
              open: !!menu,
              inside:
                !m ||
                (m.left >= c.left &&
                  m.right <= c.right &&
                  m.top >= c.top &&
                  m.bottom <= c.bottom),
            };
          }),
      );
      await run(() =>
        document.querySelector("#variants .vs-focus input").click(),
      );
      await paint();
      assert(
        splitCells.every(
          (c) =>
            c.off ||
            (c.target === "左・主操作"
              ? c.side === "main"
              : c.target === "右・メニュー" && c.side === "menu"),
        ),
        `Split Button の枠の対象（行の対象と一致） ${JSON.stringify(splitCells)}`,
      );
      assert(
        splitCells.some((c) => c.side === "main") &&
          splitCells.some((c) => c.side === "menu"),
      );
      assert(
        splitCells
          .filter((c) => c.open && !c.off)
          .every((c) => c.side === "menu"),
        "開いたメニューの行はトリガーに枠",
      );
      assert(
        splitCells.some((c) => c.open) && splitCells.every((c) => c.inside),
        `開いたメニューがセルの内側に収まる ${JSON.stringify(splitCells)}`,
      );
      const identifier = await rings("Components/Identifier/identifier.html");
      assert.deepEqual(
        identifier.map((c) => [c.marks, c.where.startsWith("button")]),
        [
          [0, false],
          [1, true],
        ],
      );
      // 入力エラーの見本は焦点を重ねても境界のエラー色を保つ。
      await open(part("Components/TextField/text_field.html"));
      await waitFor(() => !!document.querySelector("#variants .vs-fixed"));
      const invalid = () =>
        run(() => {
          const f = [...document.querySelectorAll("#variants td")]
            .find((td) => td.querySelector("[aria-invalid=true]"))
            ?.querySelector(".text-field");
          return getComputedStyle(f).borderTopColor;
        });
      const before = await invalid();
      await run(() =>
        document.querySelector("#variants .vs-focus input").click(),
      );
      await paint();
      assert.equal(await invalid(), before);
      // 無効の Link は Tab で通過し、移動先が不明な Link は到達できる（Preview の実物で確かめる）。
      for (const [target, reach] of [
        ["無効", 0],
        ["不正なURL", 1],
      ]) {
        await open(part("Components/Link/link.html"));
        await waitFor(
          () => !!document.querySelector("#preview .review-controls"),
        );
        await run((v) => {
          const s = [
            ...document.querySelectorAll("#preview .review-controls select"),
          ].find((x) => [...x.options].some((o) => o.text === v));
          s.value = [...s.options].find((o) => o.text === v).value;
          s.dispatchEvent(new Event("change", { bubbles: true }));
        }, target);
        await paint();
        await run(() => {
          document.activeElement?.blur();
          scrollTo(0, 0);
        });
        let hits = 0;
        for (let i = 0; i < 300; i++) {
          await tab.key("Tab", 9);
          const r = await run(() => ({
            body: document.activeElement === document.body,
            hit: !!document.activeElement.closest(
              "#preview :is(.link-container,.link-broken)",
            ),
          }));
          if (r.hit) hits++;
          if (r.body && i > 3) break;
        }
        assert.equal(hits, reach, `Link ${target}`);
      }
    }));
  test("接続先の CSS の性質はどれも実在し、解決した値を受け入れる", () =>
    session(async ({ run, open }) => {
      await open();
      const environment = { brand: "crdd", theme: "default" },
        pairs = new Map();
      for (const node of logical.nodes.values())
        for (const slot of node.slots.values()) {
          const { cssProperty } = connected.at(node, slot);
          if (!cssProperty || cssProperty.startsWith("--")) continue;
          for (const state of Object.keys(slot.cells)) {
            const id = idOf(node, slot.path, state),
              { $type, $value } = valueAt(input, id, environment);
            // 層は background-image が描く。ここでは一色になる塗りを確かめる。
            if ($type === "fill" && [$value].flat().length > 1) continue;
            // ぼかしは、量から作った効果を描く。
            const value = String(
              slot.property === "Blur"
                ? blurCSS($value)
                : valueCSS($type, $value, slot.property),
            );
            pairs.set(`${cssProperty}:${value}`, [cssProperty, value, id]);
          }
        }
      const refused = (list) =>
        run((list) => {
          const { style } = document.createElement("i");
          return list.filter(([name, value]) => {
            if (!(name in style)) return true;
            style[name] = "";
            style[name] = value;
            return style[name] === "";
          });
        }, list);
      assert.ok(pairs.size > 100, String(pairs.size));
      assert.deepEqual(await refused([...pairs.values()]), []);
      // 名前は正しくても、色を寸法へは描けない。CSS にない名前も受け入れない。
      const red = valueCSS(
          "fill",
          [
            {
              kind: "solid",
              color: { colorSpace: "srgb", components: [1, 0, 0], alpha: 1 },
            },
          ],
          "Fill",
        ),
        wrong = [
          ["width", red, "Fill"],
          ["widht", "10px", "Width"],
        ];
      assert.deepEqual(
        await refused([...wrong, ["backgroundColor", red, "Fill"]]),
        wrong,
      );
    }));
  test("色の一覧は、描き始めから描き終わりまで、広い画面で横にはみ出さない", () =>
    session(async ({ tab, open, run }) => {
      await tab.size(1440, 900);
      // 見本の大きさを合わせる前の一瞬も見落とさないよう、描くたびに最大のはみ出しを残す。
      await tab.inject(
        "window.spill=0;window.drawn=0;(function look(){const r=document.documentElement;if(r&&document.body){spill=Math.max(spill,r.scrollWidth-r.clientWidth);drawn++}requestAnimationFrame(look)})()",
      );
      for (const product of ["Standard", "Workbench"]) {
        await open(p.join(output, `Products/${product}/Tokens/palette.html`));
        const [spill, drawn] = await run(() => [window.spill, window.drawn]);
        assert.ok(drawn > 1, product);
        assert.equal(spill, 0, product);
      }
    }));
  test("画面の比較は、いまの表示が受けない条件では題と中身が一致しないことを知らせ、受ける表示では条件どおりに描く", () =>
    session(async ({ open, run, waitFor }) => {
      const choose = (has, text) =>
          run(
            (has, text) => {
              const el = [...document.querySelectorAll("select")].find((e) =>
                [...e.options].some((x) => x.text === has),
              );
              el.value = [...el.options].find((x) => x.text === text).value;
              el.dispatchEvent(new Event("change", { bubbles: true }));
            },
            has,
            text,
          ),
        notes = () =>
          run(() =>
            [...document.querySelectorAll(".viewer .note")].map((e) =>
              e.hidden ? "" : e.textContent,
            ),
          );
      await open(p.join(output, "Screens/SCR-000023/index.html"));
      await choose("比較しない", "状態");
      await waitFor(
        () =>
          [...document.querySelectorAll(".viewer .note")].filter((e) =>
            /一致しません/.test(e.textContent),
          ).length === 2,
      );
      for (const x of await notes()) assert.match(x, /画面だけ/);
      await choose("比較しない", "比較しない");
      await choose("画面だけ", "画面だけ");
      await choose("比較しない", "状態");
      await waitFor(
        () =>
          [...document.querySelectorAll(".viewer .controls select")].filter(
            (e) =>
              [...e.options].some((x) => /連携済み/.test(x.text)) &&
              !e.parentElement.hidden,
          ).length === 2,
      );
      for (const x of await notes()) assert.doesNotMatch(x, /一致しません/);
    }));
});
