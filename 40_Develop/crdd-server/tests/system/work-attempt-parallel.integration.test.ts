/**
 * 異なる作業領域の試行が公開HTTPから独立して進むことを確認する。
 * @responsibility 公開HTTPから複数の作業領域を実行し、一方の失敗や取消が他方に伝播しないことを確認する。
 * @trace PRL-ST-004
 * @trace PRL-ST-009
 * @level ST
 * @boundary 公開REST→Server→Coordinator→実Git・実保存。DockerとProviderは有限代役。
 */
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { waitForWorkTimer } from "@qual-lab/crdd-execution-model";
import { fileURLToPath } from "node:url";
import { parseExecutionActivityObservation } from "@qual-lab/crdd-coordinator";
import { getRepository } from "@qual-lab/crdd-version-control";
import { selectionConfig } from "../../../coordinator/tests/fixtures/ai-selection.ts";
import type { WorkAttemptFixtureStage } from "../../../coordinator/tests/support/work-attempt-isolation.ts";
import { createRepositoryTestDirectory } from "../../../execution-model/tests/support/repository-test-directory.ts";
import { activityReadOperation } from "../../src/transport/catalog.ts";
import {
  invokeMcpRequest,
  MCP_COORDINATOR_PROTOCOL_VERSION,
} from "../fixtures/sdk-request.ts";
import { verifyWorkspaceAttemptEvidence } from "../support/workspace-attempt-evidence.ts";

type Event =
  | Readonly<{ kind: "listening"; address: string }>
  | Readonly<{ kind: "stage" } & WorkAttemptFixtureStage>
  | Readonly<{ kind: "objective-sequence-edited" }>
  | Readonly<{ kind: "objective-sequence-check-failed"; message: string }>
  | Readonly<{
      kind: "before-effect";
      stages: readonly string[];
      resourcesRemaining: number;
    }>
  | Readonly<{
      kind: "boundary";
      confirmed: boolean;
      reversed: boolean;
      partial: boolean;
    }>
  | Readonly<{
      kind: "stopped";
      stages: readonly string[];
      priorResourceCounts: readonly number[];
      resourcesRemaining: number;
    }>;

function startServer(
  directory: string,
  role: WorkAttemptFixtureStage["role"],
  mode?: "edit-sample" | "before-effect" | "objective-sequence",
) {
  const entry = fileURLToPath(
    new URL("../fixtures/work-attempt-parallel-server.ts", import.meta.url),
  );
  const child = spawn(
    process.execPath,
    [
      "--experimental-test-module-mocks",
      entry,
      directory,
      role,
      ...(mode ? [mode] : []),
    ],
    {
      cwd: directory,
      env: {
        ...Object.fromEntries(
          Object.entries(process.env).filter(([key]) =>
            /^(?:systemroot|windir|path|programfiles|programw6432|programfiles\(x86\)|comspec|temp|tmp)$/iu.test(
              key,
            ),
          ),
        ),
        LOCALAPPDATA: path.join(directory, ".crdd"),
        GIT_CONFIG_GLOBAL: "NUL",
        GIT_CONFIG_SYSTEM: "NUL",
      },
      windowsHide: true,
      stdio: ["ignore", "ignore", "pipe", "ipc"],
    },
  );
  const events: Event[] = [];
  let diagnostics = "";
  child.on("message", (event) => events.push(event as Event));
  child.stderr?.on("data", (chunk: Buffer) => {
    diagnostics = (diagnostics + chunk.toString()).slice(-8_192);
  });
  child.once("error", (error) => {
    diagnostics += error.name;
  });
  let joined = false;
  const closed = new Promise<{
    code: number | null;
    signal: NodeJS.Signals | null;
  }>((resolve) => {
    child.once("close", (code, signal) => {
      joined = true;
      resolve({ code, signal });
    });
  });
  const send = (
    message:
      | "release"
      | "stop"
      | (Readonly<{ kind: "observe-boundary" }> &
          Pick<
            ReturnType<typeof verifyWorkspaceAttemptEvidence>,
            "operationId" | "settlements"
          >),
  ) =>
    new Promise<void>((resolve, reject) => {
      child.send(message, (error) => (error ? reject(error) : resolve()));
    });
  return {
    send,
    closed,
    pid: child.pid,
    kill() {
      assert.ok(
        !joined && child.exitCode === null && child.signalCode === null,
      );
      assert.equal(child.kill("SIGKILL"), true);
      return closed;
    },
    async waitFor<K extends Event["kind"]>(
      kind: K,
      signal: AbortSignal = AbortSignal.timeout(50_000),
    ) {
      while (!signal.aborted) {
        const failed = events.find(
          (value) => value.kind === "objective-sequence-check-failed",
        );
        if (failed) return assert.fail(failed.message);
        const index = events.findIndex((value) => value.kind === kind);
        if (index >= 0)
          return events.splice(index, 1)[0] as Extract<Event, { kind: K }>;
        if (joined) break;
        await waitForWorkTimer(30, undefined, { signal }).catch(
          (error: unknown) => {
            if (!signal.aborted) throw error;
          },
        );
      }
      return assert.fail(
        `${role}: fixture ${kind} not observed\n${diagnostics}`,
      );
    },
    async dispose() {
      if (!joined && child.connected) await send("stop").catch(() => {});
      const joinedWithin = () =>
        Promise.race([
          closed.then(() => true),
          waitForWorkTimer(5_000, false, { ref: false }),
        ]);
      if (joined || (await joinedWithin())) return;
      if (child.exitCode === null && child.signalCode === null && !child.killed)
        child.kill("SIGKILL");
      // close未観測のときは、子が所有し得るfixtureを削除しない。
      assert.ok(await joinedWithin(), `${role}: fixture close not observed`);
    },
  };
}

const repositoryId = "repository.parallel-fixture";
const policyFile = ".crdd/config/external-send-policy.json";

function setProvider(directory: string, provider: "codex" | "claude") {
  const config = selectionConfig();
  const selection =
    provider === "claude"
      ? config.roleDefaults.independent_reviewer
      : config.roleDefaults.executor;
  fs.writeFileSync(
    path.join(directory, ".crdd", "config", "ai-selection.json"),
    JSON.stringify({
      ...config,
      roleDefaults: {
        ...config.roleDefaults,
        executor: selection,
        independent_reviewer: selection,
      },
    }),
  );
}

function setupRepository(directory: string, mixedProviders = false) {
  const git = (...args: string[]) =>
    execFileSync(
      "git",
      ["-c", "core.hooksPath=NUL", "-c", "commit.gpgsign=false", ...args],
      {
        cwd: directory,
        encoding: "utf8",
        windowsHide: true,
        env: {
          ...Object.fromEntries(
            Object.entries(process.env).filter(([key]) => !/^git_/iu.test(key)),
          ),
          GIT_CONFIG_GLOBAL: "NUL",
          GIT_CONFIG_SYSTEM: "NUL",
        },
      },
    ).trim();
  git("init", "--quiet", "--template=", "--initial-branch=main");
  git("config", "user.name", "Parallel Fixture");
  git("config", "user.email", "parallel@example.invalid");
  fs.mkdirSync(path.join(directory, ".git", "info"), { recursive: true });
  fs.writeFileSync(path.join(directory, ".git", "info", "exclude"), "");
  const config = path.join(directory, ".crdd", "config");
  fs.mkdirSync(config, { recursive: true });
  fs.writeFileSync(
    path.join(config, "repository-manifest.json"),
    JSON.stringify({
      schema: "crdd/repository-manifest/v2",
      repositoryId,
      projectId: "project.parallel-fixture",
      displayName: "並列試行の試験",
      repositoryRole: "development",
      capabilities: ["domain-model", "mcp-server"],
      contextSurfaces: ["crdd-context"],
      externalSendPolicy: "config/external-send-policy.json",
    }),
  );
  const policy = JSON.parse(
    fs.readFileSync(
      new URL(
        "../../../../template/.crdd/config/external-send-policy.example.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  fs.writeFileSync(
    path.join(directory, policyFile),
    JSON.stringify({
      ...policy,
      enabled: true,
      policyId: "server-parallel-fixture",
      informationClassification: "public",
    }),
  );
  if (mixedProviders) {
    fs.writeFileSync(
      path.join(config, "ai-selection.json"),
      JSON.stringify(selectionConfig()),
    );
  } else {
    setProvider(directory, "claude");
  }
  fs.writeFileSync(path.join(directory, "sample.txt"), "fixture\n");
  fs.writeFileSync(
    path.join(directory, "PROJECT_CONTEXT.md"),
    `# Project Context\n\nProject ID: project.parallel-fixture\nRepository ID: ${repositoryId}\nRepository Role: development\n` +
      [
        "今どうなっているか",
        "何が危ない、または止まっているか",
        "今、人間が決めることは何か",
        "なぜこの状態・判断になったか",
        "次に何をすべきか",
      ]
        .map(
          (heading, index) =>
            `\n## ${index + 1}. ${heading}\n\n### 結論\n\n合成試験。\n\n| 項目 | 内容 |\n|---|---|\n| 試験 | 固定 |\n`,
        )
        .join(""),
  );
  git("add", "--force", "--", policyFile, "sample.txt", "PROJECT_CONTEXT.md");
  git("commit", "--quiet", "-m", "fixture");
  return git("rev-parse", "HEAD");
}

function publicApi(address: string) {
  assert.match(address, /^http:\/\/127\.0\.0\.1:\d+$/u);
  const endpoint = `${address}/api/repositories/${repositoryId}`;
  const request = (resource: string, init: RequestInit = {}) =>
    fetch(`${endpoint}/${resource}`, {
      ...init,
      signal: AbortSignal.timeout(20_000),
      redirect: "error",
    }).catch((cause: unknown) => {
      throw new Error(`${init.method ?? "GET"} ${resource} not observed`, {
        cause,
      });
    });
  return {
    get: (resource: string) => request(resource),
    session: () =>
      fetch(`${address}/api/session`, {
        signal: AbortSignal.timeout(20_000),
        redirect: "error",
      }),
    post: (resource: string, body: object, actionToken?: string) =>
      request(resource, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: address,
          ...(actionToken && { "x-crdd-action-token": actionToken }),
        },
        body: JSON.stringify(body),
      }),
  };
}

/** 元試行に結び付いた技術記録だけを取り出す。 @trace PRL-IT-012 */
function snapshotRecovery(area: string, attemptId: string) {
  const recovery = path.join(area, "recovery");
  return fs
    .readdirSync(recovery)
    .sort()
    .flatMap((name) => {
      if (!/^(?:host-operation|docker-task)\..+\.json$/u.test(name)) return [];
      const bytes = fs.readFileSync(path.join(recovery, name));
      const saved = JSON.parse(bytes.toString("utf8"));
      const correlation = name.startsWith("host-operation.")
        ? saved.attempt?.attemptId
        : typeof saved.operation?.identityJson === "string"
          ? JSON.parse(saved.operation.identityJson).recoveryCorrelationId
          : null;
      return correlation === attemptId ? [{ name, bytes }] : [];
    });
}

const options = {
  skip: process.platform !== "win32",
  timeout: 150_000,
};

async function prepareWorkspaceTask(
  api: ReturnType<typeof publicApi>,
  baseCommit: string,
  label: string,
) {
  const workspaceId = randomUUID();
  const workspace = await api.post("workspaces", {
    workspaceId,
    name: label,
    baseBranch: "main",
    baseCommit,
    acceptUncommittedChangesExcluded: true,
  });
  assert.equal(workspace.status, 201, await workspace.text());
  const task = await api.post("tasks", {
    title: `並行実行のTask ${label}`,
    objectiveId: null,
    definition: {
      instruction: "合成の作業結果を確認する",
      acceptanceCriteria: ["合成データだけを処理する"],
      allowedPaths: ["sample.txt"],
      readPaths: [],
    },
  });
  const created = await task.json();
  assert.equal(task.status, 201, JSON.stringify(created));
  const taskId = created.id as string;
  assert.match(taskId, /^[a-f0-9-]{36}$/u);
  return { workspaceId, taskId };
}

/** 異なる公開Serverで引渡しを重ね、終端まで元の試行を確認する。 @trace PRL-IT-012 */
async function exerciseParallel(
  t: TestContext,
  mode: "cancel" | "owner_loss" | "unissued_owner_loss",
) {
  const fixture = createRepositoryTestDirectory("server-work-parallel-");
  const directory = fixture.path;
  const area = path.join(directory, ".crdd");
  const children: ReturnType<typeof startServer>[] = [];
  t.after(async () => {
    await Promise.all(children.map((server) => server.dispose()));
    fixture.cleanup();
  });
  const baseCommit = setupRepository(directory);
  // 子Serverに設定するLOCALAPPDATAの下へ、運用契約どおりの試験用Homeを作る。
  const homes = path.join(area, "Qual-Lab", "CRDD", "ProviderHomes");
  for (const provider of ["codex", "claude"])
    fs.mkdirSync(path.join(homes, provider), { recursive: true });

  const unissued = mode === "unissued_owner_loss";
  const left = unissued
    ? startServer(directory, "editor", "before-effect")
    : startServer(directory, "reviewer");
  children.push(left);
  const right = startServer(directory, "editor");
  children.push(right);
  const a = publicApi((await left.waitFor("listening")).address);
  const b = publicApi((await right.waitFor("listening")).address);
  const admit = async (
    api: typeof a,
    target: Awaited<ReturnType<typeof prepareWorkspaceTask>>,
  ) => {
    const response = await api.post(`tasks/${target.taskId}/attempts`, {
      workspaceId: target.workspaceId,
    });
    const result = await response.json();
    assert.equal(response.status, 202, JSON.stringify(result));
    assert.equal(result.taskId, target.taskId);
    assert.equal(result.status, "queued");
    assert.equal(typeof result.attemptId, "string");
    const resource = `tasks/${target.taskId}/attempts/${result.attemptId}`;
    const location = `/api/repositories/${repositoryId}/${resource}`;
    assert.equal(response.headers.get("Location"), location);
    const workspace = path.join(area, "workspaces", target.workspaceId);
    const files = {
      task: path.join(area, "works", "tasks", `${target.taskId}.json`),
      queue: path.join(workspace, "queue.json"),
      lease: path.join(
        area,
        "lock",
        `execution-model.dispatch.${createHash("sha256").update(target.workspaceId).digest("hex")}.lock`,
      ),
    };
    const state = async (from = api) => {
      const read = await from.get(resource);
      assert.equal(read.status, 200);
      const saved = await read.json();
      assert.equal(saved.taskId, target.taskId);
      assert.equal(saved.attemptId, result.attemptId);
      assert.equal(saved.workspaceId, target.workspaceId);
      return saved;
    };
    return {
      ...target,
      attemptId: result.attemptId,
      resource,
      location,
      workspace,
      files,
      state,
    };
  };
  const firstTarget = await prepareWorkspaceTask(a, baseCommit, "left");
  const secondTarget = await prepareWorkspaceTask(a, baseCommit, "right");
  const firstFile = path.join(
    area,
    "workspaces",
    firstTarget.workspaceId,
    "worktree",
    "sample.txt",
  );
  const firstOriginal = fs.readFileSync(firstFile);
  const first = await admit(a, firstTarget);
  if (unissued)
    assert.deepEqual(await left.waitFor("before-effect"), {
      kind: "before-effect",
      stages: [],
      resourcesRemaining: 0,
    });
  else
    assert.deepEqual(await left.waitFor("stage"), {
      kind: "stage",
      role: "reviewer",
      provider: "claude",
      workspace: path.join(first.workspace, "worktree"),
      home: "claude",
    });
  const firstHomeLocks = fs
    .readdirSync(homes)
    .filter((name) => name.endsWith(".lock"));
  assert.equal(firstHomeLocks.length, 1);
  // Aは両役の選定済み。新規Bだけを別のHomeへ向ける。
  setProvider(directory, "codex");
  const second = await admit(b, secondTarget);
  assert.deepEqual(await right.waitFor("stage"), {
    kind: "stage",
    role: "editor",
    provider: "codex",
    workspace: path.join(second.workspace, "worktree"),
    home: "codex",
  });
  assert.equal((await first.state()).state, "dispatching");
  assert.equal((await second.state()).state, "dispatching");
  assert.notEqual(first.attemptId, second.attemptId);
  const facts = ({ files }: typeof first) =>
    Object.values(files).map((file) => fs.readFileSync(file));
  const beforeSecond = facts(second);
  assert.ok(fs.existsSync(first.files.lease));
  let assertFirstRetained: (() => void) | undefined;
  if (mode === "cancel") {
    const stop = await a.post(`${first.resource}/cancel`, {});
    assert.equal(stop.status, 202);
    assert.equal(stop.headers.get("Location"), first.location);
    assert.deepEqual(await stop.json(), {
      status: "cancellation_requested",
      taskId: first.taskId,
      attemptId: first.attemptId,
    });
    await left.send("release");
  } else {
    const [task] = facts(first);
    assert.ok(task);
    const [savedAttempt] = JSON.parse(task.toString("utf8")).attempts;
    assert.ok(left.pid);
    assert.equal(savedAttempt.id, first.attemptId);
    assert.equal(savedAttempt.launchProcess?.pid, left.pid);
    assert.ok(savedAttempt.launchProcess.started);
    const running = await first.state(b);
    assert.equal(running.state, "dispatching");
    assert.equal(Object.hasOwn(running, "executionObservation"), false);
    const beforeFirst = facts(first);
    const recovery = snapshotRecovery(area, first.attemptId);
    assert.ok(recovery.some(({ name }) => name.startsWith("host-operation.")));
    assert.ok(recovery.some(({ name }) => name.startsWith("docker-task.")));
    if (unissued) {
      const docker = recovery.filter(({ name }) =>
        name.startsWith("docker-task."),
      );
      assert.equal(docker.length, 1);
      const [entry] = docker;
      assert.ok(entry);
      const { operation } = JSON.parse(entry.bytes.toString("utf8"));
      assert.equal(operation.execution.providerStart, "not_started");
      assert.equal(operation.execution.externalSend, "not_issued");
      assert.equal(operation.execution.sharedWrite, "not_issued");
      // 最初の資源台帳を保存する前の停止点。代役の資源数0は受付時に別途照合した。
      assert.equal(operation.resources, null);
    }
    const [homeLock] = firstHomeLocks;
    assert.ok(homeLock);
    const homeFile = path.join(homes, homeLock);
    const homeBytes = fs.readFileSync(homeFile);
    assert.deepEqual(await left.kill(), { code: null, signal: "SIGKILL" });
    const after = await first.state(b);
    assert.equal(after.state, "dispatching");
    assert.equal(after.executionObservation, "interrupted");
    assert.equal(Object.hasOwn(after, "outcome"), false);
    assert.deepEqual(after.availableActions, []);
    assertFirstRetained = () => {
      assert.deepEqual(facts(first), beforeFirst);
      assert.deepEqual(snapshotRecovery(area, first.attemptId), recovery);
      assert.deepEqual(fs.readFileSync(homeFile), homeBytes);
      if (unissued) assert.deepEqual(fs.readFileSync(firstFile), firstOriginal);
    };
    assertFirstRetained();
  }
  const finished = async (attempt: typeof first, expected: string) => {
    // Gitを伴う公開再認可を繰り返さず、同じ枠の解放後に確定済み結果を読む。
    for (
      let deadline = Date.now() + 45_000;
      fs.existsSync(attempt.files.lease);
    ) {
      assert.ok(
        Date.now() < deadline,
        `${attempt.taskId}: release not observed`,
      );
      await waitForWorkTimer(150);
    }
    const state = await attempt.state();
    assert.equal(state.state, "terminal", JSON.stringify(state));
    assert.equal(
      state.outcome,
      expected,
      state.outcome === expected
        ? undefined
        : JSON.stringify({
            state,
            stages: snapshotRecovery(area, attempt.attemptId).map(
              ({ name, bytes }) => {
                const record = JSON.parse(bytes.toString("utf8"));
                return {
                  kind: name.split(".", 1)[0],
                  phase: record.operation?.phase ?? record.phase,
                  failure: record.operation?.primaryFailure ?? null,
                };
              },
            ),
          }),
    );
    assert.deepEqual(
      JSON.parse(fs.readFileSync(attempt.files.queue, "utf8")),
      [],
    );
    const saved = JSON.parse(fs.readFileSync(attempt.files.task, "utf8"));
    assert.equal(saved.attempts.length, 1);
    assert.equal(saved.attempts[0].id, attempt.attemptId);
    assert.equal(saved.attempts[0].outcome, expected);
  };
  if (mode === "cancel") await finished(first, "cancelled");
  assert.equal((await second.state()).state, "dispatching");
  assert.deepEqual(facts(second), beforeSecond);
  await right.send("release");
  await finished(second, "completed");

  for (const child of children) {
    if (mode !== "cancel" && child === left) continue;
    await child.send("stop");
    const stopped = await child.waitFor("stopped");
    assert.deepEqual(stopped.priorResourceCounts, [0, 0]);
    assert.equal(stopped.resourcesRemaining, 0);
    if (child === right)
      assert.deepEqual(stopped.stages, ["editor:codex", "reviewer:codex"]);
    assert.deepEqual(await child.closed, { code: 0, signal: null });
  }
  if (mode === "cancel") {
    assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
    assert.deepEqual(fs.readdirSync(homes).sort(), ["claude", "codex"]);
  } else {
    assertFirstRetained?.();
    assert.deepEqual(
      fs.readdirSync(homes).sort(),
      ["claude", "codex", ...firstHomeLocks].sort(),
    );
  }
}

/** 登録から正しいWorktreeを解決できない場合は公開受付で開始を拒否する。 @trace PRL-IT-012 */
test(
  "登録の作業ツリーに別実体・別ブランチ・Gitロックがあれば試行を受け付けない",
  options,
  async (t) => {
    const fixture = createRepositoryTestDirectory("server-work-parallel-");
    const directory = fixture.path;
    let server: ReturnType<typeof startServer> | undefined;
    t.after(async () => {
      await server?.dispose();
      fixture.cleanup();
    });
    const baseCommit = setupRepository(directory);
    server = startServer(directory, "editor");
    const api = publicApi((await server.waitFor("listening")).address);
    const area = path.join(directory, ".crdd");
    const firstTarget = await prepareWorkspaceTask(api, baseCommit, "left");
    const secondTarget = await prepareWorkspaceTask(api, baseCommit, "right");
    const spaces = path.join(area, "workspaces");
    const firstTree = path.join(spaces, firstTarget.workspaceId, "worktree");
    const secondTree = path.join(spaces, secondTarget.workspaceId, "worktree");
    const displaced = path.join(
      path.dirname(secondTree),
      "displaced-fixture-tree",
    );
    assert.equal(fs.realpathSync.native(firstTree), firstTree);
    assert.equal(fs.realpathSync.native(secondTree), secondTree);
    assert.equal(fs.existsSync(displaced), false);
    const snapshot = () => ({
      saved: [firstTarget, secondTarget].flatMap(({ taskId, workspaceId }) => [
        fs.readFileSync(path.join(area, "works", "tasks", `${taskId}.json`)),
        fs.readFileSync(path.join(spaces, workspaceId, "queue.json")),
      ]),
      locks: fs.readdirSync(path.join(area, "lock")).sort(),
      recovery: fs.existsSync(path.join(area, "recovery"))
        ? fs.readdirSync(path.join(area, "recovery")).sort()
        : null,
    });
    const before = snapshot();
    fs.renameSync(secondTree, displaced);
    const refuse = async () => {
      const response = await api.post(`tasks/${secondTarget.taskId}/attempts`, {
        workspaceId: secondTarget.workspaceId,
      });
      assert.equal(response.status, 503);
      assert.equal(response.headers.has("Location"), false);
      assert.equal(response.headers.has("Retry-After"), false);
      assert.deepEqual(await response.json(), {
        error: "execution_definition_unavailable",
        details: { status: "blocked", reason: "workspace_unavailable" },
      });
      assert.deepEqual(snapshot(), before);
    };
    let linked = false;
    try {
      await refuse();
      fs.symlinkSync(firstTree, secondTree, "junction");
      linked = true;
      assert.equal(fs.realpathSync.native(secondTree), firstTree);
      await refuse();
    } finally {
      if (linked) {
        assert.equal(fs.lstatSync(secondTree).isSymbolicLink(), true);
        assert.equal(fs.realpathSync.native(secondTree), firstTree);
        fs.unlinkSync(secondTree);
      }
      fs.renameSync(displaced, secondTree);
    }
    assert.equal(fs.realpathSync.native(secondTree), secondTree);
    const git = (root: string, args: readonly string[]) =>
      execFileSync(
        "git",
        ["-c", "core.hooksPath=NUL", "-c", "commit.gpgsign=false", ...args],
        {
          cwd: root,
          encoding: "utf8",
          windowsHide: true,
          env: {
            ...Object.fromEntries(
              Object.entries(process.env).filter(
                ([key]) => !/^GIT_/iu.test(key),
              ),
            ),
            GIT_CONFIG_GLOBAL: "NUL",
            GIT_CONFIG_SYSTEM: "NUL",
          },
        },
      ).trim();
    git(directory, ["worktree", "lock", secondTree]);
    try {
      await refuse();
    } finally {
      git(directory, ["worktree", "unlock", secondTree]);
    }
    const registered = git(secondTree, ["symbolic-ref", "HEAD"]);
    git(directory, ["branch", "different-worktree-branch", baseCommit]);
    git(secondTree, [
      "symbolic-ref",
      "HEAD",
      "refs/heads/different-worktree-branch",
    ]);
    try {
      await refuse();
    } finally {
      git(secondTree, ["symbolic-ref", "HEAD", registered]);
    }
    assert.equal(
      (await api.get(`workspaces/${secondTarget.workspaceId}/status`)).status,
      200,
    );
    await server.send("stop");
    assert.deepEqual(await server.waitFor("stopped"), {
      kind: "stopped",
      stages: [],
      priorResourceCounts: [],
      resourcesRemaining: 0,
    });
    assert.deepEqual(await server.closed, { code: 0, signal: null });
  },
);

/** 片側の取消と、別試行の確定を公開操作だけで進める。 @trace PRL-IT-012 */
test(
  "公開HTTPの別Isolationは並行し、片側の取消で他方の実行枠を失わない",
  options,
  (t) => exerciseParallel(t, "cancel"),
);

/** 元Server喪失を中断として読み、元記録を変更せず別試行を完了する。 @trace PRL-IT-012 */
test(
  "片側Serverの強制終了は同じ試行の中断として見え、他方は完了する",
  options,
  (t) => exerciseParallel(t, "owner_loss"),
);

/** 発行前のServer喪失を、処置済み・成功・別試行の中断に読み替えない。 @trace PRL-IT-012 */
test(
  "初回の外部処置を発行する前にServerが止まっても同じ試行の回復と別Workspaceを保全する",
  options,
  (t) => exerciseParallel(t, "unissued_owner_loss"),
);

/** Objectiveの二Taskを同じ作業領域で完了し、成果受入をGit操作と分離する。 @trace PRL-IT-012 */
for (const mode of ["direct", "isolated"] as const) {
  test(
    `Objectiveの二Taskは同じ${mode}で前の編集を引き継ぎ、自動でコミットやマージをしない`,
    options,
    async (t) => {
      const fixture = createRepositoryTestDirectory("server-work-parallel-");
      let server: ReturnType<typeof startServer> | undefined;
      t.after(async () => {
        await server?.dispose();
        fixture.cleanup();
      });
      const root = fixture.path;
      const area = path.join(root, ".crdd");
      const head = setupRepository(root, true);
      const git = (directory: string, ...args: string[]) =>
        execFileSync("git", args, {
          cwd: directory,
          encoding: "utf8",
          windowsHide: true,
        }).trim();
      for (const provider of ["codex", "claude"])
        fs.mkdirSync(
          path.join(area, "Qual-Lab", "CRDD", "ProviderHomes", provider),
          { recursive: true },
        );
      server = startServer(root, "reviewer", "objective-sequence");
      const api = publicApi((await server.waitFor("listening")).address);
      const expectPost = async (
        resource: string,
        value: object,
        status: number,
        actionToken?: string,
      ) => {
        const response = await api.post(resource, value, actionToken);
        const body = await response.json();
        assert.equal(response.status, status, JSON.stringify(body));
        return body;
      };
      const workspaceId = mode === "direct" ? "direct" : randomUUID();
      if (mode === "isolated")
        await expectPost(
          "workspaces",
          {
            workspaceId,
            name: "二Taskの作業領域",
            baseBranch: "main",
            baseCommit: head,
            acceptUncommittedChangesExcluded: true,
          },
          201,
        );
      const place = path.join(area, "workspaces", workspaceId);
      const tree = mode === "direct" ? root : path.join(place, "worktree");
      let worktreeHead = head;
      if (mode === "isolated") {
        git(
          tree,
          "-c",
          "core.hooksPath=NUL",
          "-c",
          "commit.gpgsign=false",
          "commit",
          "--allow-empty",
          "-qm",
          "advance the selected workspace",
        );
        worktreeHead = git(tree, "rev-parse", "HEAD");
        assert.notEqual(worktreeHead, head);
      }
      const sample = path.join(tree, "sample.txt");
      fs.writeFileSync(sample, "human staged\n");
      git(tree, "add", "--", "sample.txt");
      fs.writeFileSync(sample, "human dirty\n");
      const staged = git(tree, "rev-parse", ":sample.txt");
      assert.notEqual(staged, git(tree, "rev-parse", "HEAD:sample.txt"));
      const index = path.join(root, ".git", "index");
      const previousIndex = fs.readFileSync(index);
      const { id: objectiveId } = await expectPost(
        "objectives",
        {
          title: "前の編集を引き継ぐObjective",
          definition: {
            purpose: "編集を引き継ぐ",
            acceptanceCriteria: ["二Taskを完了する"],
          },
        },
        201,
      );
      assert.match(objectiveId, /^[a-f0-9-]{36}$/u);
      const createTask = async (title: string, requires?: string[]) => {
        const { id } = await expectPost(
          "tasks",
          {
            title,
            objectiveId,
            ...(requires && { requires }),
            definition: {
              instruction: "合成の追記",
              acceptanceCriteria: ["追記を確認"],
              allowedPaths: ["sample.txt"],
              readPaths: [],
            },
          },
          201,
        );
        assert.match(id, /^[a-f0-9-]{36}$/u);
        return id as string;
      };
      const firstTaskId = await createTask("前のTask");
      const ids = [
        firstTaskId,
        await createTask("次のTask", [firstTaskId]),
      ] as const;
      const started = await expectPost(
        `objectives/${objectiveId}/start`,
        { workspaceId },
        202,
      );
      assert.equal(started.taskId, ids[0]);
      assert.equal(typeof started.attemptId, "string");
      const acceptanceRequest = {
        kind: "acceptance",
        target: { kind: "objective", id: objectiveId },
        basis: { taskId: ids[0], attemptId: started.attemptId },
        question: "二つのTaskの成果を受け入れますか",
      };
      try {
        // 二試行を一件の段階待ちと同じ時間では区切らない。試験全体の
        // 期限を使い、編集中に進捗GETが保存ロックを取り合わないようにする。
        await server.waitFor("objective-sequence-edited", t.signal);
      } catch (cause) {
        const progress = await api
          .get(`objectives/${objectiveId}/progress`)
          .then((response) => response.text())
          .catch((error: Error) => error.message);
        const latest = await Promise.all(
          ids.map((id) =>
            api
              .get(`tasks/${id}/attempts/latest`)
              .then((response) => response.text())
              .catch((error: Error) => error.message),
          ),
        );
        throw new Error(JSON.stringify({ progress, latest }), { cause });
      }
      const deadline = Date.now() + 75_000;
      let lastAttemptId: string;
      for (;;) {
        const response = await api.get(`objectives/${objectiveId}/progress`);
        assert.equal(response.status, 200);
        const progress = await response.json();
        assert.equal(progress.workspaceId, workspaceId);
        assert.deepEqual(
          progress.tasks.map((item: { taskId: string }) => item.taskId),
          ids,
        );
        assert.equal(progress.tasks[0].attempt?.attemptId, started.attemptId);
        assert.ok(
          progress.tasks.every(
            (item: { attempt?: { outcome?: string } }) =>
              item.attempt?.outcome === undefined ||
              item.attempt.outcome === "completed",
          ),
          JSON.stringify(progress),
        );
        if (
          progress.tasks[1].attempt?.outcome === "completed" &&
          progress.coordinationState === "ended"
        ) {
          lastAttemptId = progress.tasks[1].attempt.attemptId;
          assert.equal(typeof lastAttemptId, "string");
          break;
        }
        assert.ok(
          Date.now() < deadline,
          `objective completion unobserved: ${JSON.stringify(progress)}`,
        );
        await waitForWorkTimer(300);
      }
      const records = [
        path.join(area, "works", "objectives", `${objectiveId}.json`),
        ...ids.map((id) => path.join(area, "works", "tasks", `${id}.json`)),
        path.join(place, "queue.json"),
      ];
      const beforeAcceptance = records.map((file) => fs.readFileSync(file));
      const session = await api.session();
      assert.equal(session.status, 200);
      const { actionToken } = await session.json();
      assert.equal(typeof actionToken, "string");
      assert.match(actionToken, /^[A-Za-z0-9_-]{43}$/u);
      const decision = await expectPost(
        "decisions",
        acceptanceRequest,
        201,
        actionToken,
      );
      assert.equal(decision.status, "open");
      assert.deepEqual(decision.basis, acceptanceRequest.basis);
      const evidence = [
        { taskId: ids[1], attemptId: lastAttemptId, evidenceId: "EVD-000001" },
      ];
      const action = `decisions/${decision.id}`;
      const answered = await expectPost(
        `${action}/answers`,
        { selectedOption: "accept", comment: null, evidence },
        200,
        actionToken,
      );
      assert.equal(answered.status, "answered");
      assert.equal(Object.hasOwn(answered, "appliedAt"), false);
      const applied = await expectPost(`${action}/apply`, {}, 200, actionToken);
      assert.equal(applied.status, "applied");
      assert.equal(typeof applied.appliedAt, "string");
      assert.deepEqual(applied.answer.evidence, evidence);
      assert.deepEqual(
        await expectPost(`${action}/apply`, {}, 200, actionToken),
        applied,
      );
      const observed = await api.get(action);
      assert.equal(observed.status, 200);
      assert.deepEqual(await observed.json(), applied);
      assert.deepEqual(
        records.map((file) => fs.readFileSync(file)),
        beforeAcceptance,
      );
      await server.send("stop");
      const ended = await server.waitFor("stopped");
      assert.deepEqual(ended.stages, [
        "editor:codex",
        "reviewer:claude",
        "editor:codex",
        "reviewer:claude",
      ]);
      assert.deepEqual(ended.priorResourceCounts, [0, 0, 0, 0]);
      assert.equal(ended.resourcesRemaining, 0);
      assert.deepEqual(await server.closed, { code: 0, signal: null });
      assert.equal(fs.readFileSync(sample, "utf8"), "task 2\n");
      if (mode === "direct") {
        for (const requestedRepositoryId of [
          undefined,
          repositoryId,
          "other",
        ]) {
          const response = await invokeMcpRequest(
            {
              jsonrpc: "2.0",
              id: 1,
              method: "tools/call",
              params: {
                name: activityReadOperation.tool,
                arguments: {
                  limit: 5,
                  ...(requestedRepositoryId && {
                    repositoryId: requestedRepositoryId,
                  }),
                },
                _meta: {
                  "io.modelcontextprotocol/protocolVersion":
                    MCP_COORDINATOR_PROTOCOL_VERSION,
                  "io.modelcontextprotocol/clientCapabilities": {},
                },
              },
            },
            {
              executionActivity: {
                repository: { scope: "local", repositoryRoot: root },
              },
            },
          );
          assert.ok("result" in response, JSON.stringify(response));
          const result = response.result;
          assert.ok(result && typeof result === "object");
          assert.ok("isError" in result && "structuredContent" in result);
          if (requestedRepositoryId === "other") {
            assert.equal(result.isError, true);
            assert.deepEqual(result.structuredContent, {
              status: "unavailable",
              reason: "execution_activity_unavailable",
            });
            continue;
          }
          assert.notEqual(result.isError, true);
          const activity = parseExecutionActivityObservation(
            result.structuredContent,
          );
          assert.equal(activity?.eventState, "observed");
          assert.equal(activity.projectId, "project.parallel-fixture");
          assert.deepEqual(activity.sources, [{ repositoryId }]);
          assert.deepEqual(
            activity.events
              .map(({ taskId, attemptId, objectiveId, status }) => ({
                taskId,
                attemptId,
                objectiveId,
                status,
              }))
              .sort((a, b) => a.taskId.localeCompare(b.taskId)),
            [
              {
                taskId: ids[0],
                attemptId: started.attemptId,
                objectiveId,
                status: "completed",
              },
              {
                taskId: ids[1],
                attemptId: lastAttemptId,
                objectiveId,
                status: "completed",
              },
            ].sort((a, b) => a.taskId.localeCompare(b.taskId)),
          );
        }
      }
      if (mode === "isolated")
        assert.match(
          fs.readFileSync(path.join(root, "sample.txt"), "utf8"),
          /^fixture\r?\n$/u,
        );
      assert.equal(git(root, "rev-parse", "HEAD"), head);
      assert.equal(git(tree, "rev-parse", "HEAD"), worktreeHead);
      assert.equal(git(tree, "rev-parse", ":sample.txt"), staged);
      assert.deepEqual(fs.readFileSync(index), previousIndex);
      if (mode === "isolated") {
        assert.equal(fs.existsSync(path.join(tree, ".crdd", "works")), false);
      }
      assert.deepEqual(
        JSON.parse(fs.readFileSync(path.join(place, "queue.json"), "utf8")),
        [],
      );
      assert.deepEqual(fs.readdirSync(path.join(area, "lock")), []);
    },
  );
}

/** 編集・別Providerの独立レビュー・回収と、同じ認証領域の再利用を観測する。 @trace PRL-IT-012 */
test(
  "公開HTTPの同じ分割試行でCodexの編集をClaudeが読み取り専用で確認する",
  options,
  async (t) => {
    const began = performance.now();
    let phase = "repository_setup";
    let verified = false;
    t.after(() => {
      if (!verified)
        t.diagnostic(
          `fixture_phase=${phase}; elapsed_ms=${Math.round(performance.now() - began)}`,
        );
    });
    const fixture = createRepositoryTestDirectory("server-work-parallel-");
    const directory = fixture.path;
    let server: ReturnType<typeof startServer> | undefined;
    t.after(async () => {
      await server?.dispose();
      fixture.cleanup();
    });
    const base = setupRepository(directory, true);
    const area = path.join(directory, ".crdd");
    const homes = path.join(area, "Qual-Lab", "CRDD", "ProviderHomes");
    for (const provider of ["codex", "claude"])
      fs.mkdirSync(path.join(homes, provider), { recursive: true });

    phase = "server_listening";
    server = startServer(directory, "reviewer", "edit-sample");
    const api = publicApi((await server.waitFor("listening")).address);
    phase = "first_workspace_and_task";
    const { taskId, workspaceId } = await prepareWorkspaceTask(
      api,
      base,
      "review",
    );
    const workspace = path.join(area, "workspaces", workspaceId);
    const index = path.join(directory, ".git", "index");
    const originalIndex = fs.readFileSync(index);
    const originalText = fs.readFileSync(path.join(directory, "sample.txt"));
    phase = "first_attempt_admission";
    const started = await api.post(`tasks/${taskId}/attempts`, { workspaceId });
    const issued = await started.json();
    assert.equal(started.status, 202, JSON.stringify(issued));
    assert.equal(issued.taskId, taskId);
    const attemptId: unknown = issued.attemptId;
    assert.ok(typeof attemptId === "string");
    const resource = `tasks/${taskId}/attempts/${attemptId}`;
    assert.equal(
      started.headers.get("Location"),
      `/api/repositories/${repositoryId}/${resource}`,
    );
    phase = "first_review_started";
    assert.deepEqual(await server.waitFor("stage"), {
      kind: "stage",
      role: "reviewer",
      provider: "claude",
      workspace: path.join(workspace, "worktree"),
      home: "claude",
    });
    assert.equal(
      fs.readFileSync(path.join(workspace, "worktree", "sample.txt"), "utf8"),
      "edited by Codex fixture\n",
    );
    const locks = path.join(area, "lock");
    const lease = path.join(
      locks,
      `execution-model.dispatch.${createHash("sha256").update(workspaceId).digest("hex")}.lock`,
    );
    assert.ok(fs.existsSync(lease));
    phase = "first_attempt_settlement";
    await server.send("release");
    for (let deadline = Date.now() + 45_000; fs.existsSync(lease); ) {
      assert.ok(
        Date.now() < deadline,
        "review did not release the attempt slot",
      );
      await waitForWorkTimer(150);
    }
    phase = "first_attempt_evidence";
    const observed = await api.get(resource);
    assert.equal(observed.status, 200);
    const result = await observed.json();
    assert.equal(result.taskId, taskId);
    assert.equal(result.attemptId, issued.attemptId);
    assert.equal(result.workspaceId, workspaceId);
    assert.equal(result.state, "terminal");
    assert.equal(result.outcome, "completed");
    assert.equal(result.reviewDetails.summary, "fixture review");
    assert.deepEqual(result.reviewDetails.findings, []);
    const task = JSON.parse(
      fs.readFileSync(
        path.join(area, "works", "tasks", `${taskId}.json`),
        "utf8",
      ),
    );
    assert.equal(task.attempts.length, 1);
    assert.equal(task.attempts[0].id, issued.attemptId);
    assert.equal(task.attempts[0].outcome, "completed");
    assert.deepEqual(
      JSON.parse(fs.readFileSync(path.join(workspace, "queue.json"), "utf8")),
      [],
    );
    const repository = getRepository(directory);
    assert.equal(repository.status, "completed");
    const expected = {
      taskId,
      attemptId,
      workspaceId,
      launchGeneration: task.attempts[0].launchGeneration as string,
    };
    const stages = [
      { role: "executor", provider: "codex", round: 0 },
      { role: "independent_reviewer", provider: "claude", round: 0 },
    ] as const;
    const evidence = verifyWorkspaceAttemptEvidence(
      repository.capability,
      expected,
      stages,
    );
    await server.send({
      kind: "observe-boundary",
      operationId: evidence.operationId,
      settlements: evidence.settlements,
    });
    assert.deepEqual(await server.waitFor("boundary"), {
      kind: "boundary",
      confirmed: true,
      reversed: false,
      partial: false,
    });
    assert.equal(evidence.stageCount, stages.length);
    const receipt = path.join(
      area,
      "recovery",
      `work-completion.${evidence.operationId}.json`,
    );
    const original = fs.readFileSync(receipt);
    try {
      for (const fault of [
        "one-stage-missing",
        "different-attempt",
        "different-launch",
        "reversed",
        "duplicate-stage",
        "different-docker-version",
        "different-host-version",
      ]) {
        const changed = JSON.parse(original.toString("utf8"));
        switch (fault) {
          case "one-stage-missing":
            changed.docker.records.pop();
            break;
          case "different-attempt":
            changed.attempt.attemptId = randomUUID();
            break;
          case "different-launch":
            changed.attempt.launchGeneration = randomUUID();
            break;
          case "reversed":
            changed.docker.records.reverse();
            break;
          case "duplicate-stage":
            changed.docker.records[1] = changed.docker.records[0];
            break;
          case "different-docker-version":
            changed.docker.records[0].payloadSha256 = "0".repeat(64);
            break;
          case "different-host-version":
            changed.hostPayloadSha256 = "0".repeat(64);
            break;
        }
        fs.writeFileSync(receipt, JSON.stringify(changed));
        assert.throws(
          () =>
            verifyWorkspaceAttemptEvidence(
              repository.capability,
              expected,
              stages,
            ),
          { name: "AssertionError" },
          fault,
        );
      }
    } finally {
      fs.writeFileSync(receipt, original);
    }
    const priorRecords = new Map([
      [attemptId, snapshotRecovery(area, attemptId)],
    ]);
    const recoveryNames = new Set(
      priorRecords.get(attemptId)?.map(({ name }) => name),
    );
    assert.equal(recoveryNames.size, 3);
    // ServerとProvider Homeは再作成せず、次の試行も公開HTTPだけから動かす。
    for (const ordinal of [2, 3]) {
      phase = `repeat_workspace_and_task_${ordinal}`;
      const next = await prepareWorkspaceTask(api, base, `review-${ordinal}`);
      phase = `repeat_attempt_admission_${ordinal}`;
      const accepted = await api.post(`tasks/${next.taskId}/attempts`, {
        workspaceId: next.workspaceId,
      });
      const issued = await accepted.json();
      assert.equal(accepted.status, 202, JSON.stringify(issued));
      assert.equal(issued.taskId, next.taskId);
      const attemptId: unknown = issued.attemptId;
      assert.ok(typeof attemptId === "string" && !priorRecords.has(attemptId));
      const nextLease = path.join(
        locks,
        `execution-model.dispatch.${createHash("sha256").update(next.workspaceId).digest("hex")}.lock`,
      );
      phase = `repeat_review_started_${ordinal}`;
      assert.deepEqual(await server.waitFor("stage"), {
        kind: "stage",
        role: "reviewer",
        provider: "claude",
        workspace: path.join(area, "workspaces", next.workspaceId, "worktree"),
        home: "claude",
      });
      assert.ok(fs.existsSync(nextLease));
      phase = `repeat_attempt_settlement_${ordinal}`;
      await server.send("release");
      for (let deadline = Date.now() + 45_000; fs.existsSync(nextLease); ) {
        assert.ok(Date.now() < deadline, "repeated attempt did not settle");
        await waitForWorkTimer(150);
      }
      phase = `repeat_attempt_evidence_${ordinal}`;
      const observed = await api.get(
        `tasks/${next.taskId}/attempts/${attemptId}`,
      );
      assert.equal(observed.status, 200);
      const result = await observed.json();
      assert.equal(result.workspaceId, next.workspaceId);
      assert.equal(result.attemptId, attemptId);
      assert.equal(result.state, "terminal");
      assert.equal(result.outcome, "completed");
      const records = snapshotRecovery(area, attemptId);
      assert.equal(records.length, 3);
      let hostCount = 0;
      const providerStages: string[] = [];
      for (const { name, bytes } of records) {
        assert.ok(!recoveryNames.has(name));
        recoveryNames.add(name);
        const saved = JSON.parse(bytes.toString("utf8"));
        if (name.startsWith("host-operation.")) {
          hostCount++;
          assert.equal(saved.record.phase, "terminal");
          assert.equal(saved.record.cleanup, "confirmed");
          assert.equal(saved.attempt.taskId, next.taskId);
          assert.equal(saved.attempt.workspaceId, next.workspaceId);
        } else {
          assert.equal(saved.operation.phase, "terminal");
          assert.equal(saved.operation.lease, "released");
          assert.equal(saved.operation.outcome.cleanupConfirmed, true);
          const identity = JSON.parse(saved.operation.identityJson);
          providerStages.push(
            `${identity.executionSelection.role}:${identity.provider}`,
          );
        }
      }
      assert.equal(hostCount, 1);
      assert.deepEqual(providerStages.sort(), [
        "executor:codex",
        "independent_reviewer:claude",
      ]);
      for (const [previous, records] of priorRecords) {
        assert.deepEqual(snapshotRecovery(area, previous), records);
      }
      priorRecords.set(attemptId, records);
    }
    phase = "server_shutdown";
    await server.send("stop");
    const stopped = await server.waitFor("stopped");
    assert.deepEqual(stopped, {
      kind: "stopped",
      stages: Array.from({ length: 3 }, () => [
        "editor:codex",
        "reviewer:claude",
      ]).flat(),
      priorResourceCounts: [0, 0, 0, 0, 0, 0],
      resourcesRemaining: 0,
    });
    assert.deepEqual(await server.closed, { code: 0, signal: null });
    assert.deepEqual(fs.readdirSync(locks), []);
    assert.deepEqual(fs.readdirSync(homes).sort(), ["claude", "codex"]);
    assert.deepEqual(fs.readFileSync(index), originalIndex);
    assert.deepEqual(
      fs.readFileSync(path.join(directory, "sample.txt")),
      originalText,
    );
    verified = true;
  },
);
