/**
 * UIのJSON受付をHTTPサーバーなしで反証する。
 * @packageDocumentation
 * @responsibility 認証前表示とMain応答の型・状態・相関の拒否条件を検証する。
 * @trace ERB-IT-021
 * @level IT
 * @boundary 合成HTTP応答とBrowserの表示モデル。保存・実行は行わない。
 */
import assert from "node:assert/strict";
import { type ComponentProps, createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import {
  inspectWorkbenchManagementUsers,
  readManagementPermissions,
} from "../../src/api/access.ts";
import {
  validateCurrentMilestone,
  validateWorkObjectiveProgress,
  validateWorkTaskAttempt,
  validateWorkWorkspacePage,
  isFederatedProject,
  validateAiHistoryPage,
  validateGitHostConnections,
  validateManagementResponse,
  validateViewResponse,
  validateWorkspaceGitStatus,
} from "../../src/api/response.ts";
import {
  readViewResponse,
  readWorkDefinitionDetail,
  validWorkspaceSubmodules,
} from "../../src/api/view.ts";

test("新規試行は選択中のTaskの明示的な開始案内だけを表示に使う", async () => {
  const fetchBefore = globalThis.fetch;
  const locationBefore = Object.getOwnPropertyDescriptor(
    globalThis,
    "location",
  );
  const origin = "http://127.0.0.1:12345";
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: { origin },
  });
  try {
    const task = {
      kind: "task",
      id: "task-one",
      title: "Taskの表示名",
      definition: {
        instruction: "編集内容",
        acceptanceCriteria: ["受入条件"],
        allowedPaths: ["README.md"],
        readPaths: [],
      },
      availableActions: ["start", "rename", "update", "delete"],
    };
    for (const [body, actions] of [
      [task, task.availableActions],
      [{ ...task, id: "another-task" }, null],
      [{ ...task, kind: "objective" }, null],
      [{ ...task, availableActions: [] }, []],
      [{ ...task, availableActions: ["rename"] }, ["rename"]],
      [{ ...task, availableActions: ["rename", "rename"] }, null],
      [{ ...task, availableActions: ["cancel", "start"] }, null],
      [{ kind: "task", id: "task-one" }, null],
    ] as const) {
      globalThis.fetch = async (input) => {
        assert.equal(
          String(input),
          `${origin}/api/repositories/repo-one/tasks/task-one`,
        );
        return Response.json(body);
      };
      const detail = readWorkDefinitionDetail(
        "repo-one",
        "task",
        "task-one",
        new AbortController().signal,
        true,
      );
      if (actions) assert.deepEqual((await detail).availableActions, actions);
      else await assert.rejects(detail, /workbench_work_definition_invalid/u);
    }
  } finally {
    globalThis.fetch = fetchBefore;
    if (locationBefore)
      Object.defineProperty(globalThis, "location", locationBefore);
    else Reflect.deleteProperty(globalThis, "location");
  }
});

test("中断の観測と確定を区別し、観測段階の試行操作とプロセス識別情報を受け付けない", () => {
  const summary = {
    attemptId: "attempt-one",
    state: "dispatching",
    executionObservation: "interrupted",
  };
  const standalone = {
    ...summary,
    taskId: "task-one",
    workspaceId: "direct",
    availableActions: [],
  };
  assert.deepEqual(validateWorkTaskAttempt(standalone, "task-one"), standalone);
  const terminal = {
    taskId: standalone.taskId,
    workspaceId: standalone.workspaceId,
    attemptId: summary.attemptId,
    availableActions: [],
    state: "terminal",
    outcome: "interrupted",
  };
  assert.deepEqual(validateWorkTaskAttempt(terminal, "task-one"), terminal);
  const recovered = { ...terminal, executionEffects: "unknown" };
  assert.deepEqual(validateWorkTaskAttempt(recovered, "task-one"), recovered);
  for (const executionObservation of ["recovering", "unconfirmed"] as const) {
    const pending = { ...standalone, executionObservation };
    assert.deepEqual(validateWorkTaskAttempt(pending, "task-one"), pending);
  }
  for (const invalid of [
    { ...standalone, availableActions: ["cancel"] },
    { ...standalone, state: "paused" },
    { ...standalone, executionObservation: "failed" },
    { ...standalone, launchProcess: { pid: 1 } },
    { ...recovered, outcome: "completed" },
    { ...standalone, recoveryGeneration: "private" },
  ])
    assert.throws(() => validateWorkTaskAttempt(invalid, "task-one"));
  const progress = {
    objectiveId: "00000000-0000-4000-8000-000000000001",
    coordinationState: "running",
    workspaceId: "direct",
    availableActions: ["pause"],
    tasks: [
      {
        taskId: "00000000-0000-4000-8000-000000000002",
        title: "Taskの表示名",
        attempt: summary,
      },
    ],
  };
  assert.deepEqual(
    validateWorkObjectiveProgress(progress, progress.objectiveId),
    progress,
  );
  // 一時停止の理由は、開始者の失効で止めた一時停止にだけ付く。
  const lapsed = {
    ...progress,
    coordinationState: "paused",
    availableActions: ["resume", "end"],
    pauseReason: "start_authorization_lapsed",
  };
  assert.deepEqual(
    validateWorkObjectiveProgress(lapsed, progress.objectiveId),
    lapsed,
  );
  for (const invalid of [
    { ...lapsed, coordinationState: "running" },
    { ...lapsed, pauseReason: "user_requested" },
  ])
    assert.throws(() =>
      validateWorkObjectiveProgress(invalid, progress.objectiveId),
    );
  for (const title of [undefined, "", "改行\nを含む"]) {
    assert.throws(() =>
      validateWorkObjectiveProgress(
        { ...progress, tasks: [{ ...progress.tasks[0], title }] },
        progress.objectiveId,
      ),
    );
  }
  for (const invalid of [
    { ...summary, availableActions: ["cancel"] },
    { ...summary, state: "terminal", outcome: "interrupted" },
    { ...summary, launchGeneration: "generation-one" },
  ]) {
    assert.throws(() =>
      validateWorkObjectiveProgress(
        {
          ...progress,
          tasks: [{ ...progress.tasks[0], attempt: invalid }],
        },
        progress.objectiveId,
      ),
    );
  }
});

test("待機中の試行は取り出し役が導出した待機理由と取消だけを受け付ける", () => {
  const waiting = {
    taskId: "task-one",
    workspaceId: "direct",
    attemptId: "attempt-one",
    state: "accepted",
    availableActions: ["cancel"],
  };
  assert.deepEqual(validateWorkTaskAttempt(waiting, "task-one"), waiting);
  for (const waitingReason of [
    "workspace_busy",
    "attempt_not_next",
    "objective_paused",
  ]) {
    const reasoned = { ...waiting, waitingReason };
    assert.deepEqual(validateWorkTaskAttempt(reasoned, "task-one"), reasoned);
  }
  for (const invalid of [
    // 書込みの競合は待機理由ではない。
    { ...waiting, waitingReason: "work_contended" },
    { ...waiting, waitingReason: "unknown_reason" },
    { ...waiting, state: "dispatching", waitingReason: "workspace_busy" },
    // 単発の再受付は撤去したため、待機中の開始案内を受け付けない。
    { ...waiting, availableActions: ["start"] },
    { ...waiting, availableActions: ["cancel", "start"] },
  ])
    assert.throws(() => validateWorkTaskAttempt(invalid, "task-one"));
});

test("個別試行だけが最終レビューの本文を受け付ける", () => {
  const attempt = {
    attemptId: "attempt-one",
    state: "terminal",
    outcome: "failed",
    review: { decision: "changes_requested", findingCount: 2, roundCount: 2 },
  };
  const standalone = {
    taskId: "task-one",
    workspaceId: "direct",
    availableActions: [],
    ...attempt,
  };
  assert.deepEqual(validateWorkTaskAttempt(standalone, "task-one"), standalone);
  const finding = {
    severity: "high",
    path: "src/index.ts",
    category: "implementation_defect",
    criterionNumber: 1,
    message: "確認した指摘",
  };
  const details = {
    summary: "最終レビューの要約",
    findings: [finding, { ...finding, criterionNumber: 2 }],
  };
  const failed = { ...standalone, reviewDetails: details };
  const approved = {
    ...standalone,
    outcome: "completed",
    review: { decision: "approved", findingCount: 0, roundCount: 2 },
    reviewDetails: { ...details, findings: [] },
  };
  for (const value of [failed, approved]) {
    assert.deepEqual(validateWorkTaskAttempt(value, "task-one"), value);
  }
  const progress = {
    objectiveId: "00000000-0000-4000-8000-000000000001",
    coordinationState: "running",
    workspaceId: "direct",
    availableActions: [],
    tasks: [
      {
        taskId: "00000000-0000-4000-8000-000000000002",
        title: "Taskの表示名",
        attempt,
      },
    ],
  };
  assert.deepEqual(
    validateWorkObjectiveProgress(progress, progress.objectiveId),
    progress,
  );
  for (const invalid of [
    { ...attempt, state: "dispatching" },
    { ...attempt, outcome: "completed" },
    { ...attempt, review: { ...attempt.review, findingCount: -1 } },
    { ...attempt, review: { ...attempt.review, roundCount: -1 } },
    { ...attempt, review: { ...attempt.review, roundCount: 1.5 } },
    { ...attempt, review: { ...attempt.review, findings: ["private"] } },
    { ...attempt, review: { ...attempt.review, decision: "approved" } },
  ]) {
    assert.throws(() =>
      validateWorkTaskAttempt({ ...standalone, ...invalid }, "task-one"),
    );
    assert.throws(() =>
      validateWorkObjectiveProgress(
        {
          ...progress,
          tasks: [{ ...progress.tasks[0], attempt: invalid }],
        },
        progress.objectiveId,
      ),
    );
  }
  assert.throws(() =>
    validateWorkObjectiveProgress(
      {
        ...progress,
        tasks: [
          {
            ...progress.tasks[0],
            attempt: { ...attempt, reviewDetails: details },
          },
        ],
      },
      progress.objectiveId,
    ),
  );
  for (const invalid of [
    { ...failed, review: undefined },
    { ...failed, reviewDetails: { ...details, summary: " " } },
    { ...failed, reviewDetails: { ...details, findings: [finding] } },
    { ...failed, reviewDetails: { ...details, privateHash: "secret" } },
    {
      ...failed,
      reviewDetails: {
        ...details,
        findings: [finding, { ...finding, cause: "invalid key" }],
      },
    },
    { ...approved, reviewDetails: details },
  ]) {
    assert.throws(() => validateWorkTaskAttempt(invalid, "task-one"));
  }
});

/** 実行役の失敗の報告は理由コードで示し、理由の本文は個別照会だけに受け付ける。 @trace ERB-IT-021 */
test("実行役が失敗を報告した試行は理由コードと個別照会の本文だけを受け付ける", () => {
  const first = {
    attemptId: "attempt-one",
    state: "terminal",
    outcome: "failed",
    reason: "executor_reported_failure",
  };
  const afterReview = {
    ...first,
    review: { decision: "changes_requested", findingCount: 1, roundCount: 0 },
  };
  const standalone = {
    taskId: "task-one",
    workspaceId: "direct",
    availableActions: [],
    ...first,
  };
  const withDetails = {
    ...standalone,
    executorFailureDetails: { summary: "bwrap could not start" },
  };
  for (const value of [
    standalone,
    withDetails,
    { ...standalone, ...afterReview },
  ])
    assert.deepEqual(validateWorkTaskAttempt(value, "task-one"), value);
  const progress = {
    objectiveId: "00000000-0000-4000-8000-000000000001",
    coordinationState: "running",
    workspaceId: "direct",
    availableActions: [],
    tasks: [
      {
        taskId: "00000000-0000-4000-8000-000000000002",
        title: "Taskの表示名",
        attempt: first,
      },
    ],
  };
  assert.deepEqual(
    validateWorkObjectiveProgress(progress, progress.objectiveId),
    progress,
  );
  for (const invalid of [
    { ...standalone, outcome: "completed" },
    { ...standalone, reason: "executor_failed" },
    { ...withDetails, reason: undefined },
    { ...withDetails, executorFailureDetails: { summary: " " } },
    { ...withDetails, executorFailureDetails: { summary: "x", hash: "y" } },
    {
      ...standalone,
      review: { decision: "approved", findingCount: 0, roundCount: 0 },
    },
    // 起動後の停止理由と起動前の failureReason は同時に持たない。
    { ...standalone, failureReason: "workspace_changed" },
    { ...withDetails, failureReason: "workspace_changed" },
    {
      ...standalone,
      reason: "independent_review_not_approved",
      review: { decision: "changes_requested", findingCount: 1, roundCount: 0 },
      failureReason: "workspace_changed",
    },
  ])
    assert.throws(() =>
      validateWorkTaskAttempt(JSON.parse(JSON.stringify(invalid)), "task-one"),
    );
  // 起動前に止まった試行の理由だけなら受け付ける。
  const { reason: _reason, ...beforeLaunch } = standalone;
  assert.deepEqual(
    validateWorkTaskAttempt(
      { ...beforeLaunch, failureReason: "workspace_changed" },
      "task-one",
    ),
    { ...beforeLaunch, failureReason: "workspace_changed" },
  );
  assert.throws(() =>
    validateWorkObjectiveProgress(
      {
        ...progress,
        tasks: [
          {
            ...progress.tasks[0],
            attempt: { ...first, failureReason: "workspace_changed" },
          },
        ],
      },
      progress.objectiveId,
    ),
  );
  // 一覧には理由の本文を載せない。
  assert.throws(() =>
    validateWorkObjectiveProgress(
      {
        ...progress,
        tasks: [
          {
            ...progress.tasks[0],
            attempt: {
              ...first,
              executorFailureDetails: { summary: "bwrap could not start" },
            },
          },
        ],
      },
      progress.objectiveId,
    ),
  );
});

/** 機械向けのレビュー本文は画面上で文字列として扱う。 @trace ARCH-000012 */
test("試行パネルは同じ内容の所見も残し、HTMLやリンクとして解釈しない", async (t) => {
  const vite = await createServer({
    configFile: false,
    oxc: { jsx: { runtime: "automatic" } },
    optimizeDeps: { noDiscovery: true, include: [] },
    ssr: { optimizeDeps: { noDiscovery: true, include: [] } },
    server: { middlewareMode: true, ws: false, watch: null },
    appType: "custom",
  });
  t.after(() => vite.close());
  const {
    WorkAttemptRecoveryGuidance,
    WorkAttemptReviewReport,
    workAttemptReviewLabel,
    workAttemptStatusLabel,
  } = (await vite.ssrLoadModule(
    "/src/components/task-attempt-panel.tsx",
  )) as typeof import("../../src/components/task-attempt-panel.tsx");
  // レビューの要約は周回番号を示し、是正段の失敗では前の周回のものと区別する。
  const requested = {
    decision: "changes_requested",
    findingCount: 2,
    roundCount: 1,
  } as const;
  assert.equal(
    workAttemptReviewLabel(requested),
    "独立レビュー（周回1のレビュー）: 変更要求（指摘 2 件）",
  );
  assert.equal(
    workAttemptReviewLabel(
      { decision: "approved", findingCount: 0, roundCount: 0 },
      undefined,
    ),
    "独立レビュー（周回0のレビュー）: 承認（指摘 0 件）",
  );
  assert.equal(
    workAttemptReviewLabel(requested, "independent_review_not_approved"),
    "独立レビュー（周回1のレビュー）: 変更要求（指摘 2 件）",
  );
  assert.equal(
    workAttemptReviewLabel(requested, "executor_reported_failure"),
    "前の周回の独立レビュー（周回1のレビュー）: 変更要求（指摘 2 件）。今回の周回はレビューしていない",
  );
  const interrupted = {
    attemptId: "attempt-one",
    state: "terminal",
    outcome: "interrupted",
  } as const;
  const observed = {
    attemptId: "attempt-one",
    state: "dispatching",
    executionObservation: "interrupted",
  } as const;
  assert.equal(workAttemptStatusLabel(interrupted), "中断確定（回収済み）");
  assert.equal(
    workAttemptStatusLabel(observed),
    "実行プロセスの中断を検出（回収未確認）",
  );
  const renderGuidance = (
    attempt: ComponentProps<typeof WorkAttemptRecoveryGuidance>["attempt"],
  ) =>
    renderToStaticMarkup(
      createElement(WorkAttemptRecoveryGuidance, { attempt }),
    );
  const guidance = renderGuidance(observed);
  assert.match(guidance, /同じ作業を再実行せず、試行ID（attempt-one）/u);
  assert.match(guidance, /外部送信・書込みの有無は確認できていません/u);
  assert.doesNotMatch(guidance, /<(?:button|form|a)\b/u);
  assert.equal(renderGuidance(interrupted), "");
  assert.match(
    renderGuidance({ ...observed, executionObservation: "recovering" }),
    /元の試行を回収しています/u,
  );
  assert.match(
    renderGuidance({ ...observed, executionObservation: "unconfirmed" }),
    /回復IDを確認できない/u,
  );
  assert.match(
    renderGuidance({
      ...observed,
      executionObservation: "unconfirmed",
      recoveryId: "host-operation.OP-123456",
    }),
    /coordinator recovery inspect host-operation\.OP-123456/u,
  );
  assert.match(
    renderGuidance({ ...interrupted, executionEffects: "unknown" }),
    /発生したかは不明/u,
  );
  assert.equal(
    renderGuidance({ attemptId: observed.attemptId, state: "dispatching" }),
    "",
  );
  const finding = {
    severity: "high",
    path: "src/index.ts",
    category: "implementation_defect",
    criterionNumber: 2,
    message: "<script>detected</script> https://example.invalid/",
  } as const;
  const html = renderToStaticMarkup(
    createElement(WorkAttemptReviewReport, {
      report: {
        summary: "最終要約 <img src=review>",
        findings: [finding, { ...finding }],
      },
    }),
  );
  assert.match(html, /最終要約 &lt;img/u);
  assert.match(html, /実装の不備 \/ 受入条件 2/u);
  assert.match(html, /<code>src\/index\.ts<\/code>/u);
  assert.match(html, /&lt;script&gt;detected&lt;\/script&gt;/u);
  assert.equal([...html.matchAll(/<li>/gu)].length, 2);
  assert.doesNotMatch(html, /<(?:a|img|script)\b/u);
});

test("レビュー停止理由は変更要求で終えた失敗だけに表示し、判断の内部情報は受け付けない", () => {
  const attempt = {
    attemptId: "attempt-one",
    state: "terminal",
    outcome: "failed",
    reason: "independent_review_not_approved",
    review: { decision: "changes_requested", findingCount: 1, roundCount: 3 },
  };
  const progress = {
    objectiveId: "00000000-0000-4000-8000-000000000001",
    coordinationState: "paused",
    workspaceId: "direct",
    availableActions: ["resume"],
    tasks: [
      {
        taskId: "00000000-0000-4000-8000-000000000002",
        title: "Taskの表示名",
        attempt,
      },
    ],
  };
  const standalone = {
    ...attempt,
    taskId: "task-one",
    workspaceId: "direct",
    availableActions: [],
  };
  assert.deepEqual(validateWorkTaskAttempt(standalone, "task-one"), standalone);
  assert.deepEqual(
    validateWorkObjectiveProgress(progress, progress.objectiveId),
    progress,
  );
  for (const invalid of [
    { ...standalone, outcome: "cancelled" },
    { ...standalone, reason: "anything" },
    { ...standalone, review: { ...attempt.review, findingCount: 0 } },
    { ...standalone, reviewStop: { decisionId: "private" } },
  ])
    assert.throws(() => validateWorkTaskAttempt(invalid, "task-one"));
  const pending = {
    ...progress,
    availableActions: [],
    tasks: [
      {
        ...progress.tasks[0],
        attempt: {
          attemptId: "attempt-one",
          state: "paused",
          availableActions: ["cancel"],
        },
      },
    ],
  };
  assert.deepEqual(
    validateWorkObjectiveProgress(pending, progress.objectiveId),
    pending,
  );
});

test("補足計画がない場合もロードマップの現在のマイルストーンを表示する", async (t) => {
  const vite = await createServer({
    configFile: false,
    oxc: { jsx: { runtime: "automatic" } },
    optimizeDeps: { noDiscovery: true, include: [] },
    ssr: { optimizeDeps: { noDiscovery: true, include: [] } },
    server: { middlewareMode: true, ws: false, watch: null },
    appType: "custom",
  });
  t.after(() => vite.close());
  const { CurrentMilestonePanel } = (await vite.ssrLoadModule(
    "/src/components/current-milestone-panel.tsx",
  )) as typeof import("../../src/components/current-milestone-panel.tsx");
  const response = {
    repositoryId: "repository.one",
    milestone: {
      milestoneId: "Phase1",
      outcome: "作業を一覧にする",
      foundations: "定義を先に登録する",
      outOfScope: "自動開始",
    },
    releasePlan: null,
  };
  const observation = validateCurrentMilestone(response, "repository.one");
  assert.deepEqual(observation, {
    state: "available",
    milestone: response.milestone,
    releasePlan: null,
  });
  const html = renderToStaticMarkup(
    createElement(CurrentMilestonePanel, {
      observation,
      selectedRepositoryId: "repository.one",
      ownerArtifacts: {
        state: "available",
        reason: null,
        artifacts: [
          {
            relativePath: "99_Roadmap/01_Roadmap.md",
            title: "ロードマップ",
            category: "project_plan",
            origin: "fixed",
            sourceSection: null,
          },
        ],
      },
    }),
  );
  for (const value of Object.values(response.milestone))
    assert.ok(html.includes(value));
  assert.doesNotMatch(html, /未指定|確認不能|リリース計画/u);
  assert.match(
    html,
    /href="\/owner-artifact\?path=99_Roadmap%2F01_Roadmap\.md&amp;repositoryId=repository\.one"/u,
  );
  for (const invalid of [
    { ...response, state: "current" },
    { ...response, plan: null },
    {
      ...response,
      releasePlan: {
        publishedBaseline: "v1",
        targetVersion: "Phase1",
        targetReleaseDate: null,
        workState: "active",
        releaseDecision: "pending",
        scheduleRisk: "unknown",
        scope: [],
        dependencies: [],
      },
    },
  ])
    assert.throws(
      () => validateCurrentMilestone(invalid, "repository.one"),
      /workbench_current_milestone_unavailable/u,
    );
  assert.throws(
    () => validateCurrentMilestone(response, "repository.other"),
    /workbench_current_milestone_unavailable/u,
  );
});

test("作業領域の選択一覧は公開IDと現在ページに含まれる継続だけを受け付ける", () => {
  const id = "12345678-0000-0000-0000-000000000001";
  const direct = { workspaceId: "direct", name: "Direct" };
  const isolated = { workspaceId: id, name: "調査用" };
  const page = { workspaces: [isolated, direct], continuation: "direct" };
  assert.deepEqual(validateWorkWorkspacePage(page, ""), page);
  for (const invalid of [
    { ...page, queueId: "queue-1" },
    { ...page, workspaces: [direct, direct] },
    { ...page, workspaces: [direct, isolated] },
    { ...page, workspaces: [{ ...direct, workspaceId: "unknown" }] },
    { ...page, workspaces: [{ ...direct, name: "" }] },
    { ...page, continuation: id },
    { ...page, workspaces: [] },
    { ...page, continuation: undefined },
  ]) {
    assert.throws(
      () => validateWorkWorkspacePage(invalid, ""),
      /workbench_workspace_page_invalid/u,
    );
  }
  assert.throws(
    () => validateWorkWorkspacePage(page, id),
    /workbench_workspace_page_invalid/u,
  );
});

test("子の一覧は行の4状態と、未コミットの追加・削除を閉じた形で受け付ける", () => {
  const oid = "a".repeat(40);
  const list = {
    status: "available",
    head: oid,
    submodules: [
      { path: "deps/a", gitlink: oid, head: null, state: "fetch_required" },
      { path: "deps/b", gitlink: oid, head: oid, state: "expanded" },
    ],
    uncommitted: [
      { path: "deps/c", name: "c", change: "added" },
      { path: "deps/b", name: null, change: "deleted" },
    ],
  };
  assert.equal(validWorkspaceSubmodules(list), true);
  assert.equal(
    validWorkspaceSubmodules({
      ...list,
      submodules: [],
      uncommitted: [],
    }),
    true,
  );
  const { uncommitted: _u, ...withoutUncommitted } = list;
  for (const invalid of [
    withoutUncommitted,
    // 片付けの候補は撤去した。旧形式の応答は受け付けない。
    { ...list, cleanupCandidates: [] },
    { ...list, head: "HEAD" },
    { ...list, extra: [] },
    { ...list, status: "unknown" },
    {
      ...list,
      submodules: [{ ...list.submodules[0], state: "uncommitted" }],
    },
    { ...list, uncommitted: [{ path: "deps/c", name: "c", change: "moved" }] },
    { ...list, uncommitted: [{ path: "deps/c", change: "added" }] },
    { ...list, uncommitted: [{ path: "", name: null, change: "added" }] },
    {
      ...list,
      uncommitted: [{ path: "deps/c", name: null, change: "added", url: "x" }],
    },
  ])
    assert.equal(validWorkspaceSubmodules(invalid), false);
});

test("作業領域のGit操作の結果は理由ごとの対処を平易に案内する", async (t) => {
  const vite = await createServer({
    configFile: false,
    oxc: { jsx: { runtime: "automatic" } },
    optimizeDeps: { noDiscovery: true, include: [] },
    ssr: { optimizeDeps: { noDiscovery: true, include: [] } },
    server: { middlewareMode: true, ws: false, watch: null },
    appType: "custom",
  });
  t.after(() => vite.close());
  const { workspaceGitReasonMessages, workspaceGitResultMessage } =
    (await vite.ssrLoadModule(
      "/src/components/workspace-diff.tsx",
    )) as typeof import("../../src/components/workspace-diff.tsx");
  const { workspaceGitRejectionMessage } = (await vite.ssrLoadModule(
    "/src/api/repository.ts",
  )) as typeof import("../../src/api/repository.ts");
  const blocked = (
    reason: keyof typeof workspaceGitReasonMessages,
    kind: "fetch" | "merge" | "pull" = "fetch",
  ) => workspaceGitResultMessage(kind, { status: "blocked", reason });
  assert.match(blocked("remote_host_unverified"), /ssh -T git@github\.com/u);
  assert.match(blocked("remote_authentication_failed"), /ssh-agent/u);
  assert.match(
    blocked("commit_merge_worktree_changes", "merge"),
    /先に取り込み先の変更をコミット/u,
  );
  assert.match(
    blocked("commit_merge_conflict", "pull"),
    /作業ツリーに.+残しました.+ステージし、コミット/u,
  );
  assert.equal(
    Object.hasOwn(
      workspaceGitReasonMessages,
      "workspace_submodule_unsent_commits",
    ),
    false,
  );
  assert.match(
    workspaceGitResultMessage("addSubmodule", {
      status: "blocked",
      reason: "workspace_submodule_conflict",
      conflict: { name: "deps/lib", path: null },
    }),
    /衝突した子: deps\/lib（手元のコピーだけ/u,
  );
  assert.match(
    workspaceGitResultMessage("removeSubmodule", {
      status: "completed",
      head: null,
    }),
    /手元のコピーも消しました/u,
  );
  for (const message of Object.values(workspaceGitReasonMessages))
    assert.doesNotMatch(message, /^$|undefined/u);
  // 送信（push）でも、同じ理由は通信していないことと対処を示す。
  assert.match(
    workspaceGitRejectionMessage("remote_host_unverified") ?? "",
    /送信していません.+ssh -T git@github\.com/u,
  );
  assert.match(
    workspaceGitRejectionMessage("remote_authentication_failed") ?? "",
    /送信していません.+ssh-agent/u,
  );
  const head = "b".repeat(40);
  assert.match(
    workspaceGitResultMessage("merge", {
      status: "merged",
      head,
      staleSubmodules: ["deps/a", "deps/b"],
      retiredSubmodules: [],
    }),
    /deps\/a, deps\/b$/u,
  );
  // 取り込み・プル・コミットの後は、片付けた子と残した子・理由を示す。
  const retired = [
    { name: "deps/a", path: "deps/a", result: "removed" },
    { name: "deps/b", path: "deps/b", result: "kept_uncommitted" },
    { name: "deps/c", path: "deps/c", result: "removal_unconfirmed" },
  ] as const;
  const pulled = workspaceGitResultMessage("pull", {
    status: "merged",
    head,
    staleSubmodules: [],
    retiredSubmodules: retired,
  });
  assert.match(pulled, /片付けました: deps\/a。/u);
  assert.match(
    pulled,
    /残しました: deps\/b（子に未コミットの変更がある）, deps\/c（消し始めた後に結果を確かめられない）。/u,
  );
  const { retiredSubmoduleMessage } = (await vite.ssrLoadModule(
    "/src/api/repository.ts",
  )) as typeof import("../../src/api/repository.ts");
  assert.match(
    retiredSubmoduleMessage([
      { name: "deps/other", path: "deps/other", result: "kept_unauthorized" },
    ]),
    /残しました: deps\/other（削除の権限を確認できなかった）/u,
  );
  assert.equal(retiredSubmoduleMessage([]), "");
  assert.match(
    workspaceGitResultMessage("fetch", {
      status: "fetched",
      branch: "main",
      revision: head,
    }),
    new RegExp(`main.+${head}.+作業ツリーは変えていません`, "u"),
  );
  assert.match(
    workspaceGitResultMessage("addSubmodule", { status: "completed", head }),
    /ステージしてコミット/u,
  );
  assert.match(
    workspaceGitResultMessage("unknown" as never, { status: "unknown" }),
    /再送せず/u,
  );
});

test("管理画面はAMの操作許可を使い、欠落や不正な許可から推測しない", () => {
  const permissions = {
    openSession: true,
    registerRoles: ["manager"],
    registerRepository: false,
    unregisterRepository: true,
  };
  assert.deepEqual(readManagementPermissions(permissions), permissions);
  assert.throws(() =>
    readManagementPermissions({
      ...permissions,
      registerRoles: ["manager", "manager"],
    }),
  );
  assert.throws(() =>
    readManagementPermissions({ ...permissions, openSession: "yes" }),
  );
  const user = {
    userId: "00000000-0000-4000-8000-000000000003",
    username: "未紐付け",
    role: "administrator",
  };
  const value = { status: "completed", revision: 2, formToken: "A".repeat(43) };
  const actions = {
    rename: false,
    changeRoles: ["developer"],
    renewInvitation: true,
  };
  assert.deepEqual(
    inspectWorkbenchManagementUsers({ ...value, users: [{ ...user, actions }] })
      .users,
    [{ ...user, actions }],
  );
  assert.throws(() =>
    inspectWorkbenchManagementUsers({ ...value, users: [user] }),
  );
});

import test from "node:test";

/** 管理画面は各正常結果を受け付け、秘密項目・相関違反を描画へ渡さない。 @trace ERB-IT-021 */
test("管理の応答は操作別の閉形式と改訂の相関を守る", () => {
  const userId = "a0000000-0000-4000-8000-000000000001";
  const user = { userId, role: "administrator", username: "Fixture" };
  const repositoryId = "repository.fixture";
  const complete = { status: "completed", revision: 2 };
  const mutation = {
    ...complete,
    operationId: userId,
    expectedRevision: 1,
    userId,
  };
  const current = {
    ...complete,
    user,
  };
  for (const [view, value] of [
    ["current", current],
    ["users", { ...complete, users: [user] }],
    [
      "repositories",
      { ...complete, repositories: [{ repositoryId: repositoryId }] },
    ],
    ["mutation", mutation],
    ["mutation", { status: "rejected", reason: "management_request_rejected" }],
    [
      "mutation",
      { status: "rejected", reason: "management_revision_conflict" },
    ],
  ] as const) {
    assert.equal(validateManagementResponse(value, view), value);
    assert.throws(
      () =>
        validateManagementResponse({ ...value, token: "never-display" }, view),
      /workbench_management_result_invalid/u,
    );
  }
  for (const [view, value] of [
    [
      "current",
      { ...current, user: { ...user, tokenVerifier: "never-display" } },
    ],
    ["users", { ...complete, users: [{ ...user, role: "unknown" }] }],
    ["mutation", { ...mutation, expectedRevision: 2 }],
    ["mutation", { ...mutation, cleanupConfirmed: true }],
    [
      "mutation",
      {
        status: "rejected",
        reason: "management_revision_conflict",
        revision: 2,
      },
    ],
  ] as const)
    assert.throws(
      () => validateManagementResponse(value, view),
      /workbench_management_result_invalid/u,
    );
});

/** 受理される合成AI選定。実Providerは接続しない。 @trace ERB-IT-021 */
function selectionConfig() {
  const task = { provider: "codex", model: "task-model", effort: "medium" };
  return {
    roleDefaults: {
      executor: task,
      independent_reviewer: task,
    },
    workTypes: { coding: { label: "Coding" } },
    overrides: {},
  };
}

/** 不信入力の反証の起点になる、受理確認済みの合成Main応答。 @trace ERB-IT-021 */
function mainResponse() {
  const collection = { state: "not_configured", items: [], reason: null };
  const page = { status: "not_configured", records: [], nextCursor: null };
  const response = validateViewResponse({
    contract: "crdd/workbench/view",
    view: "main",
    actionToken: "a".repeat(43),
    projectData: {
      context: {
        projectId: "project.fixture",
        repositoryId: "repository.fixture",
        repositoryRole: "product",
        scenes: ["current", "risk", "decision", "reason", "next"].map(
          (key) => ({
            key,
            title: key,
            summary: null,
            table: { columns: [], rows: [] },
          }),
        ),
      },
      topics: collection,
      meetings: collection,
      currentMilestone: {
        state: "available",
        milestone: {
          milestoneId: "v2",
          outcome: "実装対象を明示する",
          foundations: "版ごとの設計",
          outOfScope: "自動再送",
        },
        releasePlan: {
          publishedBaseline: "v1",
          targetReleaseDate: null,
          workState: "active",
          releaseDecision: "pending",
          scheduleRisk: "unknown",
          scope: [],
          dependencies: [],
        },
      },
      ownerArtifacts: {
        state: "available",
        reason: null,
        artifacts: [
          {
            relativePath: "docs/example.md",
            title: "Fixture",
            category: "relation",
            origin: "fixed",
            sourceSection: null,
          },
        ],
      },
      repository: {
        state: "available",
        reason: null,
        changeSet: {
          revisionChanges: [],
          preparedChanges: [],
          workingChanges: [],
          unregisteredPaths: [],
        },
        publicationTarget: {
          status: "not_configured",
          reason: "fixture",
          destination: null,
          destinationIdentity: null,
          branch: null,
          localBranch: null,
          revisionIdentity: null,
        },
      },
    },
    portfolioAvailable: false,
    connection: { state: "repository" },
    topicPage: page,
    topicQuery: {},
    meetingPage: page,
    meetingQuery: {},
    selectedRepositoryId: null,
    recordActionsConfigured: false,
    repositoryActions: [],
    aiSelection: {
      catalog: {
        identity: "fixture",
        catalog: { models: [] },
      },
      selection: {
        status: "missing",
        reason: "ai_selection_not_configured",
        snapshot: null,
      },
    },
    aiSelectionManagement: { allowed: false, result: null, snapshot: null },
  });
  assert.equal(response.view, "main");
  return response;
}

/** @trace ERB-IT-021 */
test("作業領域のGit状態は現行の変更四区分と対象の一致を要求する", () => {
  const worktree = mainResponse().projectData.repository;
  assert.ok(worktree?.state === "available");
  const response = {
    repositoryId: "repo.1",
    workspaceId: "direct",
    changeSet: { ...worktree.changeSet, workingChanges: ["work.txt"] },
    publicationTarget: worktree.publicationTarget,
  };
  assert.deepEqual(validateWorkspaceGitStatus(response, "repo.1", "direct"), {
    state: "available",
    reason: null,
    changeSet: response.changeSet,
    publicationTarget: response.publicationTarget,
  });
  const { workingChanges: _workingChanges, ...missingChangeSet } =
    response.changeSet;
  for (const changeSet of [
    {
      ...response.changeSet,
      contract: "crdd-version-control/local-change-set/v1",
      contractRevision: 1,
    },
    missingChangeSet,
    { ...response.changeSet, observationComplete: true },
  ])
    assert.throws(
      () =>
        validateWorkspaceGitStatus(
          { ...response, changeSet },
          "repo.1",
          "direct",
        ),
      /workbench_repository_observation_unavailable/u,
    );
  for (const invalid of [
    { ...response, kind: "status" },
    { ...response, worktree: { state: "available" } },
  ])
    assert.throws(
      () => validateWorkspaceGitStatus(invalid, "repo.1", "direct"),
      /workbench_repository_observation_unavailable/u,
    );
  assert.throws(
    () => validateWorkspaceGitStatus(response, "other.repository", "direct"),
    /workbench_repository_observation_unavailable/u,
  );
  assert.throws(
    () => validateWorkspaceGitStatus(response, "repo.1", "other.workspace"),
    /workbench_repository_observation_unavailable/u,
  );
});

/** @trace ERB-IT-021 */
test("セッションと専用資源から表示を組み立て、別リポジトリには問い合わせない", async () => {
  const fetchBefore = globalThis.fetch;
  const locationBefore = Object.getOwnPropertyDescriptor(
    globalThis,
    "location",
  );
  const origin = "http://127.0.0.1:12345";
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: { origin },
  });
  try {
    const model = mainResponse();
    const { context } = model.projectData;
    const { repositoryId, projectId, repositoryRole } = context;
    const reads: string[] = [];
    const requests = `/api/repositories/${repositoryId}`;
    let worktreeRepositoryId = repositoryId;
    let milestoneStatus = 200;
    let includeReleasePlan = true;
    let workspaceAccess: string | undefined;
    let contextFailure: string | undefined;
    globalThis.fetch = async (input) => {
      const { pathname, search } = new URL(String(input));
      reads.push(pathname + search);
      if (pathname === "/api/session")
        return Response.json(
          workspaceAccess !== undefined
            ? {
                mode: "shared",
                actionToken: model.actionToken,
                loginProviders: [{ id: "google", displayName: "Google" }],
              }
            : {
                mode: "single",
                repositoryId,
                actionToken: model.actionToken,
                recordActionsConfigured: true,
                repositoryActions: [],
              },
        );
      if (pathname === `${requests}/context` && contextFailure)
        return Response.json({ error: contextFailure }, { status: 403 });
      if (pathname === `${requests}/context`)
        return Response.json(
          {
            projectId,
            state: "complete",
            sources: [
              {
                repositoryId,
                repositoryRole,
                context,
                state: "complete",
                revision: "fixture",
              },
            ],
          },
          workspaceAccess === undefined
            ? undefined
            : { headers: { "x-crdd-workspace-access": workspaceAccess } },
        );
      if (pathname === `${requests}/topics`)
        return Response.json(model.topicPage);
      if (pathname === `${requests}/meetings`)
        return new Response(null, { status: 503 });
      if (pathname === `${requests}/ai-selection`)
        return Response.json({
          ...model.aiSelection,
          additionalHosts: ["policy.example.invalid"],
          canSave: true,
        });
      if (pathname === `${requests}/workspaces/direct/status`)
        return Response.json({
          repositoryId: worktreeRepositoryId,
          workspaceId: "direct",
          changeSet: model.projectData.repository.changeSet,
          publicationTarget: model.projectData.repository.publicationTarget,
        });
      if (pathname === `${requests}/artifacts`)
        return Response.json({
          repositoryId,
          catalog: model.projectData.ownerArtifacts,
        });
      if (pathname === `${requests}/milestones/current`) {
        if (milestoneStatus !== 200)
          return Response.json(
            { error: "milestone_unavailable" },
            { status: milestoneStatus },
          );
        const milestone = model.projectData.currentMilestone;
        assert.equal(milestone.state, "available");
        return Response.json({
          repositoryId,
          milestone: milestone.milestone,
          releasePlan: includeReleasePlan ? milestone.releasePlan : null,
        });
      }
      throw new Error("unexpected_resource");
    };
    const signal = new AbortController().signal;
    const page = await readViewResponse(
      new URL(
        `/?repositoryId=${repositoryId}&topicQuery=abc&topicState=open&meetingPending=true`,
        origin,
      ),
      signal,
    );
    assert.equal(page.view, "main");
    assert.equal(page.topicQuery.query, "abc");
    assert.equal(page.projectData.meetings.state, "unknown");
    assert.equal(page.aiSelection?.selection.status, "missing");
    assert.equal(page.aiSelectionManagement.allowed, true);
    assert.equal(page.projectData.repository.state, "available");
    assert.deepEqual(
      page.projectData.currentMilestone,
      model.projectData.currentMilestone,
    );
    assert.deepEqual(
      page.projectData.ownerArtifacts,
      model.projectData.ownerArtifacts,
    );
    assert.deepEqual(reads, [
      "/api/session",
      `${requests}/context`,
      `${requests}/topics?limit=20&sort=id_asc&query=abc&states=open`,
      `${requests}/meetings?limit=20&sort=occurred_desc&pendingOnly=true`,
      `${requests}/ai-selection`,
      `${requests}/workspaces/direct/status`,
      `${requests}/artifacts`,
      `${requests}/milestones/current`,
    ]);
    includeReleasePlan = false;
    const roadmapOnly = await readViewResponse(
      new URL(`/?repositoryId=${repositoryId}`, origin),
      signal,
    );
    assert.equal(roadmapOnly.view, "main");
    assert.deepEqual(roadmapOnly.projectData.currentMilestone, {
      ...model.projectData.currentMilestone,
      releasePlan: null,
    });
    worktreeRepositoryId = "other";
    milestoneStatus = 503;
    const incomplete = await readViewResponse(
      new URL(`/?repositoryId=${repositoryId}`, origin),
      signal,
    );
    assert.equal(incomplete.view, "main");
    assert.equal(incomplete.projectData.repository.state, "unknown");
    assert.equal(incomplete.projectData.repository.changeSet, null);
    assert.equal(incomplete.projectData.currentMilestone.state, "unknown");
    milestoneStatus = 404;
    const notConfigured = await readViewResponse(
      new URL(`/?repositoryId=${repositoryId}`, origin),
      signal,
    );
    assert.equal(notConfigured.view, "main");
    assert.equal(
      notConfigured.projectData.currentMilestone.state,
      "not_configured",
    );
    reads.length = 0;
    await assert.rejects(
      readViewResponse(new URL("/?repositoryId=other", origin), signal),
    );
    assert.deepEqual(reads, ["/api/session"]);
    const selected = new URL(`/?repositoryId=${repositoryId}`, origin);
    for (const access of ["read", "write"] as const) {
      workspaceAccess = access;
      const shared = await readViewResponse(selected, signal);
      assert.equal(shared.view, "main");
      assert.equal(shared.workspaceAccess, access);
      assert.equal(shared.selectedRepositoryId, repositoryId);
      assert.deepEqual(
        shared.repositoryActions,
        access === "write"
          ? ["prepare", "unprepare", "create_commit", "push_commit"]
          : [],
      );
    }
    contextFailure = "git_host_link_required";
    assert.equal((await readViewResponse(selected, signal)).view, "access");
    contextFailure = "project_context_unavailable";
    await assert.rejects(readViewResponse(selected, signal));
    contextFailure = undefined;
    reads.length = 0;
    workspaceAccess = "read, write";
    await assert.rejects(readViewResponse(selected, signal));
    assert.deepEqual(reads, ["/api/session", `${requests}/context`]);
  } finally {
    globalThis.fetch = fetchBefore;
    if (locationBefore)
      Object.defineProperty(globalThis, "location", locationBefore);
    else Reflect.deleteProperty(globalThis, "location");
  }
});

/**
 * 共有Workbenchの接続専用Modelが未認証内容と秘密fieldを拒否する。
 * @responsibility 仮のMain Modelを使わず、接続と内容選択の境界を検査する。
 * @trace ERB-IT-021
 * @precondition ProductionのClient Model Inspectorを直接使用する。
 * @stimulus 正規未接続・認証済み空集合と、余剰秘密field／未認証内容を入力する。
 * @observation access判別子受理と固定Errorを確認する。
 * @oracle 未認証にPortfolio・資格Snapshotなし、未知fieldは全拒否。
 * @cleanup N/A: 純粋なModel検査だけ。
 * @boundary 接続JSON→CSR Model Inspector。
 */
test("Workbenchの接続画面は閉じた表示契約と未認証境界を守る", () => {
  const model = {
    contract: "crdd/workbench/view",
    view: "access",
    actionToken: "a".repeat(43),
    authenticated: false,
  };
  assert.equal(validateViewResponse(model).view, "access");
  const loginProviders = [
    { id: "google", displayName: "Google" },
    { id: "fixture", displayName: "Fixture" },
  ];
  assert.deepEqual(validateViewResponse({ ...model, loginProviders }), {
    ...model,
    loginProviders,
  });
  assert.equal(
    validateViewResponse({ ...model, loginProviders, authenticated: true })
      .view,
    "access",
  );
  const empty = { projects: [] };
  for (const value of [
    { ...model, token: "synthetic-secret" },
    { ...model, root: "synthetic-host-root" },
    { ...model, portfolio: empty },
    { ...model, loginProviders, portfolio: empty },
    { ...model, loginProviders: [] },
    { ...model, loginProviders: [loginProviders[0], loginProviders[0]] },
    { ...model, loginProviders: [{ id: "../other", displayName: "Other" }] },
    {
      ...model,
      loginProviders: [
        { ...loginProviders[0], clientSecret: "synthetic-secret" },
      ],
    },
    { ...model, credentials: { state: "available", snapshot: null } },
    { ...model, actionToken: "" },
    { ...model, logoPath: "https://external.invalid/logo" },
    {
      ...model,
      authenticated: true,
      portfolio: { projects: [] },
    },
  ])
    assert.throws(() => validateViewResponse(value), {
      message: "workbench_client_model_invalid",
    });
});

/** 受理した提供元名とIDを、実React部品の選択肢に対応させる。 @trace ARCH-000012 */
test("通常ログインと招待は提供元の表示名と個別の送り先を二つ描画する", async (t) => {
  const vite = await createServer({
    configFile: false,
    oxc: { jsx: { runtime: "automatic" } },
    optimizeDeps: { noDiscovery: true, include: [] },
    ssr: { optimizeDeps: { noDiscovery: true, include: [] } },
    server: { middlewareMode: true, ws: false, watch: null },
    appType: "custom",
  });
  t.after(() => vite.close());
  const { AccessWorkbench } = (await vite.ssrLoadModule(
    "/src/pages/access.tsx",
  )) as typeof import("../../src/pages/access.tsx");
  const { ExternalLoginOptions, GitHostLinkNotice } = (await vite.ssrLoadModule(
    "/src/components/connection.tsx",
  )) as typeof import("../../src/components/connection.tsx");
  await t.test("一覧のGitHub案内は連携状態だけで決まる", () => {
    const github = { id: "github", host: "github.com", displayName: "GitHub" };
    const render = (connected: boolean) =>
      renderToStaticMarkup(
        createElement(GitHostLinkNotice, {
          connections: [{ ...github, connected }],
        }),
      );
    assert.match(render(false), /このセッションではGitHubが未連携です/u);
    assert.match(render(false), /href="(#git-host-connect-github)"/u);
    assert.equal(render(true), "");
  });
  const priorWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { location: { hash: `#invite=${"a".repeat(43)}` } },
  });
  let html: string;
  let signIn: string;
  try {
    const initialModel = validateViewResponse({
      contract: "crdd/workbench/view",
      view: "access",
      actionToken: "b".repeat(43),
      authenticated: false,
      loginProviders: [
        { id: "alpha", displayName: "提供元A" },
        { id: "other", displayName: "提供元B" },
      ],
    });
    assert.equal(initialModel.view, "access");
    assert.ok(initialModel.loginProviders);
    signIn = renderToStaticMarkup(
      createElement(ExternalLoginOptions, {
        providers: initialModel.loginProviders,
      }),
    );
    html = renderToStaticMarkup(
      createElement(AccessWorkbench, { initialModel }),
    );
  } finally {
    if (priorWindow) Object.defineProperty(globalThis, "window", priorWindow);
    else Reflect.deleteProperty(globalThis, "window");
  }
  const readForms = (markup: string) =>
    Array.from(
      markup.matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/gu),
      ([form]) => form,
    );
  const signInForms = readForms(signIn);
  assert.equal(signInForms.length, 2);
  assert.match(signInForms[0] ?? "", /action="\/api\/session\/login\/alpha"/u);
  assert.match(signInForms[0] ?? "", /提供元Aでログイン/u);
  assert.match(signInForms[1] ?? "", /action="\/api\/session\/login\/other"/u);
  assert.match(signInForms[1] ?? "", /提供元Bでログイン/u);
  assert.doesNotMatch(signIn, /name="invitation"|招待を使って/u);
  const forms = readForms(html);
  assert.equal(forms.length, 2);
  assert.match(
    forms[0] ?? "",
    /action="\/api\/session\/login\/alpha\/invitation"/u,
  );
  assert.match(forms[0] ?? "", /招待を使って提供元Aでログイン/u);
  assert.match(
    forms[1] ?? "",
    /action="\/api\/session\/login\/other\/invitation"/u,
  );
  assert.match(forms[1] ?? "", /招待を使って提供元Bでログイン/u);
});

test("Google共有画面では書込み権限のある作業領域だけにGitの操作を表示する", () => {
  const main = mainResponse();
  const hosted = {
    ...main,
    connection: { state: "portfolio_available" },
    selectedRepositoryId: "repository.fixture",
  };
  for (const workspaceAccess of ["read", "write", "unavailable"])
    assert.equal(
      validateViewResponse({ ...hosted, workspaceAccess }).view,
      "main",
    );
  assert.equal(
    validateViewResponse({
      ...hosted,
      workspaceAccess: "write",
      repositoryActions: [
        "prepare",
        "unprepare",
        "create_commit",
        "push_commit",
      ],
    }).view,
    "main",
  );
  for (const value of [
    { ...main, workspaceAccess: "read" },
    { ...hosted, connection: { state: "unknown" } },
    { ...hosted, workspaceAccess: "unknown" },
    { ...hosted, workspaceAccess: "read", repositoryActions: ["prepare"] },
    {
      ...hosted,
      workspaceAccess: "read",
      repositoryActions: ["create_commit", "push_commit"],
    },
    {
      ...hosted,
      workspaceAccess: "write",
      repositoryActions: ["prepare", "prepare"],
    },
    { ...hosted, workspaceAccess: "write", repositoryActions: ["unknown"] },
    {
      ...hosted,
      workspaceAccess: "read",
      selectedRepositoryId: "repository.other",
    },
  ])
    assert.throws(() => validateViewResponse(value), {
      message: "workbench_client_model_invalid",
    });
});

/**
 * Browser JSON境界が不正Discriminantと必須構造欠落を拒否することを検証する。
 *
 * @responsibility TypeScript castだけで不正JSONを成功画面へ通さないことを反証する。
 * @trace ERB-IT-021
 * @precondition Client Model InspectorがProduction入口と同じ実装である。
 * @stimulus 不正contract、未知viewおよびmain必須構造欠落を入力する。
 * @observation 送出される固定Errorを観測する。
 * @oracle 全入力がworkbench_client_model_invalidで拒否される。
 * @cleanup N/A: 外部資源を使用しない。
 * @boundary ERB-IT-021=Direct Boundary: JSON unknown value→Client Model Inspector
 */
test("Workbench Clientは契約不正JSONを描画前に拒否する", () => {
  const github = {
    id: "github",
    host: "github.com",
    displayName: "GitHub",
    connected: true,
  };
  const alternate = {
    id: "fixture.git--team.example-test",
    host: "git--team.example-test",
    displayName: "Fixture Host",
    connected: false,
  };
  assert.deepEqual(validateGitHostConnections({ hosts: [github, alternate] }), [
    github,
    alternate,
  ]);
  for (const hosts of [
    [github, { ...alternate, id: github.id }],
    [github, { ...alternate, host: github.host }],
    [{ ...github, id: "../github" }],
    [{ ...alternate, host: "git-.example-test" }],
    [{ ...alternate, host: `${"x".repeat(64)}.example-test` }],
    [{ ...github, connected: "true" }],
    [{ ...github, token: "never-display" }],
    [{ ...github, reference: "never-display" }],
  ]) {
    assert.throws(() => validateGitHostConnections({ hosts }), {
      message: "git_hosts_response_invalid",
    });
  }
  for (const value of [
    null,
    { contract: "invalid", view: "main" },
    { contract: "crdd/workbench/view", view: "unknown" },
    { contract: "crdd/workbench/view", view: "main" },
    {
      contract: "crdd/workbench/view",
      view: "main",
      actionToken: "action-token",
      projectData: {},
      connection: {},
      topicPage: {},
      topicQuery: {},
      meetingPage: {},
      meetingQuery: {},
      credentials: {},
    },
    {
      contract: "crdd/workbench/view",
      view: "project-detail",
      project: { projectId: "PRJ-001", state: "complete", sources: {} },
    },
    {
      contract: "crdd/workbench/view",
      view: "record-detail",
      actionToken: "action-token",
      repositoryId: null,
      record: {
        kind: "topic",
        id: "TOPIC-000001",
        document: {
          markdown: "# Topic",
          record: {
            topicId: "TOPIC-000001",
            projectId: "PRJ-001",
            state: "unknown",
            revision: 1,
            owner: "Owner",
            title: "Topic",
            summary: "Summary",
          },
        },
        relations: [],
      },
    },
  ])
    assert.throws(
      () => validateViewResponse(value),
      /workbench_client_model_invalid/u,
    );
});

/** Main応答の欠測・余剰・相関違反を、受理済みの正常入力から独立に反証する。 @trace ERB-IT-021 */
test("Main表示は未信頼JSONの状態と相関を検証する", () => {
  const model = mainResponse();
  assert.doesNotThrow(() => validateViewResponse(structuredClone(model)));
  assert.throws(
    () =>
      validateViewResponse({
        ...model,
        credentials: { state: "not_configured", snapshot: null },
      }),
    { message: "workbench_client_model_invalid" },
  );
  for (const connection of [
    { ...model.connection, endpoint: "http://127.0.0.1:1/mcp" },
    { ...model.connection, notice: null },
    { state: "unknown_connection_state" },
  ])
    assert.throws(() => validateViewResponse({ ...model, connection }));
  for (const aiSelection of [{}, undefined])
    assert.throws(
      () => validateViewResponse({ ...model, aiSelection }),
      /workbench_client_model_invalid/u,
    );
  const { projectData, ...rest } = model;
  assert.throws(
    () => validateViewResponse({ ...rest, surface: projectData }),
    /workbench_client_model_invalid/u,
  );
  const invalidSelection = structuredClone(model);
  assert.ok(invalidSelection.aiSelection);
  const oldCatalog = structuredClone(model);
  assert.ok(oldCatalog.aiSelection);
  Object.assign(oldCatalog.aiSelection.catalog.catalog, {
    contract: "crdd/ai-model-catalog",
    contractRevision: 1,
  });
  assert.throws(
    () => validateViewResponse(oldCatalog),
    /workbench_client_model_invalid/u,
  );
  Object.assign(invalidSelection.aiSelection, {
    selection: {
      status: "available",
      reason: null,
      snapshot: { config: selectionConfig(), identity: "invalid" },
    },
  });
  assert.throws(
    () => validateViewResponse(invalidSelection),
    /workbench_client_model_invalid/u,
  );

  const invalidPlan = structuredClone(model) as unknown as {
    projectData: {
      currentMilestone: {
        releasePlan: { scope: unknown[] };
      };
    };
  };
  invalidPlan.projectData.currentMilestone.releasePlan.scope = [
    { item: { unsafe: true }, disposition: "in_scope", rationale: "x" },
  ];
  assert.throws(
    () => validateViewResponse(invalidPlan),
    /workbench_client_model_invalid/u,
  );

  // 対象の版はマイルストーンのIDで表し、計画の側には持たない。
  const versionedPlan = structuredClone(model) as unknown as {
    projectData: {
      currentMilestone: { releasePlan: { targetVersion: string } };
    };
  };
  versionedPlan.projectData.currentMilestone.releasePlan.targetVersion = "v2";
  assert.throws(
    () => validateViewResponse(versionedPlan),
    /workbench_client_model_invalid/u,
  );

  for (const invalidSceneKeys of [
    ["current", "risk", "decision", "reason"],
    ["current", "risk", "decision", "reason", "reason"],
    ["risk", "current", "decision", "reason", "next"],
  ]) {
    const invalidScenes = structuredClone(model) as unknown as {
      projectData: {
        context: {
          scenes: Array<Record<string, unknown>>;
        };
      };
    };
    invalidScenes.projectData.context.scenes = invalidSceneKeys.map(
      (key, index) => ({
        ...invalidScenes.projectData.context.scenes[index],
        key,
      }),
    );
    assert.throws(
      () => validateViewResponse(invalidScenes),
      /workbench_client_model_invalid/u,
    );
  }

  const invalidOperationRecord = structuredClone(model) as unknown as {
    topicPage: { records: unknown[] };
  };
  invalidOperationRecord.topicPage.records = [
    {
      kind: "meeting",
      topicId: "TOPIC-UNSAFE",
      meetingId: "MTG-000001",
      projectId: "PRJ-001",
      state: "recorded",
      occurredAt: "2026-09-28T00:00:00Z",
      revision: 1,
      owner: "Qual-Lab",
      title: "境界混同",
      summary: "MeetingへTopic Identityを混在させる。",
      pendingOutcomeCount: 0,
    },
  ];
  assert.throws(
    () => validateViewResponse(invalidOperationRecord),
    /workbench_client_model_invalid/u,
  );

  assert.equal(Object.hasOwn(model, "topic"), false);
  assert.equal(Object.hasOwn(model, "meeting"), false);
  const invalidSurfaceRecord = structuredClone(model) as unknown as {
    projectData: { topics: { items: unknown[] } };
  };
  invalidSurfaceRecord.projectData.topics.items =
    invalidOperationRecord.topicPage.records;
  assert.throws(
    () => validateViewResponse(invalidSurfaceRecord),
    /workbench_client_model_invalid/u,
  );

  const invalidRecordIdentity = {
    contract: "crdd/workbench/view",
    view: "record-detail",
    repositoryId: "repo-fixture",
    operationRepositoryId: "repo-fixture",
    recordActionsConfigured: true,
    record: {
      kind: "topic",
      id: "TOPIC-000001",
      document: {
        markdown: "# Topic",
        record: {
          topicId: "TOPIC-000002",
          projectId: "PRJ-001",
          state: "open",
          revision: 1,
          owner: "Qual-Lab",
          title: "Identity不一致",
          summary: "外側と内側のIdentityを変える。",
        },
      },
      relations: [],
    },
  };
  assert.throws(
    () => validateViewResponse(invalidRecordIdentity),
    /workbench_client_model_invalid/u,
  );

  const invalidFederation = structuredClone(model) as unknown as {
    portfolio: unknown;
  };
  invalidFederation.portfolio = {
    projects: [
      {
        projectId: model.projectData.context.projectId,
        state: "complete",
        sources: [
          {
            repositoryId: "missing.repository",
            revision: "1",
            state: "missing",
            repositoryRole: null,
            context: null,
          },
        ],
      },
    ],
  };
  assert.throws(
    () => validateViewResponse(invalidFederation),
    /workbench_client_model_invalid/u,
  );

  const validFederatedProject = {
    projects: [
      {
        projectId: model.projectData.context.projectId,
        state: "complete",
        sources: [
          {
            repositoryId: model.projectData.context.repositoryId,
            revision: "1",
            state: "complete",
            repositoryRole: model.projectData.context.repositoryRole,
            context: model.projectData.context,
          },
        ],
      },
    ],
  };
  const mismatchedProjectContext = structuredClone(validFederatedProject);
  const projectContextSource = mismatchedProjectContext.projects
    .at(0)
    ?.sources.at(0);
  assert.ok(projectContextSource);
  projectContextSource.context = {
    ...model.projectData.context,
    projectId: "PRJ-OTHER",
  };
  const mismatchedRepositoryContext = structuredClone(validFederatedProject);
  const repositoryContextSource = mismatchedRepositoryContext.projects
    .at(0)
    ?.sources.at(0);
  assert.ok(repositoryContextSource);
  repositoryContextSource.context = {
    ...model.projectData.context,
    repositoryId: "other.repository",
  };
  const mismatchedRoleContext = structuredClone(validFederatedProject);
  const roleContextSource = mismatchedRoleContext.projects.at(0)?.sources.at(0);
  assert.ok(roleContextSource);
  roleContextSource.repositoryRole = "management";
  const unorderedSources = {
    projects: [
      {
        projectId: model.projectData.context.projectId,
        state: "partial",
        sources: [
          {
            repositoryId: "z.repository",
            revision: null,
            state: "missing",
            repositoryRole: null,
            context: null,
          },
          {
            repositoryId: "a.repository",
            revision: null,
            state: "missing",
            repositoryRole: null,
            context: null,
          },
        ],
      },
    ],
  };
  const duplicateSources = structuredClone(unorderedSources);
  const duplicateSource = duplicateSources.projects.at(0)?.sources.at(1);
  assert.ok(duplicateSource);
  duplicateSource.repositoryId = "z.repository";
  const contextOnMissingSource = {
    projects: [
      {
        projectId: model.projectData.context.projectId,
        state: "partial",
        sources: [
          {
            repositoryId: model.projectData.context.repositoryId,
            revision: "1",
            state: "missing",
            repositoryRole: model.projectData.context.repositoryRole,
            context: model.projectData.context,
          },
        ],
      },
    ],
  };
  for (const invalidPortfolio of [
    mismatchedProjectContext,
    mismatchedRepositoryContext,
    mismatchedRoleContext,
    unorderedSources,
    duplicateSources,
    contextOnMissingSource,
  ]) {
    assert.equal(isFederatedProject(invalidPortfolio.projects[0]), false);
  }
  for (const sourceState of [
    "missing",
    "unavailable",
    "conflicting",
  ] as const) {
    const project = structuredClone(validFederatedProject.projects[0]);
    assert.ok(project);
    const source = project.sources[0];
    assert.ok(source);
    Object.assign(source, {
      state: sourceState,
      revision: null,
      context: null,
      repositoryRole: null,
    });
    Object.assign(project, {
      state: sourceState === "conflicting" ? "conflicting" : "partial",
    });
    assert.equal(isFederatedProject(project), true);
    for (const field of [
      "revision",
      "context",
      "repositoryRole",
      "state",
    ] as const) {
      const invalid: typeof project = structuredClone(project);
      const invalidSource = invalid.sources[0];
      assert.ok(invalidSource);
      Object.assign(invalidSource, {
        [field]: field === "context" ? model.projectData.context : "invalid",
      });
      assert.equal(isFederatedProject(invalid), false);
    }
    Object.assign(project, { state: "complete" });
    assert.equal(isFederatedProject(project), false);
  }
  const nullComplete = structuredClone(validFederatedProject.projects[0]);
  const completeSource = nullComplete?.sources[0];
  assert.ok(completeSource);
  Object.assign(completeSource, {
    revision: null,
    context: null,
    repositoryRole: null,
  });
  assert.equal(isFederatedProject(nullComplete), false);

  const invalidOwnerState = structuredClone(model) as unknown as {
    projectData: {
      ownerArtifacts: { state: string; reason: unknown };
    };
  };
  invalidOwnerState.projectData.ownerArtifacts.state = "unknown";
  invalidOwnerState.projectData.ownerArtifacts.reason =
    "owner_artifact_observation_failed";
  assert.throws(
    () => validateViewResponse(invalidOwnerState),
    /workbench_client_model_invalid/u,
  );

  const invalidRepositoryState = structuredClone(model) as unknown as {
    projectData: {
      repository: { state: string; reason: unknown };
    };
  };
  invalidRepositoryState.projectData.repository.state = "unknown";
  invalidRepositoryState.projectData.repository.reason = "observation_failed";
  assert.throws(
    () => validateViewResponse(invalidRepositoryState),
    /workbench_client_model_invalid/u,
  );

  const invalidCollectionState = structuredClone(model) as unknown as {
    projectData: {
      topics: { state: string; items: unknown[]; reason: unknown };
    };
  };
  invalidCollectionState.projectData.topics = {
    state: "unknown",
    items: [
      {
        topicId: "TOPIC-000001",
        projectId: "PRJ-001",
        state: "open",
        revision: 1,
        owner: "Qual-Lab",
        title: "観測不能",
        summary: "未知状態にPayloadを混在させる。",
      },
    ],
    reason: null,
  };
  assert.throws(
    () => validateViewResponse(invalidCollectionState),
    /workbench_client_model_invalid/u,
  );

  const invalidWorktree = {
    ...model,
    worktree: { state: "unknown", tree: null, diff: null },
  };
  assert.throws(
    () => validateViewResponse(invalidWorktree),
    /workbench_client_model_invalid/u,
  );

  assert.throws(
    () => validateViewResponse({ ...model, executionActivity: null }),
    /workbench_client_model_invalid/u,
  );
});

/** @trace ERB-IT-021 */
test("活動APIの応答は履歴とリポジトリの相関を保つ", () => {
  const base = { repositoryId: "repo-a", stages: [], nextCursor: null };
  const stage = {
    stageId: "ATT-1.executor.0",
    attemptId: "ATT-1",
    taskId: "TASK-1",
    objectiveId: "OBJ-1",
    role: "executor",
    round: 0,
    provider: "codex",
    model: "model-a",
    reasoningEffort: "medium",
    startedAt: "2026-09-28T00:00:00Z",
    endedAt: "2026-09-28T00:00:01Z",
    elapsedMs: 1000,
    status: "completed",
    failureCategory: null,
    inputTokens: null,
    outputTokens: null,
    cacheReadTokens: null,
    cacheWriteTokens: null,
    providerDurationMs: null,
    cost: null,
  };
  const read = (input: unknown) => validateAiHistoryPage(input, "repo-a");
  assert.equal(
    read({ ...base, stages: [{ ...stage, objectiveId: null }] }).stages[0]
      ?.objectiveId,
    null,
  );
  // Provider報告の使用量は観測値をそのまま、未観測はnullのまま受け取る。
  assert.deepEqual(
    read({
      ...base,
      stages: [
        {
          ...stage,
          cacheReadTokens: 30,
          cacheWriteTokens: 40,
          providerDurationMs: 2500,
        },
      ],
    }).stages[0],
    {
      ...stage,
      cacheReadTokens: 30,
      cacheWriteTokens: 40,
      providerDurationMs: 2500,
    },
  );
  // 費用は報告値と推定値を区別したまま受け取る。
  const estimated = {
    amount: 0.5,
    unit: "USD",
    kind: "currency",
    source: "estimated",
  };
  assert.deepEqual(
    read({ ...base, stages: [{ ...stage, cost: estimated }] }).stages[0]?.cost,
    estimated,
  );
  // 一頁はServerの一覧の上限（50）までを受け取る。
  assert.equal(
    read({
      ...base,
      stages: Array.from({ length: 50 }, (_, index) => ({
        ...stage,
        stageId: `ATT-1.executor.${index}`,
      })),
    }).stages.length,
    50,
  );
  for (const invalid of [
    { ...base, repositoryId: "foreign" },
    { ...base, nextCursor: 1 },
    { ...base, extra: true },
    {
      ...base,
      stages: Array.from({ length: 51 }, (_, index) => ({
        ...stage,
        stageId: `ATT-1.executor.${index}`,
      })),
    },
    { ...base, stages: [{ ...stage, extra: "unexpected" }] },
    { ...base, stages: [{ ...stage, round: -1 }] },
    { ...base, stages: [{ ...stage, cost: {} }] },
    {
      ...base,
      stages: [{ ...stage, cost: { ...estimated, source: "guess" } }],
    },
    { ...base, stages: [{ ...stage, cost: { ...estimated, amount: -1 } }] },
    { ...base, stages: [{ ...stage, cost: { ...estimated, secret: "x" } }] },
    { ...base, stages: [{ ...stage, role: "advisor" }] },
    { ...base, stages: [{ ...stage, status: "running" }] },
    { ...base, stages: [{ ...stage, elapsedMs: -1 }] },
    { ...base, stages: [{ ...stage, failureCategory: { unsafe: true } }] },
    { ...base, stages: [{ ...stage, objectiveId: 1 }] },
    { ...base, stages: [{ ...stage, cacheReadTokens: -1 }] },
    { ...base, stages: [{ ...stage, cacheWriteTokens: "1" }] },
    { ...base, stages: [{ ...stage, providerDurationMs: 1.5 }] },
    {
      ...base,
      stages: [
        Object.fromEntries(
          Object.entries(stage).filter(([key]) => key !== "providerDurationMs"),
        ),
      ],
    },
  ])
    assert.throws(() => read(invalid), /workbench_activity_response_invalid/u);
});
