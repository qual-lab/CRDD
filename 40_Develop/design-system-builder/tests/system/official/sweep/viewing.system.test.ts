/**
 * @packageDocumentation
 * @responsibility 正式な定義の網羅：生成したすべてのページと、試作・標本・画面のすべての組み合わせを実際のブラウザーで開き、重複・はみ出し・違いがないことを確かめる。
 * @trace ERB-ST-052
 * @level ST
 * @scope 04_UI/Design_System の試作・画面・部品の見本
 * @boundary 子プロセスとリポジトリ内の一時領域。通信は使わない
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import p from "node:path";
import { after, describe, test } from "node:test";
import { browserPath } from "../../../support/browser.ts";
import {
  type Free,
  definitionsRoot,
  output,
} from "../../../support/official.ts";
import { viewing } from "../../../support/viewing.ts";
// 試作のページが置く名前。
declare const actual: Free,
  attemptCommit: Free,
  business: Free,
  commits: Free,
  currentPlan: Free,
  measure: Free,
  myDecisions: Free,
  objectiveIds: Free,
  objectiveRoad: Free,
  observedAt: Free,
  plan: Free,
  planned: Free,
  readingBody: Free,
  reviewDesk: Free,
  s: Free,
  sample: Free,
  sampleKey: Free,
  series: Free,
  tasks: Free,
  visibleRuns: Free,
  workDesk: Free;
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
const { session, close } = viewing("sweep-profile", viewer);
after(close);
describe("正式な定義の全ページと全組み合わせ", { skip, concurrency: 3 }, () => {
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
});
