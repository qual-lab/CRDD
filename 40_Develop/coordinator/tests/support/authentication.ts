/**
 * 実Coordinator認証・Executorの公開入口へ、Docker Isolationの公開入口代役だけを接続する。
 * @responsibility 旧Command実行・偽Receipt補完・旧Cleanup橋渡しを保持しない。
 * @trace ERB-UT-016
 * @level UT
 * @scope メモリ内記録と公開入口の有限代役。実Docker・AI・既存保持物を操作しない。
 * @boundary 認証要求の組立てはExecutorの公開入口、Docker技術処理の代役は`authentication-isolation.ts`が所有する。
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import type { IsolationRequest } from "@qual-lab/crdd-docker-isolation";
import {
  applyResourceCleanup,
  applyResourceEvent,
} from "@qual-lab/crdd-execution-model";
import { createExecutor, type RecordProjection } from "@qual-lab/crdd-executor";
import {
  type AuthenticationRecoveryRecord,
  runProviderHomeAuthentication,
  prepareProviderAuthentication,
} from "../../src/lifecycle/authentication.ts";
import { installedAuthenticationIsolationDouble } from "./authentication-isolation.ts";
import { requireTestIsolationSettings } from "./repository-environment.ts";

/** 構成だけを準備し、元投影とCoordinatorの短命結合を取得する。Docker要求はない。 */
export function prepareAuthenticationProjection(
  provider: "codex" | "claude",
  action: "status" | "login",
  home: string,
  suffix: string,
  token: string | null,
): RecordProjection<"authentication"> | null {
  return prepareProviderAuthentication(
    provider,
    action,
    home,
    suffix,
    token,
    undefined,
    requireTestIsolationSettings(),
  );
}

/**
 * Executorの公開入口が組み立てた認証の隔離要求を、保存試験の元Snapshotへ接続する。
 * @responsibility 導入済み代役の準備入口で要求を捕捉し、Docker要求を発行しない。
 * @trace ERB-UT-016
 * @precondition `installAuthenticationIsolationDouble`をCoordinator・Executorの読込み前に呼んでいる。
 */
export function authenticationResourceFixture(
  provider: "codex" | "claude",
  action: "status" | "login",
  home: string,
  suffix: string,
  token: string | null,
) {
  const isolation = installedAuthenticationIsolationDouble();
  const executor = createExecutor(
    {
      kind: "authentication",
      provider,
      action,
      providerHomeSourcePath: home,
      suffix,
      proxyToken: token,
    },
    { settings: requireTestIsolationSettings() },
  );
  assert.ok(executor, "authentication_executor_unprepared");
  const before = isolation.requests.length;
  isolation.captureNext = true;
  const started = executor.start({});
  isolation.captureNext = false;
  assert.equal(started.status, "blocked");
  assert.equal(isolation.requests.length, before + 1);
  const request = isolation.requests[before] as IsolationRequest;
  return {
    request,
    snapshot: isolation.plannedSnapshot(request),
    cleanup: {
      cleanupOrder: request.cleanupOrder,
      setupTimeoutMs: request.setupTimeoutMs,
      unreceiptedAbsence: request.unreceiptedAbsence,
      verifyLabelAbsence: request.verifyLabelAbsence,
    },
  };
}

/**
 * 外部Processだけ有限化し、保存の試験状態は現在のDomain契約で更新する。
 * @responsibility 導入済み代役を初期化し、認証依存をメモリ内記録へ接続する。
 * @trace ERB-UT-016
 * @precondition `installAuthenticationIsolationDouble`をCoordinator・Executorの読込み前に呼んでいる。
 */
export async function createAuthenticationFixture(
  t: { after: (check: () => void) => void },
  provider: "codex" | "claude" = "claude",
  action: "status" | "login" = "login",
) {
  const f = installedAuthenticationIsolationDouble();
  f.reset();
  f.observation = {
    status: 0,
    signal: null,
    stdout:
      provider === "claude"
        ? JSON.stringify({
            loggedIn: true,
            authMethod: "claude.ai",
            apiProvider: "firstParty",
            forcedLoginMethod: "claudeai",
            subscriptionType: "max",
          })
        : "",
    stderr: provider === "codex" ? "Logged in using ChatGPT" : "",
    outputExceeded: false,
  };
  let current: AuthenticationRecoveryRecord | null = null,
    live = true,
    released = false,
    releaseConfirmed = true;
  // 実行側が依存例外を捕捉しても、危険な完了呼出しを試験成功へ畳まない。
  let unsettledCompletionObserved = false;
  t.after(() => {
    assert.equal(
      unsettledCompletionObserved,
      false,
      "completion_before_resource_settlement",
    );
  });
  const events: string[] = [];
  const home = `C:\\fixture\\ProviderHomes\\${provider}`,
    hash = "a".repeat(64);
  const dependencies: NonNullable<
    Parameters<typeof runProviderHomeAuthentication>[4]
  > = {
    isolationSettings: requireTestIsolationSettings(),
    randomHex: (size) => "b".repeat(size * 2),
    createAuthentication: (request, options) =>
      createExecutor(request, options),
    acquireProviderHomeLock: () =>
      live && !released
        ? {
            status: "acquired",
            lock: {
              assertLive: () => live && !released,
              release: () => {
                events.push("release");
                released = releaseConfirmed;
                return releaseConfirmed;
              },
            },
          }
        : {
            status: "blocked",
            reason: "lock_exists",
            reference: null,
            cleanupConfirmed: true,
            descriptorClosed: true,
          },
    beginRecovery: (record) => {
      events.push("begin");
      if (current?.state === "active")
        return current.action !== record.action
          ? { status: "prior_action_active", recoveryId: current.recoveryId }
          : current.commandState === "in_flight"
            ? "existing_in_flight"
            : "existing_idle";
      current = {
        ...record,
        resources: null,
        state: "active",
        commandState: "idle",
        commandPurpose: null,
      };
      return "created";
    },
    setRecoveryCommandState: (_record, state, purpose, material, key) => {
      events.push(`${state}:${purpose}`);
      if (
        !current ||
        !live ||
        (state === "in_flight" && current.commandState !== "idle") ||
        (state === "idle" && current.commandState !== "in_flight")
      )
        return false;
      let resources = current.resources;
      if (state === "in_flight" && purpose?.startsWith("create_")) {
        resources = applyResourceEvent(resources, {
          ...(material as object),
          event: "submission",
          key,
        });
        if (!resources) return false;
      }
      current = {
        ...current,
        resources,
        commandState: state,
        commandPurpose: purpose,
      };
      return true;
    },
    recordResource: (_record, eventValue) => {
      const event = eventValue as {
        event: string;
        snapshot: unknown;
        observations: unknown;
      };
      events.push(event.event);
      if (!current || !live) return false;
      const resources =
        event.event === "cleanup" && current.resources
          ? applyResourceCleanup(
              current.resources,
              event.snapshot,
              event.observations,
              {
                recoveryId: current.recoveryId,
                previousPayloadSha256: createHash("sha256")
                  .update(JSON.stringify(current))
                  .digest("hex"),
              },
            )
          : applyResourceEvent(current.resources, event);
      if (!resources) return false;
      current = {
        ...current,
        resources,
        ...(event.event === "not_issued"
          ? { commandState: "idle" as const, commandPurpose: null }
          : {}),
      };
      return true;
    },
    readResources: () =>
      current && current.commandState === "idle"
        ? { resources: current.resources }
        : null,
    cleanupAuthentication: (target, callbacks) => f.cleanup(target, callbacks),
    completeRecovery: () => {
      events.push("settle");
      if (!current || !live || current.commandState !== "idle") return false;
      // 試験Oracle: 未発行又はReceipt付き不存在以外の資源で終了してはならない。
      const unsettled =
        current.resources?.checkpoints.some(
          (resource) =>
            resource.submission !== "none" &&
            resource.submission !== "not_issued" &&
            (resource.receiptSource === null ||
              resource.observation !== "absent"),
        ) ?? false;
      if (unsettled) {
        unsettledCompletionObserved = true;
        return false;
      }
      current = { ...current, state: "settled" };
      return true;
    },
  };
  return {
    f,
    dependencies,
    events,
    home,
    hash,
    get record() {
      return current;
    },
    set live(value: boolean) {
      live = value;
    },
    set releaseConfirmed(value: boolean) {
      releaseConfirmed = value;
    },
    seed(record: AuthenticationRecoveryRecord) {
      current = record;
    },
    resetLease() {
      released = false;
    },
    run: (signal?: AbortSignal) =>
      runProviderHomeAuthentication(
        provider,
        action,
        home,
        hash,
        dependencies,
        signal,
      ),
  };
}
