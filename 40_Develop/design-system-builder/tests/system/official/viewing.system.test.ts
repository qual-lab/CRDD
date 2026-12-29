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
import { describe, test } from "node:test";
import { browserPath, launch } from "../../support/browser.ts";
import {
  definitionsRoot,
  load,
  output,
  repository,
  product,
} from "../../support/official.ts";
import { screenParts, uiParts } from "../../support/usage.ts";
const { logical, valueAt } = await load("generator/design");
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
let opened = 0;
/** 一続きの確認。裏に回ったタブは描画が間引かれるため、確認ごとにブラウザーを分けて並行に進める。終わりに、画面の誤りと通信がないことを確かめる。 */
async function session(body) {
  const browser = await launch(
      p.join(
        repository,
        ".crdd-tmp/tests/design-system-builder",
        `viewing-${process.pid}-${++opened}`,
      ),
    ),
    tab = await browser.tab();
  const run = (fn, ...args) => tab.run(`(${fn})(...${JSON.stringify(args)})`);
  const paint = () =>
    run(async () => {
      await document.fonts.ready;
      await new Promise((ok) =>
        requestAnimationFrame(() => requestAnimationFrame(ok)),
      );
    });
  const open = async (file = viewer) => {
    const [, path, rest] = /^([^?#]*)(.*)$/.exec(file);
    await tab.open(path, rest);
    await paint();
    await paint();
    assert.deepEqual([tab.errors, tab.requests], [[], []], file);
  };
  const waitFor = async (fn, ...args) =>
    tab.until(`(${fn})(...${JSON.stringify(args)})`);
  const sel = async (name, v) => {
    await run(
      (k, v) => {
        const el = document.querySelector(`.trialPanel [name=${k}]`);
        if (!el) throw Error(`${k} not found`);
        el.value = v;
        if (el.value !== v) throw Error(`unknown ${v}`);
        el.dispatchEvent(new Event("change", { bubbles: true }));
      },
      name,
      v,
    );
    await paint();
  };
  const press = async (name, i = 0) => {
    await run(
      (n, i) => {
        const b = [...document.querySelectorAll(".trialPanel button")].filter(
          (x) => x.textContent === n,
        )[i];
        if (!b) throw Error(n);
        b.click();
      },
      name,
      i,
    );
    await paint();
  };
  try {
    await body({ tab, run, paint, open, waitFor, sel, press });
  } finally {
    await browser.close();
  }
}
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
const part = (page) => p.join(output, "Products/Workbench", page);
describe("正式な定義の閲覧", { skip, concurrency: 4 }, () => {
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
            .length === 6 &&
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
        ["default", "cosmos", "holographic", "snow", "sky", "lagoon"],
      );
    }));
  test("入口や配置が違っても、同じ標本なら観測・所属・状態・変更は一致する", async () => {
    const baselines = new Map();
    let checked = 0;
    assert.deepStrictEqual(Object.keys(wb.datasets), [
      "standard",
      "busy",
      "load",
      "running",
      "waiting",
      "admin-only",
      "no-repos",
    ]);
    await Promise.all(
      Object.keys(wb.datasets).map((data) =>
        session(async ({ open, run, paint }) => {
          for (const proposal of wb.plans)
            for (const [screen, scene] of Object.entries(proposal.previews)) {
              assert.equal(typeof scene, "string");
              const entry = p.join(trialRoot, proposal.entry);
              await open(`${entry}?mode=preview&scene=${scene}&data=${data}`);
              const label = [data, proposal.id, screen].join(" ");
              assert(
                await run(
                  () =>
                    !document.querySelector(
                      "[data-act=lab],[data-ac=loginLab],[data-w=test],.trialSetup,.doc",
                    ),
                ),
                label,
              );
              if (["admin-only", "no-repos"].includes(data)) {
                const status = await run(() => [
                  sampleKey,
                  s.repo,
                  s.space,
                  visibleRuns().length,
                  document.body.innerText,
                  !!document.querySelector(
                    ".monitor,.dy-main,.ws-items,.dy-item,.panes,[data-choice=space],[data-r='menu:space']",
                  ),
                ]);
                assert.deepStrictEqual(
                  status.slice(0, 4),
                  [data, "", "", 0],
                  label,
                );
                assert(
                  !status[5] &&
                    !/(?:T-184|TSK-000184|TOPIC-000038|TOP-37|ui-perf)/.test(
                      status[4],
                    ) &&
                    (screen === "repos" || !status[4].includes("Atlas")),
                  label,
                );
                if (screen === "repos") {
                  assert(
                    !status[4].includes("本人確認") &&
                      !(await run(
                        () => !!document.querySelector("dialog[open]"),
                      )),
                    label,
                  );
                  const list = await run(() => [
                    document.querySelectorAll('[data-r^="inspect:"]').length,
                    !!document.querySelector('[data-r="switch"]'),
                  ]);
                  assert.deepStrictEqual(
                    list,
                    [data === "admin-only" ? 3 : 0, false],
                    label,
                  );
                } else
                  assert(
                    status[4].includes(
                      data === "admin-only"
                        ? "利用できるリポジトリがありません"
                        : "リポジトリが登録されていません",
                    ),
                    label,
                  );
                checked++;
                continue;
              }
              const facts = await run(() => {
                const rows = window.workDesk?.data().rows || sample.rows;
                const { goals, work } = currentPlan(rows);
                return {
                  dataset: sampleKey,
                  rows,
                  measure,
                  series,
                  observedAt,
                  actual,
                  planned,
                  goals: goals.length,
                  work: work.length,
                  counts: sample.states.map(
                    (k) => work.filter((t) => t.state === k).length,
                  ),
                  decisions: myDecisions,
                  actions: sample.actions,
                  commits,
                  topic: sample.topic,
                  topics: sample.topicCount,
                  plan: sample.planAt,
                  brief: sample.briefing,
                  monitor: visibleRuns().map((r) => [r.id, r.state, r.space]),
                  tasks: tasks.map((t) => [
                    t.id,
                    t.state,
                    t.owners.map((i) => objectiveIds[i]),
                  ]),
                };
              });
              checked++;
              assert.equal(facts.dataset, data, label);
              assert.equal(facts.observedAt, "12/23 11:00", label);
              assert.equal(facts.topic.deadline, "期限超過 12/22 17:00", label);
              assert.equal(facts.actions[0][0], "12/22", label);
              if (!baselines.has(data)) baselines.set(data, facts);
              const expected = structuredClone(baselines.get(data));
              if (proposal.id === "D") {
                if (screen === "work") {
                  const ids = await run(() =>
                    workDesk.data().rows.map((r) => business.id(r.id)),
                  );
                  assert.equal(new Set(ids).size, ids.length, label);
                  assert(
                    ids.every((id) => /^(MLS|OBJ|TSK)-[0-9]{6}$/.test(id)),
                    label,
                  );
                  if (data === "standard") {
                    assert.deepStrictEqual(
                      await run(() =>
                        workDesk
                          .data()
                          .rows.flatMap((r) =>
                            business
                              .history(r, false)
                              .filter((n) => n === 2)
                              .map((n) => business.attempt(r.id, n)),
                          )
                          .sort(),
                      ),
                      ["TSK-000184 / ATM-000002", "TSK-000192 / ATM-000002"],
                    );
                  }
                }
                if (scene === "topics") {
                  const list = await run(() =>
                    reviewDesk.journal
                      .snapshot()
                      .list.map((t) => [t.id, t.title]),
                  );
                  assert.equal(
                    new Set(list.map((x) => x[0])).size,
                    list.length,
                    label,
                  );
                  assert.equal(
                    Object.fromEntries(list)["TOPIC-000037"],
                    "Workbench で設計書をどうレビューするか",
                  );
                  assert.equal(
                    Object.fromEntries(list)["TOPIC-000038"],
                    "描画の改善を待って公開するか",
                  );
                }
              }
              assert.deepStrictEqual(facts, expected, label);
              const text = await run(() =>
                document.body.innerText.replace(/\s+/g, ""),
              );
              assert(text.length > 40, label);
              assert(!/undefined|NaN/.test(text), label);
              if (data === "running")
                assert(
                  !/1\.7秒|試行#02|e71bc28|8fd230c|c18ae70|継続を判断/.test(
                    text,
                  ),
                  `${label} 計測前`,
                );
              if (
                screen === "decision" &&
                proposal.id === "C" &&
                data === "running"
              ) {
                assert(
                  text.includes("初回計測を待つ") &&
                    !/目標未達|再計測/.test(text),
                  label,
                );
              }
              if (screen === "summary") {
                if (proposal.id === "A")
                  assert(
                    await run(
                      () =>
                        !!(
                          document.querySelector(".summary > .attention") &&
                          document.querySelector(".brief > .metrics")
                        ),
                    ),
                    label,
                  );
                const releaseId = "TOPIC-000038";
                for (const value of data === "running"
                  ? ["未算出", "計測ログ", releaseId]
                  : ["80%", "68%", "1.7秒", releaseId])
                  assert(text.includes(value), `${label} ${value}`);
                if (data === "busy") {
                  assert(text.includes("追加計測を委任するか"), label);
                  if (proposal.id === "C")
                    await run(() =>
                      document
                        .querySelector('[data-act="nav:actions"]')
                        .click(),
                    );
                  assert(
                    await run(() =>
                      document.body.innerText.includes("次回確認日を連絡する"),
                    ),
                    label,
                  );
                }
              }
              if (screen === "work") {
                if (data === "waiting")
                  assert(text.includes("実行待ち"), label);
                if (data === "running")
                  assert(
                    text.includes(
                      proposal.id === "D" ? "TSK-000185" : "T-185",
                    ) && text.includes("実行中"),
                    label,
                  );
                if (data === "load") {
                  await run(() => {
                    document.querySelector(".monitor").click();
                    document.querySelector('[data-act="run:L-998"]').click();
                  });
                  await paint();
                  assert(
                    await run(
                      () =>
                        document.body.innerText.includes(
                          plan === "D" ? "TSK-100998" : "L-998",
                        ) && document.body.innerText.includes("読み上げ順"),
                    ),
                    label,
                  );
                  await open(
                    `${entry}?mode=preview&scene=${scene}&data=${data}`,
                  );
                  assert.equal(
                    await run(
                      () =>
                        (window.workDesk?.data().rows || sample.rows).length,
                    ),
                    1046,
                    label,
                  );
                }
              }
              if (screen === "work" && ["standard", "running"].includes(data)) {
                const result = await run((proposal) => {
                  const click = (selector) => {
                    const node = [...document.querySelectorAll(selector)].find(
                      (e) => !e.disabled,
                    );
                    if (!node) throw Error(`${proposal} ${selector}`);
                    node.click();
                  };
                  const task = tasks.findIndex((t) => t.id === "T-192");
                  if (proposal === "A") {
                    click(`[data-act="obj:${tasks[task].owners[0]}"]`);
                    click(`[data-act="task:${task}"]`);
                  } else if (proposal === "D") click('[data-w="pick:T-192"]');
                  else {
                    click(
                      `[data-act="${proposal === "B" ? "pick" : "search"}"]`,
                    );
                    click(`[data-act^="pickItem:task${task}:"]`);
                  }
                  const d = proposal === "D",
                    selector = d
                      ? ".ws-reading [data-log]"
                      : ".attempt-history [data-attempt]";
                  const history = [...document.querySelectorAll(selector)];
                  const summaries = history
                    .map((e) => e.querySelector("summary").textContent.trim())
                    .sort();
                  const first = history.find((el) =>
                    el.textContent.includes("要再確認"),
                  );
                  const latest = history.find(
                    (el) =>
                      el.textContent.includes("完了") &&
                      !el.textContent.includes("要再確認"),
                  );
                  if (!first || !latest) return { summaries };
                  first.open = true;
                  const link = first.querySelector(
                    d ? '[data-w^="diff:"]' : '[data-act*="diff"]',
                  );
                  const result = {
                    summaries,
                    opened: latest.open,
                    commit: commits[attemptCommit(task, 0)][0],
                    second: attemptCommit(task, 1) ?? null,
                    linked: !!link,
                  };
                  link?.click();
                  return result;
                }, proposal.id);
                assert.equal(result.summaries.length, 2, label);
                assert.match(result.summaries[0], /01.*要再確認/, label);
                assert.match(result.summaries[1], /02\s*完了/, label);
                assert(
                  result.opened &&
                    result.linked &&
                    result.commit === "bea9403" &&
                    result.second === null,
                  label,
                );
                await paint();
                assert(
                  await run(() => document.body.innerText.includes("bea9403")),
                  label,
                );
                if (data === "standard")
                  await open(
                    `${entry}?mode=preview&scene=${scene}&data=${data}`,
                  );
              }
              if (data !== "standard") continue;
              if (screen === "work") {
                if (proposal.id === "A") {
                  await run(() => {
                    const pick = (key) =>
                      document.querySelector(`[data-act="${key}"]`).click();
                    const filter = document.querySelector(
                      "[data-choice=roadFilter]",
                    );
                    filter.value = "v1.8";
                    filter.dispatchEvent(
                      new Event("change", { bubbles: true }),
                    );
                    pick("task:1");
                    pick("related:1");
                    if (
                      s.roadFilter !== "all" ||
                      objectiveIds[s.obj] !== "OBJ-022"
                    )
                      throw Error("関連目標");
                    pick("back");
                    if (s.roadFilter !== "v1.8" || tasks[s.task].id !== "T-185")
                      throw Error("関連からの復帰");
                    pick("nav:summary");
                  });
                  await open(`${entry}?mode=preview&scene=${scene}`);
                  await run(() => {
                    const pick = (key) =>
                      document.querySelector(`[data-act="${key}"]`).click();
                    pick(`obj:${objectiveIds.indexOf("OBJ-023")}`);
                    pick("road:v1.9");
                    if (s.release !== 2 || s.page !== "road")
                      throw Error("v1.9");
                    pick("back");
                    pick(`obj:${objectiveIds.indexOf("OBJ-024")}`);
                    if (
                      !document
                        .querySelector(".detail")
                        .innerText.includes("Pilot") ||
                      document.querySelector('.detail [data-act^="road"]')
                    )
                      throw Error("Pilot");
                  });
                }
                if (proposal.id === "C") {
                  await run(() => {
                    for (const id of ["OBJ-023", "OBJ-024"]) {
                      const i = objectiveIds.indexOf(id),
                        body = readingBody({ id: `obj${i}` });
                      if (
                        !body.includes(objectiveRoad[i]) ||
                        body.includes('data-act="open:road"')
                      )
                        throw Error(id);
                    }
                  });
                }
                await run(() => {
                  document.querySelector(".monitor").click();
                  document.querySelector('[data-act="run:T-223"]').click();
                });
                await paint();
                assert(
                  await run(
                    () =>
                      document.body.innerText.includes("権限照合") &&
                      document.body.innerText.includes(
                        plan === "D" ? "TSK-000223" : "T-223",
                      ),
                  ),
                );
              }
            }
        }),
      ),
    );
    assert.equal(checked, 161);
    const baseline = baselines.get("standard");
    const busy = baselines.get("busy"),
      large = baselines.get("load"),
      active = baselines.get("running"),
      waiting = baselines.get("waiting");
    assert.deepStrictEqual(
      [busy.decisions.length, busy.actions.length],
      [8, 12],
    );
    assert.deepStrictEqual(
      [baseline.topics, busy.topics, large.topics],
      [7, 36, 127],
    );
    assert.deepStrictEqual(
      [baseline.plan, baseline.brief],
      ["12/22 18:00", "12/22 17:50"],
    );
    assert.equal(large.tasks.length, 1034);
    assert.equal(large.work, 30);
    assert.equal(large.tasks.at(-1)[0], "L-1000");
    assert.deepStrictEqual(active.counts, [18, 5, 1, 1, 5]);
    assert.deepStrictEqual(
      [active.actual, active.planned, active.measure.times.length],
      [null, null, 0],
    );
    assert.equal(active.decisions.length, 2);
    assert.deepStrictEqual(
      active.commits.map((c) => c[0]),
      ["bea9403"],
    );
    assert(
      active.monitor.some(
        ([id, status]) => id === "T-185" && status === "実行中",
      ),
    );
    assert.equal(waiting.rows.find((r) => r.id === "OBJ-023").state, "待機中");
    assert.deepStrictEqual(
      [
        baseline.observedAt,
        baseline.actual,
        baseline.planned,
        baseline.goals,
        baseline.work,
      ],
      ["12/23 11:00", 68, 80, 4, 30],
    );
    assert.deepStrictEqual(baseline.counts, [19, 4, 2, 1, 4]);
    assert.deepStrictEqual(
      baseline.tasks.find((t) => t[0] === "T-185"),
      ["T-185", "完了", ["OBJ-021"]],
    );
    assert(!baseline.monitor.some((r) => r[0] === "T-185"));
    assert.equal(baseline.tasks.length, 34);
    assert.equal(baseline.decisions.length, 3);
    assert.equal(baseline.actions.length, 3);
  });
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
            (o) => o.text,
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
      assert.deepEqual([...trace.direct].sort(), screenParts.map(idOf).sort());
      assert.deepEqual([...trace.frame].sort(), uiParts.map(idOf).sort());
      // 向きは UI → 画面だけ。画面の側には、逆引きした配置と条件を示す。
      assert.deepEqual(trace.placed, ["SCR-000021"]);
      assert.equal(
        trace.above,
        'UI-000021 の SourceControl（current が "git"）',
      );
      const usersOf = (id) => trace.parts.find((x) => x.id === id).users;
      // UI と画面の両方が直接使う部品（Select）は、UI では画面を通る経路も分けて示す。
      const select = usersOf("CMP-000010");
      assert.deepEqual(Object.keys(select).sort(), ["SCR-000021", "UI-000021"]);
      assert.deepEqual(select["UI-000021"], ["直接", "SCR-000021 経由"]);
      assert(select["SCR-000021"].includes("直接"));
      // UI だけが使う部品（Badge）は、画面の利用に含めない。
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
      for (const id of ["CMP-000067", "CMP-000068"])
        assert.deepEqual(usersOf(id), { "UI-000021": ["CMP-000093 経由"] }, id);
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
      // 画面は Text Field の Search を直接は置かない。
      assert.deepEqual(
        unreached,
        [["TextField", "Icon"]].map((pair) => pair.map(idOf).join(" ")),
      );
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
              w = { log: [] };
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
      ]) {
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
                  trial ? "small" : ".list-item-supporting-text",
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
        const expected = structuredClone(trial);
        if (theme === "default") {
          // 選定版は従来のCSS混合、画面側は混合後の色だけを不透明化。
          // 変更記号Mはその後にもう一度混色する。ブラウザの丸めと定義値を区別する。
          const [before, after] = await run(() => {
            const el = document.createElement("span");
            document.body.append(el);
            const computed = (css) => {
              el.style.color = css;
              if (!el.style.color) throw Error(css);
              return getComputedStyle(el).color;
            };
            const frost = "rgba(236,248,255,.97)";
            const tone = (a, p, opaque) => {
              if (!opaque) return `color-mix(in srgb,rgb(${a}) ${p}%,${frost})`;
              const w = (100 - p) * 0.97;
              return `color(srgb ${a.map((c, i) => (c * p + [236, 248, 255][i] * w) / ((p + w) * 255)).join(" ")})`;
            };
            try {
              return [false, true].map((opaque) => ({
                primary: computed(tone([70, 210, 255], 72, opaque)),
                mark: computed(
                  `color-mix(in srgb,${tone([255, 198, 92], 80, opaque)} 74%,${frost})`,
                ),
              }));
            } finally {
              el.remove();
            }
          });
          assert.equal(trial.primary[1], before.primary);
          assert.equal(trial.mark[0], before.mark);
          expected.primary[1] = after.primary;
          expected.mark[0] = after.mark;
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
          await detail([1, 1, 5, 1]);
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
        side = (to) =>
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
      // 排他選択の枠は、選択中で有効な項目（選択中が無効なら最初の有効な項目）に一つだけ描く。
      assert.deepEqual(
        segments
          .filter((c) => !c.off)
          .map((c) => c.where)
          .filter((v, i, a) => a.indexOf(v) === i)
          .sort(),
        ["label中", "label小", "label日", "label週"],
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
            let tr = td.closest("tr");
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
              (e) => e.textContent.includes("未接続"),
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
      // 見本では「ファイル」への移動が受け付けられない。取り消しても、破棄して続けても、入力は残る。
      for (const answer of ["キャンセル", "破棄して移る"]) {
        await press("ファイル");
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
  test("部品の一覧は、どの幅でも横にはみ出さず、見本を切り落とさない", () =>
    session(async ({ tab, open, run, paint }) => {
      for (const product of ["Standard", "Workbench"]) {
        await open(p.join(output, `Products/${product}/Components/index.html`));
        for (const width of [1440, 880, 390, 320]) {
          await tab.size(width, 900);
          await paint();
          await paint();
          const [room, held, cut] = await run(() => {
            const root = document.documentElement;
            return [
              root.clientWidth,
              root.scrollWidth,
              [...document.querySelectorAll(".spec-card")]
                .filter((c) =>
                  ["hidden", "clip"].includes(getComputedStyle(c).overflowX),
                )
                .map((c) => c.id),
            ];
          });
          assert.equal(held, room, `${product} ${width}`);
          assert.deepEqual(cut, [], `${product} ${width}`);
        }
        await tab.size(1440, 900);
      }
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
  // ページが多いため、四つに分けて並行に進める。
  for (const share of [0, 1, 2, 3])
    test(`要素の ID は一つのページで重ならず、ID での結び付きは開いた後も先がある（${share + 1}/4）`, () =>
      session(async ({ tab, run, paint }) => {
        const pages = fs
          .readdirSync(p.join(output, "Products"), { recursive: true })
          .map(String)
          .filter((f) => f.endsWith(".html"));
        assert.ok(pages.length > 100);
        const faults = () =>
          run(() => {
            const ids = [...document.querySelectorAll("[id]")].map((e) => e.id),
              known = new Set(ids);
            return [
              ...ids.filter((id, i) => ids.indexOf(id) !== i),
              ...[
                "aria-controls",
                "aria-labelledby",
                "aria-describedby",
                "aria-owns",
                "for",
              ].flatMap((a) =>
                [...document.querySelectorAll(`[${a}]`)].flatMap((e) =>
                  e
                    .getAttribute(a)
                    .split(" ")
                    .filter((id) => id && !known.has(id))
                    .map((id) => `${a} ${id}`),
                ),
              ),
            ];
          });
        for (const page of pages.filter((_, i) => i % 4 === share)) {
          await tab.open(p.join(output, "Products", page));
          await paint();
          assert.deepEqual(await faults(), [], page);
          await run(() => {
            for (const e of document.querySelectorAll(
              ".system [aria-expanded=false]:not(:disabled)",
            ))
              if (e.checkVisibility() && !e.closest("[inert]")) e.click();
          });
          await paint();
          assert.deepEqual(await faults(), [], `${page} 開いた後`);
        }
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
          out[align + (width ?? "") + (first ? "" : "残り")] = {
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
