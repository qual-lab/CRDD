/**
 * 失敗経路の合成試行だけで、段階の起動数を制限し、上書き前のレビューを観測する。
 * @packageDocumentation
 * @responsibility 公開入口から読み込んだ試行だけを観測し、想定外の結果で次段を拒否する。
 * @trace ERB-IT-021
 * @level IT
 * @scope 手動検証の失敗経路A・Bの起動と各レビューの所見。
 * @boundary 公開Executorの生成と元の完了通知。入力本文・所見本文・認証情報は保持しない。
 */
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import type * as executor from "@qual-lab/crdd-executor";

type Review = Extract<
  NonNullable<executor.CompletionResult<"attempt">["normalizedResult"]>,
  { decision: string }
>;
type Stage = Readonly<{
  operationId: string;
  recoveryId: string;
  role: "executor" | "reviewer";
  review?: ReturnType<typeof projectReview>;
  failed: boolean;
}>;
type Trial = {
  scenario: "A" | "B";
  stages: Stage[];
  launches: number;
  invalid: boolean;
};

let factory: typeof executor.createExecutor | undefined;
let active: Trial | undefined;

/**
 * 公開入口から今回読み込んだCoordinatorに限り、公開Executorの生成を制限する。
 * @trace ERB-IT-021
 * @failure 先読み、異なる呼出し元、差し替えの欠測では試行を許可しない。
 * @cleanup 成否を問わず読込みフックを解除する。
 */
export async function loadFailureCoordinator() {
  const coordinator = import.meta.resolve("@qual-lab/crdd-coordinator");
  const scope = new URL(".", coordinator).href;
  const original = import.meta.resolve("@qual-lab/crdd-executor");
  // 他の公開操作はそのまま渡す。差し替えるのは生成だけで、元の入口は変更しない。
  const proxy =
    "data:text/javascript," +
    encodeURIComponent(
      `export * from ${JSON.stringify(original)}; export {createExecutor} from ${JSON.stringify(import.meta.url)};`,
    );
  const expected = new Set([coordinator]);
  const loaded = new Set<string>();
  let bound = false;
  let originalLoaded = false;
  const hook = registerHooks({
    load(url, context, next) {
      if (url === original) originalLoaded = true;
      if (expected.has(url)) loaded.add(url);
      return next(url, context);
    },
    resolve(specifier, context, next) {
      const resolved = next(specifier, context);
      const parent = context.parentURL;
      if (parent && loaded.has(parent) && resolved.url.startsWith(scope))
        expected.add(resolved.url);
      if (specifier !== "@qual-lab/crdd-executor" && resolved.url !== original)
        return resolved;
      assert.equal(resolved.url, original);
      if (parent === import.meta.url || parent === proxy) return resolved;
      assert.ok(parent && loaded.has(parent), "trial_unexpected_caller");
      bound = true;
      return { url: proxy, shortCircuit: true };
    },
  });
  try {
    const entry: typeof executor = await import(original);
    assert.ok(originalLoaded, "trial_launch_guard_unavailable");
    await import("@qual-lab/crdd-coordinator");
    assert.ok(
      bound && loaded.size === expected.size,
      "trial_launch_guard_unavailable",
    );
    factory = entry.createExecutor;
  } finally {
    hook.deregister();
  }
}

/** 一度に一試行だけを観測し、起動済みの元の完了まで同じ上限を維持する。 @trace ERB-IT-021 */
export function beginFailureTrial(scenario: Trial["scenario"]) {
  assert.ok(factory && !active, "trial_launch_guard_unavailable");
  const trial: Trial = { scenario, stages: [], launches: 0, invalid: false };
  active = trial;
  return {
    trial,
    release() {
      if (active === trial) active = undefined;
    },
  };
}

/** 同じ添字の分類と基準番号を一組として保持する。 @trace ERB-IT-021 */
function projectReview(result: Review) {
  return {
    decision: result.decision,
    findingCount: result.findingCount,
    categories: result.findingDiagnostics.map((f) => f.category),
    criterionNumbers: result.findingDiagnostics.map((f) => f.criterionNumber),
  };
}

/** 初回と再レビューで同じ所見に分類と受入条件番号があることを確かめる。 @trace ERB-IT-021 */
export function hasVerificationDefect(review: Stage["review"]) {
  return (
    review?.decision === "changes_requested" &&
    review.findingCount === review.categories.length &&
    review.findingCount === review.criterionNumbers.length &&
    review.categories.some(
      (category, i) =>
        category === "verification_defect" && review.criterionNumbers[i] === 2,
    )
  );
}

/** 各段の終了後に次の発行可否を決め、最終段の不一致も記録する。 @trace ERB-IT-021 */
function observeStage(
  trial: Trial,
  request: Extract<executor.ExecutorRequest<"attempt">, { purpose: "task" }>,
  completion: executor.CompletionResult<"attempt">,
) {
  const content = completion.normalizedResult;
  if (completion.providerRequestStarted) trial.launches++;
  if (
    !content ||
    completion.status !== "completed" ||
    !completion.providerRequestStarted ||
    !completion.recoveryId ||
    completion.cancellationRequested ||
    completion.operationId !== request.target.operationId
  )
    return;
  const review = "decision" in content ? projectReview(content) : undefined;
  const failed = "changedPaths" in content && content.status === "failed";
  trial.stages.push({
    operationId: completion.operationId,
    recoveryId: completion.recoveryId,
    role: request.taskRole,
    failed,
    ...(review && { review }),
  });
  if (request.taskRole === "executor") {
    trial.invalid =
      !("changedPaths" in content) ||
      (trial.launches === 1 && failed !== (trial.scenario === "A"));
  } else {
    trial.invalid = !hasVerificationDefect(review);
  }
}

/**
 * 元のFactoryへ引数をそのまま渡し、開始・取消・解放は実Executorへ委ねる。
 * @trace ERB-IT-021
 * @failure 上限超過、前段の欠測、役割違いは生成前に拒否する。元の完了Promiseを差し替えない。
 */
export function createExecutor(
  request: executor.ExecutorRequest<"attempt">,
  ...args: unknown[]
): executor.Executor<"attempt"> | null {
  const trial = active;
  if (!factory || !trial || trial.invalid) return null;
  const index = trial.stages.length;
  const editor = index % 2 === 0;
  trial.invalid = true;
  if (
    index >= (trial.scenario === "A" ? 1 : 4) ||
    trial.stages.at(-1)?.failed ||
    request.kind !== "attempt" ||
    request.purpose !== "task" ||
    request.taskRole !== (editor ? "executor" : "reviewer") ||
    request.target.provider !== (editor ? "codex" : "claude") ||
    (index > 0 && request.target.operationId !== trial.stages[0]?.operationId)
  )
    return null;
  const actual: executor.Executor<"attempt"> | null = Reflect.apply(
    factory,
    undefined,
    [request, ...args],
  );
  if (!actual) return null;
  return {
    kind: actual.kind,
    recordProjection: actual.recordProjection,
    cancel: (...input) => actual.cancel(...input),
    abandon: (input) => actual.abandon(input),
    start(input) {
      const started = actual.start(input);
      if (started.status === "started")
        void started.completion
          .then((result) => observeStage(trial, request, result))
          .catch(() => {
            trial.invalid = true;
          });
      return started;
    },
  };
}
