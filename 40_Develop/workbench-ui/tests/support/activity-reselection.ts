/** 実Browserで本番の活動Panelへ異なる取得断面を渡す。 @trace ERB-ST-022 */

import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import {
  invalidateWorkbenchRequests,
  readWorkbenchConnectionGeneration,
} from "../../src/api/connection.ts";
import { RepositoryExecutionActivity } from "../../src/components/activity-panel.tsx";
import { StandaloneTaskActivity } from "../../src/components/task-attempt-panel.tsx";
import { WorkspaceRegistrationPanel } from "../../src/components/workspace-panel.tsx";

const target = document.getElementById("activity-fixture");
if (!target) throw Error("activity_fixture_missing");
const container: HTMLElement = target;
const root = createRoot(container);
const a = "00000000-0000-4000-8000-00000000000a";
const b = "00000000-0000-4000-8000-00000000000b";
const c = "00000000-0000-4000-8000-00000000000c";
const taskOf = (objectiveId: string) =>
  `00000000-0010-4000-8000-${objectiveId.slice(-12)}`;
const taskTitleOf = (objectiveId: string) =>
  `所属Task ${objectiveId.slice(-1)}`;
const isolation = "12345678-0000-4000-8000-000000000001";
let candidates: string[] | null = [a, b];
let delayed: ((response: Response) => void) | undefined;
let historyReads = 0;
let operating = false;
let coordinationState = "idle";
let mismatchResumeLocation = false;
let trial: {
  attemptId: string;
  state: string;
  outcome?: string;
  executionObservation?: "interrupted";
} | null = null;
let hidePauseResponse = false;
let delayedPause: ((response: Response) => void) | undefined;
let workspaceReads = 0;
let holdWorkspacePage = false;
let delayedWorkspaces: ((response: Response) => void) | undefined;
const sent: { path: string; body: string }[] = [];
const objectiveDeletes: { path: string; hasBody: boolean }[] = [];
const definitionPatches: unknown[] = [];
let holdDefinitionRefresh = false;
let finishDefinitionRefresh: ((response: Response) => void) | undefined;
let objectiveDeleting = false;
let standaloneTrial = "accepted";
let standaloneInterrupted = false;
const standaloneRequests: { path: string; body: string }[] = [];
const standaloneId = "00000000-0010-4000-8000-00000000000d";
const sameTitleTaskId = "00000000-0010-4000-8000-00000000000e";
const standaloneTitle = "同じ名前の単発Task";
const standaloneAttempt = "attempt-standalone";
let latestStandaloneAttempt = standaloneAttempt;
let standaloneWorkspace = "direct";
let standaloneCancelResponse = 200;
let standaloneRemoved = false;
let standaloneAllowedPaths = ["README.md", "docs"];
let management = false;
let managedWorkspace = "";
let delayedFile: ((response: Response) => void) | undefined;
let managementReads = 0;
let registryChanges = 0;
const managementRequests: { method: string; path: string; body: unknown }[] =
  [];
const originalFetch = window.fetch;
const projectId = "project-a";
const view = (id: string) => ({
  objectiveId: id,
  coordinationState: operating && id === b ? coordinationState : "ended",
  workspaceId:
    operating && id === b && coordinationState === "idle" ? null : "direct",
});
const listView = (id: string) => ({
  ...view(id),
  title: id === c ? "次の実行目標" : "同じ名前の実行目標",
  ...(id === a
    ? { milestoneId: "Phase1" }
    : id === b
      ? { milestoneId: "Stage1" }
      : {}),
});
const objectiveDefinitionActions = (id: string) =>
  view(id).coordinationState === "running" ||
  view(id).coordinationState === "paused"
    ? ["rename"]
    : ["rename", "update", "delete"];
const progress = (id: string) =>
  Response.json({
    ...view(id),
    availableActions: [
      ...objectiveDefinitionActions(id),
      ...(operating && id === b
        ? [
            ...(coordinationState === "running" ? ["pause"] : []),
            ...(coordinationState === "paused" ||
            (coordinationState === "running" && trial?.state !== "dispatching")
              ? ["resume"]
              : []),
            ...((coordinationState === "running" ||
              coordinationState === "paused") &&
            trial?.state === "terminal"
              ? ["end"]
              : []),
          ]
        : []),
    ],
    tasks: [
      {
        taskId: taskOf(id),
        title: taskTitleOf(id),
        attempt:
          operating && id === b
            ? trial?.state === "dispatching"
              ? trial.executionObservation === "interrupted"
                ? trial
                : { ...trial, availableActions: ["cancel"] }
              : trial
            : {
                attemptId: "attempt-a",
                state: "terminal",
                outcome: "completed",
              },
      },
    ],
  });
window.fetch = async (input, options) => {
  const url = new URL(String(input));
  const [, , , repositoryId, kind, id, action] = url.pathname.split("/");
  if (kind === "milestones")
    return Response.json({
      repositoryId,
      milestones: [{ milestoneId: "Phase1" }],
    });
  if (kind === "tasks" && !id && options?.method !== "POST") {
    return Response.json({
      tasks: [
        { taskId: taskOf(b), title: "所属Task", objectiveId: b },
        ...(!standaloneRemoved
          ? [
              {
                taskId: standaloneId,
                title: standaloneTitle,
                objectiveId: null,
              },
            ]
          : []),
        { taskId: sameTitleTaskId, title: standaloneTitle, objectiveId: null },
      ],
      continuation: null,
    });
  }
  if (kind === "tasks" && id === standaloneId) {
    if (!action && options?.method === "PATCH") {
      const patch = JSON.parse(String(options.body));
      definitionPatches.push(patch);
      standaloneAllowedPaths =
        patch.definition?.allowedPaths ?? standaloneAllowedPaths;
      return Response.json({ id });
    }
    if (!action && options?.method === "DELETE") {
      standaloneRemoved = true;
      return Response.json({ id });
    }
    const base = `/api/repositories/${repositoryId}/tasks/${standaloneId}/attempts`;
    const path = `${base}/${latestStandaloneAttempt}`;
    if (options?.method === "POST") {
      standaloneRequests.push({
        path: url.pathname,
        body: String(options.body),
      });
      if (url.pathname === base) {
        // 単発Taskの再受付は撤去済み。開始は常に新しい試行を受け付ける。
        latestStandaloneAttempt = "attempt-standalone-new";
        standaloneTrial = "accepted";
        standaloneWorkspace = JSON.parse(String(options.body)).workspaceId;
        return Response.json(
          {
            status: "queued",
            taskId: id,
            attemptId: latestStandaloneAttempt,
          },
          {
            status: 202,
            headers: { location: `${base}/${latestStandaloneAttempt}` },
          },
        );
      }
      if (url.pathname === `${path}/cancel`) {
        if (standaloneCancelResponse === 202)
          return Response.json(
            {
              status: "cancellation_requested",
              taskId: id,
              attemptId: latestStandaloneAttempt,
            },
            { status: 202, headers: { location: path } },
          );
        if (standaloneCancelResponse === 503)
          return new Response(null, { status: 503 });
        standaloneTrial = "terminal";
        return Response.json({
          status: "cancelled",
          taskId: id,
          attemptId: latestStandaloneAttempt,
        });
      }
      return new Response(null, { status: 400 });
    }
    if (!action)
      return Response.json({
        kind: "task",
        id,
        title: standaloneTitle,
        objectiveId: null,
        definition: {
          instruction: "試験用の作業を行う",
          acceptanceCriteria: ["試験用の作業を完了する"],
          allowedPaths: standaloneAllowedPaths,
          readPaths: [],
        },
        availableActions:
          standaloneTrial === "terminal"
            ? ["start", "rename", "update", "delete"]
            : ["rename"],
      });
    return Response.json({
      taskId: id,
      attemptId: latestStandaloneAttempt,
      workspaceId: standaloneWorkspace,
      state: standaloneTrial,
      availableActions:
        standaloneTrial === "terminal" || standaloneInterrupted
          ? []
          : ["cancel"],
      ...(standaloneTrial === "terminal" && { outcome: "cancelled" }),
      ...(standaloneInterrupted && { executionObservation: "interrupted" }),
    });
  }
  if (management && kind === "workspaces") {
    const { method = "GET", body } = options ?? {};
    if (method === "GET" && id) {
      if (id !== managedWorkspace) return new Response(null, { status: 404 });
      const head = "b".repeat(40);
      const baseCommit = "a".repeat(40);
      if (action === "changes")
        return Response.json({
          kind: "changes",
          workspaceId: id,
          head,
          baseCommit,
          committedPaths: ["committed.txt"],
          stagedPaths: [],
          workingPaths: ["dirty.txt", "moved.txt"],
          untrackedPaths: ["untracked.txt"],
        });
      const comparison = url.searchParams.get("comparison");
      const path = url.searchParams.get("path");
      if (path === "committed.txt")
        return new Promise<Response>((resolve) => {
          delayedFile = resolve;
        });
      if (comparison === "staging")
        return Response.json({
          kind: "diff",
          repositoryId,
          workspaceId: id,
          head: path === "moved.txt" ? "d".repeat(40) : head,
          comparison,
          path,
          untracked: false,
          stagedPatch: "",
          unstagedPatch: "visible-dirty-patch",
        });
      return Response.json({
        kind: "diff",
        workspaceId: id,
        head: path === "moved.txt" ? "d".repeat(40) : head,
        baseCommit: head,
        comparison,
        path,
        binary: false,
        patch: "visible-dirty-patch",
      });
    }
    if (method === "GET") {
      managementReads++;
      return Response.json({
        workspaces: [
          ...(managedWorkspace
            ? [{ workspaceId: managedWorkspace, name: "試験用の作業領域" }]
            : []),
          { workspaceId: "direct", name: "Direct" },
        ].sort((first, second) =>
          first.workspaceId < second.workspaceId
            ? -1
            : first.workspaceId > second.workspaceId
              ? 1
              : 0,
        ),
        continuation: null,
      });
    }
    const input = typeof body === "string" ? JSON.parse(body) : null;
    managementRequests.push({ method, path: url.pathname, body: input });
    if (method === "POST" && id === managedWorkspace && action === "merge") {
      return Response.json({
        status: "merged",
        workspaceId: id,
        sourceCommit: "b".repeat(40),
        head: "e".repeat(40),
      });
    }
    if (
      method === "DELETE" &&
      !action &&
      !managedWorkspace &&
      body === undefined
    ) {
      return Response.json({ status: "discarded", workspaceId: id });
    }
    if (method === "POST") {
      if (!input?.acceptUncommittedChangesExcluded) {
        return Response.json(
          {
            error: "workspace_conflict",
            details: {
              status: "blocked",
              reason: "workspace_creation_confirmation_required",
            },
          },
          { status: 409 },
        );
      }
      managedWorkspace = input.workspaceId;
      return Response.json(
        { status: "created", workspaceId: managedWorkspace },
        { status: 201 },
      );
    }
    if (method === "DELETE" && id === managedWorkspace && body === undefined) {
      managedWorkspace = "";
      return Response.json(
        {
          error: "workspace_outcome_unconfirmed",
          details: {
            status: "unconfirmed",
            reason: "workspace_unavailable",
            workspaceId: id,
          },
        },
        { status: 503 },
      );
    }
    return new Response(null, { status: 400 });
  }
  if (
    options?.method === "DELETE" &&
    kind === "objectives" &&
    id === b &&
    !action
  ) {
    objectiveDeletes.push({
      path: url.pathname,
      hasBody: options.body !== undefined,
    });
    if (!objectiveDeleting) {
      objectiveDeleting = true;
      throw new Error("fixture_delete_response_lost");
    }
    objectiveDeleting = false;
    candidates = [];
    return Response.json({ id });
  }
  if (options?.method === "POST") {
    const body = String(options.body);
    const prefix = `/api/repositories/${repositoryId}`;
    sent.push({ path: url.pathname.slice(prefix.length), body });
    const ack = (attemptId: string) =>
      Response.json(
        { status: "queued", taskId: taskOf(b), attemptId },
        {
          status: 202,
          headers: {
            location: `${prefix}/tasks/${taskOf(b)}/attempts/${attemptId}`,
          },
        },
      );
    if (
      kind === "objectives" &&
      id === b &&
      action === "start" &&
      body === '{"workspaceId":"direct"}'
    ) {
      coordinationState = "running";
      trial = { attemptId: "attempt-first", state: "dispatching" };
      return ack(trial.attemptId);
    }
    if (
      kind === "tasks" &&
      url.pathname.endsWith("/attempt-first/cancel") &&
      body === "{}"
    ) {
      trial = {
        attemptId: "attempt-first",
        state: "terminal",
        outcome: "cancelled",
      };
      return new Response(null, { status: 503 });
    }
    if (
      kind === "objectives" &&
      id === b &&
      action === "pause" &&
      body === "{}"
    ) {
      coordinationState = "paused";
      if (hidePauseResponse)
        return new Promise<Response>((resolve) => {
          delayedPause = resolve;
        });
      return Response.json({ status: "saved", state: "paused" });
    }
    if (
      kind === "objectives" &&
      id === b &&
      action === "end" &&
      body === "{}"
    ) {
      if (trial?.state !== "terminal")
        return new Response(null, { status: 409 });
      coordinationState = "ended";
      return Response.json({ status: "saved", state: "ended" });
    }
    if (
      kind === "objectives" &&
      id === b &&
      action === "resume" &&
      body === "{}"
    ) {
      coordinationState = "running";
      if (trial?.state === "terminal" && trial.outcome !== "completed")
        trial = { attemptId: "attempt-new", state: "accepted" };
      return Response.json(
        { status: "continuation_accepted" },
        {
          status: 202,
          headers: {
            location: `${prefix}/objectives/${mismatchResumeLocation ? a : id}/progress`,
          },
        },
      );
    }
    return new Response(null, { status: 400 });
  }
  if (kind === "workspaces") {
    workspaceReads++;
    if (holdWorkspacePage)
      return new Promise<Response>((resolve) => {
        delayedWorkspaces = resolve;
      });
    if (workspaceReads === 1) return new Response(null, { status: 503 });
    return Response.json(
      url.searchParams.get("cursor") === isolation
        ? {
            workspaces: [{ workspaceId: "direct", name: "Direct" }],
            continuation: null,
          }
        : {
            workspaces: [{ workspaceId: isolation, name: "Isolation" }],
            continuation: isolation,
          },
    );
  }
  if (kind === "ai-history") {
    historyReads++;
    return Response.json({
      repositoryId,
      nextCursor: "older",
      stages: [
        {
          stageId: "history-attempt.executor.0",
          attemptId: "history-attempt",
          taskId: "history-task",
          objectiveId: a,
          role: "executor",
          round: 0,
          provider: "codex",
          model: "history-model",
          reasoningEffort: "medium",
          startedAt: "2026-12-01T00:00:00.000Z",
          endedAt: "2026-12-01T00:00:01.000Z",
          elapsedMs: 1000,
          status: "completed",
          failureCategory: null,
          inputTokens: null,
          outputTokens: null,
          cacheReadTokens: null,
          cacheWriteTokens: null,
          providerDurationMs: null,
          cost: null,
        },
      ],
    });
  }
  if (kind === "history") {
    if (repositoryId === "repository-alt")
      return new Response(null, { status: 503 });
    return Response.json({
      continuation: "2026-12-01.23",
      entries: [
        {
          entryId: "2dd6f239-c725-4dc4-aa45-98975e0bfb27",
          occurredAt: "2026-12-01T00:00:00.000Z",
          principalId: "history-operator",
          operation: "git.pull",
          outcome: "conflicted",
          target: { repositoryId, workspaceId: "direct" },
        },
      ],
    });
  }
  if (kind !== "objectives") return new Response(null, { status: 404 });
  if (id === b && !action && options?.method === "PATCH") {
    const patch = JSON.parse(String(options.body));
    definitionPatches.push(patch);
    holdDefinitionRefresh = true;
    finishDefinitionRefresh = undefined;
    if (patch.title === "混雑中の改名")
      return Response.json(
        {
          error: "lock_contended",
          details: { status: "blocked", reason: "lock_contended" },
        },
        { status: 503, headers: { "Retry-After": "1" } },
      );
    return new Response(null, { status: 503 });
  }
  if (id && action === "progress") {
    if (id === a && !delayed)
      return new Promise<Response>((resolve) => {
        delayed = resolve;
      });
    return progress(id);
  }
  if (id && !action)
    return Response.json({
      kind: "objective",
      id,
      title: listView(id).title,
      definition: {
        purpose: "試験用の目的",
        acceptanceCriteria: ["試験用の受入条件"],
      },
      taskIds: [taskOf(id)],
      dependencies: [],
      availableActions: objectiveDefinitionActions(id),
    });
  if (repositoryId === "repository-alt")
    return Response.json({ objectives: [], continuation: null });
  if (!candidates) return new Response(null, { status: 503 });
  if (holdDefinitionRefresh) {
    holdDefinitionRefresh = false;
    return new Promise<Response>((resolve) => {
      finishDefinitionRefresh = resolve;
    });
  }
  return Response.json(
    url.searchParams.has("cursor")
      ? { objectives: [listView(c)], continuation: null }
      : {
          objectives: candidates.map((objectiveId) =>
            objectiveDeleting && objectiveId === b
              ? {
                  objectiveId,
                  title: listView(objectiveId).title,
                  deleting: true,
                }
              : listView(objectiveId),
          ),
          continuation: candidates.length === 2 ? b : null,
        },
  );
};
const render = (
  refresh: string,
  repositoryId = "repository-a",
  canWrite = false,
) => {
  flushSync(() =>
    root.render(
      createElement(RepositoryExecutionActivity, {
        repositoryId,
        projectId,
        actionToken: "a".repeat(43),
        refresh,
        browserSession: true,
        cursor: "",
        workHistoryCursor: "",
        historyRefresh: "",
        canWrite,
      }),
    ),
  );
};
const choose = (objectiveId: string) => {
  const input = container
    .querySelector(`option[value="${objectiveId}"]`)
    ?.closest("select");
  if (!input) throw Error(`activity_selection_missing:${objectiveId}`);
  flushSync(() => {
    input.value = objectiveId;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
};
const includes = (text: string) =>
  container.textContent?.includes(text) === true;
const button = (label: string) =>
  [...container.querySelectorAll("button")].find(
    (element) => element.textContent === label,
  );
const click = (label: string) => {
  const control = button(label);
  if (!control || control.disabled)
    throw new Error(`workbench_action_not_available:${label}`);
  flushSync(() => control.click());
};
async function until(check: () => boolean, stage = "observe") {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (check()) return;
    await new Promise<void>((resolve) => window.setTimeout(resolve, 15));
  }
  throw new Error(`activity_fixture_timeout:${stage}:${container.textContent}`);
}

async function exercise() {
  render("1");
  await until(
    () =>
      !!container.querySelector(`option[value="${a}"]`) &&
      includes("history-model") &&
      includes("history-operator"),
    "objective-page",
  );
  for (const id of [a, b]) {
    const label = container.querySelector(`option[value="${id}"]`)?.textContent;
    if (!label?.includes(listView(id).title) || !label.includes(id))
      throw Error("objective_title_not_disambiguated");
  }
  choose(a);
  await until(() => !!delayed, "first-objective-request");
  await until(() =>
    Array.from(container.querySelectorAll("option")).some(
      (option) => option.value === b && option.textContent?.includes("⚠"),
    ),
  );
  if (
    Array.from(container.querySelectorAll("option")).some(
      (option) => option.value === a && option.textContent?.includes("⚠"),
    )
  )
    throw Error("known_milestone_warned");
  choose(b);
  await until(() => includes(taskTitleOf(b)), "second-objective-progress");
  await until(() => includes("版 Stage1 はロードマップの一覧にありません。"));
  delayed?.(progress(a));
  await new Promise<void>((resolve) => window.setTimeout(resolve, 30));
  const selectionKept = includes(taskTitleOf(b)) && !includes(taskTitleOf(a));
  const endedIsNotAchievement = includes("調停終了") && !includes("達成済み");
  const nextPage = [...container.querySelectorAll("button")].find(
    (button) => button.textContent === "次の実行目標",
  );
  if (!nextPage) throw new Error("missing_objective_page_link");
  flushSync(() => nextPage.click());
  await until(() => includes(taskTitleOf(c)), "second-page-progress");
  if (includes("⚠")) throw Error("unassigned_milestone_warned");
  const staleResponseHidden =
    selectionKept && !includes(taskTitleOf(a)) && !includes(taskTitleOf(b));
  const back = [...container.querySelectorAll("button")].find(
    (button) => button.textContent === "実行目標の一覧の先頭へ",
  );
  if (!back) throw new Error("missing_objective_page_reset");
  flushSync(() => back.click());
  await until(
    () => !!container.querySelector(`option[value="${a}"]`),
    "first-page-restored",
  );
  choose(a);
  await until(() => includes(taskTitleOf(a)));
  candidates = [b];
  render("2");
  await until(() => includes("選択した実行目標は現在の一覧にありません。"));
  const notSubstituted = !includes(taskTitleOf(a)) && !includes(taskTitleOf(b));
  candidates = null;
  render("3");
  await until(() => includes("保存先が未準備か、現在確認できません"));
  const originalHistoryVisible =
    includes("history-model") &&
    includes("history-operator") &&
    historyReads === 1 &&
    container
      .querySelector('#work-history a[href*="workHistoryCursor="]')
      ?.textContent?.includes("次の操作の履歴") === true;
  render("4", "repository-alt");
  await until(
    () =>
      includes("登録済みの実行目標はありません。") &&
      includes("操作の履歴を確認できません。") &&
      includes("history-model"),
  );
  const historyIndependent =
    originalHistoryVisible && !includes("history-operator");
  const emptyDistinct = !includes("現在確認できません");
  operating = true;
  candidates = [b];
  render("5");
  await until(() => includes(`${taskTitleOf(b)}: 未試行`));
  const readOnlyHidesActions =
    !button("Objectiveを開始") && workspaceReads === 0;
  render("6", "repository-a", true);
  await until(() => includes("作業領域の一覧を確認できません。"));
  const workspaceFailureStopsStart =
    button("Objectiveを開始")?.disabled === true &&
    !container.querySelector("fieldset select");
  click("作業領域の一覧を更新");
  await until(() => includes(`Isolation（${isolation}）`));
  const explicitWorkspace =
    button("Objectiveを開始")?.disabled === true &&
    !container.querySelector("fieldset input");
  const selectWorkspace = (id: string) => {
    const workspace = container.querySelector("fieldset select");
    if (!(workspace instanceof HTMLSelectElement))
      throw new Error("workspace_choice_missing");
    flushSync(() => {
      workspace.value = id;
      workspace.dispatchEvent(new Event("change", { bubbles: true }));
    });
  };
  selectWorkspace(isolation);
  const isolationSelectable = button("Objectiveを開始")?.disabled === false;
  click("次の作業領域");
  await until(() => includes("Direct（リポジトリの作業ツリー）"));
  const workspacePageIsScoped =
    isolationSelectable &&
    !includes(`Isolation（${isolation}）`) &&
    button("Objectiveを開始")?.disabled === true;
  selectWorkspace("direct");
  invalidateWorkbenchRequests();
  click("Objectiveを開始");
  const staleWorkspaceSelectionCannotStart = sent.length === 0;
  render("6-reauthorized", "repository-a", true);
  await until(() => includes(`Isolation（${isolation}）`));
  click("次の作業領域");
  await until(() => includes("Direct（リポジトリの作業ツリー）"));
  selectWorkspace("direct");
  click("Objectiveを開始");
  await until(
    () => includes("受け付けました") && includes("引渡し中 / attempt-first"),
  );
  await until(() => !!button("表示名を変更"));
  if (button("本文を編集") || button("Objectiveと所属Taskを削除"))
    throw Error("running_definition_actions_invalid");
  click("表示名を変更");
  const renameField = container.querySelector('input[name="title"]');
  if (!(renameField instanceof HTMLInputElement))
    throw Error("rename_input_missing");
  renameField.value = "調停中の改名";
  click("保存");
  const definitionOutcome =
    "操作結果を確認できません。再送する前に最新の状態を確認してください。";
  await until(() => !!finishDefinitionRefresh && includes(definitionOutcome));
  finishDefinitionRefresh?.(
    Response.json({ objectives: [listView(b)], continuation: null }),
  );
  await until(
    () => includes("引渡し中 / attempt-first") && includes(definitionOutcome),
  );
  const definitionUnknownSurvivesRefresh =
    JSON.stringify(definitionPatches) ===
    JSON.stringify([{ title: "調停中の改名" }]);
  click("試行の取消を要求");
  await until(
    () =>
      includes("操作結果を確認できません") &&
      includes("取消済み / attempt-first"),
  );
  const unknownRefetchesWithoutResend =
    sent.filter(({ path }) => path.endsWith("/cancel")).length === 1;
  click("調停を継続");
  await until(
    () => includes("受け付けました") && includes("受付済み / attempt-new"),
  );
  const retryShowsNewAttempt = !includes("取消済み / attempt-first");
  click("調停を一時停止");
  await until(
    () => includes("調停を一時停止しました") && includes("一時停止中 / direct"),
  );
  click("調停を継続");
  await until(() => includes("受け付けました") && includes("進行中 / direct"));
  mismatchResumeLocation = true;
  click("調停を継続");
  await until(
    () => includes("操作結果を確認できません") && includes("進行中 / direct"),
  );
  const wrongLocationIsUnknown =
    sent.filter(({ path }) => path.endsWith("/resume")).length === 3;
  hidePauseResponse = true;
  click("調停を一時停止");
  await until(() => !!delayedPause);
  render("7", "repository-alt", true);
  await until(() => includes("登録済みの実行目標はありません。"));
  delayedPause?.(Response.json({ status: "saved", state: "paused" }));
  await new Promise<void>((resolve) => window.setTimeout(resolve, 30));
  const staleActionHidden =
    !includes("調停を一時停止しました") &&
    includes("登録済みの実行目標はありません。");
  trial = { attemptId: "attempt-new", state: "terminal", outcome: "failed" };
  render("7-end", "repository-a", true);
  await until(() => !!button("調停を終了"));
  click("調停を終了");
  await until(
    () =>
      includes("調停を終了し、作業領域を解放しました。") &&
      includes("失敗 / attempt-new"),
  );
  const endPreservesFailedAttempt =
    sent.filter(({ path }) => path.endsWith("/end")).length === 1;
  const originalConfirm = window.confirm;
  let consent = false;
  const confirmations: string[] = [];
  let objectiveDeleteConfirmationIsExplicit = false;
  try {
    window.confirm = (message) => {
      confirmations.push(message ?? "");
      return consent;
    };
    await until(
      () => !!button("本文を編集") && !!button("Objectiveと所属Taskを削除"),
    );
    click("Objectiveと所属Taskを削除");
    const noRequestAfterCancel = objectiveDeletes.length === 0;
    consent = true;
    click("Objectiveと所属Taskを削除");
    await until(() => objectiveDeleting);
    flushSync(() => root.render(null));
    render("7-reload", "repository-a", true);
    await until(() => !!button("中断した削除を再開") && includes("削除中"));
    consent = false;
    click("中断した削除を再開");
    const noResumeAfterCancel = objectiveDeletes.length === 1;
    consent = true;
    click("中断した削除を再開");
    await until(
      () =>
        includes("Objectiveと所属するTaskを削除しました。") &&
        includes("登録済みの実行目標はありません。"),
    );
    objectiveDeleteConfirmationIsExplicit =
      noRequestAfterCancel &&
      noResumeAfterCancel &&
      confirmations.length === 4 &&
      confirmations
        .slice(0, 2)
        .every(
          (message) =>
            message.includes(b) &&
            message.includes(listView(b).title) &&
            message.includes("所属するすべてのTask"),
        ) &&
      confirmations
        .slice(2)
        .every(
          (message) =>
            message.includes(b) &&
            message.includes(listView(b).title) &&
            message.includes("残りの所属Task"),
        ) &&
      JSON.stringify(objectiveDeletes) ===
        JSON.stringify([
          {
            path: `/api/repositories/repository-a/objectives/${b}`,
            hasBody: false,
          },
          {
            path: `/api/repositories/repository-a/objectives/${b}`,
            hasBody: false,
          },
        ]);
  } finally {
    window.confirm = originalConfirm;
    objectiveDeleting = false;
    candidates = [b];
  }
  coordinationState = "idle";
  trial = null;
  holdWorkspacePage = true;
  render("8", "repository-a", true);
  await until(() => !!delayedWorkspaces);
  render("9", "repository-alt", true);
  await until(() => includes("登録済みの実行目標はありません。"));
  delayedWorkspaces?.(
    Response.json({
      workspaces: [{ workspaceId: "direct", name: "Direct" }],
      continuation: null,
    }),
  );
  await new Promise<void>((resolve) => window.setTimeout(resolve, 30));
  const staleWorkspacePageHidden =
    !button("Objectiveを開始") && !includes("Direct（リポジトリの作業ツリー）");
  const exactActions =
    sent.map(({ path, body }) => `${path}:${body}`).join("\n") ===
    [
      `/objectives/${b}/start:{"workspaceId":"direct"}`,
      `/tasks/${taskOf(b)}/attempts/attempt-first/cancel:{}`,
      `/objectives/${b}/resume:{}`,
      `/objectives/${b}/pause:{}`,
      `/objectives/${b}/resume:{}`,
      `/objectives/${b}/resume:{}`,
      `/objectives/${b}/pause:{}`,
      `/objectives/${b}/end:{}`,
    ].join("\n");
  holdWorkspacePage = false;
  flushSync(() => root.render(null));
  render("9-replaced", "repository-a", true);
  await until(() => !!button("表示名を変更") && includes(taskTitleOf(b)));
  click("表示名を変更");
  const secondRenameField = container.querySelector('input[name="title"]');
  if (!(secondRenameField instanceof HTMLInputElement))
    throw Error("rename_input_missing");
  secondRenameField.value = "混雑中の改名";
  click("保存");
  const busyDefinitionOutcome =
    "混雑のため操作は始まりませんでした。少し待ってから再試行できます。";
  await until(
    () => !!finishDefinitionRefresh && includes(busyDefinitionOutcome),
  );
  candidates = [c];
  finishDefinitionRefresh?.(
    Response.json({ objectives: [listView(c)], continuation: null }),
  );
  await until(() => includes(taskTitleOf(c)));
  const definitionOutcomeBelongsToTarget =
    !includes(busyDefinitionOutcome) &&
    definitionPatches.length === 2 &&
    JSON.stringify(definitionPatches.at(-1)) ===
      JSON.stringify({ title: "混雑中の改名" });
  candidates = [b];
  coordinationState = "running";
  trial = {
    attemptId: "attempt-objective-interrupted",
    state: "dispatching",
    executionObservation: "interrupted",
  };
  render("d4-objective-observed", "repository-a", true);
  const objectiveGuidance =
    "試行ID（attempt-objective-interrupted）を管理担当者に伝え";
  await until(() => includes(objectiveGuidance));
  const objectiveObservationDidNotAct =
    !button("試行の取消を要求") && !button("調停を継続") && sent.length === 8;
  trial = {
    attemptId: "attempt-objective-interrupted",
    state: "terminal",
    outcome: "interrupted",
  };
  render("d4-objective-terminal", "repository-a", true);
  await until(() =>
    includes("中断確定（回収済み） / attempt-objective-interrupted"),
  );
  const objectiveGuidanceOnlyWhileUnconfirmed =
    objectiveObservationDidNotAct && !includes(objectiveGuidance);
  const renderStandalone = (canWrite: boolean) =>
    flushSync(() =>
      root.render(
        createElement(StandaloneTaskActivity, {
          repositoryId: "repository-a",
          actionToken: "a".repeat(43),
          browserSession: true,
          refresh: "",
          canWrite,
          workspaceRefresh: 0,
          generation: readWorkbenchConnectionGeneration(),
        }),
      ),
    );
  const selectStandalone = () => {
    const select = container.querySelector("select");
    if (!(select instanceof HTMLSelectElement))
      throw Error("standalone_task_select_missing");
    flushSync(() => {
      select.value = standaloneId;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
  };
  renderStandalone(false);
  await until(
    () => !!container.querySelector(`option[value="${standaloneId}"]`),
  );
  for (const id of [standaloneId, sameTitleTaskId]) {
    const label = container.querySelector(`option[value="${id}"]`)?.textContent;
    if (!label?.includes(standaloneTitle) || !label.includes(id))
      throw Error("task_title_not_disambiguated");
  }
  selectStandalone();
  await until(() => includes(`受付済み / ${standaloneAttempt}`));
  const standaloneReadOnly =
    !button("Taskを開始") &&
    container.querySelector("h4")?.textContent ===
      `${standaloneTitle}の最新試行` &&
    !container.querySelector(`option[value="${taskOf(b)}"]`);
  renderStandalone(true);
  // 待機中の試行には取消だけを案内し、同じ試行の再受付は示さない。
  await until(() => !!button("単発試行の取消を要求"));
  const waitingOffersOnlyCancel = !button("Taskを開始");
  click("単発試行の取消を要求");
  await until(() => includes(`取消済み / ${standaloneAttempt}`));
  const standaloneUsesExactAttempt =
    waitingOffersOnlyCancel &&
    JSON.stringify(standaloneRequests) ===
      JSON.stringify([
        {
          path: `/api/repositories/repository-a/tasks/${standaloneId}/attempts/${standaloneAttempt}/cancel`,
          body: "{}",
        },
      ]);
  await until(
    () => !!container.querySelector(`fieldset option[value="${isolation}"]`),
  );
  await until(() => !!button("本文を編集"));
  click("本文を編集");
  const criteriaField = container.querySelector(
    'textarea[name="acceptanceCriteria"]',
  );
  if (!(criteriaField instanceof HTMLTextAreaElement))
    throw Error("criteria_input_missing");
  criteriaField.value = JSON.stringify(["変更した受入条件"]);
  // 別の編集者がUI表示後に許可パスを狭めた。利用者は受入条件しか編集しない。
  standaloneAllowedPaths = ["README.md"];
  click("保存");
  await until(() => includes("変更を保存しました。") && !!button("本文を編集"));
  const definitionUpdatePreservesOtherFields =
    standaloneAllowedPaths.join(",") === "README.md" &&
    JSON.stringify(definitionPatches.at(-1)) ===
      JSON.stringify({
        definition: { acceptanceCriteria: ["変更した受入条件"] },
      });
  await until(
    () => !!container.querySelector(`fieldset option[value="${isolation}"]`),
  );
  selectWorkspace(isolation);
  click("新しい試行を開始");
  await until(() => includes("受付済み / attempt-standalone-new"));
  const standaloneStartUsesSelectedWorkspace =
    standaloneRequests.length === 2 &&
    standaloneRequests[1]?.path ===
      `/api/repositories/repository-a/tasks/${standaloneId}/attempts` &&
    standaloneRequests[1]?.body === JSON.stringify({ workspaceId: isolation });
  standaloneTrial = "dispatching";
  standaloneCancelResponse = 202;
  click("試行を更新");
  await until(() => includes("引渡し中 / attempt-standalone-new"));
  click("単発試行の取消を要求");
  await until(
    () =>
      includes("取消を要求しました") &&
      includes("引渡し中 / attempt-standalone-new"),
  );
  const standalonePendingCancellationRemainsActive =
    standaloneRequests.length === 3;
  standaloneCancelResponse = 503;
  click("単発試行の取消を要求");
  await until(
    () =>
      includes("操作結果を確認できません") &&
      includes("引渡し中 / attempt-standalone-new"),
  );
  const standaloneUnknownDoesNotResend =
    standaloneRequests.length === 4 &&
    standaloneRequests[3]?.path.endsWith("/attempt-standalone-new/cancel") &&
    standaloneRequests[3]?.body === "{}";
  standaloneInterrupted = true;
  click("試行を更新");
  await until(() =>
    includes("実行プロセスの中断を検出（回収未確認） / attempt-standalone-new"),
  );
  const interruptionIsNotTerminalOrActionable =
    standaloneRequests.length === 4 &&
    includes("試行ID（attempt-standalone-new）を管理担当者に伝え") &&
    !button("Taskを開始") &&
    !button("新しい試行を開始") &&
    !button("単発試行の取消を要求");
  standaloneTrial = "terminal";
  standaloneInterrupted = false;
  click("試行を更新");
  await until(() => !!button("Taskを削除"));
  try {
    window.confirm = () => true;
    click("Taskを削除");
    await until(
      () =>
        standaloneRemoved &&
        !container.querySelector(`option[value="${standaloneId}"]`) &&
        includes("定義を削除しました。"),
    );
  } finally {
    window.confirm = originalConfirm;
  }
  management = true;
  const renderManagement = (
    readOnly: boolean,
    branch = "main",
    head = "a".repeat(40),
  ) =>
    flushSync(() =>
      root.render(
        createElement(WorkspaceRegistrationPanel, {
          repositoryId: "repository-a",
          actionToken: "fixture-action-token",
          initialHead: head,
          initialBaseBranch: branch,
          readOnly,
          browserSession: true,
          onRegistryChanged: () => {
            registryChanges++;
          },
        }),
      ),
    );
  renderManagement(true);
  await until(() => includes("Direct（リポジトリの作業ツリー）"));
  const registrationReadOnly =
    !button("独立作業領域を作成") && !button("独立作業領域を削除");
  renderManagement(false);
  await until(() => !!button("独立作業領域を作成"));
  await until(() => !!container.querySelector('select option[value="direct"]'));
  choose("direct");
  const directCannotBeDiscarded =
    button("独立作業領域を削除")?.disabled === true;
  const workspaceName = "試験用の作業領域";
  const nameInput = container.querySelector("fieldset input");
  const setValue = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value",
  )?.set;
  if (!nameInput || !setValue) throw Error("workspace_name_input_unavailable");
  setValue.call(nameInput, workspaceName);
  nameInput.dispatchEvent(new Event("input", { bubbles: true }));
  await until(() => button("独立作業領域を作成")?.disabled === false);
  click("独立作業領域を作成");
  await until(() => !!button("変更を引き継がずに作成"));
  renderManagement(false, "updated-branch", "b".repeat(40));
  const confirmationIsExplicit =
    managementRequests.length === 1 &&
    [...container.querySelectorAll("input")]
      .map(({ value }) => value)
      .join(" ") === `${workspaceName} main ${"a".repeat(40)}`;
  click("変更を引き継がずに作成");
  await until(
    () =>
      !!managedWorkspace &&
      includes("独立作業領域を作成しました") &&
      !!button("独立作業領域を削除"),
  );
  const newId = managedWorkspace;
  selectWorkspace(newId);
  await until(() => !!button("committed.txt") && !!button("dirty.txt"));
  const registeredChangesGrouped =
    !button("untracked.txt") &&
    includes("未追跡") &&
    includes("untracked.txt") &&
    includes("コミット済み") &&
    includes("未ステージ");
  click("committed.txt");
  await until(() => !!delayedFile);
  click("dirty.txt");
  await until(() => includes("visible-dirty-patch"));
  delayedFile?.(
    Response.json({
      kind: "diff",
      workspaceId: newId,
      head: "b".repeat(40),
      baseCommit: "a".repeat(40),
      comparison: "committed",
      path: "committed.txt",
      binary: false,
      patch: "hidden-delayed-patch",
    }),
  );
  await new Promise<void>((resolve) => window.setTimeout(resolve, 30));
  const registeredStaleFileHidden =
    includes("visible-dirty-patch") && !includes("hidden-delayed-patch");
  click("moved.txt");
  await until(() =>
    includes("現在の差分を確認できません。変更一覧を更新してください。"),
  );
  const registeredHeadMismatchRejected = !includes("visible-dirty-patch");
  click("表示中のコミットを正本へマージ");
  await until(() => includes("表示中のコミットを正本へマージしました。"));
  await until(() => !!container.querySelector(`option[value="${newId}"]`));
  selectWorkspace(newId);
  const discardNeedsConfirmation =
    button("独立作業領域を削除")?.disabled === true;
  const confirmation = container.querySelector('input[type="checkbox"]');
  if (!(confirmation instanceof HTMLInputElement))
    throw new Error("discard_confirmation_missing");
  flushSync(() => confirmation.click());
  click("独立作業領域を削除");
  await until(
    () =>
      includes("削除結果を確認できません") && !!button("独立作業領域を削除"),
  );
  const registrationExactRequests =
    JSON.stringify(managementRequests) ===
    JSON.stringify([
      {
        method: "POST",
        path: "/api/repositories/repository-a/workspaces",
        body: {
          workspaceId: newId,
          name: workspaceName,
          baseBranch: "main",
          baseCommit: "a".repeat(40),
        },
      },
      {
        method: "POST",
        path: "/api/repositories/repository-a/workspaces",
        body: {
          workspaceId: newId,
          name: workspaceName,
          baseBranch: "main",
          baseCommit: "a".repeat(40),
          acceptUncommittedChangesExcluded: true,
        },
      },
      {
        method: "POST",
        path: `/api/repositories/repository-a/workspaces/${newId}/merge`,
        body: { sourceCommit: "b".repeat(40) },
      },
      {
        method: "DELETE",
        path: `/api/repositories/repository-a/workspaces/${newId}`,
        body: null,
      },
    ]);
  const registrationUnknownOnlyRefetches =
    managementReads === 5 &&
    registryChanges === 3 &&
    !container.querySelector(`option[value="${newId}"]`);
  click("削除を再試行");
  await until(() => includes("独立作業領域を削除しました。"));
  const discardRecoveryIsExplicit =
    !button("削除を再試行") &&
    managementRequests.length === 5 &&
    JSON.stringify(managementRequests.at(-1)) ===
      JSON.stringify({
        method: "DELETE",
        path: `/api/repositories/repository-a/workspaces/${newId}`,
        body: null,
      });
  return {
    endedIsNotAchievement,
    staleResponseHidden,
    notSubstituted,
    historyIndependent,
    emptyDistinct,
    explicitWorkspace,
    workspaceFailureStopsStart,
    workspacePageIsScoped,
    staleWorkspacePageHidden,
    staleWorkspaceSelectionCannotStart,
    readOnlyHidesActions,
    unknownRefetchesWithoutResend,
    retryShowsNewAttempt,
    staleActionHidden,
    exactActions,
    endPreservesFailedAttempt,
    objectiveDeleteConfirmationIsExplicit,
    definitionUnknownSurvivesRefresh,
    definitionUpdatePreservesOtherFields,
    definitionOutcomeBelongsToTarget,
    objectiveGuidanceOnlyWhileUnconfirmed,
    wrongLocationIsUnknown,
    registrationReadOnly,
    directCannotBeDiscarded,
    confirmationIsExplicit,
    discardNeedsConfirmation,
    registrationExactRequests,
    registrationUnknownOnlyRefetches,
    discardRecoveryIsExplicit,
    registeredChangesGrouped,
    registeredStaleFileHidden,
    registeredHeadMismatchRejected,
    standaloneReadOnly,
    standaloneUsesExactAttempt,
    standaloneStartUsesSelectedWorkspace,
    standalonePendingCancellationRemainsActive,
    standaloneUnknownDoesNotResend,
    interruptionIsNotTerminalOrActionable,
  };
}
void exercise()
  .then(
    (result) => {
      document.body.dataset.activityResult = JSON.stringify(result);
    },
    (error: unknown) => {
      document.body.dataset.activityResult = JSON.stringify({
        error: String(error),
      });
    },
  )
  .finally(() => {
    window.fetch = originalFetch;
    root.unmount();
  });
