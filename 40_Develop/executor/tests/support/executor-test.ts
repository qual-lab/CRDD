/**
 * 合成入力を現行の実行計画とDocker構成の構築へ渡す。
 * @packageDocumentation
 * @responsibility 製品の準備関数へ試験用所在と固定トークンを補う。
 * @trace ARCH-000008
 * @boundary 値の準備のみ。実行・耐久保存・資源回収は所有しない。
 */

import * as attempt from "../../src/lifecycle/attempt.ts";
import type {
  AttemptPlan,
  AttemptRequest,
  DockerIsolationCommandInput,
} from "../../src/lifecycle/types.ts";

/** 確定RequestのTokenを製品の技術構成へ搬送する。 */
export function resolveIsolationCommandInput(
  plan: AttemptPlan,
  temporary: string,
  token?: string,
  execution = attempt.resolveProviderExecution(plan),
): DockerIsolationCommandInput | null {
  const captured = plan.isolationRequest?.proxy?.token;
  if (typeof (token ?? captured) !== "string") return null;
  return attempt.resolveIsolationCommandInput(
    plan,
    temporary,
    (token ?? captured) as string,
    execution,
  );
}

/** 試験の合成Requestを製品の内部Request構築へ接続する。 */
export function prepareFixtureAttempt(
  random: Readonly<{ randomBytes: (size: number) => Buffer }>,
  request: AttemptRequest,
): AttemptPlan | null {
  const paths = {
    tmp: request.target.temporarySourcePath,
  };
  const plan = attempt.prepareAttempt(random, request, paths);
  if (!plan) return null;
  return resolveIsolationCommandInput(plan, paths.tmp) ? plan : null;
}

/** 試験の下位代役へ渡す構成を製品の計画検査と構成解決だけで確定する。 */
export function resolveValidatedPlan(
  plan: AttemptPlan,
  temporary: string,
): DockerIsolationCommandInput | null {
  if (
    !attempt.isAttemptPlanValid(plan) ||
    plan.executionSelection.purpose !==
      (plan.operationMode === "workbench_advice" ? "advice" : "task")
  )
    return null;
  return resolveIsolationCommandInput(plan, temporary);
}
