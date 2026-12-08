/**
 * 分割試行の技術境界にだけ有限の代役を接続する。
 * @trace ERB-IT-004
 * @boundary 試験所有の子Process。Coordinator、保存およびGitは本物を使う。
 */
import assert from "node:assert/strict";
import childProcess from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";
import { mock } from "node:test";
import type { IsolationRequest } from "@qual-lab/crdd-docker-isolation";
import { createIsolationFixture } from "../../../docker-isolation/tests/support/isolation.ts";

export type WorkAttemptFixtureStage = Readonly<{
  role: "editor" | "reviewer";
  provider: "codex" | "claude";
  workspace: string;
  home: string;
}>;

/** 実Dockerや実Providerへのフォールバックを許さない子内の技術代役。 @trace ERB-IT-004 */
export async function installWorkAttemptIsolationFixture({
  waitForStage,
  invalidReview,
  editedPaths = [],
  reviewResult,
  pauseBeforeEffect,
}: Readonly<{
  waitForStage: (activity: WorkAttemptFixtureStage) => Promise<void>;
  invalidReview: () => boolean;
  editedPaths?: readonly string[];
  reviewResult?: () => object;
  pauseBeforeEffect?: (
    facts: Readonly<{
      stages: readonly string[];
      resourcesRemaining: number;
    }>,
  ) => void;
}>) {
  // HostのGit観測だけを実行可能にする。Process観測は観測不能の場合もある。
  const { spawn, spawnSync, execFile } = childProcess;
  const assertGit = (executable: string) =>
    assert.match(path.basename(executable), /^git(?:\.exe)?$/iu);
  mock.method(childProcess, "spawn", (...args: Parameters<typeof spawn>) => {
    assertGit(args[0]);
    return spawn(...args);
  });
  mock.method(
    childProcess,
    "spawnSync",
    (...args: Parameters<typeof spawnSync>) => {
      assertGit(args[0]);
      return spawnSync(...args);
    },
  );
  mock.method(
    childProcess,
    "execFile",
    (...args: Parameters<typeof execFile>) => {
      assertGit(args[0]);
      return execFile(...args);
    },
  );
  syncBuiltinESMExports();

  const fixture = await createIsolationFixture({ mock });
  const di = await import("@qual-lab/crdd-docker-isolation");
  const stages: string[] = [];
  const priorResourceCounts: number[] = [];
  mock.module("@qual-lab/crdd-docker-isolation", {
    namedExports: {
      ...di,
      startDockerEnvironment: async ({
        verifyBoundary,
      }: Parameters<typeof di.startDockerEnvironment>[0]) => {
        const ready = verifyBoundary() === true;
        return {
          status: ready ? "ready" : "blocked",
          reason: ready
            ? "docker_environment_ready"
            : "docker_environment_start_boundary_unconfirmed",
          requestState: "not_issued",
          engineReady: ready,
          cleanupConfirmed: true,
        };
      },
      prepareIsolation: (
        request: IsolationRequest,
        settings: Parameters<typeof di.prepareIsolation>[1],
      ) => {
        priorResourceCounts.push(fixture.ids.size);
        if (reviewResult) {
          const masks = new Map<string, string>();
          for (const resource of request.resources) {
            if (resource.kind !== "container") continue;
            const workspace = resource.mounts.find(
              ({ target }) => target === "/work",
            );
            if (!workspace?.readOnly) continue;
            for (const { source, target } of resource.mounts) {
              if (
                path.basename(path.dirname(source)) !== "reviewer-masks" ||
                !target.startsWith("/work/")
              )
                continue;
              const kind = path.basename(source);
              assert.ok(kind === "file" || kind === "directory");
              const relative = target.slice("/work/".length).split("/");
              assert.ok(
                relative.every((part) => part && part !== "." && part !== ".."),
              );
              masks.set(
                path.join(workspace.source, ...relative),
                `${kind}:observed`,
              );
            }
          }
          fixture.reviewerMaskTargets = masks;
        }
        return fixture.prepareProviderRequest(request, settings);
      },
      executeIsolation: pauseBeforeEffect
        ? () => {
            pauseBeforeEffect({
              stages: [...stages],
              resourcesRemaining: fixture.ids.size,
            });
            // 親試験が元Serverを終了するまで有限代役への発行を行わない。
            return {
              cancel: async () => ({
                cancellationRequested: true,
                processTerminationObserved: true,
              }),
              completion: new Promise<never>(() => {}),
            };
          }
        : fixture.api.executeIsolation,
    },
  });

  function providerRole(
    argv: readonly string[],
  ): WorkAttemptFixtureStage | null {
    const providerContainer = fixture.request.resources.findIndex(
      (resource) => resource.key === "create_provider",
    );
    if (
      providerContainer < 0 ||
      argv[0] !== "start" ||
      !argv.includes("--attach") ||
      argv.at(-1) !== String(providerContainer + 1).repeat(64)
    )
      return null;
    const resource = fixture.request.resources[providerContainer];
    assert.ok(resource?.kind === "container");
    const workspace = resource.mounts.find(({ target }) => target === "/work");
    const home = resource.mounts.find(
      ({ target }) => target === "/provider-home",
    );
    const provider = fixture.request.proxy?.profile;
    assert.ok(workspace && home && provider);
    return {
      role: workspace.readOnly ? "reviewer" : "editor",
      provider,
      workspace: workspace.source,
      home: path.basename(home.source),
    };
  }
  fixture.waitGate = async (argv) => {
    const activity = providerRole(argv);
    if (activity) await waitForStage(activity);
  };
  fixture.observationFilter = (argv, result) => {
    const activity = providerRole(argv);
    if (!activity || !result) return result;
    stages.push(`${activity.role}:${activity.provider}`);
    const edited = {
      status: "completed",
      summary: "fixture edit",
      changedPaths: editedPaths,
      verification: [],
    };
    const reviewed = invalidReview()
      ? { decision: "not-a-review" }
      : (reviewResult?.() ?? {
          decision: "approved",
          summary: "fixture review",
          findings: [],
        });
    const payload = activity.role === "editor" ? edited : reviewed;
    return {
      ...result,
      stdout:
        activity.provider === "codex"
          ? [
              JSON.stringify({
                type: "item.completed",
                item: {
                  id: "fixture",
                  type: "agent_message",
                  text: JSON.stringify(payload),
                },
              }),
              JSON.stringify({ type: "turn.completed" }),
            ].join("\n")
          : JSON.stringify({
              type: "result",
              subtype: "success",
              is_error: false,
              num_turns: 1,
              total_cost_usd: 0,
              ...(activity.role === "editor"
                ? { structured_output: payload }
                : { result: JSON.stringify(payload) }),
            }),
    };
  };
  return { stages, priorResourceCounts, remaining: () => fixture.ids.size };
}
