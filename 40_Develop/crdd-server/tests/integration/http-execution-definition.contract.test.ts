/**
 * Coordinatorを読めないWorkbenchでCore定義を保存する。
 * @packageDocumentation
 * @responsibility 公開Root・HTTPと確定した単体の対象を実Domain Writer・再読取りへ接続する。
 * @trace PRL-IT-012
 * @trace RFD-IT-013
 * @level IT
 * @scope Core初期化・定義CRUD・CAS・入力拒否・Server終了、AM認可結果の型適合と同値保持。
 * @boundary Workbench HTTP又は直接AM認可からDomain保存。実AI・Dockerは対象外。
 */
import assert from "node:assert/strict";
import childProcess, { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import { IncomingMessage, request, Server, ServerResponse } from "node:http";
import { syncBuiltinESMExports } from "node:module";
import { Socket } from "node:net";
import path from "node:path";
import { PassThrough, Writable } from "node:stream";
import test from "node:test";
import type { CallToolResult } from "@modelcontextprotocol/server";
import {
  readRegisteredWorkObservationTargets,
  unregisterRepository,
} from "@qual-lab/crdd-access-management";
import {
  admitAuthorizedWorkAttempt,
  deleteAuthorizedWorkWorkspace,
  prepareAuthorizedWorkHandoff,
  readExecutionStorageBinding,
  registerAuthorizedWorkDecision,
  registerDockerOperation,
  runAuthorizedWorkWorkspaceMutation,
  scanWorkAttemptProcesses,
  scanOwnedWorkLaunches,
  waitForWorkTimer,
  type OwnedWorkLaunch,
  type WorkAttemptProcess,
} from "@qual-lab/crdd-execution-model";
import { acquireLock } from "@qual-lab/crdd-lock";
import {
  getRepository,
  readWorkingChanges,
  workspaceWorktreeTarget,
} from "@qual-lab/crdd-version-control";
import { contentFixture } from "../../../access-management/tests/integration/storage/fixture.ts";
import { providerHomesDirectoryCandidate } from "../../../coordinator/src/lifecycle/environment.ts";
import { captureExecutionProcess } from "../../../coordinator/src/lifecycle/execution-process.ts";
import { createOwnedOperationDirectories } from "../../../coordinator/src/lifecycle/host.ts";
import { prepareWorkspaceWorkAttempt } from "../../../coordinator/src/lifecycle/workspace.ts";
import { useFixtureProviderHomeDirectory } from "../../../coordinator/tests/support/recovery-repository.ts";
import { createRepositoryTestDirectory } from "../../../execution-model/tests/support/repository-test-directory.ts";
import { sourceDeclaration } from "../../../execution-model/tests/support/source-declaration.ts";
import { startWorkbench } from "../../src/app.ts";
import {
  createWorkAttemptRuns,
  prepareWorkAttemptReply,
  startWorkMonitoring,
} from "../../src/service/attempt.ts";
import {
  executeWorkDefinitionOperation,
  prepareWorkDefinitionReply,
} from "../../src/service/definition.ts";
import {
  executeServerWorkDecision,
  prepareWorkDecisionReply,
} from "../../src/service/decision.ts";
import { executeWorkAttemptOperation } from "../../src/service/attempt-operation.ts";
import {
  identifyWorkServer,
  observeWorkServerOwner,
} from "../../src/service/attempt-owner.ts";
import {
  createWorkStorageTarget,
  resolveLocalWorkAccess,
} from "../../src/service/work-access.ts";
import {
  createLocalWorkObservationScope,
  createSharedWorkObservationScope,
  deriveWorkObservationBinding,
  readLocalManifestBinding,
} from "../../src/service/scope.ts";
import { executeWorkspaceRegistrationMutation } from "../../src/service/workspace.ts";
import {
  closeRejectedSharedBody,
  createApiServer,
  createExecutionDefinitionHandler,
  createSharedBodyAdmission,
  matchesPublicDeploymentHeaders,
  readAdmittedJsonRequestBody,
  SharedBodyAdmissionUnavailable,
} from "../../src/transport/http.ts";
import {
  createMcpServerFactory,
  type McpResponse,
} from "../../src/transport/mcp.ts";
import { createMcpHttpRequestHandler } from "../../src/transport/mcp-http.ts";
import { runMcpStdio } from "../../src/transport/mcp-stdio.ts";
import { fixtureMcpHttpAccess } from "../fixtures/mcp-http.ts";
import {
  invokeMcpRequest,
  isMcpInvalidArguments,
  MCP_COORDINATOR_PROTOCOL_VERSION,
  startMcpHttpFixture,
} from "../fixtures/sdk-request.ts";

const fixtureProjectContext =
  "# Project Context\n\nProject ID: project.fixture\nRepository ID: repository.fixture\nRepository Role: development\n" +
  [
    "今どうなっているか",
    "何が危ない、または止まっているか",
    "今、人間が決めることは何か",
    "なぜこの状態・判断になったか",
    "次に何をすべきか",
  ]
    .map(
      (name, i) =>
        `\n## ${i + 1}. ${name}\n\n### 結論\n\n合成試験。\n\n| 項目 | 内容 |\n|---|---|\n| 試験 | 固定 |\n`,
    )
    .join("");

/** 待受喪失の通知より先に、既存接続からの未発行保存を止める。 @trace PRL-IT-012 */
test("待受を失った既存接続は、本文を送り終えてもTaskを保存しない", {
  timeout: 10_000,
}, async (t) => {
  const { target } = contentFixture(t);
  const { directory, manifest } = target;
  for (const args of [
    ["init", "--quiet", "--template="],
    ["config", "user.email", "test@example.invalid"],
  ])
    execFileSync("git", ["-C", directory, ...args], {
      windowsHide: true,
      stdio: "pipe",
    });
  const exclude = path.join(directory, ".git", "info", "exclude");
  fs.mkdirSync(path.dirname(exclude), { recursive: true });
  fs.writeFileSync(exclude, "# fixture only\n");
  const nativeListen = Server.prototype.listen;
  let listener: Server | undefined;
  const listen = t.mock.method(
    Server.prototype,
    "listen",
    function (this: Server, ...args: unknown[]) {
      listener = this;
      return Reflect.apply(nativeListen, this, args);
    },
  );
  const server = await startWorkbench({ workingDirectory: directory, port: 0 });
  assert.ok(listener);
  listen.mock.restore();
  const held = listener;
  const destination = `${server.baseUrl}/api/repositories/${manifest.repositoryId}/tasks`;
  const headers = {
    origin: server.baseUrl,
    "content-type": "application/json",
    connection: "close",
  };
  const payload = JSON.stringify({
    title: "保存の対照Task",
    objectiveId: null,
    definition: {
      instruction: "合成の作業",
      acceptanceCriteria: ["終了"],
      allowedPaths: ["result.txt"],
      readPaths: [],
    },
  });
  const tasks = path.join(directory, ".crdd", "works", "tasks");
  t.after(() => server.close().catch(() => {}));
  const control = await fetch(destination, {
    method: "POST",
    headers,
    body: payload,
  });
  assert.equal(control.status, 201);
  const { id } = await control.json();
  assert.deepEqual(fs.readdirSync(tasks), [`${id}.json`]);
  let bodyRead!: () => void;
  const reading = new Promise<void>((resolve) => {
    bodyRead = resolve;
  });
  held.prependOnceListener("request", (message) => {
    message.on("newListener", (event) => {
      if (event === "readable") bodyRead();
    });
  });
  const outgoing = request(destination, {
    method: "POST",
    headers: { ...headers, "content-length": Buffer.byteLength(payload) },
  });
  const result = new Promise<number | null>((resolve) => {
    outgoing.once("response", (reply) => {
      reply.resume();
      resolve(reply.statusCode ?? null);
    });
    outgoing.once("error", () => resolve(null));
  });
  try {
    outgoing.write(payload.slice(0, 1));
    await reading;
    const listenerClosed = new Promise<void>((resolve, reject) =>
      held.close((error) => (error ? reject(error) : resolve())),
    );
    outgoing.end(payload.slice(1));
    assert.equal(await result, null);
    await listenerClosed;
    assert.deepEqual(fs.readdirSync(tasks), [`${id}.json`]);
    await assert.rejects(server.close(), {
      message: "workbench_listener_lost",
    });
  } finally {
    outgoing.destroy();
    await server.close().catch(() => {});
  }
});

/** 実待受喪失の後、再起動した見回りが元のHostと未発行Docker段階を回収し公開照会へ返す。 @trace PRL-IT-012 */
test("待受を失ったServerの元のロックと技術記録を、再起動したServerが回収する", {
  timeout: 30_000,
  skip: process.platform !== "win32",
}, async (t) => {
  const { target } = contentFixture(t);
  const { directory, manifest } = target;
  for (const args of [
    ["init", "--quiet", "--template="],
    ["config", "user.email", "test@example.invalid"],
  ])
    execFileSync("git", ["-C", directory, ...args], { windowsHide: true });
  const exclude = path.join(directory, ".git", "info", "exclude");
  fs.mkdirSync(path.dirname(exclude), { recursive: true });
  fs.writeFileSync(exclude, ".crdd/\n");
  useFixtureProviderHomeDirectory(
    t,
    directory,
    providerHomesDirectoryCandidate,
  );
  const homeDirectory = providerHomesDirectoryCandidate();
  assert.ok(homeDirectory);
  const hostObservation = t.mock.module("../../src/service/attempt-owner.ts", {
    namedExports: {
      identifyWorkServer,
      observeWorkServerOwner,
      captureWorkServerHost: async () => "a".repeat(64),
    },
  });
  const recoveryFixture: typeof import("../../src/app.ts") = await import(
    new URL("../../src/app.ts?interruption-recovery-fixture", import.meta.url)
      .href
  );
  hostObservation.restore();
  const nativeListen = Server.prototype.listen;
  let listener: Server | undefined;
  const listen = t.mock.method(
    Server.prototype,
    "listen",
    function (this: Server, ...args: unknown[]) {
      listener = this;
      return Reflect.apply(nativeListen, this, args);
    },
  );
  const ownerRun = createWorkAttemptRuns();
  let launchOwner: OwnedWorkLaunch["owner"] | null | undefined;
  const first = await recoveryFixture.startWorkbench(
    { workingDirectory: directory, port: 0 },
    {
      ...ownerRun,
      bindListener(isCurrent, owner) {
        launchOwner = owner;
        ownerRun.bindListener?.(isCurrent, owner);
      },
    },
  );
  t.after(() => first.close().catch(() => {}));
  listen.mock.restore();
  assert.ok(listener);
  assert.ok(launchOwner);
  const held = listener;
  const suffix = `/api/repositories/${manifest.repositoryId}/tasks`;
  const created = await fetch(`${first.baseUrl}${suffix}`, {
    method: "POST",
    headers: { origin: first.baseUrl, "content-type": "application/json" },
    body: JSON.stringify({
      title: "待受喪失を確認する",
      objectiveId: null,
      definition: {
        instruction: "合成",
        acceptanceCriteria: ["終了"],
        allowedPaths: ["result.txt"],
        readPaths: [],
      },
    }),
  });
  assert.equal(created.status, 201);
  const { id: taskId } = await created.json();
  const access = {
    root: { directory },
    principalId: "fixture",
    launchOwner,
    revalidate: () => true,
    confirmWorkspace: () => true,
  };
  assert.equal(
    admitAuthorizedWorkAttempt(
      access,
      {
        requester: { kind: "local", principalId: access.principalId },
        kind: "task",
        taskId,
        workspaceId: "direct",
      },
      () => true,
    ).status,
    "queued",
  );
  const handoff = await prepareAuthorizedWorkHandoff(access, "direct");
  assert.equal(handoff.status, "prepared");
  t.after(() => handoff.settle({ cleanup: "unconfirmed" }));
  const bound = handoff.bindCleanup(() => true);
  const repository = getRepository(directory);
  assert.equal(repository.status, "completed");
  assert.ok(bound);
  const owned = createOwnedOperationDirectories({
    root: repository.capability,
    purpose: "task",
    workAttempt: {
      ...handoff.item,
      workspaceId: "direct",
      launchGeneration: handoff.launch.reference.generation,
    },
    workDefinition: handoff.definition,
    recordingCurrent: bound.isCurrent,
    executionCurrent: handoff.launch.assertLive,
    bindWorkHostOperation: bound.bindHostOperation,
    acquireWorkHostLock: handoff.acquireTechnicalLock,
  });
  assert.ok(owned.hostRecoveryId);
  const operationId = owned.hostRecoveryId.slice("host-operation.".length);
  const hostLock = path.join(
    directory,
    ".crdd",
    "lock",
    `coordinator.host-operation.${operationId}.lock`,
  );
  const storage = readExecutionStorageBinding(directory);
  assert.ok(storage);
  const docker = registerDockerOperation(
    {
      observeRepository: () => ({
        root: { directory },
        purpose: "execution",
        operationId,
        revalidate: () => true,
      }),
    },
    `${JSON.stringify({
      schema: "crdd-coordinator/operation-identity/v6",
      operationNonce: randomUUID(),
      provider: "claude",
      consumer: "coordinator",
      operationId,
      recoveryCorrelationId: handoff.item.attemptId,
      executionSelection: {
        provider: "claude",
        modelIdentifier: "opus",
        identifierKind: "alias",
        reasoningEffort: "low",
        purpose: "task",
        catalogIdentity: "a".repeat(64),
        configIdentity: "b".repeat(64),
        role: "executor",
        workType: null,
        source: "explicit",
      },
      taskAttempt: 0,
      stableLogicalHomeBindingHash: "c".repeat(64),
      providerHomeIdentityHash: "d".repeat(64),
      repositoryBinding: storage,
      ownershipLabel: "crdd.coordinator.runtime=0123456789abcdef",
      operationMode: "isolated_task",
      workspaceMountMode: "read_write",
    })}\n`,
  );
  assert.equal(docker.status, "saved");
  assert.ok(handoff.bindDockerStage(docker.record.operation.recoveryId));
  const home = "c".repeat(64);
  const lockName = `executor.provider-home.${home}.lock`;
  const providerHome = handoff.acquireTechnicalLock(
    () =>
      acquireLock({
        directory: homeDirectory,
        name: lockName,
        identity: `provider-home:${home}`,
      }),
    docker.record.operation.recoveryId,
  );
  assert.equal(providerHome.status, "acquired");
  assert.equal(providerHome.lock.release(true), true);
  const observerRuns = createWorkAttemptRuns();
  const observer = await recoveryFixture.startWorkbench(
    { workingDirectory: directory, port: 0 },
    observerRuns,
  );
  t.after(() => observer.close());
  const observationScope = createLocalWorkObservationScope(directory)();
  const observationTarget = observationScope?.targets[0];
  assert.ok(observationTarget);
  const candidates = scanOwnedWorkLaunches(
    observationTarget,
    new AbortController().signal,
  );
  const candidate = (await candidates.next()).value;
  await candidates.return(undefined);
  assert.ok(candidate);
  await waitForWorkObservation(
    () => observerRuns.hasUnconfirmedWorkOwner?.(candidate) === true,
  );
  const observedResponse = await fetch(
    `${observer.baseUrl}${suffix}/${taskId}/attempts/latest`,
    { headers: { connection: "close" } },
  );
  assert.equal(observedResponse.status, 200);
  assert.deepEqual(await observedResponse.json(), {
    taskId,
    attemptId: handoff.item.attemptId,
    workspaceId: "direct",
    state: "dispatching",
    executionObservation: "unconfirmed",
    recoveryId: docker.record.operation.recoveryId,
    availableActions: [],
  });
  const read = resolveLocalWorkAccess(
    repository.capability,
    manifest.repositoryId,
  );
  assert.ok(read);
  const records = path.join(directory, ".crdd", "recovery");
  const dockerRecord = fs
    .readdirSync(records)
    .find((name) => name.startsWith("docker-task."));
  assert.ok(dockerRecord);
  const dockerFile = path.join(records, dockerRecord);
  const parkedDocker = path.join(records, "fixture-original");
  const newStage = path.join(
    records,
    `docker-task.${taskId}.${randomUUID()}.${"c".repeat(32)}.json.pending`,
  );
  const peerNonce = randomUUID();
  const peerFile = path.join(
    records,
    `docker-task.${taskId}.${peerNonce}.${"c".repeat(32)}.json`,
  );
  const peer = JSON.parse(fs.readFileSync(dockerFile, "utf8"));
  const peerIdentity = {
    ...JSON.parse(peer.operation.identityJson),
    operationNonce: peerNonce,
    operationId: operationId === "OP-123456" ? "OP-123457" : "OP-123456",
  };
  peer.operation.identityJson = `${JSON.stringify(peerIdentity)}\n`;
  peer.operation.identitySha256 = createHash("sha256")
    .update(peer.operation.identityJson)
    .digest("hex");
  peer.operation.recoveryId = `docker-task.${peerNonce}`;
  const peerBytes = `${JSON.stringify(peer, null, 2)}\n`;
  fs.writeFileSync(peerFile, peerBytes);
  let authorized = true;
  let revokeOnActions = false;
  let replaceOnPublish = false;
  let proofRead = false;
  let mutateDuringAuthorization: (() => void) | undefined;
  const replaceDocker = () => {
    const content = fs.readFileSync(dockerFile);
    fs.renameSync(dockerFile, parkedDocker);
    fs.writeFileSync(dockerFile, content);
  };
  const restoreDocker = () => {
    if (fs.existsSync(parkedDocker)) {
      fs.unlinkSync(dockerFile);
      fs.renameSync(parkedDocker, dockerFile);
    }
  };
  const publish = await prepareWorkAttemptReply(
    { kind: "local", repository: repository.capability },
    observerRuns,
    manifest.repositoryId,
    {
      ...read,
      authorizeWorkRead: () => {
        if (replaceOnPublish) {
          replaceOnPublish = false;
          replaceDocker();
        }
        if (proofRead && mutateDuringAuthorization) {
          const mutate = mutateDuringAuthorization;
          mutateDuringAuthorization = undefined;
          mutate();
        }
        return authorized && read.authorizeWorkRead();
      },
      canOfferWorkActions: () => {
        if (revokeOnActions) authorized = false;
        return false;
      },
    },
    { kind: "latest", taskId },
    new AbortController().signal,
  );
  const published = publish();
  assert.equal(published.kind, "result");
  assert.equal(published.value.status, "available");
  assert.equal(
    "recoveryId" in published.value.value && published.value.value.recoveryId,
    docker.record.operation.recoveryId,
  );
  replaceOnPublish = true;
  try {
    const replaced = publish();
    assert.equal(replaced.kind, "result");
    assert.equal(replaced.value.status, "available");
    assert.equal("recoveryId" in replaced.value.value, false);
    assert.equal(
      "executionObservation" in replaced.value.value &&
        replaced.value.value.executionObservation,
      "unconfirmed",
    );
    authorized = false;
    assert.deepEqual(publish(), { kind: "withheld" });
  } finally {
    restoreDocker();
  }
  authorized = true;
  revokeOnActions = true;
  assert.deepEqual(publish(), { kind: "withheld" });
  authorized = true;
  revokeOnActions = false;
  const open = fs.openSync;
  for (const mutate of [
    replaceDocker,
    () => fs.writeFileSync(newStage, "incomplete"),
    () => fs.writeFileSync(peerFile, "unconfirmed"),
  ]) {
    proofRead = false;
    mutateDuringAuthorization = mutate;
    const trackProof = t.mock.method(
      fs,
      "openSync",
      (...args: Parameters<typeof open>) => {
        if (args[0] === dockerFile) proofRead = true;
        return open(...args);
      },
    );
    try {
      const changed = publish();
      assert.equal(mutateDuringAuthorization, undefined);
      assert.equal(changed.kind, "result");
      assert.equal(changed.value.status, "available");
      assert.equal("recoveryId" in changed.value.value, false);
      assert.equal(
        "executionObservation" in changed.value.value &&
          changed.value.value.executionObservation,
        "unconfirmed",
      );
    } finally {
      trackProof.mock.restore();
      restoreDocker();
      if (fs.existsSync(newStage)) fs.unlinkSync(newStage);
      fs.writeFileSync(peerFile, peerBytes);
    }
    // 置換を戻した後は同じ実体を参照できる。見回りはこの同期区間には再入場しない。
    const restored = publish();
    assert.equal(restored.kind, "result");
    assert.equal(restored.value.status, "available");
    assert.equal(
      "recoveryId" in restored.value.value && restored.value.value.recoveryId,
      docker.record.operation.recoveryId,
    );
  }
  fs.unlinkSync(peerFile);
  const revokeDuringProof = t.mock.method(
    fs,
    "openSync",
    (...args: Parameters<typeof open>) => {
      if (args[0] === dockerFile) authorized = false;
      return open(...args);
    },
  );
  try {
    assert.deepEqual(publish(), { kind: "withheld" });
  } finally {
    revokeDuringProof.mock.restore();
  }
  await observer.close();
  await new Promise<void>((resolve, reject) =>
    held.close((error) => (error ? reject(error) : resolve())),
  );
  await assert.rejects(first.close(), { message: "workbench_listener_lost" });
  assert.equal(fs.existsSync(owned.root), true);
  assert.equal(fs.existsSync(hostLock), true);

  const second = await recoveryFixture.startWorkbench({
    workingDirectory: directory,
    port: launchOwner.port,
  });
  t.after(() => second.close());
  const endpoint = `${second.baseUrl}${suffix}/${taskId}/attempts/latest`;
  const recordFile = path.join(
    directory,
    ".crdd",
    "works",
    "tasks",
    `${taskId}.json`,
  );
  await waitForWorkObservation(
    () =>
      JSON.parse(fs.readFileSync(recordFile, "utf8")).attempts[0].interruption
        ?.phase === "settled",
    () =>
      JSON.stringify({
        phase: JSON.parse(fs.readFileSync(recordFile, "utf8")).attempts[0]
          .interruption?.phase,
        hostPresent: fs.existsSync(owned.root),
        hostLockPresent: fs.existsSync(hostLock),
        homeLockPresent: fs.existsSync(path.join(homeDirectory, lockName)),
      }),
  );
  assert.equal(handoff.launch.assertLive(), false);
  assert.equal(fs.existsSync(owned.root), false);
  assert.equal(fs.existsSync(hostLock), false);
  assert.equal(fs.existsSync(path.join(homeDirectory, lockName)), false);
  const response = await fetch(endpoint);
  assert.equal(response.status, 200);
  const expected = {
    taskId,
    attemptId: handoff.item.attemptId,
    workspaceId: "direct",
    state: "terminal",
    outcome: "interrupted",
    executionEffects: "unknown",
    availableActions: [],
  };
  assert.deepEqual(await response.json(), expected);
  const tool = await invokeMcpRequest(
    {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "crdd.get_latest_work_attempt",
        arguments: { repositoryId: manifest.repositoryId, taskId },
        _meta: {
          "io.modelcontextprotocol/protocolVersion":
            MCP_COORDINATOR_PROTOCOL_VERSION,
          "io.modelcontextprotocol/clientCapabilities": {},
        },
      },
    },
    {
      workAttempts: {
        runs: createWorkAttemptRuns(),
        repository: { kind: "local", directory },
      },
    },
    new AbortController().signal,
  );
  assert.deepEqual((tool.result as CallToolResult).structuredContent, expected);
});

/** RESTとMCPで表示名を使い、採番・保存・変更の共通契約を比較する。 @trace PRL-IT-012 */
test("RESTとMCPは作成IDを受け取らず、採番済みUUIDで表示名を変更する", async (t) => {
  const { path: root, cleanup } = createRepositoryTestDirectory(
    "definition-uuid-transport-",
  );
  t.after(cleanup);
  for (const args of [
    ["init", "--quiet", "--template="],
    ["config", "user.email", "test@example.invalid"],
  ])
    execFileSync("git", ["-C", root, ...args], {
      windowsHide: true,
      stdio: "pipe",
    });
  const metadata = path.join(root, ".git", "info");
  fs.mkdirSync(metadata, { recursive: true });
  fs.writeFileSync(path.join(metadata, "exclude"), "# fixture only\n");
  const repositoryId = "repository.fixture";
  const config = path.join(root, ".crdd", "config");
  fs.mkdirSync(config, { recursive: true });
  fs.writeFileSync(
    path.join(config, "repository-manifest.json"),
    JSON.stringify({
      schema: "crdd/repository-manifest/v2",
      projectId: "project.fixture",
      repositoryId,
      displayName: "試験リポジトリ",
      repositoryRole: "development",
      capabilities: ["domain-model", "mcp-server"],
      contextSurfaces: ["crdd-context"],
      externalSendPolicy: null,
    }),
  );
  fs.writeFileSync(
    path.join(root, "PROJECT_CONTEXT.md"),
    fixtureProjectContext,
  );
  const http = await startWorkbench({
    workingDirectory: root,
    apiDocumentation: true,
  });
  try {
    const base = `${http.baseUrl}/api/repositories/${repositoryId}`;
    const { actionToken } = await (
      await fetch(`${http.baseUrl}/api/session`)
    ).json();
    const write = (method: "POST" | "PATCH", pathname: string, body: object) =>
      fetch(`${base}/${pathname}`, {
        method,
        headers: {
          origin: http.baseUrl,
          "content-type": "application/json",
          "x-crdd-action-token": actionToken,
        },
        body: JSON.stringify(body),
      });
    const tool = (name: string, input: object) =>
      invokeMcpRequest(
        {
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: {
            name,
            arguments: { repositoryId, ...input },
            _meta: {
              "io.modelcontextprotocol/protocolVersion":
                MCP_COORDINATOR_PROTOCOL_VERSION,
              "io.modelcontextprotocol/clientCapabilities": {},
            },
          },
        },
        { workAttempts: { repository: { kind: "local", directory: root } } },
        new AbortController().signal,
      );
    const input = {
      title: "同じ名前",
      definition: { purpose: "合成の目的", acceptanceCriteria: ["終了"] },
    };
    const invalid = { ...input, id: randomUUID() };
    const rejected = await write("POST", "objectives", invalid);
    assert.equal(rejected.status, 400);
    assert.deepEqual(await rejected.json(), { error: "invalid_request" });
    assert.ok(
      isMcpInvalidArguments(
        await tool("crdd.create_objective", invalid),
        "crdd.create_objective",
      ),
    );
    const response = await write("POST", "objectives", input);
    assert.equal(response.status, 201);
    const first = await response.json();
    assert.equal(
      response.headers.get("location"),
      `/api/repositories/${repositoryId}/objectives/${first.id}`,
    );
    const created = (await tool("crdd.create_objective", input))
      .result as CallToolResult;
    assert.notEqual(created.isError, true);
    const second = created.structuredContent;
    assert.ok(
      second &&
        typeof second === "object" &&
        "id" in second &&
        typeof second.id === "string",
    );
    assert.notEqual(first.id, second.id);
    assert.match(second.id, /^[a-f0-9-]{36}$/u);
    const definitionRoutes = [
      ["objectives", "objectiveId"],
      ["tasks", "taskId"],
    ] as const;
    for (const [resource, parameter] of definitionRoutes) {
      const operation =
        resource === "tasks" ? "crdd.update_task" : "crdd.update_objective";
      assert.ok(
        isMcpInvalidArguments(
          await tool(operation, { [parameter]: second.id }),
          operation,
        ),
      );
      const empty = await write("PATCH", `${resource}/${second.id}`, {});
      assert.equal(empty.status, 400);
    }
    const described = await fetch(`${http.baseUrl}/openapi.json`);
    assert.equal(described.status, 200);
    const spec = await described.json();
    for (const [resource, parameter] of definitionRoutes) {
      const item =
        spec.paths[
          `/api/repositories/{repositoryId}/${resource}/{${parameter}}`
        ];
      const field = item.get.parameters.find(
        ({ name }: { name: string }) => name === parameter,
      );
      const idPattern = new RegExp(field.schema.pattern, "u");
      assert.ok(idPattern.test(second.id));
      assert.ok(!idPattern.test("caller-chosen-id"));
    }
    const changed = (
      await tool("crdd.update_objective", {
        objectiveId: second.id,
        title: "改名",
      })
    ).result as CallToolResult;
    assert.notEqual(changed.isError, true);
    const value = await (await fetch(`${base}/objectives/${second.id}`)).json();
    assert.equal(value.title, "改名");
    assert.deepEqual(value.definition, input.definition);
    assert.deepEqual(
      fs.readdirSync(path.join(root, ".crdd", "works", "objectives")).sort(),
      [`${first.id}.json`, `${second.id}.json`].sort(),
    );
    const memberTitle = "進捗の所属Task";
    const member = await write("POST", "tasks", {
      title: memberTitle,
      objectiveId: second.id,
      definition: {
        instruction: "合成の作業",
        acceptanceCriteria: ["終了"],
        allowedPaths: ["result.txt"],
        readPaths: [],
      },
    });
    assert.equal(member.status, 201);
    const { id: taskId } = await member.json();
    const renamedTask = await write("PATCH", `tasks/${taskId}`, {
      title: "HTTPで改名",
    });
    assert.equal(renamedTask.status, 200);
    assert.deepEqual(await renamedTask.json(), { id: taskId });
    const changedTask = await write("PATCH", `tasks/${taskId}`, {
      title: memberTitle,
      definition: { instruction: "同じ入口で本文も更新" },
    });
    assert.equal(changedTask.status, 200);
    assert.deepEqual(await changedTask.json(), { id: taskId });
    assert.equal(
      (await (await fetch(`${base}/tasks/${taskId}`)).json()).definition
        .instruction,
      "同じ入口で本文も更新",
    );
    const renamedObjective = await write("PATCH", `objectives/${second.id}`, {
      title: "HTTPでObjectiveを改名",
    });
    assert.equal(renamedObjective.status, 200);
    assert.deepEqual(await renamedObjective.json(), { id: second.id });
    const progressUrl = `${base}/objectives/${second.id}/progress`;
    const progress = await fetch(progressUrl);
    assert.equal(progress.status, 200);
    const observed = await progress.json();
    assert.deepEqual(observed.tasks, [
      { taskId, title: memberTitle, attempt: null },
    ]);
    const readProgress = () =>
      tool("crdd.get_objective_progress", { objectiveId: second.id });
    assert.deepEqual(
      ((await readProgress()).result as CallToolResult).structuredContent,
      observed,
    );
    const stored = path.join(root, ".crdd", "works", "tasks", `${taskId}.json`);
    const original = fs.readFileSync(stored);
    const recognizedFixtureText = `ghp_${"A".repeat(36)}`;
    try {
      fs.writeFileSync(
        stored,
        JSON.stringify({
          ...JSON.parse(original.toString()),
          title: recognizedFixtureText,
        }),
      );
      const refused = await fetch(progressUrl);
      assert.equal(refused.status, 503);
      assert.ok(!(await refused.text()).includes(recognizedFixtureText));
      const denied = (await readProgress()).result as CallToolResult;
      assert.equal(denied.isError, true);
      assert.ok(!JSON.stringify(denied).includes(recognizedFixtureText));
    } finally {
      fs.writeFileSync(stored, original);
    }
  } finally {
    await http.close();
  }
});

/** 実HTTPと公式SDKから同じ分割保存の判断を読む。 @trace RFD-IT-013 */
test("判断の一覧と個別取得はRESTとMCPで同じ本人・対象・ページを使う", async (t) => {
  const { path: root, cleanup } = createRepositoryTestDirectory(
    "decision-transport-",
  );
  t.after(cleanup);
  for (const args of [
    ["init", "--quiet", "--template="],
    ["config", "user.name", "CRDD Test"],
    ["config", "user.email", "test@example.invalid"],
  ])
    execFileSync("git", ["-C", root, ...args], {
      windowsHide: true,
      stdio: "pipe",
    });
  const repositoryId = "repository.fixture";
  const exclude = path.join(root, ".git", "info", "exclude");
  fs.mkdirSync(path.dirname(exclude), { recursive: true });
  fs.writeFileSync(exclude, "# fixture only\n");
  const config = path.join(root, ".crdd", "config");
  fs.mkdirSync(config, { recursive: true });
  fs.writeFileSync(
    path.join(config, "repository-manifest.json"),
    JSON.stringify({
      schema: "crdd/repository-manifest/v2",
      projectId: "project.fixture",
      repositoryId,
      displayName: "判断の試験",
      repositoryRole: "development",
      capabilities: ["domain-model", "mcp-server"],
      contextSurfaces: ["crdd-context"],
      externalSendPolicy: null,
    }),
  );
  const repository = getRepository(root);
  assert.equal(repository.status, "completed");
  const access = resolveLocalWorkAccess(repository.capability, repositoryId);
  assert.ok(access);
  const created = await executeWorkDefinitionOperation(access, {
    kind: "create",
    definition: {
      kind: "task",
      title: "判断のTask",
      objectiveId: null,
      definition: {
        instruction: "合成試験",
        acceptanceCriteria: ["確認"],
        allowedPaths: ["result.txt"],
        readPaths: [],
      },
    },
  });
  assert.equal(created.status, "created");
  const taskId = created.id;
  const authority = {
    root: access.root,
    principalId: access.principalId,
    revalidate: access.authorizeWorkWrite,
  };
  const workspaceId = "direct";
  const attempt = admitAuthorizedWorkAttempt(
    authority,
    {
      requester: { kind: "local", principalId: access.principalId },
      kind: "task",
      taskId,
      workspaceId,
    },
    () => true,
  );
  assert.equal(attempt.status, "queued");
  const basis = { taskId, attemptId: attempt.attemptId };
  const launch = await prepareAuthorizedWorkHandoff(
    { ...authority, confirmWorkspace: () => true },
    workspaceId,
    basis,
  );
  assert.equal(launch.status, "prepared", JSON.stringify(launch));
  assert.equal(
    launch.settle({ cleanup: "confirmed", outcome: "paused" }).status,
    "settled",
  );
  fs.writeFileSync(
    path.join(root, "PROJECT_CONTEXT.md"),
    fixtureProjectContext,
  );
  for (const args of [
    ["add", "PROJECT_CONTEXT.md"],
    ["commit", "--quiet", "-m", "fixture"],
  ])
    execFileSync("git", ["-C", root, ...args], {
      windowsHide: true,
      stdio: "pipe",
    });
  const http = await startWorkbench({
    workingDirectory: root,
    apiDocumentation: true,
  });
  const endpoint = `${http.baseUrl}/api/repositories/${repositoryId}`;
  const invokeWorkTool = (name: string, args: object, signal: AbortSignal) =>
    invokeMcpRequest(
      {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name,
          arguments: { repositoryId, ...args },
          _meta: {
            "io.modelcontextprotocol/protocolVersion":
              MCP_COORDINATOR_PROTOCOL_VERSION,
            "io.modelcontextprotocol/clientCapabilities": {},
          },
        },
      },
      { workAttempts: { repository: { kind: "local", directory: root } } },
      signal,
    );
  try {
    const url = `${endpoint}/decisions`;
    const signal = new AbortController().signal;
    const session = await (await fetch(`${http.baseUrl}/api/session`)).json();
    assert.match(session.actionToken, /^[A-Za-z0-9_-]{43}$/u);
    const write = (path: string, body: object, authorized = true) =>
      fetch(path, {
        method: "POST",
        headers: {
          origin: http.baseUrl,
          "content-type": "application/json",
          ...(authorized && { "x-crdd-action-token": session.actionToken }),
        },
        body: JSON.stringify(body),
      });
    const decisionInput = {
      kind: "continuation",
      target: { kind: "task", id: taskId },
      basis,
      question: "同じ試行を継続しますか",
    };
    for (const invalid of [
      { ...decisionInput, target: { kind: "objective", id: "objective-a" } },
      { ...decisionInput, kind: "acceptance" },
    ]) {
      const response = await write(url, invalid);
      assert.equal(response.status, 400);
      assert.deepEqual(await response.json(), { error: "invalid_request" });
      assert.equal(
        isMcpInvalidArguments(
          await invokeWorkTool("crdd.request_decision", invalid, signal),
          "crdd.request_decision",
        ),
        true,
      );
    }
    const wrongBasis = {
      ...decisionInput,
      basis: { ...basis, taskId: "other-task" },
    };
    assert.equal((await write(url, wrongBasis)).status, 400);
    const mismatched = (
      await invokeWorkTool("crdd.request_decision", wrongBasis, signal)
    ).result as CallToolResult;
    assert.equal(mismatched.isError, true);
    assert.deepEqual(mismatched.structuredContent, {
      status: "blocked",
      reason: "invalid_input",
    });
    assert.deepEqual(
      fs.readdirSync(path.join(root, ".crdd", "works", "decisions")),
      [],
    );
    assert.equal((await write(url, decisionInput, false)).status, 403);
    const created = await write(url, decisionInput);
    assert.equal(created.status, 201);
    const httpDecision = await created.json();
    assert.equal(
      created.headers.get("Location"),
      `/api/repositories/${repositoryId}/decisions/${httpDecision.id}`,
    );
    const viaTool = (
      await invokeWorkTool("crdd.request_decision", decisionInput, signal)
    ).result as CallToolResult;
    assert.equal(viaTool.isError, false);
    const mcpDecision = viaTool.structuredContent;
    assert.ok(
      mcpDecision &&
        typeof mcpDecision === "object" &&
        "id" in mcpDecision &&
        typeof mcpDecision.id === "string",
    );
    assert.equal(typeof httpDecision.id, "string");
    const [first, second] = [httpDecision.id as string, mcpDecision.id].sort();
    const hiddenDecision = registerAuthorizedWorkDecision(
      { ...authority, principalId: "other-principal" },
      decisionInput,
      () => true,
    );
    assert.equal(hiddenDecision.status, "created");
    const privateId = hiddenDecision.decision.id;
    const decisionsDirectory = path.join(root, ".crdd", "works", "decisions");
    const pendingDecision = path.join(
      decisionsDirectory,
      `${first}.json.pending`,
    );
    const unpublishedId = randomUUID();
    const pendingOnly = path.join(
      decisionsDirectory,
      `${unpublishedId}.json.pending`,
    );
    fs.writeFileSync(pendingDecision, "{", { flag: "wx" });
    fs.writeFileSync(pendingOnly, "{", { flag: "wx" });
    const list = {
      targetKind: "task",
      targetId: taskId,
      status: "open",
    };
    const read = await fetch(
      `${url}?${new URLSearchParams({ ...list, limit: "1" })}`,
    );
    assert.equal(read.status, 200);
    const page = await read.json();
    assert.equal(page.continuation, first);
    assert.deepEqual(
      page.decisions.map(({ id }: { id: string }) => id),
      [first],
    );
    const mcp = (
      await invokeWorkTool("crdd.list_decisions", { ...list, limit: 1 }, signal)
    ).result as CallToolResult;
    assert.equal(mcp.isError, false);
    assert.deepEqual(mcp.structuredContent, page);
    const next = await fetch(`${url}?limit=1&cursor=${first}`);
    assert.deepEqual(
      (await next.json()).decisions.map(({ id }: { id: string }) => id),
      [second],
    );
    const item = await fetch(`${url}/${first}`);
    assert.equal(item.status, 200);
    const decision = await item.json();
    assert.deepEqual(Object.keys(decision).sort(), [
      "basis",
      "id",
      "kind",
      "question",
      "requestedAt",
      "status",
      "target",
    ]);
    const tool = (
      await invokeWorkTool("crdd.get_decision", { decisionId: first }, signal)
    ).result as CallToolResult;
    assert.equal(tool.isError, false);
    assert.deepEqual(tool.structuredContent, decision);
    const head = await fetch(`${url}/${first}`, { method: "HEAD" });
    assert.equal(head.status, 200);
    assert.equal(await head.text(), "");
    assert.equal((await fetch(`${url}/${privateId}`)).status, 404);
    assert.equal((await fetch(`${url}/${unpublishedId}`)).status, 404);
    const unpublished = (
      await invokeWorkTool(
        "crdd.get_decision",
        { decisionId: unpublishedId },
        signal,
      )
    ).result as CallToolResult;
    assert.equal(unpublished.isError, true);
    assert.deepEqual(unpublished.structuredContent, { status: "missing" });
    const cannotApply = await write(`${url}/${first}/apply`, {});
    assert.equal(cannotApply.status, 503);
    assert.deepEqual(await cannotApply.json(), {
      error: "execution_definition_unavailable",
    });
    const cannotApplyTool = (
      await invokeWorkTool("crdd.apply_decision", { decisionId: first }, signal)
    ).result as CallToolResult;
    assert.equal(cannotApplyTool.isError, true);
    assert.deepEqual(cannotApplyTool.structuredContent, {
      status: "unconfirmed",
    });
    assert.equal(fs.readFileSync(pendingDecision, "utf8"), "{");
    fs.unlinkSync(pendingDecision);
    fs.unlinkSync(pendingOnly);
    assert.equal(
      (await write(`${url}/${privateId}/close`, { reason: "他人の判断" }))
        .status,
      404,
    );
    const hidden = (
      await invokeWorkTool(
        "crdd.get_decision",
        { decisionId: privateId },
        signal,
      )
    ).result as CallToolResult;
    assert.equal(hidden.isError, true);
    assert.deepEqual(hidden.structuredContent, { status: "missing" });
    assert.equal((await fetch(`${url}?targetKind=task`)).status, 400);
    assert.equal((await fetch(`${url}?limit=1&limit=2`)).status, 400);
    assert.equal((await fetch(`${url}?limit=51`)).status, 400);
    for (const incomplete of [{ targetKind: "task" }, { targetId: taskId }]) {
      assert.equal(
        isMcpInvalidArguments(
          await invokeWorkTool("crdd.list_decisions", incomplete, signal),
          "crdd.list_decisions",
        ),
        true,
      );
    }
    const specResponse = await fetch(`${http.baseUrl}/openapi.json`);
    assert.equal(specResponse.status, 200);
    const spec = await specResponse.json();
    for (const [suffix, operation] of [
      ["", "list_decisions"],
      ["/{decisionId}", "get_decision"],
    ]) {
      const specPath =
        spec.paths[`/api/repositories/{repositoryId}/decisions${suffix}`];
      assert.equal(specPath.get.operationId, operation);
      assert.equal(specPath.head.operationId, `head_${operation}`);
      for (const response of Object.values(specPath.head.responses))
        assert.equal(Object.hasOwn(response as object, "content"), false);
    }
    const requestSpec =
      spec.paths["/api/repositories/{repositoryId}/decisions"].post;
    assert.deepEqual(
      requestSpec.requestBody.content["application/json"].schema.oneOf.map(
        ({
          properties,
        }: {
          properties: {
            kind: { const: string };
            target: { properties: { kind: { const: string } } };
          };
        }) => [properties.kind.const, properties.target.properties.kind.const],
      ),
      [
        ["continuation", "task"],
        ["acceptance", "objective"],
      ],
    );
    assert.ok(first);
    const scope = { kind: "local", repository: repository.capability } as const;
    const apply = { kind: "apply", id: first } as const;
    const longComment = "c".repeat(1025);
    const unknownOption = { selectedOption: "unknown", comment: longComment };
    assert.equal(
      (await write(`${url}/${first}/answers`, unknownOption)).status,
      400,
    );
    assert.equal(
      isMcpInvalidArguments(
        await invokeWorkTool(
          "crdd.answer_decision",
          { decisionId: second, ...unknownOption },
          signal,
        ),
        "crdd.answer_decision",
      ),
      true,
    );
    const answered = await write(`${url}/${first}/answers`, {
      selectedOption: "resume",
      comment: longComment,
    });
    assert.equal(answered.status, 200);
    const httpAnswer = await answered.json();
    assert.equal(httpAnswer.status, "answered");
    assert.equal(httpAnswer.answer.comment, longComment);
    const cancelAnswer = (
      await invokeWorkTool(
        "crdd.answer_decision",
        {
          decisionId: second,
          selectedOption: "cancel",
          comment: longComment,
        },
        signal,
      )
    ).result as CallToolResult;
    assert.equal(cancelAnswer.isError, false);
    const content = cancelAnswer.structuredContent;
    assert.ok(content && typeof content === "object" && "answer" in content);
    const mcpAnswer = content.answer;
    assert.ok(
      mcpAnswer && typeof mcpAnswer === "object" && "comment" in mcpAnswer,
    );
    assert.equal(mcpAnswer.comment, longComment);
    for (const id of [first, second]) {
      const saved = JSON.parse(
        fs.readFileSync(path.join(decisionsDirectory, `${id}.json`), "utf8"),
      );
      assert.equal(saved.answer.comment, longComment);
    }
    const admissionLock = acquireLock({
      directory: path.join(root, ".crdd", "lock"),
      name: `execution-model.workspace-admission.${createHash("sha256").update(workspaceId).digest("hex")}.lock`,
      identity: "decision-transport-fixture",
    });
    assert.equal(admissionLock.status, "acquired");
    try {
      const blocked = await write(`${url}/${second}/apply`, {});
      assert.equal(blocked.status, 503);
      assert.equal(blocked.headers.get("Retry-After"), "1");
      const failure = await blocked.json();
      assert.equal(failure.error, "lock_contended");
      assert.deepEqual(failure.details, {
        status: "blocked",
        reason: "lock_contended",
      });
      const fromTool = (
        await invokeWorkTool(
          "crdd.apply_decision",
          { decisionId: second },
          signal,
        )
      ).result as CallToolResult;
      assert.equal(fromTool.isError, true);
      assert.deepEqual(fromTool.structuredContent, failure.details);
    } finally {
      assert.equal(admissionLock.lock.release(), true);
    }
    const closed = (
      await invokeWorkTool(
        "crdd.close_decision",
        { decisionId: second, reason: "確認完了" },
        signal,
      )
    ).result as CallToolResult;
    assert.equal(closed.isError, false);
    assert.ok(
      closed.structuredContent &&
        typeof closed.structuredContent === "object" &&
        "status" in closed.structuredContent,
    );
    assert.equal(closed.structuredContent.status, "closed");
    const conflict = await write(`${url}/${second}/apply`, {});
    assert.equal(conflict.status, 409);
    assert.equal(conflict.headers.has("Retry-After"), false);
    assert.deepEqual(await conflict.json(), {
      error: "work_decision_conflict",
      details: { status: "blocked", reason: "decision_already_resolved" },
    });
    const protectedDecision = registerAuthorizedWorkDecision(
      authority,
      {
        ...decisionInput,
        question: "-----BEGIN PRIVATE KEY-----",
      },
      () => true,
    );
    assert.equal(protectedDecision.status, "created");
    const protectedId = protectedDecision.decision.id;
    assert.equal((await fetch(`${url}/${protectedId}`)).status, 503);
    const notPublished = (
      await invokeWorkTool(
        "crdd.get_decision",
        { decisionId: protectedId },
        signal,
      )
    ).result as CallToolResult;
    assert.equal(notPublished.isError, true);
    assert.deepEqual(notPublished.structuredContent, { status: "unconfirmed" });
    const queue = path.join(
      root,
      ".crdd",
      "workspaces",
      workspaceId,
      "queue.json",
    );
    const before = fs.readFileSync(queue);
    assert.deepEqual(
      await executeServerWorkDecision(
        scope,
        undefined,
        repositoryId,
        access,
        apply,
      ),
      { status: "blocked", reason: "attempt_dispatch_unavailable" },
    );
    assert.deepEqual(fs.readFileSync(queue), before);
    assert.equal(
      (await (await fetch(`${url}/${first}`)).json()).status,
      "answered",
    );
    await t.test(
      "継続判断の確定後は差替え先を予約せず、最終応答でも元参照を隠す",
      async (t) => {
        const workspace = path.dirname(queue);
        const parked = `${workspace}.decision-original`;
        const decision = path.join(decisionsDirectory, `${first}.json`);
        const task = path.join(
          root,
          ".crdd",
          "works",
          "tasks",
          `${basis.taskId}.json`,
        );
        const files = [decision, task, queue];
        const initial = files.map(
          (file) => [file, fs.readFileSync(file)] as const,
        );
        for (const phase of [
          "before_reservation",
          "before_response",
        ] as const) {
          let moved = false;
          let reservations = 0;
          let swap: Promise<void> | undefined;
          const rename = fs.renameSync;
          const replace = () => {
            rename(workspace, parked);
            moved = true;
            fs.cpSync(parked, workspace, { recursive: true });
          };
          const afterApply = t.mock.method(
            fs,
            "renameSync",
            (from: fs.PathLike, to: fs.PathLike) => {
              rename(from, to);
              if (
                phase === "before_reservation" &&
                to === decision &&
                !swap &&
                JSON.parse(fs.readFileSync(decision, "utf8")).status ===
                  "applied"
              )
                swap = Promise.resolve().then(replace);
            },
          );
          const runs = {
            ...createWorkAttemptRuns(),
            wake() {
              reservations++;
              return true;
            },
          };
          try {
            const publish = await prepareWorkDecisionReply(
              scope,
              runs,
              repositoryId,
              access,
              apply,
            );
            await swap;
            if (phase === "before_response") {
              assert.equal(publish().status, "applied");
              replace();
            }
            assert.equal(moved, true);
            assert.equal(reservations, phase === "before_response" ? 1 : 0);
            assert.deepEqual(publish(), { status: "unconfirmed" });
            assert.equal(
              JSON.parse(fs.readFileSync(decision, "utf8")).status,
              "applied",
            );
            assert.deepEqual(
              JSON.parse(
                fs.readFileSync(path.join(parked, "queue.json"), "utf8"),
              ),
              [basis],
            );
          } finally {
            afterApply.mock.restore();
            if (moved) {
              fs.rmSync(workspace, { recursive: true });
              rename(parked, workspace);
            }
            for (const [file, bytes] of initial) fs.writeFileSync(file, bytes);
          }
        }
      },
    );
    await t.test(
      "継続判断の確定済み回復参照はHTTP・MCP共通の最終応答で再照合する",
      async (t) => {
        const task = path.join(
          root,
          ".crdd",
          "works",
          "tasks",
          `${taskId}.json`,
        );
        const decision = path.join(decisionsDirectory, `${first}.json`);
        const before = [task, decision, queue].map(
          (file) => [file, fs.readFileSync(file)] as const,
        );
        const admissionLock = path.join(
          root,
          ".crdd",
          "lock",
          `execution-model.workspace-admission.${createHash("sha256").update(workspaceId).digest("hex")}.lock`,
        );
        const remove = fs.rmSync;
        const fault = t.mock.method(
          fs,
          "rmSync",
          (...args: Parameters<typeof remove>) => {
            if (args[0] === admissionLock)
              throw Error("fixture_lock_release_failed");
            return remove(...args);
          },
        );
        const recovery = path.join(root, ".crdd", "recovery");
        const existing = new Set(fs.readdirSync(recovery));
        let reservations = 0;
        let authorized = true;
        try {
          const publish = await prepareWorkDecisionReply(
            scope,
            {
              ...createWorkAttemptRuns(),
              wake() {
                reservations++;
                return true;
              },
            },
            repositoryId,
            {
              ...access,
              authorizeWorkWrite: () =>
                authorized && access.authorizeWorkWrite(),
            },
            apply,
          );
          const firstReply = publish();
          assert.equal(firstReply.status, "unconfirmed");
          assert.ok(
            "recoveryId" in firstReply &&
              typeof firstReply.recoveryId === "string",
          );
          assert.ok("decisionId" in firstReply);
          assert.equal(firstReply.decisionId, first);
          const { recoveryId } = firstReply;
          const file = path.join(
            recovery,
            `work-write.t-${taskId}.${recoveryId.slice("work-write.".length)}.json`,
          );
          assert.equal(existing.has(path.basename(file)), false);
          const applied = [task, decision, queue].map((file) =>
            fs.readFileSync(file),
          );
          authorized = false;
          assert.deepEqual(publish(), { status: "unconfirmed" });
          authorized = true;
          fs.writeFileSync(file, "{}\n");
          assert.deepEqual(publish(), {
            status: "unconfirmed",
            decisionId: first,
          });
          assert.deepEqual(
            [task, decision, queue].map((file) => fs.readFileSync(file)),
            applied,
          );
          assert.equal(reservations, 0);
        } finally {
          fault.mock.restore();
          if (fs.existsSync(admissionLock)) fs.unlinkSync(admissionLock);
          for (const name of fs.readdirSync(recovery))
            if (name.startsWith("work-write.") && !existing.has(name))
              fs.unlinkSync(path.join(recovery, name));
          for (const [file, bytes] of before) fs.writeFileSync(file, bytes);
        }
      },
    );
    const scheduled: object[] = [];
    const runs = {
      ...createWorkAttemptRuns(),
      wake: (target: Readonly<{ directory: string; workspaceId: string }>) => {
        scheduled.push({
          directory: target.directory,
          workspaceId: target.workspaceId,
        });
        return true;
      },
    };
    const applied = await executeServerWorkDecision(
      scope,
      runs,
      repositoryId,
      access,
      apply,
    );
    assert.equal(applied.status, "applied");
    const replay = await write(`${url}/${first}/apply`, {});
    assert.equal(replay.status, 200);
    assert.ok("decision" in applied);
    assert.deepEqual(await replay.json(), applied.decision);
    assert.deepEqual(JSON.parse(fs.readFileSync(queue, "utf8")), [basis]);
    assert.deepEqual(
      await executeServerWorkDecision(scope, runs, repositoryId, access, apply),
      applied,
    );
    // 適用は取り出し役を一度起こすだけで、試行の起動は取り出し役の評価に任せる。
    assert.deepEqual(scheduled, [
      { directory: access.root.directory, workspaceId },
    ]);
    const accepted = fs.readFileSync(queue);
    const handoffAccess = { ...authority, confirmWorkspace: () => true };
    assert.deepEqual(
      await prepareAuthorizedWorkHandoff(
        handoffAccess,
        workspaceId,
        basis,
        "standalone",
        undefined,
        "10000000-0000-4000-8000-000000000001",
      ),
      { status: "blocked", reason: "attempt_generation_changed" },
    );
    assert.deepEqual(fs.readFileSync(queue), accepted);
    const restarted = await prepareAuthorizedWorkHandoff(
      handoffAccess,
      workspaceId,
      basis,
      "standalone",
      undefined,
      launch.launch.reference.generation,
    );
    assert.equal(restarted.status, "prepared");
    assert.equal(
      restarted.settle({ cleanup: "confirmed", outcome: "completed" }).status,
      "settled",
    );
  } finally {
    await http.close();
  }
});

const watchedTaskId = "00000000-0000-4000-8000-000000feed01";
const secondWatchedTaskId = "00000000-0000-4000-8000-000000feed02";

function seedWorkInterruptionTarget(
  directory: string,
  launchProcess: WorkAttemptProcess["process"],
) {
  execFileSync("git", ["-C", directory, "init", "--quiet", "--template="], {
    stdio: "pipe",
    windowsHide: true,
  });
  const storage = path.join(directory, ".crdd");
  for (const child of [
    "works/tasks",
    "works/objectives",
    "workspaces/direct",
    "lock",
  ])
    fs.mkdirSync(path.join(storage, child), { recursive: true });
  fs.writeFileSync(
    path.join(storage, "works", "format.json"),
    '"uuid-title/v1"\n',
  );
  const task = path.join(storage, "works", "tasks", `${watchedTaskId}.json`);
  const queue = path.join(storage, "workspaces", "direct", "queue.json");
  const lock = path.join(storage, "lock", "retained-fixture.lock");
  fs.writeFileSync(
    task,
    `${JSON.stringify(
      {
        id: watchedTaskId,
        title: "見回りのTask",
        objectiveId: null,
        definition: {
          instruction: "合成の指示",
          acceptanceCriteria: ["確認"],
          allowedPaths: ["src/index.ts"],
          readPaths: [],
        },
        attempts: [
          {
            id: "watched-attempt",
            workspaceId: "direct",
            origin: "task",
            state: "dispatching",
            launchGeneration: "watched-generation",
            launchProcess,
          },
        ],
      },
      null,
      2,
    )}\n`,
  );
  fs.writeFileSync(queue, "[]\n");
  fs.writeFileSync(lock, "retained\n");
  return () => [task, queue, lock].map((file) => fs.readFileSync(file));
}

async function waitForWorkObservation(
  observed: () => boolean,
  describe?: () => string,
) {
  const deadline = performance.now() + 10_000;
  for (;;) {
    // 同期の保存処置でタイマー配送が遅れても、起床時には確定版を先に照会する。
    if (observed()) return;
    if (performance.now() >= deadline) break;
    await waitForWorkTimer(15);
  }
  assert.fail(describe?.() ?? "監視結果が確定しなかった");
}

async function readObservationFixtures(
  target: Parameters<typeof scanWorkAttemptProcesses>[0],
) {
  const candidates: WorkAttemptProcess[] = [];
  for await (const candidate of scanWorkAttemptProcesses(
    target,
    new AbortController().signal,
  ))
    candidates.push(candidate);
  return candidates;
}

/** 見回りの保全と確定を同じ実保存・公開取得で照合する。 @trace PRL-IT-012 */
test("見回りはServerの観測不能を保持し、接続拒否の後だけ元の試行を中断確定する", async (t) => {
  const { target: repository } = contentFixture(t);
  const directory = repository.directory;
  execFileSync(
    "git",
    ["-C", directory, "config", "user.email", "test@example.invalid"],
    { windowsHide: true, stdio: "pipe" },
  );
  seedWorkInterruptionTarget(directory, {
    pid: 42,
    host: "a".repeat(64),
    boot: "100",
    started: "120",
  });
  fs.mkdirSync(path.join(directory, ".crdd", "recovery"));
  const scope = createLocalWorkObservationScope(directory);
  const target = scope()?.targets[0];
  assert.ok(target);
  const name = `execution-model.dispatch.${createHash("sha256").update("direct").digest("hex")}.lock`;
  const dispatch = acquireLock({
    directory: path.join(directory, ".crdd", "lock"),
    name,
    identity: `${target.binding}:${name}`,
  });
  assert.equal(dispatch.status, "acquired");
  const { generation, fileIdentity, directoryIdentity } =
    dispatch.lock.reference;
  assert.ok(fileIdentity);
  const file = path.join(
    directory,
    ".crdd",
    "works",
    "tasks",
    `${watchedTaskId}.json`,
  );
  const task = JSON.parse(fs.readFileSync(file, "utf8"));
  const owner = {
    instanceId: randomUUID(),
    hostId: "a".repeat(64),
    address: "127.0.0.1",
    port: 1234,
  } as const;
  Object.assign(task.attempts[0], {
    launchGeneration: generation,
    launchOwner: owner,
    launchDispatch: {
      file: `${fileIdentity.device}:${fileIdentity.inode}`,
      directory: `${directoryIdentity.device}:${directoryIdentity.inode}`,
    },
  });
  delete task.attempts[0].launchProcess;
  fs.writeFileSync(file, `${JSON.stringify(task, null, 2)}\n`);
  assert.equal(dispatch.lock.release(true), true);
  const launched = scanOwnedWorkLaunches(target, new AbortController().signal);
  const candidate = (await launched.next()).value;
  await launched.return(undefined);
  assert.ok(candidate);
  let unreachable = false;
  const monitor = startWorkMonitoring(scope, {
    intervalMs: 15,
    recovery: {
      owner: { ...owner, instanceId: randomUUID() },
      observe: async () => (unreachable ? "interrupted" : "unknown"),
    },
  });
  try {
    await waitForWorkObservation(() => monitor.hasUnconfirmedOwner(candidate));
    assert.deepEqual(JSON.parse(fs.readFileSync(file, "utf8")), task);
    assert.equal(
      fs.existsSync(path.join(directory, ".crdd", "lock", name)),
      true,
    );
    const located = getRepository(directory);
    assert.equal(located.status, "completed");
    const access = resolveLocalWorkAccess(
      located.capability,
      repository.manifest.repositoryId,
    );
    assert.ok(access);
    const status = await executeWorkAttemptOperation(
      access,
      { kind: "latest", taskId: watchedTaskId },
      true,
      true,
      undefined,
      undefined,
      undefined,
      undefined,
      monitor.hasUnconfirmedOwner,
    );
    assert.equal(status.status, "available");
    assert.ok("executionObservation" in status.value);
    assert.equal(status.value.executionObservation, "unconfirmed");
    unreachable = true;
    await waitForWorkObservation(
      () =>
        JSON.parse(fs.readFileSync(file, "utf8")).attempts[0].outcome ===
        "interrupted",
    );
    const server = await startWorkbench({
      workingDirectory: directory,
      port: 0,
    });
    try {
      const result = await fetch(
        `${server.baseUrl}/api/repositories/${repository.manifest.repositoryId}/tasks/${watchedTaskId}/attempts/latest`,
      );
      assert.equal(result.status, 200);
      const response = await result.json();
      assert.deepEqual(response, {
        taskId: watchedTaskId,
        attemptId: "watched-attempt",
        workspaceId: "direct",
        state: "terminal",
        outcome: "interrupted",
        executionEffects: "unknown",
        availableActions: [],
      });
      const tool = await invokeMcpRequest(
        {
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: {
            name: "crdd.get_latest_work_attempt",
            arguments: {
              repositoryId: repository.manifest.repositoryId,
              taskId: watchedTaskId,
            },
            _meta: {
              "io.modelcontextprotocol/protocolVersion":
                MCP_COORDINATOR_PROTOCOL_VERSION,
              "io.modelcontextprotocol/clientCapabilities": {},
            },
          },
        },
        {
          workAttempts: {
            runs: createWorkAttemptRuns(),
            repository: { kind: "local", directory },
          },
        },
        new AbortController().signal,
      );
      assert.deepEqual(
        (tool.result as CallToolResult).structuredContent,
        response,
      );
      assert.equal(
        fs.existsSync(path.join(directory, ".crdd", "lock", name)),
        false,
      );
    } finally {
      await server.close();
    }
  } finally {
    await monitor.close();
  }
});

test("共有の中断監視は利用者なしで登録済み試行を巡回し、登録解除で結果を失効させる", async (t) => {
  const fixture = contentFixture(t);
  const directory = fixture.target.directory;
  const snapshot = seedWorkInterruptionTarget(directory, {
    pid: 42,
    host: "a".repeat(64),
    boot: "100",
    started: "120",
  });
  const original = snapshot();
  const origin = "https://github.com/example/work-observation.git";
  const setOrigin = (address: string) =>
    execFileSync("git", [
      "-C",
      directory,
      "config",
      "remote.origin.url",
      address,
    ]);
  setOrigin(origin);
  const storageBinding = readExecutionStorageBinding(directory);
  assert.ok(storageBinding);
  const accessFile = path.join(fixture.directory, "access-management.json");
  const accessState = JSON.parse(fs.readFileSync(accessFile, "utf8"));
  const existing = readRegisteredWorkObservationTargets(fixture.root);
  assert.deepEqual(existing?.targets, []);
  accessState.registeredRepositories[0].workObservationBinding =
    deriveWorkObservationBinding(storageBinding, origin);
  fs.writeFileSync(accessFile, `${JSON.stringify(accessState, null, 2)}\n`);
  assert.equal(existing?.isCurrent(), false);
  const excluded = createSharedWorkObservationScope(
    fixture.root,
    () => false,
    () => true,
  );
  assert.deepEqual(excluded()?.targets, []);
  const scope = createSharedWorkObservationScope(
    fixture.root,
    (root) => root === directory,
    () => true,
  );
  setOrigin("https://github.com/example/other.git");
  assert.deepEqual(scope()?.targets, []);
  setOrigin(origin);
  const sources = scope();
  assert.equal(sources?.targets.length, 1);
  const target = sources?.targets[0];
  assert.ok(target);
  const candidates = await readObservationFixtures(target);
  const [candidate] = candidates;
  assert.equal(candidates.length, 1);
  assert.ok(candidate);
  let calls = 0;
  const monitor = startWorkMonitoring(scope, {
    observe: async (pid) => {
      calls++;
      assert.equal(pid, 42);
      return { ...candidate.process, started: null };
    },
  });
  try {
    await waitForWorkObservation(() => monitor.hasInterrupted(candidate));
    assert.equal(calls, 1);
    assert.equal(
      monitor.hasInterrupted({
        ...candidate,
        launchGeneration: "new-generation",
      }),
      false,
    );
    const tasks = path.join(directory, ".crdd", "works", "tasks");
    const retained = `${tasks}.monitor-fixture`;
    fs.renameSync(tasks, retained);
    try {
      fs.mkdirSync(tasks);
      fs.copyFileSync(
        path.join(retained, `${watchedTaskId}.json`),
        path.join(tasks, `${watchedTaskId}.json`),
      );
      const [replacement] = await readObservationFixtures(target);
      assert.ok(replacement);
      assert.equal(monitor.hasInterrupted(replacement), false);
    } finally {
      fs.unlinkSync(path.join(tasks, `${watchedTaskId}.json`));
      fs.rmdirSync(tasks);
      fs.renameSync(retained, tasks);
    }
    const registered = readRegisteredWorkObservationTargets(fixture.root);
    assert.ok(registered);
    const open = fs.openSync;
    let taskReads = 0;
    const openObserver = t.mock.method(
      fs,
      "openSync",
      (...args: Parameters<typeof open>) => {
        if (args[0] === path.join(tasks, `${watchedTaskId}.json`)) taskReads++;
        return open(...args);
      },
    );
    const pendingScan = scanWorkAttemptProcesses(
      target,
      new AbortController().signal,
    );
    const reading = pendingScan.next();
    assert.equal(
      unregisterRepository(
        fixture.root,
        fixture.principals.manager,
        registered.revision,
        randomUUID(),
        fixture.target.manifest.repositoryId,
      ).status,
      "completed",
    );
    assert.equal(monitor.hasInterrupted(candidate), false);
    assert.equal((await reading).done, true);
    assert.equal(taskReads, 0);
    openObserver.mock.restore();
    assert.deepEqual(scope()?.targets, []);
    assert.deepEqual(snapshot(), original);
  } finally {
    await monitor.close();
  }
});

test("定期観測の終了は進行中の観測を待ち、次回の巡回と結果の公開を止める", async (t) => {
  const fixture = contentFixture(t);
  const directory = fixture.target.directory;
  const snapshot = seedWorkInterruptionTarget(directory, {
    pid: 42,
    host: "a".repeat(64),
    boot: "100",
    started: "120",
  });
  const original = snapshot();
  const scope = createLocalWorkObservationScope(directory);
  const target = scope()?.targets[0];
  assert.ok(target);
  const [candidate] = await readObservationFixtures(target);
  assert.ok(candidate);
  const pending = deferred<null>();
  let calls = 0;
  let closed = false;
  const monitor = startWorkMonitoring(scope, {
    observe: () => {
      calls++;
      return pending.promise;
    },
    intervalMs: 1,
  });
  try {
    await waitForWorkObservation(() => calls === 1);
    const closing = monitor.close().then(() => {
      closed = true;
    });
    await waitForWorkTimer(20);
    assert.equal(closed, false);
    pending.resolve(null);
    await closing;
    await waitForWorkTimer(20);
    assert.equal(calls, 1);
    assert.equal(monitor.hasInterrupted(candidate), false);
    assert.deepEqual(snapshot(), original);
  } finally {
    pending.resolve(null);
    await monitor.close();
  }
});

test("後続の巡回で中断を検知し、同じ起動元のOS照会はTask間でも重ねない", async (t) => {
  const fixture = contentFixture(t);
  const directory = fixture.target.directory;
  const snapshot = seedWorkInterruptionTarget(directory, {
    pid: 42,
    host: "a".repeat(64),
    boot: "100",
    started: "120",
  });
  const original = snapshot();
  const [taskBytes] = original;
  assert.ok(taskBytes);
  const second = JSON.parse(taskBytes.toString("utf8"));
  second.id = secondWatchedTaskId;
  second.attempts[0].id = "second-attempt";
  const secondTask = path.join(
    directory,
    ".crdd",
    "works",
    "tasks",
    `${secondWatchedTaskId}.json`,
  );
  const secondBytes = `${JSON.stringify(second, null, 2)}\n`;
  fs.writeFileSync(secondTask, secondBytes);
  const scope = createLocalWorkObservationScope(directory);
  const target = scope()?.targets[0];
  assert.ok(target);
  const [candidate, other] = await readObservationFixtures(target);
  assert.ok(candidate);
  assert.ok(other);
  let sweeps = 0;
  let probes = 0;
  const monitor = startWorkMonitoring(
    () => {
      sweeps++;
      return scope();
    },
    {
      observe: async () =>
        ++probes === 1
          ? candidate.process
          : { ...candidate.process, started: null },
      intervalMs: 10,
    },
  );
  try {
    await waitForWorkObservation(
      () =>
        sweeps >= 4 &&
        monitor.hasInterrupted(candidate) &&
        monitor.hasInterrupted(other),
    );
  } finally {
    await monitor.close();
  }
  assert.equal(probes, 2);
  assert.deepEqual(snapshot(), original);
  assert.equal(fs.readFileSync(secondTask, "utf8"), secondBytes);
});

test("WindowsのServerは照会がない起動直後から保存済み試行の中断を見つける", {
  skip: process.platform !== "win32",
}, async (t) => {
  const fixture = contentFixture(t);
  const directory = fixture.target.directory;
  const process = await captureExecutionProcess();
  assert.ok(process);
  const snapshot = seedWorkInterruptionTarget(directory, {
    ...process,
    started: (BigInt(process.started) - 1n).toString(),
  });
  const original = snapshot();
  const target = createLocalWorkObservationScope(directory)()?.targets[0];
  assert.ok(target);
  const [candidate] = await readObservationFixtures(target);
  assert.ok(candidate);
  const runs = createWorkAttemptRuns();
  const server = await startWorkbench({ workingDirectory: directory }, runs);
  try {
    await waitForWorkObservation(() => runs.hasObservedInterruption(candidate));
    assert.deepEqual(snapshot(), original);
  } finally {
    await server.close();
  }
  assert.equal(runs.hasObservedInterruption(candidate), false);
});

test("Queueロックが残っても元の引渡しを保全してServerを閉じる", async (t) => {
  const { target } = contentFixture(t);
  const directory = target.directory;
  const env = {
    ...Object.fromEntries(
      Object.entries(process.env).filter(([name]) => !/^GIT_/iu.test(name)),
    ),
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null",
  };
  const git = (...args: string[]) =>
    execFileSync("git", ["-C", directory, ...args], {
      env,
      stdio: "pipe",
      windowsHide: true,
    });
  git("init", "--quiet", "--template=");
  const gitDirectory = path.join(fs.realpathSync.native(directory), ".git");
  assert.equal(fs.realpathSync.native(gitDirectory), gitDirectory);
  git(
    "config",
    "--file",
    path.join(gitDirectory, "config"),
    "user.email",
    "test@example.invalid",
  );
  const exclude = path.join(gitDirectory, "info", "exclude");
  fs.mkdirSync(path.dirname(exclude), { recursive: true });
  fs.writeFileSync(exclude, "# fixture only\n");
  const repository = getRepository(directory);
  assert.equal(repository.status, "completed");
  const repositoryId = target.manifest.repositoryId;
  const access = resolveLocalWorkAccess(repository.capability, repositoryId);
  assert.ok(access);
  const workspaceId = "direct";
  const created = await executeWorkDefinitionOperation(access, {
    kind: "create",
    definition: {
      kind: "task",
      title: "Queue保全のTask",
      objectiveId: null,
      definition: {
        instruction: "合成試験",
        acceptanceCriteria: ["確認"],
        allowedPaths: ["result.txt"],
        readPaths: [],
      },
    },
  });
  assert.equal(created.status, "created", JSON.stringify(created));
  const taskId = created.id;
  const authority = {
    root: access.root,
    principalId: access.principalId,
    revalidate: access.authorizeWorkWrite,
  };
  const requester = { kind: "local", principalId: access.principalId } as const;
  const admitted = admitAuthorizedWorkAttempt(
    authority,
    { requester, kind: "task", taskId, workspaceId },
    () => true,
  );
  assert.equal(admitted.status, "queued");
  const attempt = { taskId, attemptId: admitted.attemptId };
  const area = path.join(directory, ".crdd");
  const queueFile = path.join(area, "workspaces", workspaceId, "queue.json");
  const taskFile = path.join(area, "works", "tasks", `${taskId}.json`);
  const entered = deferred<{
    handoff: ReturnType<typeof prepareAuthorizedWorkHandoff>;
  }>();
  let authorized = true;
  // 取り出し役の評価だけを差し替え、開始者本人の判定と引渡しは実処理を使う。
  const runs = createWorkAttemptRuns({
    evaluate: async () => async (_reader, received, signal, judge) => {
      assert.equal(received, workspaceId);
      const judged = await judge(requester, signal, { kind: "task", taskId });
      if (judged.status !== "allowed") return { status: "deferred" };
      try {
        const handoff = prepareAuthorizedWorkHandoff(
          {
            ...judged.access,
            revalidate: () => authorized && judged.access.revalidate(),
            confirmWorkspace: () => true,
          },
          workspaceId,
          attempt,
          "standalone",
          signal,
        );
        entered.resolve({ handoff });
        await handoff;
        return { status: "deferred" };
      } finally {
        await judged.release?.();
      }
    },
  });
  const server = await startWorkbench({ workingDirectory: directory }, runs);
  const guard = acquireLock({
    directory: path.join(area, "lock"),
    name: `execution-model.queue.${createHash("sha256").update(workspaceId).digest("hex")}.lock`,
    identity: "fixture-held-queue",
  });
  const deadline = new AbortController();
  try {
    assert.equal(guard.status, "acquired");
    assert.equal(
      runs.wake({
        repositoryId,
        directory,
        workspaceId,
        source: { kind: "local", repository: repository.capability },
      }),
      true,
    );
    const { handoff } = await entered.promise;
    const taskBefore = fs.readFileSync(taskFile);
    const queueBefore = fs.readFileSync(queueFile);
    const [claimed] = JSON.parse(taskBefore.toString("utf8")).attempts;
    assert.equal(claimed.id, attempt.attemptId);
    assert.equal(claimed.state, "dispatching");
    assert.deepEqual(JSON.parse(queueBefore.toString("utf8")), [attempt]);
    const closingStarted = performance.now();
    await Promise.race([
      server.close(),
      waitForWorkTimer(15_000, undefined, { signal: deadline.signal }).then(
        () =>
          assert.fail(
            "Server close did not finish with the Queue lock still held",
          ),
      ),
    ]);
    const closingMs = performance.now() - closingStarted;
    assert.ok(closingMs >= 9_000);
    t.diagnostic(`server.close(): ${closingMs.toFixed(0)} ms`);
    const failed = await handoff;
    assert.equal(failed.status, "unconfirmed");
    assert.deepEqual(failed.item, attempt);
    assert.equal(failed.reference?.generation, claimed.launchGeneration);
    assert.ok(failed.recoveryId);
    const recoveryName = `work-write.t-${taskId}.${failed.recoveryId.slice("work-write.".length)}.json`;
    assert.deepEqual(fs.readdirSync(path.join(area, "recovery")), [
      recoveryName,
    ]);
    const record = JSON.parse(
      fs.readFileSync(path.join(area, "recovery", recoveryName), "utf8"),
    );
    assert.equal(record.locks[0].generation, claimed.launchGeneration);
    assert.deepEqual(record.source, {
      kind: "attempt",
      ...attempt,
      workspaceId,
    });
    assert.equal(guard.lock.assertLive(), true);
    assert.ok(failed.reference);
    assert.equal(
      fs.existsSync(
        path.join(failed.reference.directory, failed.reference.name),
      ),
      true,
    );
    assert.deepEqual(fs.readFileSync(taskFile), taskBefore);
    assert.deepEqual(fs.readFileSync(queueFile), queueBefore);
  } finally {
    deadline.abort();
    authorized = false;
    if (guard.status === "acquired") assert.equal(guard.lock.release(), true);
    await server.close();
  }
});

test("Server起動直後の見回りは要求なしで期限を過ぎた合成の完了証跡だけを整理する", async (t) => {
  const fixture = contentFixture(t);
  const directory = fixture.target.directory;
  const snapshot = seedWorkInterruptionTarget(directory, {
    pid: 42,
    host: "a".repeat(64),
    boot: "100",
    started: "120",
  });
  const before = snapshot();
  const binding = readExecutionStorageBinding(directory);
  assert.ok(binding);
  const recovery = path.join(directory, ".crdd", "recovery");
  fs.mkdirSync(recovery);
  const seed = (id: string, ageDays: number) => {
    const file = path.join(recovery, `work-completion.${id}.json`);
    fs.writeFileSync(
      file,
      `${JSON.stringify(
        {
          binding,
          attempt: {
            taskId: "00000000-0000-4000-8000-000000feed03",
            attemptId: "settled-attempt",
            workspaceId: "direct",
            launchGeneration: "settled-generation",
          },
          completedAt: new Date(
            Date.now() - ageDays * 86_400_000,
          ).toISOString(),
          hostPayloadSha256: "a".repeat(64),
          docker: null,
        },
        null,
        2,
      )}\n`,
    );
    return file;
  };
  // Docker・Hostの削除後、最後の完了証跡を消す手前で止まった状態。
  const expired = seed("OP-000001", 15);
  const recent = seed("OP-000002", 13);
  const pending = seed("OP-000003", 15);
  fs.writeFileSync(`${pending}.pending`, "途中の更新");
  const server = await startWorkbench({ workingDirectory: directory });
  try {
    await waitForWorkObservation(() => !fs.existsSync(expired));
  } finally {
    await server.close();
  }
  assert.deepEqual(fs.readdirSync(recovery).sort(), [
    path.basename(recent),
    path.basename(pending),
    `${path.basename(pending)}.pending`,
  ]);
  assert.deepEqual(snapshot(), before);
  assert.deepEqual(fs.readdirSync(path.join(directory, ".crdd", "lock")), [
    "retained-fixture.lock",
  ]);
});

test("分割定義は単体の現在認可と機密検査を通った値だけを実ファイルへ保存する", async (t) => {
  const directory = createRepositoryTestDirectory(
    "work-definition-authorized-",
  );
  t.after(directory.cleanup);
  const root = directory.path;
  for (const args of [
    ["init", "--quiet", "--template="],
    ["config", "user.name", "CRDD Test"],
    ["config", "user.email", "test@example.invalid"],
  ])
    execFileSync("git", ["-C", root, ...args], {
      stdio: "pipe",
      windowsHide: true,
    });
  const exclude = path.join(root, ".git", "info", "exclude");
  fs.mkdirSync(path.dirname(exclude), { recursive: true });
  const originalExclude = "# fixture only\n";
  fs.writeFileSync(exclude, originalExclude);
  const config = path.join(root, ".crdd", "config");
  const manifest = path.join(config, "repository-manifest.json");
  fs.mkdirSync(config, { recursive: true });
  const manifestValue = {
    schema: "crdd/repository-manifest/v2",
    projectId: "project.fixture",
    repositoryId: "repository.fixture",
    displayName: "Test repository",
    repositoryRole: "development",
    capabilities: ["domain-model", "mcp-server"],
    contextSurfaces: ["crdd-context"],
    externalSendPolicy: null,
  };
  fs.writeFileSync(manifest, JSON.stringify(manifestValue));
  const repo = getRepository(root);
  assert.equal(repo.status, "completed");
  const signal = new AbortController();
  const access = resolveLocalWorkAccess(
    repo.capability,
    manifestValue.repositoryId,
    signal.signal,
  );
  assert.ok(access);
  const works = path.join(root, ".crdd", "works");
  const taskInput = {
    kind: "task",
    title: "作成のTask",
    objectiveId: null,
    definition: {
      instruction: "実装を確認する",
      acceptanceCriteria: ["合格"],
      allowedPaths: ["src/index.ts"],
      readPaths: ["README.md"],
    },
  };
  assert.deepEqual(
    await executeWorkDefinitionOperation(access, {
      kind: "listWorkspaces",
      limit: 20,
    }),
    {
      status: "available",
      value: {
        // 保存先を準備する前も、Directだけは作業領域として存在する。
        workspaces: [{ workspaceId: "direct", name: "Direct" }],
        continuation: null,
      },
    },
  );
  assert.equal(fs.existsSync(works), false);
  assert.equal(fs.readFileSync(exclude, "utf8"), originalExclude);
  for (const definition of [
    {
      ...taskInput.definition,
      instruction: "password=synthetic-fixture-no-credential-123!",
    },
    { ...taskInput.definition, readPaths: [".env"] },
  ]) {
    assert.deepEqual(
      await executeWorkDefinitionOperation(access, {
        kind: "create",
        definition: { ...taskInput, definition },
      }),
      { status: "blocked", reason: "definition_not_permitted" },
    );
  }
  assert.equal(fs.existsSync(works), false);
  assert.equal(fs.readFileSync(exclude, "utf8"), originalExclude);
  const created = await executeWorkDefinitionOperation(access, {
    kind: "create",
    definition: taskInput,
  });
  assert.equal(created.status, "created");
  const task = { ...taskInput, id: created.id };
  const prepared = fs.readFileSync(exclude);
  assert.match(prepared.toString(), /\.crdd\//u);
  const file = path.join(works, "tasks", `${task.id}.json`);
  const queue = path.join(root, ".crdd", "workspaces", "direct", "queue.json");
  assert.deepEqual(JSON.parse(fs.readFileSync(queue, "utf8")), []);
  assert.deepEqual(
    await executeWorkAttemptOperation(access, {
      kind: "admit",
      input: { kind: "task", taskId: task.id, workspaceId: "direct" },
    }),
    { status: "blocked", reason: "workspace_unavailable" },
  );
  fs.writeFileSync(
    path.join(root, "PROJECT_CONTEXT.md"),
    fixtureProjectContext,
  );
  for (const args of [
    ["add", "PROJECT_CONTEXT.md"],
    ["commit", "--quiet", "-m", "fixture"],
  ])
    execFileSync("git", ["-C", root, ...args], {
      stdio: "pipe",
      windowsHide: true,
    });
  const admitted = await executeWorkAttemptOperation(access, {
    kind: "admit",
    input: { kind: "task", taskId: task.id, workspaceId: "direct" },
  });
  assert.equal(admitted.status, "queued");
  const { taskId, attemptId } = admitted;
  assert.deepEqual(JSON.parse(fs.readFileSync(queue, "utf8")), [
    { taskId, attemptId },
  ]);
  assert.deepEqual(
    await executeWorkAttemptOperation(access, {
      kind: "read",
      taskId,
      attemptId,
    }),
    {
      status: "available",
      value: { taskId, attemptId, workspaceId: "direct", state: "accepted" },
    },
  );
  assert.deepEqual(
    await executeWorkAttemptOperation(access, {
      kind: "admit",
      input: { kind: "task", taskId, workspaceId: "direct" },
    }),
    // 単発Taskの再受付は撤去済み。未引渡しの試行が残る間は新しい受付を拒む。
    { status: "blocked", reason: "task_in_use" },
  );
  assert.deepEqual(JSON.parse(fs.readFileSync(queue, "utf8")), [
    { taskId, attemptId },
  ]);
  const expiring = new AbortController();
  const expiringAccess = resolveLocalWorkAccess(
    repo.capability,
    manifestValue.repositoryId,
    expiring.signal,
  );
  assert.ok(expiringAccess);
  const unavailableWorkspace = executeWorkAttemptOperation(expiringAccess, {
    kind: "admit",
    input: { kind: "task", taskId, workspaceId: "not-a-workspace" },
  });
  expiring.abort();
  assert.deepEqual(await unavailableWorkspace, {
    status: "blocked",
    reason: "not_authorized",
  });
  const original = fs.readFileSync(file);
  assert.deepEqual(JSON.parse(original.toString()).definition, task.definition);
  fs.writeFileSync(
    manifest,
    JSON.stringify({ ...manifestValue, displayName: "Replaced" }),
  );
  assert.deepEqual(
    await executeWorkDefinitionOperation(access, {
      kind: "create",
      definition: { ...taskInput, title: "二件目のTask" },
    }),
    { status: "blocked", reason: "not_authorized" },
  );
  assert.deepEqual(fs.readdirSync(path.join(works, "tasks")), [
    `${task.id}.json`,
  ]);
  assert.deepEqual(fs.readFileSync(file), original);
  assert.deepEqual(fs.readFileSync(exclude), prepared);
  fs.writeFileSync(manifest, JSON.stringify(manifestValue));
  // 既定はCoordinatorの評価を使う。起動中の試行を作る区間だけ、評価を試験の代役へ切り替える。
  type EvaluateWorkspace =
    typeof import("@qual-lab/crdd-coordinator").evaluateWorkspaceHead;
  let evaluateOverride: EvaluateWorkspace | undefined;
  const workRuns = createWorkAttemptRuns({
    evaluate: async () => {
      const { evaluateWorkspaceHead } = await import(
        "@qual-lab/crdd-coordinator"
      );
      return (...args) => (evaluateOverride ?? evaluateWorkspaceHead)(...args);
    },
    // 定期の見回りは待機中の試行を本物の評価で取り出す。各ケースは明示のwakeだけで進め、
    // 実行時間による見回りの割込みで受付済みの試行が終端しないようにする。
    sweepIntervalMs: 24 * 60 * 60 * 1000,
  });
  // 指定の試行を一度だけ起動済みとして返し、取り出し役に取消先を持たせる。
  const startOwnedAttempt = (
    owned: Readonly<{ taskId: string; attemptId: string }>,
    principalId: string,
    isCancellable: () => boolean,
    run: (signal: AbortSignal) => Promise<void>,
  ) => {
    const received = deferred<AbortSignal>();
    const completed = deferred<void>();
    let evaluations = 0;
    evaluateOverride = async (_reader, workspaceId, signal) => {
      if (evaluations++ > 0) return { status: "empty" };
      received.resolve(signal);
      return {
        status: "started",
        isCancellable,
        target: { ...owned, workspaceId },
        principalId,
        completion: run(signal)
          .then(() => ({ status: "settled" }) as const)
          .finally(() => {
            evaluateOverride = undefined;
            completed.resolve();
          }),
      };
    };
    assert.equal(
      workRuns.wake({
        repositoryId: manifestValue.repositoryId,
        directory: root,
        workspaceId: "direct",
        source: { kind: "local", repository: repo.capability },
      }),
      true,
    );
    return { signal: received.promise, completed: completed.promise };
  };
  const invokeWorkTool = (name: string, args: object, signal: AbortSignal) =>
    invokeMcpRequest(
      {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name,
          arguments: { repositoryId: manifestValue.repositoryId, ...args },
          _meta: {
            "io.modelcontextprotocol/protocolVersion": "2026-07-28",
            "io.modelcontextprotocol/clientCapabilities": {},
          },
        },
      },
      {
        workAttempts: {
          runs: workRuns,
          repository: { kind: "local", directory: root },
        },
      },
      signal,
    );
  const finishActive = deferred<void>();
  const http = await startWorkbench({ workingDirectory: root }, workRuns);
  const endpoint = `${http.baseUrl}/api/repositories/${manifestValue.repositoryId}`;
  const write = (resource: string, value: unknown, method = "POST") =>
    fetch(`${endpoint}/${resource}`, {
      method,
      headers: { "Content-Type": "application/json", Origin: http.baseUrl },
      body: JSON.stringify(value),
    });
  const expectWorkConflict = async (
    resource: string,
    body: object,
    tool: string,
    args: object,
    status: 409 | 503,
    error: string,
    reason: string,
    records: readonly string[],
  ) => {
    const files = [queue, ...records];
    const readRecords = () =>
      files.map((filename) => fs.readFileSync(filename));
    const before = readRecords();
    const unexpectedDispatch = () => {
      assert.fail("拒否した要求は実行を予約しない");
    };
    const dispatch = t.mock.method(workRuns, "wake", unexpectedDispatch);
    const assertUnchanged = () => {
      assert.equal(dispatch.mock.callCount(), 0);
      assert.deepEqual(readRecords(), before);
    };
    try {
      const response = await write(resource, body);
      const details = { status: "blocked", reason };
      assert.equal(response.status, status, resource);
      assert.equal(
        response.headers.get("Retry-After"),
        status === 503 ? "1" : null,
      );
      assert.deepEqual(await response.json(), { error, details });
      assertUnchanged();
      const result = (await invokeWorkTool(`crdd.${tool}`, args, signal.signal))
        .result as CallToolResult;
      assert.equal(result.isError, true, tool);
      assert.deepEqual(result.structuredContent, details);
      assertUnchanged();
    } finally {
      dispatch.mock.restore();
    }
  };
  const withHeldWorkLock = async (
    kind: "task" | "objective",
    id: string,
    check: () => Promise<void>,
  ) => {
    const key = createHash("sha256").update(id).digest("hex");
    const held = acquireLock({
      directory: path.join(root, ".crdd", "lock"),
      name: `execution-model.${kind}.${key}.lock`,
      identity: "work-contention-transport-fixture",
    });
    assert.equal(held.status, "acquired");
    try {
      await check();
      assert.equal(held.lock.assertLive(), true);
    } finally {
      assert.equal(held.lock.release(), true);
    }
  };
  try {
    const objectivesUrl = `${endpoint}/objectives`;
    const workspaceRegistrations = `${endpoint}/workspaces`;
    const pendingWorkspace = path.join(
      path.dirname(path.dirname(queue)),
      "direct.pending",
    );
    fs.mkdirSync(pendingWorkspace);
    try {
      const unconfirmed = await fetch(workspaceRegistrations);
      assert.equal(unconfirmed.status, 503);
      await unconfirmed.text();
    } finally {
      fs.rmdirSync(pendingWorkspace);
    }
    await t.test(
      "一覧の対象解決後に認可を再確認できないと両入口は詳細を返さない",
      async (caseContext) => {
        const open = fs.openSync;
        const afterResolution = async <T>(run: () => Promise<T>) => {
          let reads = 0;
          const fault = caseContext.mock.method(
            fs,
            "openSync",
            (...args: Parameters<typeof open>) => {
              if (args[0] === manifest && ++reads > 1)
                throw Error("fixture manifest observation lost");
              return open(...args);
            },
          );
          try {
            const result = await run();
            assert.ok(reads >= 2);
            return result;
          } finally {
            fault.mock.restore();
          }
        };
        const rest = await afterResolution(() => fetch(objectivesUrl));
        assert.equal(rest.status, 503);
        assert.deepEqual(await rest.json(), {
          error: "execution_definition_unavailable",
        });
        const tool = (
          await afterResolution(() =>
            invokeWorkTool("crdd.list_objectives", {}, signal.signal),
          )
        ).result as CallToolResult;
        assert.equal(tool.isError, true);
        assert.deepEqual(tool.structuredContent, { status: "unconfirmed" });
      },
    );
    await t.test(
      "RESTとMCPは対象不一致とManifest観測不能を区別する",
      async () => {
        const latest = `tasks/${taskId}/attempts/latest`;
        const wrongId = "repository.other";
        const mismatch = await fetch(
          `${http.baseUrl}/api/repositories/${wrongId}/${latest}`,
        );
        assert.equal(mismatch.status, 403);
        assert.deepEqual(await mismatch.json(), {
          error: "execution_definition_unavailable",
        });
        const denied = await invokeWorkTool(
          "crdd.get_latest_work_attempt",
          { repositoryId: wrongId, taskId },
          signal.signal,
        );
        const rejected = denied.result as CallToolResult;
        assert.equal(rejected.isError, true);
        assert.deepEqual(rejected.structuredContent, {
          status: "blocked",
          reason: "not_authorized",
        });
        const before = fs.readFileSync(manifest);
        try {
          fs.writeFileSync(manifest, "{");
          const unavailable = await fetch(`${endpoint}/${latest}`);
          assert.equal(unavailable.status, 503);
          assert.deepEqual(await unavailable.json(), {
            error: "execution_definition_unavailable",
          });
          const failed = await invokeWorkTool(
            "crdd.get_latest_work_attempt",
            { taskId },
            signal.signal,
          );
          const observation = failed.result as CallToolResult;
          assert.equal(observation.isError, true);
          assert.deepEqual(observation.structuredContent, {
            status: "unconfirmed",
          });
        } finally {
          fs.writeFileSync(manifest, before);
        }
      },
    );
    assert.deepEqual(await (await fetch(workspaceRegistrations)).json(), {
      workspaces: [{ workspaceId: "direct", name: "Direct" }],
      continuation: null,
    });
    const registrationHead = await fetch(workspaceRegistrations, {
      method: "HEAD",
    });
    assert.equal(registrationHead.status, 200);
    assert.equal(await registrationHead.text(), "");
    const invalidCursor = await fetch(
      `${workspaceRegistrations}?cursor=queue-1`,
    );
    assert.equal(invalidCursor.status, 400);
    await invalidCursor.text();
    const workspaceId = "12345678-0000-4000-8000-000000000020";
    const baseBranch = execFileSync(
      "git",
      ["-C", root, "symbolic-ref", "--short", "HEAD"],
      { encoding: "utf8", windowsHide: true },
    ).trim();
    const baseCommit = execFileSync("git", ["-C", root, "rev-parse", "HEAD"], {
      encoding: "utf8",
      windowsHide: true,
    }).trim();
    const workspaceInput = {
      workspaceId,
      name: "調査用の作業領域",
      baseBranch,
      baseCommit,
    };
    await t.test(
      "Workspace登録は分割送信が上限を超えると終端前に413を返す",
      async () => {
        const rejected = await new Promise<{
          status: number | undefined;
          connection: string | undefined;
          body: unknown;
        }>((resolve, reject) => {
          const upload = request(
            workspaceRegistrations,
            {
              method: "POST",
              headers: {
                Origin: http.baseUrl,
                "Content-Type": "application/json",
                "Transfer-Encoding": "chunked",
              },
            },
            (response) => {
              const chunks: Buffer[] = [];
              response.on("data", (chunk: Buffer) => chunks.push(chunk));
              response.on("error", reject);
              response.on("end", () => {
                try {
                  resolve({
                    status: response.statusCode,
                    connection: response.headers.connection,
                    body: JSON.parse(Buffer.concat(chunks).toString("utf8")),
                  });
                } catch (error) {
                  reject(error);
                } finally {
                  upload.destroy();
                }
              });
            },
          );
          upload.on("error", reject);
          upload.setTimeout(5000, () =>
            upload.destroy(new Error("chunked_timeout")),
          );
          const payload = JSON.stringify(workspaceInput);
          upload.write(payload.padEnd(16 * 1024, " "));
          upload.write(" ");
        });
        assert.deepEqual(rejected, {
          status: 413,
          connection: "close",
          body: { error: "request_body_too_large" },
        });
        assert.deepEqual(await (await fetch(workspaceRegistrations)).json(), {
          workspaces: [{ workspaceId: "direct", name: "Direct" }],
          continuation: null,
        });
        assert.equal(
          fs.existsSync(path.join(root, ".crdd", "workspaces", workspaceId)),
          false,
        );
      },
    );
    for (const name of [undefined, "", "x".repeat(129)]) {
      const invalidName = await write("workspaces", {
        ...workspaceInput,
        name,
      });
      assert.equal(invalidName.status, 400);
      await invalidName.text();
    }
    assert.equal(
      fs.existsSync(path.join(root, ".crdd", "workspaces", workspaceId)),
      false,
    );
    const registrationLock = acquireLock({
      directory: path.join(root, ".crdd", "lock"),
      name: `execution-model.workspace-registration.${createHash("sha256").update("repository").digest("hex")}.lock`,
      identity: "workspace-registration-contract",
    });
    assert.equal(registrationLock.status, "acquired");
    try {
      const contention = await write("workspaces", workspaceInput);
      assert.equal(contention.status, 503);
      assert.equal(contention.headers.get("Retry-After"), "1");
      const failure = await contention.json();
      assert.deepEqual(failure, {
        error: "lock_contended",
        details: { status: "blocked", reason: "lock_contended" },
      });
      const tool = (
        await invokeWorkTool(
          "crdd.create_workspace",
          workspaceInput,
          signal.signal,
        )
      ).result as CallToolResult;
      assert.equal(tool.isError, true);
      assert.deepEqual(tool.structuredContent, failure.details);
      assert.equal(
        fs.existsSync(path.join(root, ".crdd", "workspaces", workspaceId)),
        false,
      );
    } finally {
      assert.equal(registrationLock.lock.release(), true);
    }
    const registered = await write("workspaces", workspaceInput);
    assert.equal(registered.status, 201);
    assert.deepEqual(await registered.json(), {
      status: "created",
      workspaceId,
    });
    assert.deepEqual(await (await fetch(workspaceRegistrations)).json(), {
      workspaces: [
        { workspaceId, name: workspaceInput.name },
        { workspaceId: "direct", name: "Direct" },
      ],
      continuation: null,
    });
    const duplicateWorkspace = await write("workspaces", workspaceInput);
    assert.equal(duplicateWorkspace.status, 409);
    assert.equal(duplicateWorkspace.headers.has("Retry-After"), false);
    assert.deepEqual(await duplicateWorkspace.json(), {
      error: "workspace_conflict",
      details: { status: "blocked", reason: "workspace_exists" },
    });
    const item = `workspaces/${workspaceId}`;
    const details = await fetch(`${endpoint}/${item}`);
    assert.equal(details.status, 200);
    assert.deepEqual(await details.json(), {
      workspaceId,
      name: workspaceInput.name,
    });
    const renamed = await write(item, { name: "確認名" }, "PATCH");
    assert.equal(renamed.status, 200);
    assert.deepEqual(await renamed.json(), {
      status: "renamed",
      workspace: { workspaceId, name: "確認名" },
    });
    assert.deepEqual(await (await fetch(`${endpoint}/${item}`)).json(), {
      workspaceId,
      name: "確認名",
    });
    const registeredDirectory = path.join(
      root,
      workspaceWorktreeTarget(workspaceId).relativePath,
    );
    const gitFixture = (directory: string, ...args: string[]) =>
      execFileSync("git", ["-C", directory, ...args], {
        encoding: "utf8",
        windowsHide: true,
      }).trim();
    const fileName = "workspace-change.txt";
    fs.writeFileSync(
      path.join(registeredDirectory, fileName),
      "workspace-committed\n",
    );
    gitFixture(registeredDirectory, "add", fileName);
    gitFixture(
      registeredDirectory,
      "commit",
      "--quiet",
      "-m",
      "workspace fixture",
    );
    const workspaceHead = gitFixture(registeredDirectory, "rev-parse", "HEAD");
    fs.writeFileSync(
      path.join(registeredDirectory, fileName),
      "workspace-uncommitted\n",
    );
    fs.writeFileSync(
      path.join(root, "primary-only.txt"),
      "unrelated-primary\n",
    );
    gitFixture(root, "add", "primary-only.txt");
    gitFixture(root, "commit", "--quiet", "-m", "primary fixture");
    const primaryHead = gitFixture(root, "rev-parse", "HEAD");
    await t.test(
      "登録差分は分岐した正本と作業領域を固定し未コミット変更を分離する",
      async (diffTest) => {
        const direct = `${workspaceRegistrations}/direct`;
        const directPath = path.join(root, "primary-only.txt");
        const originalDirect = fs.readFileSync(directPath);
        const directSignal = new AbortController().signal;
        try {
          fs.writeFileSync(directPath, "unrelated-primary\ndirect-working\n");
          const beforeIndex = gitFixture(
            root,
            "ls-files",
            "--stage",
            "--",
            "primary-only.txt",
          );
          const listed = await fetch(`${direct}/changes`);
          assert.equal(listed.status, 200);
          const directChanges = await listed.json();
          assert.equal(directChanges.workspaceId, "direct");
          assert.equal(directChanges.baseCommit, primaryHead);
          assert.equal(directChanges.head, primaryHead);
          assert.deepEqual(directChanges.committedPaths, []);
          assert.ok(directChanges.workingPaths.includes("primary-only.txt"));
          const listTool = (
            await invokeWorkTool(
              "crdd.list_workspace_changes",
              { workspaceId: "direct" },
              directSignal,
            )
          ).result as CallToolResult;
          assert.equal(listTool.isError, false);
          assert.deepEqual(listTool.structuredContent, directChanges);
          const diff = await fetch(
            `${direct}/diff?comparison=working&path=primary-only.txt`,
          );
          assert.equal(diff.status, 200);
          const directDiff = await diff.json();
          assert.match(directDiff.patch, /\+direct-working/u);
          const diffTool = (
            await invokeWorkTool(
              "crdd.get_workspace_diff",
              {
                workspaceId: "direct",
                comparison: "working",
                path: "primary-only.txt",
              },
              directSignal,
            )
          ).result as CallToolResult;
          assert.equal(diffTool.isError, false);
          assert.deepEqual(diffTool.structuredContent, directDiff);
          const committed = await fetch(
            `${direct}/diff?comparison=committed&path=primary-only.txt`,
          );
          assert.equal(committed.status, 404);
          await committed.text();
          assert.equal(gitFixture(root, "rev-parse", "HEAD"), primaryHead);
          assert.equal(
            gitFixture(root, "ls-files", "--stage", "--", "primary-only.txt"),
            beforeIndex,
          );
          assert.match(fs.readFileSync(directPath, "utf8"), /direct-working/u);
        } finally {
          fs.writeFileSync(directPath, originalDirect);
        }
        assert.throws(
          () =>
            readWorkingChanges(repo.capability, baseCommit, {
              workspaceId,
              expectedHead: primaryHead,
            }),
          /worktree_target_mismatch/u,
        );
        const workspaceUrl = `${workspaceRegistrations}/${workspaceId}`;
        const changesUrl = `${workspaceUrl}/changes`;
        const changes = await fetch(changesUrl);
        assert.equal(changes.status, 200);
        const changesValue = await changes.json();
        assert.deepEqual(changesValue, {
          kind: "changes",
          workspaceId,
          head: workspaceHead,
          primaryHead,
          baseCommit,
          committedPaths: [fileName],
          stagedPaths: [],
          workingPaths: [fileName],
          untrackedPaths: [],
        });
        const inspection = (comparison: string, selected: string) =>
          fetch(
            `${workspaceUrl}/diff?${new URLSearchParams({ comparison, path: selected })}`,
          );
        const committed = await inspection("committed", fileName);
        assert.equal(committed.status, 200);
        const patch = await committed.json();
        assert.equal(patch.baseCommit, baseCommit);
        assert.match(patch.patch, /workspace-committed/u);
        assert.doesNotMatch(
          patch.patch,
          /workspace-uncommitted|unrelated-primary/u,
        );
        const readSignal = new AbortController().signal;
        const mcpChanges = (
          await invokeWorkTool(
            "crdd.list_workspace_changes",
            { workspaceId },
            readSignal,
          )
        ).result as CallToolResult;
        assert.equal(mcpChanges.isError, false);
        assert.deepEqual(mcpChanges.structuredContent, changesValue);
        const mcpDiff = (
          await invokeWorkTool(
            "crdd.get_workspace_diff",
            { workspaceId, path: fileName, comparison: "committed" },
            readSignal,
          )
        ).result as CallToolResult;
        assert.equal(mcpDiff.isError, false);
        assert.deepEqual(mcpDiff.structuredContent, patch);
        gitFixture(root, "worktree", "lock", registeredDirectory);
        try {
          const blocked = await inspection("committed", fileName);
          assert.equal(blocked.status, 503);
          const { details } = await blocked.json();
          assert.deepEqual(details, {
            status: "blocked",
            reason: "workspace_unavailable",
          });
          const blockedTool = (
            await invokeWorkTool(
              "crdd.get_workspace_diff",
              { workspaceId, path: fileName, comparison: "committed" },
              readSignal,
            )
          ).result as CallToolResult;
          assert.equal(blockedTool.isError, true);
          assert.deepEqual(blockedTool.structuredContent, details);
        } finally {
          gitFixture(root, "worktree", "unlock", registeredDirectory);
        }
        const badComparison = await invokeWorkTool(
          "crdd.get_workspace_diff",
          { workspaceId, path: fileName, comparison: "other" },
          readSignal,
        );
        assert.equal(
          isMcpInvalidArguments(badComparison, "crdd.get_workspace_diff"),
          true,
        );
        const working = await inspection("working", fileName);
        assert.equal(working.status, 200);
        const dirtyPatch = await working.json();
        assert.equal(dirtyPatch.baseCommit, workspaceHead);
        assert.match(dirtyPatch.patch, /workspace-uncommitted/u);
        const untrackedPath = path.join(
          registeredDirectory,
          "workspace-untracked.txt",
        );
        fs.writeFileSync(untrackedPath, "staged-new-content\n");
        const read = fs.readFileSync;
        let rawReads = 0;
        const watch = diffTest.mock.method(
          fs,
          "readFileSync",
          (...args: Parameters<typeof read>) => {
            if (typeof args[0] === "string" && args[0] === untrackedPath)
              rawReads++;
            return read(...args);
          },
        );
        try {
          const notTracked = await inspection(
            "working",
            "workspace-untracked.txt",
          );
          assert.equal(notTracked.status, 404);
          await notTracked.text();
          const untrackedMcp = (
            await invokeWorkTool(
              "crdd.get_workspace_diff",
              {
                workspaceId,
                path: "workspace-untracked.txt",
                comparison: "working",
              },
              readSignal,
            )
          ).result as CallToolResult;
          assert.equal(untrackedMcp.isError, true);
          assert.deepEqual(untrackedMcp.structuredContent, {
            status: "missing",
          });
          assert.equal(rawReads, 0);
        } finally {
          watch.mock.restore();
        }
        gitFixture(registeredDirectory, "add", "workspace-untracked.txt");
        const stagedNew = await inspection(
          "working",
          "workspace-untracked.txt",
        );
        assert.equal(stagedNew.status, 200);
        assert.match((await stagedNew.json()).patch, /staged-new-content/u);
        for (const [comparison, selected, wanted] of [
          ["committed", "primary-only.txt", 404],
          ["working", "../primary-only.txt", 400],
          ["working", ".git/config", 400],
          ["working", ".crdd/config/coordinator.json", 400],
          ["working", "a//b", 400],
          ["working", "a/../b", 400],
          ["working", "/a", 400],
        ] as const) {
          const response = await inspection(comparison, selected);
          assert.equal(response.status, wanted);
          await response.text();
        }
        assert.equal(gitFixture(root, "rev-parse", "HEAD"), primaryHead);
        assert.equal(
          gitFixture(registeredDirectory, "rev-parse", "HEAD"),
          workspaceHead,
        );
      },
    );
    await t.test(
      "登録済み作業領域から指定のコミットだけを取り込む",
      async (mergeTest) => {
        const inputSignal = new AbortController().signal;
        for (const input of [
          { sourceCommit: {} },
          { sourceCommit: "short" },
          { sourceCommit: workspaceHead, operationId: "../escape" },
          { sourceCommit: workspaceHead, targetBranch: "../escape" },
          { sourceCommit: workspaceHead, expectedTargetHead: "short" },
          { sourceCommit: workspaceHead, selection: [] },
        ]) {
          const response = await write(
            `workspaces/${workspaceId}/merge`,
            input,
          );
          assert.equal(response.status, 400);
          assert.deepEqual(await response.json(), { error: "invalid_request" });
          assert.equal(
            isMcpInvalidArguments(
              await invokeWorkTool(
                "crdd.merge_workspace",
                { workspaceId, ...input },
                inputSignal,
              ),
              "crdd.merge_workspace",
            ),
            true,
          );
        }
        assert.equal(gitFixture(root, "rev-parse", "HEAD"), primaryHead);
        assert.equal(
          gitFixture(registeredDirectory, "rev-parse", "HEAD"),
          workspaceHead,
        );
        const merge = (sourceCommit: string) =>
          write(`workspaces/${workspaceId}/merge`, {
            sourceCommit,
          });
        const cancelled = await invokeWorkTool(
          "crdd.merge_workspace",
          { workspaceId, sourceCommit: workspaceHead },
          AbortSignal.abort(),
        );
        assert.equal(cancelled.error?.code, -32800);
        assert.equal(gitFixture(root, "rev-parse", "HEAD"), primaryHead);
        const wrongSource = await merge(primaryHead);
        assert.equal(wrongSource.status, 409);
        await wrongSource.text();
        assert.equal(gitFixture(root, "rev-parse", "HEAD"), primaryHead);

        for (const locked of ["direct", workspaceId]) {
          const attempted: unknown = runAuthorizedWorkWorkspaceMutation(
            root,
            locked,
            access.authorizeWorkWrite,
            () =>
              executeWorkspaceRegistrationMutation(access, workspaceId, {
                kind: "merge",
                sourceCommit: workspaceHead,
              }),
          );
          assert.deepEqual(attempted, {
            status: "completed",
            value: { status: "blocked", reason: "workspace_busy" },
          });
          assert.equal(gitFixture(root, "rev-parse", "HEAD"), primaryHead);
        }

        const end = ServerResponse.prototype.end;
        let responseBeforeLoss: { statusCode: number; body: unknown } | null =
          null;
        const loss = mergeTest.mock.method(
          ServerResponse.prototype,
          "end",
          function (this: ServerResponse, ...args: Parameters<typeof end>) {
            const body = args[0];
            if (
              responseBeforeLoss === null &&
              this.req.method === "POST" &&
              typeof body === "string" &&
              body.includes('"status":"merged"')
            ) {
              const value = JSON.parse(body);
              if (
                value.workspaceId === workspaceId &&
                value.sourceCommit === workspaceHead
              ) {
                responseBeforeLoss = {
                  statusCode: this.statusCode,
                  body: value,
                };
                this.destroy();
                return this;
              }
            }
            return Reflect.apply(end, this, args);
          },
        );
        try {
          await assert.rejects(merge(workspaceHead));
        } finally {
          loss.mock.restore();
        }
        const mergedHead = gitFixture(root, "rev-parse", "HEAD");
        assert.deepEqual(responseBeforeLoss, {
          statusCode: 200,
          body: {
            status: "merged",
            head: mergedHead,
            sourceCommit: workspaceHead,
            workspaceId,
          },
        });
        assert.equal(
          gitFixture(root, "show", "-s", "--format=%P", "HEAD"),
          `${primaryHead} ${workspaceHead}`,
        );
        assert.equal(
          fs.existsSync(path.join(root, "workspace-untracked.txt")),
          false,
        );

        const repeated = await merge(workspaceHead);
        assert.equal(repeated.status, 200);
        assert.equal((await repeated.json()).status, "already_integrated");
        assert.equal(gitFixture(root, "rev-parse", "HEAD"), mergedHead);

        const controller = new AbortController();
        const tool = await invokeWorkTool(
          "crdd.merge_workspace",
          { workspaceId, sourceCommit: workspaceHead },
          controller.signal,
        );
        const toolResult = tool.result as CallToolResult;
        assert.equal(toolResult.isError, false);
        assert.deepEqual(toolResult.structuredContent, {
          status: "already_integrated",
          head: gitFixture(root, "rev-parse", "HEAD"),
          sourceCommit: workspaceHead,
          workspaceId,
        });

        const settledHead = gitFixture(root, "rev-parse", "HEAD");
        const failedReleases = new Map<string, string>();
        const rm = fs.rmSync;
        const releaseFault = t.mock.method(
          fs,
          "rmSync",
          (...args: Parameters<typeof rm>) => {
            const file = args[0];
            if (
              typeof file === "string" &&
              path.basename(file).startsWith("execution-model.dispatch.")
            ) {
              const { generation } = JSON.parse(fs.readFileSync(file, "utf8"));
              assert.equal(typeof generation, "string");
              assert.equal(failedReleases.has(file), false);
              failedReleases.set(file, generation);
              throw Error("fixture_merge_dispatch_release_failed");
            }
            return rm(...args);
          },
        );
        const unknown = (() => {
          try {
            return executeWorkspaceRegistrationMutation(access, workspaceId, {
              kind: "merge",
              sourceCommit: workspaceHead,
            });
          } finally {
            releaseFault.mock.restore();
          }
        })();
        assert.deepEqual(unknown, {
          status: "unconfirmed",
          reason: "commit_merge_outcome_unknown",
        });
        assert.equal(failedReleases.size, 2);
        assert.equal(gitFixture(root, "rev-parse", "HEAD"), settledHead);
        assert.equal(
          gitFixture(registeredDirectory, "rev-parse", "HEAD"),
          workspaceHead,
        );
        for (const [file, generation] of failedReleases) {
          assert.equal(
            JSON.parse(fs.readFileSync(file, "utf8")).generation,
            generation,
          );
          rm(file);
        }

        fs.writeFileSync(path.join(root, fileName), "primary-conflict\n");
        gitFixture(
          root,
          "commit",
          "--quiet",
          "-m",
          "primary conflict fixture",
          "--",
          fileName,
        );
        const targetHead = gitFixture(root, "rev-parse", "HEAD");
        gitFixture(
          registeredDirectory,
          "commit",
          "--quiet",
          "-m",
          "isolation conflict fixture",
          "--",
          fileName,
        );
        const sourceHead = gitFixture(registeredDirectory, "rev-parse", "HEAD");
        const conflict = await merge(sourceHead);
        assert.equal(conflict.status, 409);
        assert.equal(
          (await conflict.json()).details.reason,
          "commit_merge_conflict",
        );
        assert.equal(gitFixture(root, "rev-parse", "HEAD"), targetHead);
        assert.equal(gitFixture(root, "rev-parse", "MERGE_HEAD"), sourceHead);
        assert.match(
          gitFixture(root, "ls-files", "--unmerged"),
          /workspace-change\.txt/u,
        );
        const pending = await merge(sourceHead);
        assert.equal(pending.status, 409);
        assert.equal(
          (await pending.json()).details.reason,
          "commit_merge_in_progress",
        );
        assert.equal(gitFixture(root, "rev-parse", "MERGE_HEAD"), sourceHead);
        // 競合解消に専用APIは使わず、通常の公開ステージとコミットで確定する。
        const session = await fetch(`${http.baseUrl}/api/session`);
        assert.equal(session.status, 200);
        const { actionToken } = await session.json();
        assert.match(actionToken, /^[A-Za-z0-9_-]{43}$/u);
        const gitWrite = (resource: string, value: object) =>
          fetch(`${endpoint}/workspaces/direct/${resource}`, {
            method: "POST",
            headers: {
              Origin: http.baseUrl,
              "Content-Type": "application/json",
              "x-crdd-action-token": actionToken,
            },
            body: JSON.stringify(value),
          });
        fs.writeFileSync(path.join(root, fileName), "merge resolved\n");
        const staged = await gitWrite("staging", {
          path: fileName,
        });
        assert.equal(staged.status, 200, await staged.text());
        assert.equal(gitFixture(root, "ls-files", "--unmerged"), "");
        const committed = await gitWrite("commits", {
          message: "resolve merge",
        });
        assert.equal(committed.status, 201, await committed.text());
        const resolvedHead = gitFixture(root, "rev-parse", "HEAD");
        assert.equal(
          gitFixture(root, "show", "-s", "--format=%P", resolvedHead),
          `${targetHead} ${sourceHead}`,
        );
        assert.equal(
          gitFixture(root, "show", `HEAD:${fileName}`),
          "merge resolved",
        );
        assert.equal(
          fs.existsSync(path.join(root, ".git", "MERGE_HEAD")),
          false,
        );
        const resolvedReplay = await merge(sourceHead);
        assert.equal(resolvedReplay.status, 200);
        assert.deepEqual(await resolvedReplay.json(), {
          status: "already_integrated",
          workspaceId,
          sourceCommit: sourceHead,
          head: resolvedHead,
        });
        assert.equal(gitFixture(root, "rev-parse", "HEAD"), resolvedHead);
      },
    );
    const discardWorkspace = (id: string) =>
      fetch(`${workspaceRegistrations}/${id}`, {
        method: "DELETE",
        headers: { Origin: http.baseUrl },
      });
    const rejectedDirect = await discardWorkspace("direct");
    assert.equal(rejectedDirect.status, 400);
    await rejectedDirect.text();
    const withBody = await write(`workspaces/${workspaceId}`, {}, "DELETE");
    assert.equal(withBody.status, 400);
    await withBody.text();
    const discarded = await discardWorkspace(workspaceId);
    assert.equal(discarded.status, 200);
    assert.deepEqual(await discarded.json(), {
      status: "discarded",
      workspaceId,
    });
    const absentWorkspace = await discardWorkspace(workspaceId);
    assert.equal(absentWorkspace.status, 404);
    await absentWorkspace.text();
    assert.deepEqual(await (await fetch(objectivesUrl)).json(), {
      objectives: [],
      continuation: null,
    });
    const { kind: _kind, ...record } = taskInput;
    const objectiveInput = {
      title: "HTTPのObjective",
      definition: { purpose: "確認する", acceptanceCriteria: ["完了"] },
    };
    for (const retired of [{ taskIds: [] }, { dependencies: [] }]) {
      const invalid = { ...objectiveInput, ...retired };
      assert.equal((await write("objectives", invalid)).status, 400);
      assert.equal(
        isMcpInvalidArguments(
          await invokeWorkTool(
            "crdd.create_objective",
            invalid,
            new AbortController().signal,
          ),
          "crdd.create_objective",
        ),
        true,
      );
    }
    const objectiveCreated = await write("objectives", objectiveInput);
    assert.equal(objectiveCreated.status, 201);
    const objective = {
      ...objectiveInput,
      id: (await objectiveCreated.json()).id as string,
    };
    const draftInput = {
      ...record,
      title: "HTTPのTask",
      objectiveId: objective.id,
    };
    const created = await write("tasks", draftInput);
    assert.equal(created.status, 201);
    const draft = { ...draftInput, id: (await created.json()).id as string };
    assert.match(draft.id, /^[a-f0-9-]{36}$/u);
    const location = `/api/repositories/${manifestValue.repositoryId}/tasks/${draft.id}`;
    assert.equal(created.headers.get("Location"), location);
    await t.test(
      "Task一覧は所属だけをID順に返し、MCPとページを共有する",
      async (t) => {
        const tasksUrl = `${http.baseUrl}/api/repositories/${manifestValue.repositoryId}/tasks`;
        for (const id of [
          "00000000-0000-4000-8000-000000feed04",
          "ffffffff-ffff-4fff-bfff-ffffffffffff",
        ]) {
          const draftFile = path.join(works, "tasks", `${id}.json.pending`);
          fs.writeFileSync(draftFile, "{", { flag: "wx" });
          t.after(() => fs.unlinkSync(draftFile));
        }
        const visibleTasks = [
          {
            taskId: draft.id,
            title: draft.title,
            objectiveId: draft.objectiveId,
          },
          { taskId: task.id, title: task.title, objectiveId: null },
        ].sort((a, b) => a.taskId.localeCompare(b.taskId));
        const first = {
          tasks: [visibleTasks[0]],
          continuation: visibleTasks[0]?.taskId,
        };
        const read = await fetch(`${tasksUrl}?limit=1`);
        assert.equal(read.status, 200);
        assert.deepEqual(await read.json(), first);
        const tool = await invokeWorkTool(
          "crdd.list_tasks",
          { limit: 1 },
          new AbortController().signal,
        );
        assert.equal((tool.result as CallToolResult).isError, false);
        assert.deepEqual(
          (tool.result as CallToolResult).structuredContent,
          first,
        );
        const remaining = await fetch(
          `${tasksUrl}?limit=1&cursor=${first.continuation}`,
        );
        assert.deepEqual(await remaining.json(), {
          tasks: [visibleTasks[1]],
          continuation: null,
        });
        const head = await fetch(`${tasksUrl}?limit=1`, { method: "HEAD" });
        assert.equal(head.status, 200);
        assert.equal(await head.text(), "");
        assert.equal((await fetch(`${tasksUrl}?limit=51`)).status, 400);
        const confirmed = path.join(works, "tasks", `${draft.id}.json`);
        const original = fs.readFileSync(confirmed);
        const pending = `${confirmed}.pending`;
        fs.writeFileSync(pending, "{}", { flag: "wx" });
        try {
          const visible = await fetch(`${tasksUrl}?limit=1`);
          assert.equal(visible.status, 200);
          assert.deepEqual(await visible.json(), first);
          fs.writeFileSync(confirmed, "{");
          const unavailable = await fetch(`${tasksUrl}?limit=1`);
          assert.equal(unavailable.status, 503);
          const failure = await unavailable.json();
          assert.deepEqual(failure, {
            error: "execution_definition_unavailable",
            details: { status: "blocked", reason: "storage_unavailable" },
          });
          const blockedTool = (
            await invokeWorkTool(
              "crdd.list_tasks",
              { limit: 1 },
              new AbortController().signal,
            )
          ).result as CallToolResult;
          assert.equal(blockedTool.isError, true);
          assert.deepEqual(blockedTool.structuredContent, failure.details);
        } finally {
          fs.writeFileSync(confirmed, original);
          fs.rmSync(pending);
        }
      },
    );
    const suppliedId = await write("tasks", draft);
    assert.equal(suppliedId.status, 400);
    await suppliedId.text();
    const invalid = await write("tasks", { ...draft, kind: "objective" });
    assert.equal(invalid.status, 400);
    await invalid.text();
    assert.deepEqual(
      (await (await fetch(`${objectivesUrl}/${objective.id}`)).json()).taskIds,
      [draft.id],
    );
    await t.test(
      "ObjectiveのMilestoneで自身と所属TaskをRESTとMCPで絞り込む",
      async () => {
        const milestoneId = "Phase1";
        const call = async (name: string, args: object) =>
          (await invokeWorkTool(`crdd.${name}`, args, signal.signal))
            .result as CallToolResult;
        const list = async (
          resource: "objectives" | "tasks",
          filter?: string,
        ) => {
          const params = new URLSearchParams({ limit: "1" });
          if (filter !== undefined) params.set("milestoneId", filter);
          const response = await fetch(`${endpoint}/${resource}?${params}`);
          assert.equal(response.status, 200);
          const result = await response.json();
          const tool = await call(`list_${resource}`, {
            limit: 1,
            ...(filter !== undefined && { milestoneId: filter }),
          });
          assert.equal(tool.isError, false);
          assert.deepEqual(tool.structuredContent, result);
          return result;
        };
        const update = async (resource: string, value: string | null) => {
          const response = await write(
            resource,
            { definition: { milestoneId: value } },
            "PATCH",
          );
          assert.deepEqual(
            { status: response.status, body: await response.json() },
            { status: 200, body: { id: resource.split("/")[1] } },
          );
        };
        try {
          const taskFile = path.join(works, "tasks", `${draft.id}.json`);
          const originalTaskBytes = fs.readFileSync(taskFile);
          await update(`objectives/${objective.id}`, milestoneId);
          assert.equal(
            (await list("objectives", milestoneId)).objectives[0].objectiveId,
            objective.id,
          );
          assert.deepEqual(await list("objectives", "none"), {
            objectives: [],
            continuation: null,
          });
          const invalidDraft = {
            ...draftInput,
            title: "Task単独のマイルストーン",
            definition: { ...draft.definition, milestoneId },
          };
          assert.equal((await write("tasks", invalidDraft)).status, 400);
          assert.equal((await call("create_task", invalidDraft)).isError, true);
          const invalidUpdate = await call("update_task", {
            taskId: draft.id,
            definition: { milestoneId },
          });
          assert.equal(invalidUpdate.isError, true);
          assert.equal(
            (
              await write(
                `tasks/${draft.id}`,
                { definition: { milestoneId } },
                "PATCH",
              )
            ).status,
            400,
          );
          const item = await (
            await fetch(`${endpoint}/tasks/${draft.id}`)
          ).json();
          assert.equal(Object.hasOwn(item, "milestoneId"), false);
          assert.equal(Object.hasOwn(item.definition, "milestoneId"), false);
          assert.deepEqual(
            (await call("get_task", { taskId: draft.id })).structuredContent,
            item,
          );
          assert.deepEqual(fs.readFileSync(taskFile), originalTaskBytes);
          assert.deepEqual(await list("tasks", milestoneId), {
            tasks: [
              {
                taskId: draft.id,
                title: draft.title,
                objectiveId: objective.id,
              },
            ],
            continuation: null,
          });
          await update(`objectives/${objective.id}`, "Stage1");
          assert.deepEqual(await list("tasks", milestoneId), {
            tasks: [],
            continuation: null,
          });
          assert.deepEqual(await list("tasks", "Stage1"), {
            tasks: [
              {
                taskId: draft.id,
                title: draft.title,
                objectiveId: objective.id,
              },
            ],
            continuation: null,
          });
          assert.deepEqual(fs.readFileSync(taskFile), originalTaskBytes);
          assert.equal((await list("tasks", "none")).tasks[0].taskId, task.id);
          const firstTaskId = [task.id, draft.id].sort()[0];
          assert.equal((await list("tasks")).continuation, firstTaskId);
          const inconsistentTask = `${JSON.stringify({ ...JSON.parse(originalTaskBytes.toString("utf8")), milestoneId }, null, 2)}\n`;
          fs.writeFileSync(taskFile, inconsistentTask);
          try {
            const read = await fetch(`${endpoint}/tasks/${draft.id}`);
            assert.equal(read.status, 503);
            await read.body?.cancel();
            const patch = await write(
              `tasks/${draft.id}`,
              { definition: { instruction: "版IDを引き継がない" } },
              "PATCH",
            );
            assert.equal(patch.status, 503);
            await patch.body?.cancel();
            const tool = await call("get_task", { taskId: draft.id });
            assert.equal(tool.isError, true);
            assert.equal(fs.readFileSync(taskFile, "utf8"), inconsistentTask);
          } finally {
            fs.writeFileSync(taskFile, originalTaskBytes);
          }
          const pending = path.join(
            works,
            "objectives",
            `${objective.id}.json.pending`,
          );
          fs.writeFileSync(pending, "{}", { flag: "wx" });
          try {
            assert.equal((await list("tasks")).continuation, firstTaskId);
            assert.equal(
              (await list("tasks", "none")).tasks[0].taskId,
              task.id,
            );
            assert.deepEqual(await list("tasks", "Stage1"), {
              tasks: [
                {
                  taskId: draft.id,
                  title: draft.title,
                  objectiveId: objective.id,
                },
              ],
              continuation: null,
            });
            const response = await fetch(`${objectivesUrl}/${objective.id}`);
            assert.equal(response.status, 200);
            const confirmed = await response.json();
            assert.equal(confirmed.definition.milestoneId, "Stage1");
            assert.deepEqual(confirmed.availableActions, []);
            const tool = await call("get_objective", {
              objectiveId: objective.id,
            });
            assert.equal(tool.isError, false);
            assert.deepEqual(tool.structuredContent, confirmed);
            assert.equal(fs.readFileSync(pending, "utf8"), "{}");
          } finally {
            fs.unlinkSync(pending);
          }
          for (const resource of ["objectives", "tasks"]) {
            assert.equal(
              (await fetch(`${endpoint}/${resource}?milestoneId=current`))
                .status,
              400,
            );
            const invalid = await call(`list_${resource}`, {
              milestoneId: "current",
            });
            assert.equal(invalid.isError, true);
            assert.deepEqual(invalid.content, [
              { type: "text", text: "Invalid arguments" },
            ]);
          }
        } finally {
          await update(`objectives/${objective.id}`, null);
        }
        assert.equal(
          (await list("tasks", "none")).tasks[0].taskId,
          [task.id, draft.id].sort()[0],
        );
      },
    );
    assert.deepEqual(await (await fetch(objectivesUrl)).json(), {
      objectives: [
        {
          objectiveId: draft.objectiveId,
          title: objective.title,
          coordinationState: "idle",
          workspaceId: null,
        },
      ],
      continuation: null,
    });
    const objectiveHead = await fetch(objectivesUrl, { method: "HEAD" });
    assert.equal(objectiveHead.status, 200);
    assert.equal(await objectiveHead.text(), "");
    for (const query of [
      "limit=0",
      "limit=51",
      "cursor=",
      "limit=2&limit=3",
      "queueId=other",
    ]) {
      assert.equal((await fetch(`${objectivesUrl}?${query}`)).status, 400);
    }
    const read = await fetch(`${http.baseUrl}${location}`);
    assert.equal(read.status, 200);
    assert.deepEqual(await read.json(), {
      kind: "task",
      ...draft,
      availableActions: ["start", "rename", "update", "delete"],
    });
    await t.test(
      "Taskの応答公開前に書込み権限を失っても定義は返す",
      async () => {
        let canStart = true;
        const publish = await prepareWorkDefinitionReply(
          { ...access, canOfferWorkActions: () => canStart },
          { kind: "read", resource: "task", id: draft.id },
          manifestValue.repositoryId,
          workRuns,
        );
        const value = { kind: "task", ...draft };
        assert.deepEqual(publish(), {
          status: "available",
          value: {
            ...value,
            availableActions: ["start", "rename", "update", "delete"],
          },
        });
        canStart = false;
        assert.deepEqual(publish(), {
          status: "available",
          value: { ...value, availableActions: [] },
        });
      },
    );
    const head = await fetch(`${http.baseUrl}${location}`, { method: "HEAD" });
    assert.equal(head.status, 200);
    assert.equal(await head.text(), "");
    const observed = await fetch(`${endpoint}/objectives/${objective.id}`);
    assert.deepEqual(await observed.json(), {
      kind: "objective",
      ...objective,
      taskIds: [draft.id],
      dependencies: [],
      availableActions: ["rename", "update", "delete"],
    });
    await t.test(
      "定義の部分更新はRESTとMCPで共通で、試行中の定義は変更しない",
      async () => {
        const taskPatch = { instruction: "部分更新した指示" };
        const updated = await write(
          `tasks/${draft.id}`,
          { definition: taskPatch },
          "PATCH",
        );
        assert.equal(updated.status, 200);
        assert.deepEqual(await updated.json(), { id: draft.id });
        assert.deepEqual(
          await (await fetch(`${endpoint}/tasks/${draft.id}`)).json(),
          {
            kind: "task",
            ...draft,
            definition: { ...draft.definition, ...taskPatch },
            availableActions: ["start", "rename", "update", "delete"],
          },
        );
        const objectivePatch = { purpose: "部分更新した目的" };
        const objectiveUpdate = (
          await invokeWorkTool(
            "crdd.update_objective",
            { objectiveId: objective.id, definition: objectivePatch },
            new AbortController().signal,
          )
        ).result as CallToolResult;
        assert.equal(objectiveUpdate.isError, false);
        assert.deepEqual(objectiveUpdate.structuredContent, {
          id: objective.id,
        });
        assert.deepEqual(
          await (await fetch(`${endpoint}/objectives/${objective.id}`)).json(),
          {
            kind: "objective",
            ...objective,
            taskIds: [draft.id],
            dependencies: [],
            definition: { ...objective.definition, ...objectivePatch },
            availableActions: ["rename", "update", "delete"],
          },
        );
        const saved = fs.readFileSync(file);
        const inUse = await write(
          `tasks/${taskId}`,
          { definition: taskPatch },
          "PATCH",
        );
        assert.equal(inUse.status, 409);
        const refusal = await inUse.json();
        assert.deepEqual(refusal, {
          error: "work_definition_conflict",
          details: { status: "blocked", reason: "definition_in_use" },
        });
        const inUseMcp = (
          await invokeWorkTool(
            "crdd.update_task",
            { taskId, definition: taskPatch },
            new AbortController().signal,
          )
        ).result as CallToolResult;
        assert.equal(inUseMcp.isError, true);
        assert.deepEqual(inUseMcp.structuredContent, refusal.details);
        assert.deepEqual(fs.readFileSync(file), saved);
        const current = await (
          await fetch(`${endpoint}/tasks/${taskId}`)
        ).json();
        assert.deepEqual(current.availableActions, ["rename"]);
        const currentMcp = (
          await invokeWorkTool(
            "crdd.get_task",
            { taskId },
            new AbortController().signal,
          )
        ).result as CallToolResult;
        assert.equal(currentMcp.isError, false);
        assert.deepEqual(currentMcp.structuredContent, current);
        const renamed = await write(
          `tasks/${taskId}`,
          { title: "試行中の表示名変更" },
          "PATCH",
        );
        assert.equal(renamed.status, 200);
        assert.deepEqual(await renamed.json(), { id: taskId });
        const renamedRecord = JSON.parse(fs.readFileSync(file, "utf8"));
        assert.deepEqual(renamedRecord, {
          ...JSON.parse(saved.toString()),
          title: "試行中の表示名変更",
        });
        assert.equal(
          (await write(`tasks/${taskId}`, { title: current.title }, "PATCH"))
            .status,
          200,
        );
        assert.equal(
          (await write(`tasks/${draft.id}`, { definition: {} }, "PATCH"))
            .status,
          400,
        );
        assert.equal(
          (
            await write(
              `tasks/${draft.id}`,
              { definition: { objectiveId: "replacement" } },
              "PATCH",
            )
          ).status,
          400,
        );
      },
    );
    await t.test(
      "分割定義の削除はRESTとMCPで同じ対象と拒否を使う",
      async (deletionTest) => {
        const remove = (resource: string) =>
          fetch(`${endpoint}/${resource}`, {
            method: "DELETE",
            headers: { Origin: http.baseUrl },
          });
        const signal = new AbortController().signal;
        const dependentResponse = await write("tasks", {
          ...draftInput,
          title: "依存元Task",
          requires: [draft.id],
        });
        assert.equal(dependentResponse.status, 201);
        const dependent = await dependentResponse.json();
        assert.deepEqual(
          (await (await fetch(`${endpoint}/tasks/${draft.id}`)).json())
            .availableActions,
          ["start", "rename", "update"],
        );
        const refusal = await remove(`tasks/${draft.id}`);
        assert.equal(refusal.status, 409);
        const { details } = await refusal.json();
        const refused = (
          await invokeWorkTool("crdd.delete_task", { taskId: draft.id }, signal)
        ).result as CallToolResult;
        assert.equal(refused.isError, true);
        assert.deepEqual(refused.structuredContent, details);
        assert.deepEqual(details, {
          status: "blocked",
          reason: "definition_referenced",
        });
        assert.equal((await remove(`tasks/${dependent.id}`)).status, 200);

        const looseResponse = await write("tasks", {
          ...record,
          title: "削除する単発Task",
        });
        assert.equal(looseResponse.status, 201);
        const loose = await looseResponse.json();
        assert.equal(
          (await write(`tasks/${loose.id}`, {}, "DELETE")).status,
          400,
        );
        const deletedTask = (
          await invokeWorkTool("crdd.delete_task", { taskId: loose.id }, signal)
        ).result as CallToolResult;
        assert.equal(deletedTask.isError, false);
        assert.deepEqual(deletedTask.structuredContent, { id: loose.id });
        assert.equal(
          fs.existsSync(path.join(works, "tasks", `${loose.id}.json`)),
          false,
        );
        assert.equal((await remove(`tasks/${loose.id}`)).status, 404);

        const createLeaf = async () => {
          const response = await write("objectives", {
            ...objectiveInput,
            title: "削除するObjective",
          });
          assert.equal(response.status, 201);
          return (await response.json()).id as string;
        };
        const createMember = async (objectiveId: string) => {
          const response = await write("tasks", {
            ...record,
            title: "削除する所属Task",
            objectiveId,
          });
          assert.equal(response.status, 201);
          return (await response.json()).id as string;
        };
        let leafId = await createLeaf();
        let memberId = await createMember(leafId);
        const deletedMember = (
          await invokeWorkTool("crdd.delete_task", { taskId: memberId }, signal)
        ).result as CallToolResult;
        assert.equal(deletedMember.isError, false);
        assert.deepEqual(deletedMember.structuredContent, { id: memberId });
        const remaining = await (
          await fetch(`${endpoint}/objectives/${leafId}`)
        ).json();
        assert.deepEqual(remaining.taskIds, []);
        memberId = await createMember(leafId);
        const deletedObjective = await remove(`objectives/${leafId}`);
        assert.equal(deletedObjective.status, 200);
        assert.deepEqual(await deletedObjective.json(), { id: leafId });
        const leafPath = (id: string) =>
          path.join(works, "objectives", `${id}.json`);
        assert.equal(fs.existsSync(leafPath(leafId)), false);
        assert.equal(
          fs.existsSync(path.join(works, "tasks", `${memberId}.json`)),
          false,
        );

        leafId = await createLeaf();
        memberId = await createMember(leafId);
        const leafFile = leafPath(leafId);
        const rename = fs.renameSync;
        const notification = deletionTest.mock.method(
          fs,
          "renameSync",
          (from: fs.PathLike, to: fs.PathLike) => {
            rename(from, to);
            if (from === `${leafFile}.pending` && to === leafFile)
              throw Error("fixture_deletion_publication_acknowledgement_lost");
          },
        );
        try {
          const response = await remove(`objectives/${leafId}`);
          assert.equal(response.status, 503);
          const failed = await response.json();
          assert.equal(failed.details.status, "unconfirmed");
        } finally {
          notification.mock.restore();
        }
        assert.equal(
          fs.existsSync(path.join(works, "tasks", `${memberId}.json`)),
          true,
        );
        const objectivePage = await (
          await fetch(`${endpoint}/objectives`)
        ).json();
        assert.deepEqual(
          objectivePage.objectives.find(
            ({ objectiveId }: { objectiveId: string }) =>
              objectiveId === leafId,
          ),
          { objectiveId: leafId, title: "削除するObjective", deleting: true },
        );
        let maySeeDeletion = true;
        const publishObjectives = await prepareWorkDefinitionReply(
          { ...access, canOfferWorkActions: () => maySeeDeletion },
          { kind: "list", limit: 50 },
          manifestValue.repositoryId,
          workRuns,
        );
        assert.deepEqual(publishObjectives(), {
          status: "available",
          value: objectivePage,
        });
        maySeeDeletion = false;
        assert.deepEqual(publishObjectives(), {
          status: "blocked",
          reason: "not_authorized",
        });
        const resumed = (
          await invokeWorkTool(
            "crdd.delete_objective",
            { objectiveId: leafId },
            signal,
          )
        ).result as CallToolResult;
        assert.equal(resumed.isError, false);
        assert.deepEqual(resumed.structuredContent, { id: leafId });
        assert.equal(fs.existsSync(leafFile), false);
        const nextLeaf = await createLeaf();
        assert.notEqual(nextLeaf, leafId);
        const nextMember = await createMember(nextLeaf);
        assert.equal((await remove(`objectives/${leafId}`)).status, 404);
        assert.equal(
          fs.existsSync(path.join(works, "tasks", `${nextMember}.json`)),
          true,
        );
        assert.equal((await remove(`objectives/${nextLeaf}`)).status, 200);
      },
    );
    const missingWorkId = "00000000-0000-4000-8000-000000feed05";
    const missing = await fetch(`${endpoint}/tasks/${missingWorkId}`);
    assert.equal(missing.status, 404);
    await missing.text();
    const attemptUrl = `${endpoint}/tasks/${taskId}/attempts/${attemptId}`;
    const queueBefore = fs.readFileSync(queue);
    fs.renameSync(queue, `${queue}.retained`);
    try {
      const attempt = await fetch(attemptUrl);
      assert.equal(attempt.status, 200);
      assert.deepEqual(await attempt.json(), {
        taskId,
        attemptId,
        workspaceId: "direct",
        availableActions: ["cancel"],
        state: "accepted",
      });
      assert.equal(fs.existsSync(queue), false);
    } finally {
      fs.renameSync(`${queue}.retained`, queue);
    }
    const attemptHead = await fetch(attemptUrl, { method: "HEAD" });
    assert.equal(attemptHead.status, 200);
    assert.equal(await attemptHead.text(), "");
    await t.test(
      "中断観測はHTTPとMCPで一致し、試行・Queue・実行枠を変更しない",
      {
        skip: process.platform !== "win32",
      },
      async (caseContext) => {
        const owner = await captureExecutionProcess();
        assert.ok(owner);
        const reusedPid = {
          ...owner,
          started: (BigInt(owner.started) - 1n).toString(),
        };
        const lockDirectory = path.join(root, ".crdd", "lock");
        const locks = fs.readdirSync(lockDirectory);
        const original = fs.readFileSync(file);
        const taskDocument = JSON.parse(original.toString()) as {
          attempts: { id: string }[];
        };
        const memberFile = path.join(works, "tasks", `${draft.id}.json`);
        const objectiveFile = path.join(
          works,
          "objectives",
          `${objective.id}.json`,
        );
        const originalMember = fs.readFileSync(memberFile);
        const originalObjective = fs.readFileSync(objectiveFile);
        const toolSignal = new AbortController().signal;
        const encodeFixture = (document: object) =>
          `${JSON.stringify(document, null, 2)}\n`;
        const base = {
          taskId,
          attemptId,
          workspaceId: "direct",
          availableActions: [],
          state: "dispatching",
        };
        try {
          const setProcess = (launchProcess: typeof owner) => {
            fs.writeFileSync(
              file,
              encodeFixture({
                ...taskDocument,
                attempts: taskDocument.attempts.map((attempt) =>
                  attempt.id === attemptId
                    ? {
                        ...attempt,
                        state: "dispatching",
                        launchGeneration: "fixture-launch",
                        launchProcess,
                      }
                    : attempt,
                ),
              }),
            );
          };
          setProcess(owner);
          assert.deepEqual(await (await fetch(attemptUrl)).json(), base);
          setProcess({
            ...reusedPid,
            host:
              owner.host === "0".repeat(64) ? "1".repeat(64) : "0".repeat(64),
          });
          assert.deepEqual(await (await fetch(attemptUrl)).json(), base);
          setProcess(reusedPid);
          const saved = fs.readFileSync(file);
          const expected = { ...base, executionObservation: "interrupted" };
          for (const [resource, tool, arguments_] of [
            [attemptUrl, "crdd.get_work_attempt", { taskId, attemptId }],
            [
              `${endpoint}/tasks/${taskId}/attempts/latest`,
              "crdd.get_latest_work_attempt",
              { taskId },
            ],
          ] as const) {
            const response = await fetch(resource);
            assert.equal(response.status, 200);
            assert.deepEqual(await response.json(), expected);
            const mcp = (await invokeWorkTool(tool, arguments_, toolSignal))
              .result as CallToolResult;
            assert.equal(mcp.isError, false);
            assert.deepEqual(mcp.structuredContent, expected);
          }
          let reads = 0;
          const open = fs.openSync;
          const replacement = caseContext.mock.method(
            fs,
            "openSync",
            (...args: Parameters<typeof open>) => {
              if (args[0] === file && args[1] === "r" && ++reads === 2) {
                fs.writeFileSync(
                  file,
                  saved.toString().replace('"fixture-launch"', '"new-launch"'),
                );
              }
              return open(...args);
            },
          );
          try {
            assert.deepEqual(await (await fetch(attemptUrl)).json(), base);
            assert.ok(reads >= 2);
          } finally {
            replacement.mock.restore();
            fs.writeFileSync(file, saved);
          }
          const first = { taskId: draft.id, attemptId: "interrupted-member" };
          fs.writeFileSync(
            objectiveFile,
            encodeFixture({
              ...JSON.parse(originalObjective.toString()),
              state: "running",
              workspaceId: "direct",
              first,
            }),
          );
          fs.writeFileSync(
            memberFile,
            encodeFixture({
              ...JSON.parse(originalMember.toString()),
              attempts: [
                {
                  id: first.attemptId,
                  origin: "objective",
                  coordination: first,
                  state: "dispatching",
                  workspaceId: "direct",
                  launchGeneration: "fixture-objective-launch",
                  launchProcess: reusedPid,
                },
              ],
            }),
          );
          const savedMember = fs.readFileSync(memberFile);
          const progress = await fetch(
            `${endpoint}/objectives/${objective.id}/progress`,
          );
          assert.equal(progress.status, 200);
          const value = await progress.json();
          assert.deepEqual(value.availableActions, ["rename", "pause"]);
          assert.deepEqual(value.tasks, [
            {
              taskId: first.taskId,
              title: draft.title,
              attempt: {
                attemptId: first.attemptId,
                state: "dispatching",
                executionObservation: "interrupted",
              },
            },
          ]);
          const result = (
            await invokeWorkTool(
              "crdd.get_objective_progress",
              { objectiveId: objective.id },
              toolSignal,
            )
          ).result as CallToolResult;
          assert.equal(result.isError, false);
          assert.deepEqual(result.structuredContent, value);
          assert.deepEqual(fs.readFileSync(file), saved);
          assert.deepEqual(fs.readFileSync(memberFile), savedMember);
          assert.deepEqual(fs.readFileSync(queue), queueBefore);
          assert.deepEqual(fs.readdirSync(lockDirectory), locks);
          const closed = JSON.parse(saved.toString()) as typeof taskDocument;
          fs.writeFileSync(
            file,
            encodeFixture({
              ...closed,
              attempts: closed.attempts.map((attempt) =>
                attempt.id === attemptId
                  ? { ...attempt, state: "terminal", outcome: "interrupted" }
                  : attempt,
              ),
            }),
          );
          const terminal = {
            ...base,
            state: "terminal",
            outcome: "interrupted",
          };
          const response = await fetch(attemptUrl);
          assert.equal(response.status, 200);
          assert.deepEqual(await response.json(), terminal);
          const mcp = (
            await invokeWorkTool(
              "crdd.get_work_attempt",
              { taskId, attemptId },
              toolSignal,
            )
          ).result as CallToolResult;
          assert.equal(mcp.isError, false);
          assert.deepEqual(mcp.structuredContent, terminal);
          assert.deepEqual(fs.readFileSync(queue), queueBefore);
        } finally {
          fs.writeFileSync(file, original);
          fs.writeFileSync(memberFile, originalMember);
          fs.writeFileSync(objectiveFile, originalObjective);
        }
      },
    );
    const unrelatedAttempt = await fetch(
      `${endpoint}/tasks/${draft.id}/attempts/${attemptId}`,
    );
    assert.equal(unrelatedAttempt.status, 404);
    assert.deepEqual(await unrelatedAttempt.json(), {
      error: "work_attempt_not_found",
    });
    const invalidAttempt = await fetch(
      `${endpoint}/tasks/${taskId}/attempts/$invalid`,
    );
    assert.equal(invalidAttempt.status, 400);
    assert.deepEqual(await invalidAttempt.json(), { error: "invalid_request" });
    assert.equal((await fetch(`${attemptUrl}?queueId=old`)).status, 400);
    const definitionBefore = fs.readFileSync(file);
    const confirmedAttempt = await (await fetch(attemptUrl)).json();
    fs.writeFileSync(`${file}.pending`, "unconfirmed");
    try {
      const visible = await fetch(attemptUrl);
      assert.equal(visible.status, 200);
      assert.deepEqual(await visible.json(), confirmedAttempt);
      const tool = (
        await invokeWorkTool(
          "crdd.get_work_attempt",
          { taskId, attemptId },
          signal.signal,
        )
      ).result as CallToolResult;
      assert.equal(tool.isError, false);
      assert.deepEqual(tool.structuredContent, confirmedAttempt);
      assert.deepEqual(fs.readFileSync(file), definitionBefore);
      assert.deepEqual(fs.readFileSync(queue), queueBefore);
    } finally {
      fs.unlinkSync(`${file}.pending`);
    }
    const open = fs.openSync;
    let taskReadFailures = 0;
    const unreadableTask = t.mock.method(
      fs,
      "openSync",
      (...args: Parameters<typeof open>) => {
        if (args[0] === file) {
          taskReadFailures++;
          throw Error("fixture current task read unavailable");
        }
        return open(...args);
      },
    );
    try {
      const unavailable = await fetch(attemptUrl);
      assert.equal(unavailable.status, 503);
      assert.deepEqual(await unavailable.json(), {
        error: "execution_definition_unavailable",
        details: { status: "blocked", reason: "storage_unavailable" },
      });
      assert.ok(taskReadFailures > 0);
    } finally {
      unreadableTask.mock.restore();
    }
    assert.deepEqual(fs.readFileSync(file), definitionBefore);
    assert.deepEqual(await (await fetch(attemptUrl)).json(), confirmedAttempt);
    const executionAccess = resolveLocalWorkAccess(
      repo.capability,
      manifestValue.repositoryId,
      signal.signal,
    );
    assert.ok(executionAccess);
    const cancelResource = (id: string) =>
      `tasks/${taskId}/attempts/${id}/cancel`;
    const attemptConflict = (
      action: "start" | "cancel",
      status: 409 | 503,
      error: string,
      reason = error,
    ) =>
      expectWorkConflict(
        action === "start"
          ? `tasks/${taskId}/attempts`
          : cancelResource(attemptId),
        action === "start" ? { workspaceId: "direct" } : {},
        `${action}_work_attempt`,
        {
          taskId,
          ...(action === "start" ? { workspaceId: "direct" } : { attemptId }),
        },
        status,
        error,
        reason,
        [file],
      );
    await t.test(
      "試行の開始・取消は短期ロック競合なら両入口で再試行を案内する",
      async () => {
        await withHeldWorkLock("task", taskId, async () => {
          await attemptConflict("start", 503, "lock_contended");
          await attemptConflict("cancel", 503, "lock_contended");
        });
      },
    );
    const handoff = await prepareWorkspaceWorkAttempt(
      {
        root: executionAccess.root,
        principalId: executionAccess.principalId,
        revalidate: executionAccess.authorizeWorkWrite,
      },
      "direct",
    );
    assert.equal(handoff.status, "prepared");
    await t.test(
      "引渡し済み試行の開始・取消は両入口で状態の衝突になる",
      async () => {
        await attemptConflict(
          "start",
          409,
          "work_attempt_not_ready",
          "task_in_use",
        );
        await attemptConflict(
          "cancel",
          409,
          "work_attempt_not_cancellable",
          "attempt_not_cancellable",
        );
      },
    );
    let executorCurrent = true;
    const owned = startOwnedAttempt(
      { taskId, attemptId },
      executionAccess.principalId,
      () => executorCurrent,
      async () => {
        await finishActive.promise;
        assert.equal(
          (await handoff.settle({ cleanup: "confirmed", outcome: "cancelled" }))
            .status,
          "settled",
        );
      },
    );
    const activeSignal = await owned.signal;
    const acceptedCancel = await write(cancelResource(attemptId), {});
    assert.equal(acceptedCancel.status, 202);
    assert.equal(
      acceptedCancel.headers.get("Location"),
      new URL(attemptUrl).pathname,
    );
    assert.deepEqual(await acceptedCancel.json(), {
      status: "cancellation_requested",
      taskId,
      attemptId,
    });
    assert.equal(activeSignal.aborted, true);
    assert.equal((await (await fetch(attemptUrl)).json()).state, "dispatching");
    const repeated = await write(cancelResource(attemptId), {});
    assert.equal(repeated.status, 409);
    executorCurrent = false;
    const lateCancel = await write(cancelResource(attemptId), {});
    assert.equal(lateCancel.status, 409);
    finishActive.resolve();
    await owned.completed;
    const terminal = await fetch(attemptUrl);
    assert.equal(terminal.status, 200);
    assert.deepEqual(await terminal.json(), {
      taskId,
      attemptId,
      workspaceId: "direct",
      availableActions: [],
      state: "terminal",
      outcome: "cancelled",
    });
    const cancelledTask = fs.readFileSync(file);
    const stored = JSON.parse(cancelledTask.toString("utf8"));
    const summary = {
      decision: "changes_requested",
      findingCount: 1,
      roundCount: 3,
    };
    // 停止処置の所有者はCoordinatorの結合試験で確認する。ここでは両Transportの公開射影を照合する。
    const report = {
      summary: "最後のレビューで受入条件の未達を見つけた",
      findings: [
        {
          severity: "high",
          path: "src/index.ts",
          category: "acceptance_criterion_not_met",
          criterionNumber: 1,
          message: "照会の結果に受入条件を反映してください",
        },
      ],
    };
    const stopped = {
      outcome: "failed",
      review: summary,
      reviewDetails: report,
      reviewStop: {
        decisionId: "review-stop-fixture",
        stoppedAt: "2026-12-03T00:00:00.000Z",
      },
    };
    const notApproved = {
      outcome: "failed",
      review: summary,
      reviewDetails: report,
    };
    const approved = {
      outcome: "completed",
      review: { decision: "approved", findingCount: 0, roundCount: 2 },
      reviewDetails: { summary: "最終確認で受入条件を満たした", findings: [] },
    };
    const latestAttemptUrl = `${endpoint}/tasks/${taskId}/attempts/latest`;
    try {
      for (const result of [approved, notApproved, stopped]) {
        const storedResult = {
          ...result,
          reviewDetails: {
            ...result.reviewDetails,
            findings: result.reviewDetails.findings.map((finding) => ({
              ...finding,
              messageSha256: createHash("sha256")
                .update("crdd-review-finding-message-v1\0")
                .update(finding.message)
                .digest("hex"),
            })),
          },
        };
        const attempts = stored.attempts.map((item: { id: string }) =>
          item.id === attemptId ? { ...item, ...storedResult } : item,
        );
        fs.writeFileSync(
          file,
          `${JSON.stringify({ ...stored, attempts }, null, 2)}\n`,
        );
        const expected = {
          taskId,
          attemptId,
          workspaceId: "direct",
          availableActions: [],
          state: "terminal",
          outcome: result.outcome,
          review: result.review,
          reviewDetails: result.reviewDetails,
          ...("reviewStop" in result && {
            reason: "independent_review_not_approved",
          }),
        };
        for (const [url, tool, args] of [
          [attemptUrl, "crdd.get_work_attempt", { taskId, attemptId }],
          [latestAttemptUrl, "crdd.get_latest_work_attempt", { taskId }],
        ] as const) {
          const response = await fetch(url);
          assert.equal(response.status, 200);
          assert.deepEqual(await response.json(), expected);
          const toolResult = (await invokeWorkTool(tool, args, signal.signal))
            .result as CallToolResult;
          assert.equal(toolResult.isError, false);
          assert.deepEqual(toolResult.structuredContent, expected);
        }
        if ("reviewStop" in result)
          await t.test(
            "試行の権限を失っても保存は変えず、再認可後は同じ終端だけを照会できる",
            async (context) => {
              const gitConfig = path.join(root, ".git", "config");
              const savedConfig = fs.readFileSync(gitConfig);
              const savedTask = fs.readFileSync(file);
              const savedQueue = fs.readFileSync(queue);
              const checkSaved = () => {
                assert.deepEqual(fs.readFileSync(file), savedTask);
                assert.deepEqual(fs.readFileSync(queue), savedQueue);
              };
              const run = context.mock.method(workRuns, "wake", () =>
                assert.fail("試行の照会から取り出し役を起こした"),
              );
              const urls = [attemptUrl, latestAttemptUrl];
              const checkAuthorized = async () => {
                for (const url of urls) {
                  const response = await fetch(url);
                  assert.equal(response.status, 200);
                  assert.deepEqual(await response.json(), expected);
                }
                checkSaved();
              };
              await checkAuthorized();
              try {
                // 本文とリポジトリ識別は変えず、元のローカル主体だけを認証不能にする。
                // 読取りも作業領域と同じ前提に揃え、Gitのメールが使えない理由だけを返す。
                execFileSync(
                  "git",
                  [
                    "-C",
                    root,
                    "config",
                    "--local",
                    "user.email",
                    "fixture-invalid-email",
                  ],
                  { stdio: "pipe", windowsHide: true },
                );
                for (const url of urls) {
                  const response = await fetch(url);
                  assert.equal(response.status, 403);
                  assert.equal(response.headers.get("Location"), null);
                  assert.deepEqual(await response.json(), {
                    error: "git_principal_unavailable",
                  });
                }
                checkSaved();
              } finally {
                fs.writeFileSync(gitConfig, savedConfig);
              }
              await checkAuthorized();
              assert.equal(run.mock.callCount(), 0);
            },
          );
      }
      const otherTask = await fetch(
        `${endpoint}/tasks/${draft.id}/attempts/${attemptId}`,
      );
      assert.equal(otherTask.status, 404);
      assert.deepEqual(await otherTask.json(), {
        error: "work_attempt_not_found",
      });
      const otherTaskTool = (
        await invokeWorkTool(
          "crdd.get_work_attempt",
          { taskId: draft.id, attemptId },
          signal.signal,
        )
      ).result as CallToolResult;
      assert.equal(otherTaskTool.isError, true);
      assert.deepEqual(otherTaskTool.structuredContent, { status: "missing" });
      const denied = await fetch(
        `${http.baseUrl}/api/repositories/repository.other/tasks/${taskId}/attempts/${attemptId}`,
      );
      assert.equal(denied.status, 403);
      assert.deepEqual(await denied.json(), {
        error: "execution_definition_unavailable",
      });
      const deniedTool = (
        await invokeWorkTool(
          "crdd.get_work_attempt",
          { repositoryId: "repository.other", taskId, attemptId },
          signal.signal,
        )
      ).result as CallToolResult;
      assert.equal(deniedTool.isError, true);
      assert.deepEqual(deniedTool.structuredContent, {
        status: "blocked",
        reason: "not_authorized",
      });

      let mayRead = true;
      const reviewRequest = new AbortController();
      const publish = await prepareWorkAttemptReply(
        { kind: "local", repository: repo.capability },
        workRuns,
        manifestValue.repositoryId,
        {
          ...executionAccess,
          authorizeWorkRead: () =>
            mayRead && executionAccess.authorizeWorkRead(),
          canOfferWorkActions: () => false,
        },
        { kind: "read", taskId, attemptId },
        reviewRequest.signal,
      );
      const readOnly = publish();
      assert.equal(readOnly.kind, "result");
      assert.equal(readOnly.value.status, "available");
      assert.ok("reviewDetails" in readOnly.value.value);
      assert.deepEqual(readOnly.value.value.reviewDetails, report);
      mayRead = false;
      assert.deepEqual(publish(), { kind: "withheld" });
      reviewRequest.abort();
      assert.deepEqual(publish(), { kind: "cancelled" });
    } finally {
      fs.writeFileSync(file, cancelledTask);
    }
    const next = await executeWorkAttemptOperation(executionAccess, {
      kind: "admit",
      input: { kind: "task", taskId, workspaceId: "direct" },
    });
    assert.equal(next.status, "queued");
    const invalidCancel = await write(cancelResource(next.attemptId), {
      reason: "change",
    });
    assert.equal(invalidCancel.status, 400);
    // 引渡し前の試行は取り出し役の取消先を持たず、保存の取消だけで閉じる。
    for (let i = 0; i < 2; i++) {
      const cancelled = await write(cancelResource(next.attemptId), {});
      assert.equal(cancelled.status, 200);
      assert.deepEqual(await cancelled.json(), {
        status: "cancelled",
        taskId,
        attemptId: next.attemptId,
      });
    }
    assert.deepEqual(
      await (
        await fetch(`${endpoint}/tasks/${taskId}/attempts/${next.attemptId}`)
      ).json(),
      {
        taskId,
        attemptId: next.attemptId,
        workspaceId: "direct",
        availableActions: [],
        state: "terminal",
        outcome: "cancelled",
      },
    );
    assert.deepEqual(JSON.parse(fs.readFileSync(queue, "utf8")), []);
    // 実設定がないためProviderは起動しない。AIの選定を確定できない試行は起動せず失敗で閉じるため、
    // 試験側で実行枠を保持し、引渡しを止めたまま保存済み受付と照会の契約だけを実HTTPで確認する。
    assert.equal(
      fs.existsSync(path.join(root, ".crdd", "config", "ai-selection.json")),
      false,
    );
    const holdDispatch = () => {
      const dispatchTarget =
        createLocalWorkObservationScope(root)()?.targets[0];
      assert.ok(dispatchTarget);
      const dispatchName = `execution-model.dispatch.${createHash("sha256").update("direct").digest("hex")}.lock`;
      const held = acquireLock({
        directory: path.join(root, ".crdd", "lock"),
        name: dispatchName,
        identity: `${dispatchTarget.binding}:${dispatchName}`,
      });
      assert.equal(held.status, "acquired");
      return held.lock;
    };
    let heldDispatch = holdDispatch();
    const attemptsResource = `tasks/${taskId}/attempts`;
    assert.equal(
      (await write(attemptsResource, { workspaceId: "other" })).status,
      400,
    );
    const accepted = await write(attemptsResource, { workspaceId: "direct" });
    assert.equal(accepted.status, 202);
    const entry = await accepted.json();
    assert.equal(entry.status, "queued");
    assert.equal(entry.taskId, taskId);
    assert.notEqual(entry.attemptId, next.attemptId);
    const locationOfAttempt = new URL(
      `${endpoint}/${attemptsResource}/${entry.attemptId}`,
    ).pathname;
    assert.equal(accepted.headers.get("Location"), locationOfAttempt);
    const latestUrl = `${endpoint}/${attemptsResource}/latest`;
    const taskDetailUrl = `${endpoint}/tasks/${taskId}`;
    const checkTaskActions = async (expected: readonly string[]) => {
      const response = await fetch(taskDetailUrl);
      assert.equal(response.status, 200);
      const detail = await response.json();
      assert.equal(detail.id, taskId);
      assert.deepEqual(detail.availableActions, expected);
      const result = (
        await invokeWorkTool(
          "crdd.get_task",
          { taskId },
          new AbortController().signal,
        )
      ).result as CallToolResult;
      assert.equal(result.isError, false);
      assert.deepEqual(result.structuredContent, detail);
    };
    const latest = await fetch(latestUrl);
    assert.equal(latest.status, 200);
    // 実行枠を試験が保持しているため、待機理由は照会時に作業領域の使用中と導出される。
    assert.deepEqual(await latest.json(), {
      taskId,
      attemptId: entry.attemptId,
      workspaceId: "direct",
      availableActions: ["cancel"],
      state: "accepted",
      waitingReason: "workspace_busy",
    });
    assert.equal((await fetch(latestUrl, { method: "HEAD" })).status, 200);
    assert.equal(Object.hasOwn(entry, "resumed"), false);
    // 待機中の試行がある間は新規試行を案内せず、同じ作業領域の開始も受け付けない。
    await checkTaskActions(["rename"]);
    const repeatedStart = await write(attemptsResource, {
      workspaceId: "direct",
    });
    assert.equal(repeatedStart.status, 409);
    assert.deepEqual(await repeatedStart.json(), {
      error: "work_attempt_not_ready",
      details: { status: "blocked", reason: "task_in_use" },
    });
    assert.deepEqual(JSON.parse(fs.readFileSync(queue, "utf8")), [
      { taskId, attemptId: entry.attemptId },
    ]);
    assert.equal(
      (await write(cancelResource(entry.attemptId), {})).status,
      200,
    );
    assert.equal(heldDispatch.release(), true);
    await checkTaskActions(["start", "rename", "update", "delete"]);
    const mcpRequest = new AbortController();
    const workMcp = (name: string, args: object, signal = mcpRequest.signal) =>
      invokeWorkTool(
        name,
        {
          ...(name === "crdd.start_objective" ||
          name === "crdd.get_objective_progress" ||
          name === "crdd.pause_objective" ||
          name === "crdd.resume_objective" ||
          name === "crdd.end_objective" ||
          name === "crdd.list_workspaces" ||
          name === "crdd.get_workspace" ||
          name === "crdd.get_workspace_tree" ||
          name === "crdd.get_workspace_file" ||
          name === "crdd.list_workspace_ignores" ||
          name === "crdd.add_workspace_ignore" ||
          name === "crdd.remove_workspace_ignore" ||
          name === "crdd.check_workspace_ignore" ||
          name === "crdd.list_workspace_submodules" ||
          name === "crdd.expand_workspace_submodule" ||
          name === "crdd.get_workspace_diff" ||
          name === "crdd.stage_workspace_files" ||
          name === "crdd.unstage_workspace_files" ||
          name === "crdd.commit_workspace" ||
          name === "crdd.push_workspace" ||
          name === "crdd.update_workspace" ||
          name === "crdd.create_workspace" ||
          name === "crdd.delete_workspace"
            ? {}
            : { taskId }),
          ...args,
        },
        signal,
      );
    const workspacePage = await workMcp("crdd.list_workspaces", {});
    const workspacePageResult = workspacePage.result as CallToolResult;
    assert.equal(workspacePageResult.isError, false);
    assert.deepEqual(workspacePageResult.structuredContent, {
      workspaces: [{ workspaceId: "direct", name: "Direct" }],
      continuation: null,
    });
    assert.equal(
      isMcpInvalidArguments(
        await workMcp("crdd.create_workspace", {
          ...workspaceInput,
          queueId: "queue-1",
        }),
        "crdd.create_workspace",
      ),
      true,
    );
    assert.equal(
      isMcpInvalidArguments(
        await workMcp("crdd.delete_workspace", {
          workspaceId: "direct",
        }),
        "crdd.delete_workspace",
      ),
      true,
    );
    const mcpWorkspaceInput = {
      ...workspaceInput,
      baseCommit: gitFixture(root, "rev-parse", "HEAD"),
      // 後続の実行・設定試験が作った未コミット変更は試験用Isolationへ持ち込まない。
      acceptUncommittedChangesExcluded: true,
    };
    const registeredViaMcp = (
      await workMcp("crdd.create_workspace", mcpWorkspaceInput)
    ).result as CallToolResult;
    assert.equal(
      registeredViaMcp.isError,
      false,
      `registration result: ${JSON.stringify(registeredViaMcp.structuredContent)}`,
    );
    assert.deepEqual(registeredViaMcp.structuredContent, {
      status: "created",
      workspaceId,
    });
    await t.test(
      "RESTとMCPは指定された作業領域だけをステージ・解除する",
      async () => {
        const file = "index-scope-fixture.txt";
        const tree = path.join(
          root,
          ".crdd",
          "workspaces",
          workspaceId,
          "worktree",
        );
        const session = await (
          await fetch(`${http.baseUrl}/api/session`)
        ).json();
        const headers = {
          Origin: http.baseUrl,
          "x-crdd-action-token": session.actionToken,
        };
        const staged = (directory: string) =>
          gitFixture(directory, "diff", "--cached", "--name-only", "--", file);
        fs.writeFileSync(path.join(root, file), "direct\n");
        fs.writeFileSync(path.join(tree, file), "isolation\n");
        try {
          for (const [id, target, other] of [
            ["direct", root, tree],
            [workspaceId, tree, root],
          ] as const) {
            const staging = `${workspaceRegistrations}/${id}/staging`;
            const stage = () =>
              fetch(staging, {
                method: "POST",
                headers: { ...headers, "Content-Type": "application/json" },
                body: JSON.stringify({ path: file }),
              });
            const expected = id === "direct" ? "direct" : "isolation";
            const assertSelectedIndex = (present: boolean) => {
              assert.equal(staged(target), present ? file : "");
              if (present)
                assert.equal(gitFixture(target, "show", `:${file}`), expected);
              assert.equal(staged(other), "");
            };
            const response = await stage();
            const result = await response.json();
            assert.equal(response.status, 200, JSON.stringify(result));
            assertSelectedIndex(true);
            const selection = { comparison: "staging", path: file };
            const diffUrl = `${workspaceRegistrations}/${id}/diff?${new URLSearchParams(selection)}`;
            fs.writeFileSync(path.join(target, file), `${expected}-unstaged\n`);
            const preview = await fetch(diffUrl);
            const patches = await preview.json();
            assert.equal(preview.status, 200, JSON.stringify(patches));
            assert.equal(patches.workspaceId, id);
            assert.match(
              patches.stagedPatch,
              new RegExp(`\\+${expected}\\n`, "u"),
            );
            assert.doesNotMatch(patches.stagedPatch, /unstaged/u);
            assert.match(
              patches.unstagedPatch,
              new RegExp(`\\+${expected}-unstaged`, "u"),
            );
            assert.equal(patches.untracked, false);
            const mcpDiff = (
              await workMcp("crdd.get_workspace_diff", {
                workspaceId: id,
                ...selection,
              })
            ).result as CallToolResult;
            assert.equal(
              mcpDiff.isError,
              false,
              JSON.stringify(mcpDiff.structuredContent),
            );
            assert.deepEqual(mcpDiff.structuredContent, patches);
            assertSelectedIndex(true);
            fs.writeFileSync(path.join(target, file), `${expected}\n`);
            gitFixture(target, "reset", "--quiet", "HEAD", "--", file);
            assertSelectedIndex(false);
            const mcp = (
              await workMcp("crdd.stage_workspace_files", {
                workspaceId: id,
                path: file,
              })
            ).result as CallToolResult;
            assert.equal(mcp.isError, false);
            assert.deepEqual(mcp.structuredContent, result);
            assertSelectedIndex(true);
            const unstage = (
              await workMcp("crdd.unstage_workspace_files", {
                workspaceId: id,
                path: file,
              })
            ).result as CallToolResult;
            assert.equal(unstage.isError, false);
            assertSelectedIndex(false);
            const restaged = await stage();
            assert.equal(restaged.status, 200);
            assertSelectedIndex(true);
            await restaged.body?.cancel();
            const unstaged = await fetch(
              `${staging}?${new URLSearchParams({ path: file })}`,
              { method: "DELETE", headers },
            );
            assert.equal(unstaged.status, 200);
            assert.deepEqual(await unstaged.json(), unstage.structuredContent);
            assertSelectedIndex(false);
            const protectedDir = "staging-validation-fixture";
            const rejectedPath = `${protectedDir}/sensitive.txt`;
            fs.mkdirSync(path.join(target, protectedDir));
            try {
              fs.writeFileSync(
                path.join(target, protectedDir, "ordinary.txt"),
                "ordinary\n",
              );
              fs.writeFileSync(
                path.join(target, rejectedPath),
                `ghp_${"A".repeat(36)}\n`,
              );
              const rejected = await fetch(staging, {
                method: "POST",
                headers: { ...headers, "Content-Type": "application/json" },
                body: JSON.stringify({ path: protectedDir }),
              });
              const error = await rejected.json();
              assert.equal(rejected.status, 422, JSON.stringify(error));
              assert.equal(error.error, "prepare_secret_detected");
              assert.equal(error.details.rejectedPath, rejectedPath);
              assert.equal(error.details.effectIssued, false);
              const denied = (
                await workMcp("crdd.stage_workspace_files", {
                  workspaceId: id,
                  path: protectedDir,
                })
              ).result as CallToolResult;
              assert.equal(denied.isError, true);
              assert.deepEqual(denied.structuredContent, error.details);
              assertSelectedIndex(false);
            } finally {
              fs.unlinkSync(path.join(target, rejectedPath));
              fs.unlinkSync(path.join(target, protectedDir, "ordinary.txt"));
              fs.rmdirSync(path.join(target, protectedDir));
            }
          }
          assert.equal(
            isMcpInvalidArguments(
              await workMcp("crdd.stage_workspace_files", {
                workspaceId,
                path: "a/../b",
              }),
              "crdd.stage_workspace_files",
            ),
            true,
          );
        } finally {
          for (const directory of [root, tree]) {
            if (staged(directory))
              gitFixture(directory, "reset", "--quiet", "HEAD", "--", file);
            fs.unlinkSync(path.join(directory, file));
          }
        }
      },
    );
    await t.test(
      "DirectとIsolationのツリーはRESTとMCPで同じ実Worktreeを読む",
      async () => {
        const isolationOnly = "isolation-tree-fixture.txt";
        const tree = path.join(
          root,
          ".crdd",
          "workspaces",
          workspaceId,
          "worktree",
        );
        fs.writeFileSync(path.join(tree, isolationOnly), "fixture\n");
        try {
          for (const id of ["direct", workspaceId]) {
            const rest = await fetch(`${workspaceRegistrations}/${id}/tree`);
            const value = await rest.json();
            assert.equal(rest.status, 200, JSON.stringify(value));
            assert.equal(value.workspaceId, id);
            assert.equal(
              value.tree.entries.some(
                (entry: { path: string }) => entry.path === isolationOnly,
              ),
              id === workspaceId,
            );
            const mcp = (
              await workMcp("crdd.get_workspace_tree", { workspaceId: id })
            ).result as CallToolResult;
            assert.equal(
              mcp.isError,
              false,
              JSON.stringify(mcp.structuredContent),
            );
            assert.deepEqual(mcp.structuredContent, value);
            const status = await fetch(
              `${workspaceRegistrations}/${id}/status`,
            );
            const snapshot = await status.json();
            assert.equal(status.status, 200, JSON.stringify(snapshot));
            assert.equal(snapshot.workspaceId, id);
            assert.equal(snapshot.kind, "status");
            assert.equal(
              snapshot.worktree.changeSet.unregisteredPaths.includes(
                isolationOnly,
              ),
              id === workspaceId,
            );
            const directory = id === "direct" ? root : tree;
            assert.equal(
              snapshot.worktree.publicationTarget.localBranch,
              gitFixture(directory, "branch", "--show-current"),
            );
            assert.equal(
              snapshot.worktree.publicationTarget.revisionIdentity,
              gitFixture(directory, "rev-parse", "HEAD"),
            );
          }
          const missing = await fetch(
            `${workspaceRegistrations}/${workspaceId}/tree?directory=does-not-exist`,
          );
          assert.equal(missing.status, 404);
          await missing.body?.cancel();
        } finally {
          fs.unlinkSync(path.join(tree, isolationOnly));
        }
      },
    );
    await t.test(
      "1 MiB超の除外設定でも作業領域の除外操作はRESTとMCPで同じ結果になる",
      async () => {
        const tree = path.join(
          root,
          ".crdd",
          "workspaces",
          workspaceId,
          "worktree",
        );
        const file = path.join(tree, ".gitignore");
        const previous = fs.existsSync(file) ? fs.readFileSync(file) : null;
        const template = fs.readFileSync(
          new URL("../../../../template/gitignore.template", import.meta.url),
          "utf8",
        );
        const source = Buffer.from(
          template.replace(
            "# ---- end user ----",
            `${"# capacity fixture\n".repeat(60_000)}# ---- end user ----`,
          ),
        );
        assert.ok(source.byteLength > 1024 * 1024);
        const prefix = `${workspaceRegistrations}/${workspaceId}/ignore`;
        const request = (method: "POST" | "DELETE", pattern: string) =>
          fetch(prefix, {
            method,
            headers: {
              Origin: new URL(endpoint).origin,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ pattern }),
          });
        const mcp = async (tool: string, args: object) =>
          (await workMcp(`crdd.${tool}`, { workspaceId, ...args }))
            .result as CallToolResult;
        fs.writeFileSync(file, source);
        try {
          const ignoreLock = `${file}.lock`;
          fs.writeFileSync(ignoreLock, "", { flag: "wx" });
          try {
            const response = await request("POST", "/example.txt");
            assert.equal(response.status, 503);
            assert.equal(response.headers.get("Retry-After"), "1");
            const failure = await response.json();
            assert.deepEqual(failure, {
              error: "lock_contended",
              details: { status: "blocked", reason: "lock_contended" },
            });
            const tool = await mcp("add_workspace_ignore", {
              pattern: "/example.txt",
            });
            assert.equal(tool.isError, true);
            assert.deepEqual(tool.structuredContent, failure.details);
            assert.deepEqual(fs.readFileSync(file), source);
          } finally {
            fs.unlinkSync(ignoreLock);
          }
          const added = await request("POST", "/example.txt");
          assert.equal(added.status, 200, await added.clone().text());
          assert.deepEqual(await added.json(), {
            status: "completed",
            changed: true,
          });
          const listed = await fetch(prefix);
          assert.equal(listed.status, 200);
          assert.deepEqual(
            (await mcp("list_workspace_ignores", {})).structuredContent,
            await listed.json(),
          );
          for (const name of ["example.txt", ".env"]) {
            const checked = await fetch(
              `${prefix}/check?${new URLSearchParams({ path: name })}`,
            );
            assert.equal(checked.status, 200);
            const classification = await checked.json();
            assert.equal(
              classification.match.section,
              name === ".env" ? "standard" : "user",
            );
            assert.deepEqual(
              (await mcp("check_workspace_ignore", { path: name }))
                .structuredContent,
              classification,
            );
          }
          const rejected = await request("POST", "!/.crdd/works/");
          assert.equal(rejected.status, 403);
          const tool = await mcp("add_workspace_ignore", {
            pattern: "!/.crdd/works/",
          });
          assert.equal(tool.isError, true);
          assert.deepEqual(
            tool.structuredContent,
            (await rejected.json()).details,
          );
          assert.deepEqual(
            (await mcp("remove_workspace_ignore", { pattern: "/example.txt" }))
              .structuredContent,
            { status: "completed", changed: true },
          );
          assert.deepEqual(
            await (await request("DELETE", "/example.txt")).json(),
            { status: "completed", changed: false },
          );
          assert.deepEqual(fs.readFileSync(file), source);
          const secretPattern = `/fixture-[ghp_${"A".repeat(36)}]`;
          const unauthorizedAdd = await request("POST", secretPattern);
          assert.equal(unauthorizedAdd.status, 403);
          const body = await unauthorizedAdd.json();
          assert.equal(body.error, "workspace_ignore_secret_detected");
          assert.deepEqual(fs.readFileSync(file), source);
          const secretFile = source
            .toString("utf8")
            .replace(
              "# ---- end user ----",
              `${secretPattern}\n# ---- end user ----`,
            );
          fs.writeFileSync(file, secretFile);
          for (const [suffix, tool, args] of [
            ["", "list_workspace_ignores", {}],
            [
              "/check?path=fixture-g",
              "check_workspace_ignore",
              { path: "fixture-g" },
            ],
          ] as const) {
            const hidden = await fetch(`${prefix}${suffix}`);
            assert.equal(hidden.status, 403);
            assert.deepEqual(await hidden.json(), body);
            const hiddenTool = await mcp(tool, args);
            assert.equal(hiddenTool.isError, true);
            assert.deepEqual(hiddenTool.structuredContent, body.details);
          }
          assert.equal((await request("DELETE", secretPattern)).status, 200);
          assert.deepEqual(fs.readFileSync(file), source);
        } finally {
          if (previous) fs.writeFileSync(file, previous);
          else fs.unlinkSync(file);
        }
      },
    );
    await t.test(
      "子（サブモジュール）の一覧と展開はDirectとIsolationでRESTとMCPが同じ結果になる",
      async () => {
        for (const id of ["direct", workspaceId]) {
          const prefix = `${workspaceRegistrations}/${id}/submodules`;
          const listed = await fetch(prefix);
          const value = await listed.json();
          assert.equal(listed.status, 200, JSON.stringify(value));
          assert.equal(value.status, "available");
          assert.deepEqual(value.submodules, []);
          const tool = (
            await workMcp("crdd.list_workspace_submodules", {
              workspaceId: id,
            })
          ).result as CallToolResult;
          assert.equal(tool.isError, false);
          assert.deepEqual(tool.structuredContent, value);
          const expand = (body: unknown) =>
            fetch(`${prefix}/expand`, {
              method: "POST",
              headers: {
                Origin: new URL(endpoint).origin,
                "Content-Type": "application/json",
              },
              body: JSON.stringify(body),
            });
          const invalid = await expand({ path: "../outside" });
          assert.equal(invalid.status, 400);
          assert.equal(
            (await invalid.json()).error,
            "workspace_submodule_invalid_input",
          );
          const extra = await expand({ path: "deps/lib", force: true });
          assert.equal(extra.status, 400);
          await extra.body?.cancel();
          const missing = await expand({ path: "deps/none" });
          assert.equal(missing.status, 404);
          await missing.body?.cancel();
          const missingTool = (
            await workMcp("crdd.expand_workspace_submodule", {
              workspaceId: id,
              path: "deps/none",
            })
          ).result as CallToolResult;
          assert.equal(missingTool.isError, true);
          assert.deepEqual(missingTool.structuredContent, {
            status: "missing",
          });
        }
      },
    );
    await t.test(
      "作業ファイルの本文はRESTとMCPで同じ範囲を読み、4 MiB超でも末尾の機密を返さない",
      async (fileTest) => {
        const tree = path.join(
          root,
          ".crdd",
          "workspaces",
          workspaceId,
          "worktree",
        );
        const directory = "workspace-file-fixture";
        const fixture = path.join(tree, directory);
        const publicPath = `${directory}/visible.txt`;
        const largePath = `${directory}/large.txt`;
        const ignoredPath = `${directory}/ignored.txt`;
        const secretPath = `${directory}/sensitive.txt`;
        const environmentPath = `${directory}/.env`;
        const internalPath = ".crdd/workspace-file-fixture.txt";
        const ignoredInternalPath = ".crdd/workspace-ignored-fixture.txt";
        fs.mkdirSync(fixture);
        const put = (relativePath: string, content: string) =>
          fs.writeFileSync(path.join(tree, relativePath), content, {
            flag: "wx",
          });
        put(`${directory}/.gitignore`, "/ignored.txt\n");
        put(publicPath, "作業領域本文\n");
        const largeText = `${"workspace fixture line\n".repeat(210_000)}large fixture end\n`;
        assert.ok(Buffer.byteLength(largeText) > 4 * 1024 * 1024);
        put(largePath, largeText);
        put(ignoredPath, "対象外\n");
        put(secretPath, `${largeText}ghp_${"A".repeat(36)}\n`);
        put(environmentPath, "FIXTURE=arbitrary-value\n");
        fs.mkdirSync(path.join(tree, ".crdd"), { recursive: true });
        put(internalPath, "内部ファイル\n");
        put(ignoredInternalPath, "除外された内部ファイル\n");
        const internalGit = () =>
          gitFixture(tree, "ls-files", "--", internalPath);
        gitFixture(tree, "add", "-f", "--", internalPath, environmentPath);
        assert.equal(internalGit(), internalPath);
        const directTracked = "primary-only.txt";
        const read = async (
          id: string,
          selectedPath: string,
          status: number,
        ) => {
          const rest = await fetch(
            `${workspaceRegistrations}/${id}/files?${new URLSearchParams({ path: selectedPath })}`,
          );
          const value = await rest.json();
          assert.equal(
            rest.status,
            status,
            rest.status === status ? undefined : JSON.stringify(value),
          );
          const tool = (
            await workMcp("crdd.get_workspace_file", {
              workspaceId: id,
              path: selectedPath,
            })
          ).result as CallToolResult;
          assert.equal(tool.isError, status !== 200);
          assert.deepEqual(
            tool.structuredContent,
            status === 200
              ? value
              : status === 404
                ? { status: "missing" }
                : {
                    status: "blocked",
                    reason: "workspace_file_secret_detected",
                  },
          );
          return value;
        };
        try {
          const ignoredTreeUrl = `${workspaceRegistrations}/${workspaceId}/tree?${new URLSearchParams({ directory, ignored: "true" })}`;
          const ignoredTree = await fetch(ignoredTreeUrl);
          assert.equal(
            ignoredTree.status,
            200,
            await ignoredTree.clone().text(),
          );
          const names = await ignoredTree.json();
          assert.deepEqual(
            names.tree.entries.map((entry: { path: string }) => entry.path),
            [ignoredPath],
          );
          const mcpIgnored = (
            await workMcp("crdd.get_workspace_tree", {
              workspaceId,
              directory,
              ignored: true,
            })
          ).result as CallToolResult;
          assert.equal(mcpIgnored.isError, false);
          assert.deepEqual(mcpIgnored.structuredContent, names);
          const hiddenTree = await fetch(
            `${workspaceRegistrations}/${workspaceId}/tree?directory=.crdd&ignored=true`,
          );
          assert.equal(hiddenTree.status, 404);
          const hiddenTool = (
            await workMcp("crdd.get_workspace_tree", {
              workspaceId,
              directory: ".crdd",
              ignored: true,
            })
          ).result as CallToolResult;
          assert.equal(hiddenTool.isError, true);
          assert.deepEqual(hiddenTool.structuredContent, { status: "missing" });
          const ignoredRoot = await fetch(
            `${workspaceRegistrations}/${workspaceId}/tree?ignored=true`,
          );
          assert.equal(ignoredRoot.status, 200);
          assert.ok(
            !(await ignoredRoot.json()).tree.entries.some(
              (entry: { path: string }) => entry.path === ".crdd",
            ),
          );
          assert.deepEqual(await read(workspaceId, publicPath, 200), {
            kind: "file",
            workspaceId,
            path: publicPath,
            encoding: "utf-8",
            content: "作業領域本文\n",
          });
          assert.deepEqual(await read(workspaceId, largePath, 200), {
            kind: "file",
            workspaceId,
            path: largePath,
            encoding: "utf-8",
            content: largeText,
          });
          assert.equal(
            (await read("direct", directTracked, 200)).content,
            fs.readFileSync(path.join(root, directTracked), "utf8"),
          );
          for (const [id, selected] of [
            ["direct", publicPath],
            ["direct", ".git/HEAD"],
            [workspaceId, ignoredPath],
            [workspaceId, internalPath],
          ] as const)
            assert.deepEqual(await read(id, selected, 404), {
              error: "resource_not_found",
            });
          assert.deepEqual(await read(workspaceId, secretPath, 403), {
            error: "workspace_file_secret_detected",
          });
          const open = fs.openSync;
          const openEnvironment = fileTest.mock.method(
            fs,
            "openSync",
            (...args: Parameters<typeof open>) => {
              assert.notEqual(args[0], path.join(tree, environmentPath));
              return open(...args);
            },
          );
          try {
            assert.deepEqual(await read(workspaceId, environmentPath, 403), {
              error: "workspace_file_secret_detected",
            });
          } finally {
            openEnvironment.mock.restore();
          }
        } finally {
          gitFixture(
            tree,
            "reset",
            "--quiet",
            "HEAD",
            "--",
            internalPath,
            environmentPath,
          );
          for (const relative of [
            publicPath,
            largePath,
            ignoredPath,
            secretPath,
            environmentPath,
            `${directory}/.gitignore`,
            internalPath,
            ignoredInternalPath,
          ])
            fs.unlinkSync(path.join(tree, relative));
          fs.rmdirSync(fixture);
        }
      },
    );
    await t.test(
      "RESTとMCPのコミットは指定したIsolationのステージ済み内容だけを確定する",
      async () => {
        const tree = path.join(
          root,
          ".crdd",
          "workspaces",
          workspaceId,
          "worktree",
        );
        const primaryHead = gitFixture(root, "rev-parse", "HEAD");
        const primaryIndex = gitFixture(root, "write-tree");
        const session = await (
          await fetch(`${http.baseUrl}/api/session`)
        ).json();
        for (const entrance of ["rest", "mcp"] as const) {
          const file = `${entrance}-workspace-commit.txt`;
          const absolute = path.join(tree, file);
          const message = `Workspace ${entrance}`;
          fs.writeFileSync(absolute, `${entrance} staged\n`);
          gitFixture(tree, "add", "--", file);
          fs.writeFileSync(absolute, `${entrance} unstaged\n`);
          let result: { status?: string; revisionIdentity?: string };
          if (entrance === "rest") {
            const response = await fetch(
              `${workspaceRegistrations}/${workspaceId}/commits`,
              {
                method: "POST",
                headers: {
                  Origin: http.baseUrl,
                  "x-crdd-action-token": session.actionToken,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({ message }),
              },
            );
            result = await response.json();
            assert.equal(response.status, 201, JSON.stringify(result));
          } else {
            const tool = (
              await workMcp("crdd.commit_workspace", { workspaceId, message })
            ).result as CallToolResult;
            assert.equal(
              tool.isError,
              false,
              JSON.stringify(tool.structuredContent),
            );
            assert.ok(tool.structuredContent);
            result = tool.structuredContent;
          }
          assert.equal(result.status, "completed");
          assert.equal(
            result.revisionIdentity,
            gitFixture(tree, "rev-parse", "HEAD"),
          );
          assert.equal(
            gitFixture(tree, "show", `HEAD:${file}`),
            `${entrance} staged`,
          );
          assert.equal(
            fs.readFileSync(absolute, "utf8"),
            `${entrance} unstaged\n`,
          );
          assert.equal(gitFixture(root, "rev-parse", "HEAD"), primaryHead);
          assert.equal(gitFixture(root, "write-tree"), primaryIndex);
          fs.writeFileSync(absolute, `${entrance} staged\n`);
        }
      },
    );
    await t.test(
      "IsolationのpushはMCPで確認を案内し、本人確認付きHTTPだけが指定ブランチへ送る",
      async () => {
        const tree = path.join(
          root,
          ".crdd",
          "workspaces",
          workspaceId,
          "worktree",
        );
        const remote = path.join(root, ".crdd", "tests", "workspace-push.git");
        fs.mkdirSync(path.dirname(remote), { recursive: true });
        gitFixture(root, "init", "--bare", remote);
        const branch = gitFixture(tree, "branch", "--show-current");
        const revisionIdentity = gitFixture(tree, "rev-parse", "HEAD");
        gitFixture(root, "remote", "add", "local-fixture", remote);
        gitFixture(root, "config", `branch.${branch}.remote`, "local-fixture");
        gitFixture(
          root,
          "config",
          `branch.${branch}.merge`,
          `refs/heads/${branch}`,
        );
        try {
          const tool = (
            await workMcp("crdd.push_workspace", {
              workspaceId,
              revisionIdentity,
            })
          ).result as CallToolResult;
          assert.equal(tool.isError, true);
          assert.deepEqual(tool.structuredContent, {
            status: "blocked",
            reason: "publication_human_confirmation_required",
            repositoryId: manifestValue.repositoryId,
            workspaceId,
            destination: "local-fixture",
            branch,
            revisionIdentity,
          });
          assert.equal(
            gitFixture(
              remote,
              "for-each-ref",
              "--format=%(refname)",
              "refs/heads",
            ),
            "",
          );
          const { actionToken } = await (
            await fetch(`${http.baseUrl}/api/session`)
          ).json();
          const { worktree } = await (
            await fetch(`${workspaceRegistrations}/${workspaceId}/status`)
          ).json();
          const { destinationIdentity } = worktree.publicationTarget;
          assert.match(destinationIdentity, /^[0-9a-f]{64}$/u);
          const publish = (humanConfirmed: boolean) =>
            fetch(`${workspaceRegistrations}/${workspaceId}/push`, {
              method: "POST",
              headers: {
                Origin: http.baseUrl,
                "x-crdd-action-token": actionToken,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                destination: "local-fixture",
                destinationIdentity,
                branch,
                revisionIdentity,
                humanConfirmed,
              }),
            });
          assert.equal((await publish(false)).status, 400);
          const changedRemote = path.join(
            path.dirname(remote),
            "changed-push.git",
          );
          gitFixture(root, "init", "--bare", changedRemote);
          gitFixture(root, "remote", "set-url", "local-fixture", changedRemote);
          assert.equal((await publish(true)).status, 403);
          assert.equal(
            gitFixture(
              changedRemote,
              "for-each-ref",
              "--format=%(refname)",
              "refs/heads",
            ),
            "",
          );
          gitFixture(root, "remote", "set-url", "local-fixture", remote);
          gitFixture(
            root,
            "remote",
            "set-url",
            "--push",
            "local-fixture",
            changedRemote,
          );
          assert.equal((await publish(true)).status, 403);
          assert.equal(
            gitFixture(
              changedRemote,
              "for-each-ref",
              "--format=%(refname)",
              "refs/heads",
            ),
            "",
          );
          gitFixture(root, "config", "--unset", "remote.local-fixture.pushurl");
          assert.equal(
            gitFixture(
              remote,
              "for-each-ref",
              "--format=%(refname)",
              "refs/heads",
            ),
            "",
          );
          const sent = await publish(true);
          const result = await sent.json();
          assert.equal(sent.status, 200, JSON.stringify(result));
          assert.equal(result.reason, "publication_confirmed");
          assert.equal(
            gitFixture(
              remote,
              "for-each-ref",
              "--format=%(refname)",
              "refs/heads",
            ),
            `refs/heads/${branch}`,
          );
          assert.equal(
            gitFixture(remote, "rev-parse", `refs/heads/${branch}`),
            revisionIdentity,
          );
        } finally {
          gitFixture(root, "remote", "remove", "local-fixture");
        }
      },
    );
    const duplicateViaMcp = (
      await workMcp("crdd.create_workspace", mcpWorkspaceInput)
    ).result as CallToolResult;
    await t.test(
      "Workspaceの個別取得・改名はRESTとMCPで同じ名前を返す",
      async () => {
        const name = "MCPで改名した作業領域";
        const rename = (
          await workMcp("crdd.update_workspace", { workspaceId, name })
        ).result as CallToolResult;
        assert.deepEqual(rename.structuredContent, {
          status: "renamed",
          workspace: { workspaceId, name },
        });
        const read = (await workMcp("crdd.get_workspace", { workspaceId }))
          .result as CallToolResult;
        assert.deepEqual(read.structuredContent, { workspaceId, name });
        const rest = await fetch(`${workspaceRegistrations}/${workspaceId}`);
        assert.equal(rest.status, 200);
        assert.deepEqual(await rest.json(), read.structuredContent);
        assert.equal(
          (
            await write(
              `workspaces/${workspaceId}`,
              { name: workspaceInput.name },
              "PATCH",
            )
          ).status,
          200,
        );
      },
    );
    assert.equal(duplicateViaMcp.isError, true);
    assert.deepEqual(duplicateViaMcp.structuredContent, {
      status: "blocked",
      reason: "workspace_exists",
    });
    assert.deepEqual(await (await fetch(workspaceRegistrations)).json(), {
      workspaces: [
        { workspaceId, name: workspaceInput.name },
        { workspaceId: "direct", name: "Direct" },
      ],
      continuation: null,
    });
    const gitCalls: {
      operation: string;
      status: number | null;
      elapsedMs: number;
      failure: string | null;
    }[] = [];
    const { spawnSync } = childProcess;
    const captureGit = t.mock.method(
      childProcess,
      "spawnSync",
      (...args: Parameters<typeof spawnSync>) => {
        const start = performance.now();
        const result = spawnSync(...args);
        const command = args[1];
        if (
          Array.isArray(command) &&
          /^git(?:\.exe)?$/iu.test(path.basename(args[0]))
        ) {
          const worktree = command.indexOf("worktree");
          const subcommand = worktree === -1 ? null : command[worktree + 1];
          const operation =
            subcommand === "remove" || subcommand === "list"
              ? `worktree ${subcommand}`
              : command.includes("update-ref")
                ? "update-ref"
                : null;
          if (operation) {
            // 絶対パスやコマンドの出力は公開せず、既知のGit失敗だけを区別する。
            const diagnostic = String(result.stderr ?? "");
            const failure =
              result.error && "code" in result.error
                ? String(result.error.code)
                : /permission denied|access is denied|resource busy|used by another process/iu.test(
                      diagnostic,
                    )
                  ? "directory_busy_or_denied"
                  : /failed to delete|could not remove|cannot remove|unable to unlink/iu.test(
                        diagnostic,
                      )
                    ? "git_removal_failed"
                    : result.status === 0
                      ? null
                      : "git_nonzero";
            gitCalls.push({
              operation,
              status: result.status,
              elapsedMs: Math.round(performance.now() - start),
              failure,
            });
          }
        }
        return result;
      },
    );
    syncBuiltinESMExports();
    let discardedViaMcp: CallToolResult;
    try {
      discardedViaMcp = (
        await workMcp("crdd.delete_workspace", { workspaceId })
      ).result as CallToolResult;
    } finally {
      captureGit.mock.restore();
      syncBuiltinESMExports();
    }
    const workspaceParent = path.dirname(registeredDirectory);
    const remaining = discardedViaMcp.isError
      ? {
          worktree: fs.existsSync(registeredDirectory),
          queue: fs.existsSync(path.join(workspaceParent, "queue.json")),
          parent: fs.existsSync(workspaceParent),
          branch:
            gitFixture(
              root,
              "for-each-ref",
              "--format=%(refname)",
              `refs/heads/${workspaceWorktreeTarget(workspaceId).branch}`,
            ) !== "",
        }
      : null;
    assert.deepEqual(
      discardedViaMcp.structuredContent,
      {
        status: "discarded",
        workspaceId,
      },
      `workspace removal state: ${JSON.stringify(remaining)}; Git calls: ${JSON.stringify(gitCalls)}`,
    );
    assert.equal(discardedViaMcp.isError, false);
    assert.deepEqual(await (await fetch(workspaceRegistrations)).json(), {
      workspaces: [{ workspaceId: "direct", name: "Direct" }],
      continuation: null,
    });
    await t.test("HTTPとMCPは通常の破棄で中断後の残りを片付ける", async () => {
      const head = gitFixture(root, "rev-parse", "HEAD");
      const branch = workspaceWorktreeTarget(workspaceId).branch;
      for (const retryVia of ["http", "mcp"] as const) {
        const created = await write("workspaces", {
          ...mcpWorkspaceInput,
          baseCommit: head,
        });
        assert.equal(created.status, 201);
        const interrupted = deleteAuthorizedWorkWorkspace(
          root,
          workspaceId,
          () => true,
          () => ({
            status: "ready",
            remove: () => {
              gitFixture(root, "worktree", "remove", "--", registeredDirectory);
              if (retryVia === "mcp")
                gitFixture(
                  root,
                  "update-ref",
                  "-d",
                  `refs/heads/${branch}`,
                  head,
                );
              return {
                status: "blocked",
                effectIssued: true,
                worktreeRemoved: true,
                branchRemoved: retryVia === "mcp",
              };
            },
          }),
        );
        assert.equal(interrupted.status, "completed");
        assert.deepEqual(
          JSON.parse(
            fs.readFileSync(
              path.join(workspaceParent, "workspace.json"),
              "utf8",
            ),
          ),
          { name: mcpWorkspaceInput.name, deleting: true },
        );
        const duplicate = await write("workspaces", {
          ...mcpWorkspaceInput,
          baseCommit: head,
        });
        assert.equal(duplicate.status, 409);
        assert.deepEqual(await duplicate.json(), {
          error: "workspace_conflict",
          details: { status: "blocked", reason: "workspace_discard_pending" },
        });
        const saved = path.join(workspaceParent, "unrelated.txt");
        fs.writeFileSync(saved, "留保");
        const blocked = await discardWorkspace(workspaceId);
        assert.equal(blocked.status, 409);
        assert.deepEqual(await blocked.json(), {
          error: "workspace_conflict",
          details: {
            status: "blocked",
            reason: "workspace_materials_retained",
          },
        });
        assert.equal(fs.readFileSync(saved, "utf8"), "留保");
        fs.unlinkSync(saved);
        const success = { status: "discarded", workspaceId };
        if (retryVia === "http") {
          const result = await discardWorkspace(workspaceId);
          assert.equal(result.status, 200);
          assert.deepEqual(await result.json(), success);
        } else {
          const result = (
            await workMcp("crdd.delete_workspace", { workspaceId })
          ).result as CallToolResult;
          assert.equal(result.isError, false);
          assert.deepEqual(result.structuredContent, success);
        }
        assert.equal(fs.existsSync(workspaceParent), false);
        assert.equal((await discardWorkspace(workspaceId)).status, 404);
      }
    });
    assert.equal(
      isMcpInvalidArguments(
        await workMcp("crdd.list_workspaces", {
          queueId: "queue-1",
        }),
        "crdd.list_workspaces",
      ),
      true,
    );
    const badTool = await workMcp("crdd.start_work_attempt", {
      workspaceId: "direct",
      unexpectedField: "unused",
    });
    assert.equal(
      isMcpInvalidArguments(badTool, "crdd.start_work_attempt"),
      true,
    );
    assert.deepEqual(JSON.parse(fs.readFileSync(queue, "utf8")), []);
    // 単発Task・Objectiveの受付済みの待機を観測する区間は、引渡しの直前まで実行枠を保持する。
    heldDispatch = holdDispatch();
    const startedTool = await workMcp("crdd.start_work_attempt", {
      workspaceId: "direct",
    });
    const startedToolResult = startedTool.result as CallToolResult;
    assert.equal(startedToolResult.isError, false);
    const toolEntry = startedToolResult.structuredContent as {
      status: string;
      attemptId: string;
      taskId: string;
    };
    assert.equal(toolEntry.status, "queued");
    assert.equal(toolEntry.taskId, taskId);
    assert.notEqual(toolEntry.attemptId, entry.attemptId);
    mcpRequest.abort();
    assert.deepEqual(await (await fetch(latestUrl)).json(), {
      taskId,
      attemptId: toolEntry.attemptId,
      workspaceId: "direct",
      availableActions: ["cancel"],
      state: "accepted",
      waitingReason: "workspace_busy",
    });
    const nextSignal = new AbortController().signal;
    const repeatedTool = (
      await workMcp(
        "crdd.start_work_attempt",
        { workspaceId: "direct" },
        nextSignal,
      )
    ).result as CallToolResult;
    assert.equal(repeatedTool.isError, true);
    assert.deepEqual(repeatedTool.structuredContent, {
      status: "blocked",
      reason: "task_in_use",
    });
    assert.deepEqual(JSON.parse(fs.readFileSync(queue, "utf8")), [
      { taskId, attemptId: toolEntry.attemptId },
    ]);
    assert.equal(
      (await write(cancelResource(toolEntry.attemptId), {})).status,
      200,
    );
    const cancelledTool = await workMcp(
      "crdd.get_latest_work_attempt",
      {},
      nextSignal,
    );
    assert.deepEqual(
      (cancelledTool.result as CallToolResult).structuredContent,
      {
        taskId,
        attemptId: toolEntry.attemptId,
        workspaceId: "direct",
        availableActions: [],
        state: "terminal",
        outcome: "cancelled",
      },
    );
    const objectiveStart = `objectives/${objective.id}/start`;
    const missingObjective = await write(`objectives/${missingWorkId}/start`, {
      workspaceId: "direct",
    });
    assert.equal(missingObjective.status, 404);
    assert.deepEqual(await missingObjective.json(), {
      error: "work_definition_not_found",
    });
    assert.equal(
      (
        await write(objectiveStart, {
          workspaceId: "direct",
          firstTaskId: draft.id,
        })
      ).status,
      400,
    );
    await t.test(
      "Objectiveの開始は選定を指定できずRESTとMCPとも保存を変えない",
      async () => {
        const files = [
          queue,
          path.join(
            root,
            ".crdd",
            "works",
            "objectives",
            `${objective.id}.json`,
          ),
          path.join(root, ".crdd", "works", "tasks", `${draft.id}.json`),
        ];
        const before = files.map((file) => fs.readFileSync(file));
        const input = {
          workspaceId: "direct",
          choice: { provider: "codex", model: "gpt-5.5", effort: "low" },
        };
        const rest = await write(objectiveStart, input);
        assert.equal(rest.status, 400);
        assert.deepEqual(await rest.json(), { error: "invalid_request" });
        const tool = "crdd.start_objective";
        const mcp = await workMcp(
          tool,
          { objectiveId: objective.id, ...input },
          nextSignal,
        );
        assert.equal(isMcpInvalidArguments(mcp, tool), true);
        assert.deepEqual(
          files.map((file) => fs.readFileSync(file)),
          before,
        );
      },
    );
    assert.deepEqual(JSON.parse(fs.readFileSync(queue, "utf8")), []);
    await t.test(
      "同じRESTとMCPの単発Task開始だけがマージ競合中に受付できる",
      async () => {
        const git = (...args: string[]) =>
          execFileSync("git", ["-C", root, ...args], {
            stdio: "pipe",
            windowsHide: true,
          })
            .toString()
            .trim();
        const originalBranch = git("branch", "--show-current");
        const conflictPath = "merge-contract.txt";
        const set = (text: string) =>
          fs.writeFileSync(path.join(root, conflictPath), `${text}\n`);
        git("switch", "-c", "merge-contract-target");
        try {
          set("base");
          git("add", "--", conflictPath);
          git("commit", "-qm", "base conflict fixture");
          git("branch", "merge-contract-source");
          set("target");
          git("commit", "-qam", "target fixture");
          git("switch", "-q", "merge-contract-source");
          set("source");
          git("commit", "-qam", "source fixture");
          git("switch", "-q", "merge-contract-target");
          assert.throws(() => git("merge", "merge-contract-source"), {
            status: 1,
          });
          const conflictHead = git("rev-parse", "MERGE_HEAD");
          assert.equal(
            (await write(objectiveStart, { workspaceId: "direct" })).status,
            503,
          );
          const rejected = (
            await workMcp(
              "crdd.start_objective",
              { objectiveId: objective.id, workspaceId: "direct" },
              nextSignal,
            )
          ).result as CallToolResult;
          assert.equal(rejected.isError, true);
          assert.deepEqual(rejected.structuredContent, {
            status: "blocked",
            reason: "workspace_unavailable",
          });
          assert.equal(
            (
              await write(`tasks/${draft.id}/attempts`, {
                workspaceId: "direct",
              })
            ).status,
            409,
          );
          const standalone = await write(`tasks/${taskId}/attempts`, {
            workspaceId: "direct",
          });
          assert.equal(standalone.status, 202);
          const accepted = await standalone.json();
          const same = (
            await workMcp(
              "crdd.start_work_attempt",
              { workspaceId: "direct" },
              nextSignal,
            )
          ).result as CallToolResult;
          assert.equal(same.isError, true);
          assert.deepEqual(same.structuredContent, {
            status: "blocked",
            reason: "task_in_use",
          });
          assert.equal(
            (await write(cancelResource(accepted.attemptId), {})).status,
            200,
          );
          assert.deepEqual(JSON.parse(fs.readFileSync(queue, "utf8")), []);
          assert.equal(git("rev-parse", "MERGE_HEAD"), conflictHead);
          git("merge", "--abort");
        } finally {
          if (fs.existsSync(path.join(root, ".git", "MERGE_HEAD")))
            git("merge", "--abort");
          git("switch", "-q", originalBranch);
        }
      },
    );
    const coordination = await write(objectiveStart, { workspaceId: "direct" });
    assert.equal(coordination.status, 202);
    const queued = await coordination.json();
    assert.equal(queued.status, "queued");
    assert.equal(queued.taskId, draft.id);
    const firstLocation = `/api/repositories/${manifestValue.repositoryId}/tasks/${draft.id}/attempts/${queued.attemptId}`;
    assert.equal(coordination.headers.get("Location"), firstLocation);
    assert.deepEqual(
      await (await fetch(`${http.baseUrl}${firstLocation}`)).json(),
      {
        taskId: draft.id,
        attemptId: queued.attemptId,
        workspaceId: "direct",
        availableActions: [],
        state: "accepted",
        // 試験が実行枠を保持している区間なので、照会時に使用中と導出される。
        waitingReason: "workspace_busy",
      },
    );
    const same = await write(objectiveStart, { workspaceId: "direct" });
    assert.equal(same.status, 202);
    assert.equal(same.headers.get("Location"), firstLocation);
    assert.deepEqual(await same.json(), queued);
    assert.deepEqual(JSON.parse(fs.readFileSync(queue, "utf8")), [
      { taskId: draft.id, attemptId: queued.attemptId },
    ]);
    const sameViaMcp = (
      await workMcp(
        "crdd.start_objective",
        { objectiveId: objective.id, workspaceId: "direct" },
        nextSignal,
      )
    ).result as CallToolResult;
    assert.equal(sameViaMcp.isError, false);
    assert.deepEqual(sameViaMcp.structuredContent, queued);
    assert.deepEqual(JSON.parse(fs.readFileSync(queue, "utf8")), [
      { taskId: draft.id, attemptId: queued.attemptId },
    ]);
    assert.equal(
      (await write(`tasks/${draft.id}/attempts`, { workspaceId: "direct" }))
        .status,
      409,
    );
    const badObjective = await workMcp(
      "crdd.start_objective",
      {
        objectiveId: objective.id,
        workspaceId: "direct",
        firstTaskId: draft.id,
      },
      nextSignal,
    );
    assert.equal(
      isMcpInvalidArguments(badObjective, "crdd.start_objective"),
      true,
    );
    const progressUrl = `${endpoint}/objectives/${objective.id}/progress`;
    const expectedProgress = {
      objectiveId: objective.id,
      availableActions: ["rename"],
      coordinationState: "waiting",
      workspaceId: "direct",
      tasks: [
        {
          taskId: draft.id,
          title: draft.title,
          attempt: { attemptId: queued.attemptId, state: "accepted" },
        },
      ],
    };
    const progress = await fetch(progressUrl);
    assert.equal(progress.status, 200);
    assert.deepEqual(await progress.json(), expectedProgress);
    const progressHead = await fetch(progressUrl, { method: "HEAD" });
    assert.equal(progressHead.status, 200);
    assert.equal(await progressHead.text(), "");
    const mcpProgress = (
      await workMcp(
        "crdd.get_objective_progress",
        { objectiveId: objective.id },
        nextSignal,
      )
    ).result as CallToolResult;
    assert.equal(mcpProgress.isError, false);
    assert.deepEqual(mcpProgress.structuredContent, expectedProgress);
    const objectiveConflict = (
      target: { id: string; taskId: string },
      action: "pause" | "end" | "resume",
      status: 409 | 503,
      reason: string,
    ) =>
      expectWorkConflict(
        `objectives/${target.id}/${action}`,
        {},
        `${action}_objective`,
        { objectiveId: target.id },
        status,
        status === 503 ? "lock_contended" : "work_attempt_not_ready",
        reason,
        [
          path.join(works, "objectives", `${target.id}.json`),
          path.join(works, "tasks", `${target.taskId}.json`),
        ],
      );
    const currentObjectiveTarget = { id: objective.id, taskId: draft.id };
    const pause = `objectives/${objective.id}/pause`;
    assert.equal(
      (await write(`objectives/${missingWorkId}/pause`, {})).status,
      404,
    );
    assert.equal((await write(pause, { workspaceId: "direct" })).status, 400);
    await t.test(
      "Objectiveの一時停止は短期ロックと元の調停状態を両入口で区別する",
      async () => {
        await withHeldWorkLock("objective", objective.id, () =>
          objectiveConflict(
            currentObjectiveTarget,
            "pause",
            503,
            "lock_contended",
          ),
        );
        await objectiveConflict(
          currentObjectiveTarget,
          "pause",
          409,
          "objective_not_owner",
        );
      },
    );
    assert.equal(heldDispatch.release(), true);
    const objectiveHandoff = await prepareWorkspaceWorkAttempt(
      {
        root: executionAccess.root,
        principalId: executionAccess.principalId,
        revalidate: executionAccess.authorizeWorkWrite,
      },
      "direct",
      { taskId: queued.taskId, attemptId: queued.attemptId },
      {
        objectiveId: objective.id,
        first: { taskId: queued.taskId, attemptId: queued.attemptId },
      },
    );
    assert.equal(objectiveHandoff.status, "prepared");
    await t.test(
      "実行枠の使用中はObjective再開を両入口で状態の衝突にする",
      () =>
        objectiveConflict(
          currentObjectiveTarget,
          "resume",
          409,
          "workspace_busy",
        ),
    );
    assert.equal(
      (await write(objectiveStart, { workspaceId: "direct" })).status,
      409,
    );
    const taskFile = path.join(works, "tasks", `${draft.id}.json`);
    const taskBeforePause = fs.readFileSync(taskFile, "utf8");
    const queueBeforePause = fs.readFileSync(queue, "utf8");
    const paused = await write(pause, {});
    assert.equal(paused.status, 200);
    assert.equal(
      (await write(objectiveStart, { workspaceId: "direct" })).status,
      409,
    );
    assert.deepEqual(await paused.json(), { status: "saved", state: "paused" });
    const mcpPause = (
      await workMcp(
        "crdd.pause_objective",
        { objectiveId: objective.id },
        nextSignal,
      )
    ).result as CallToolResult;
    assert.equal(mcpPause.isError, false);
    assert.deepEqual(mcpPause.structuredContent, {
      status: "saved",
      state: "paused",
    });
    assert.equal(
      (await (await fetch(progressUrl)).json()).coordinationState,
      "paused",
    );
    assert.equal(fs.readFileSync(taskFile, "utf8"), taskBeforePause);
    assert.equal(fs.readFileSync(queue, "utf8"), queueBeforePause);
    assert.equal(objectiveHandoff.launch.assertLive(), true);
    const unownedResume = await write(`objectives/${objective.id}/resume`, {});
    assert.equal(unownedResume.status, 503);
    const stillPaused = await (await fetch(progressUrl)).json();
    assert.equal(stillPaused.coordinationState, "paused");
    assert.ok(!stillPaused.availableActions.includes("resume"));
    const detailUrl = `${endpoint}/objectives/${objective.id}`;
    const withoutOwner = await (await fetch(detailUrl)).json();
    assert.deepEqual(
      withoutOwner.availableActions,
      stillPaused.availableActions,
    );
    const finishObjective = deferred<void>();
    // 調停中の先頭試行を取り出し役が起動済みとして持ち、取消先を公開する。
    const currentObjective = startOwnedAttempt(
      { taskId: queued.taskId, attemptId: queued.attemptId },
      executionAccess.principalId,
      () => true,
      () => finishObjective.promise,
    );
    try {
      const child = await currentObjective.signal;
      const liveProgress = await (await fetch(progressUrl)).json();
      assert.ok(liveProgress.availableActions.includes("resume"));
      const liveDetail = await (await fetch(detailUrl)).json();
      assert.deepEqual(
        liveDetail.availableActions,
        liveProgress.availableActions,
      );
      const detailViaMcp = (
        await invokeWorkTool(
          "crdd.get_objective",
          { objectiveId: objective.id },
          nextSignal,
        )
      ).result as CallToolResult;
      assert.equal(detailViaMcp.isError, false);
      assert.deepEqual(detailViaMcp.structuredContent, liveDetail);
      assert.ok(liveDetail.availableActions.includes("rename"));
      assert.equal(liveDetail.availableActions.includes("update"), false);
      assert.equal(liveDetail.availableActions.includes("delete"), false);
      const objectiveRename = (
        await invokeWorkTool(
          "crdd.update_objective",
          {
            objectiveId: objective.id,
            title: "調停中に変えた表示名",
          },
          nextSignal,
        )
      ).result as CallToolResult;
      assert.equal(objectiveRename.isError, false);
      assert.deepEqual(objectiveRename.structuredContent, { id: objective.id });
      const renamedObjective = await (await fetch(detailUrl)).json();
      assert.deepEqual(renamedObjective, {
        ...liveDetail,
        title: "調停中に変えた表示名",
      });
      const blockedObjectivePatch = await write(
        `objectives/${objective.id}`,
        { definition: { purpose: "調停中は変えない" } },
        "PATCH",
      );
      assert.equal(blockedObjectivePatch.status, 409);
      assert.equal(
        (await blockedObjectivePatch.json()).details.reason,
        "definition_in_use",
      );
      assert.equal(
        (
          await write(
            `objectives/${objective.id}`,
            { title: liveDetail.title },
            "PATCH",
          )
        ).status,
        200,
      );
      let writeAllowed = true;
      const publishDetail = await prepareWorkDefinitionReply(
        { ...executionAccess, canOfferWorkActions: () => writeAllowed },
        { kind: "read", resource: "objective", id: objective.id },
        manifestValue.repositoryId,
        workRuns,
      );
      writeAllowed = false;
      assert.deepEqual(publishDetail(), {
        status: "available",
        value: { ...liveDetail, availableActions: [] },
      });
      writeAllowed = true;
      assert.deepEqual(liveProgress.tasks[0]?.attempt?.availableActions, [
        "cancel",
      ]);
      const liveViaMcp = (
        await workMcp(
          "crdd.get_objective_progress",
          { objectiveId: objective.id },
          nextSignal,
        )
      ).result as CallToolResult;
      assert.equal(liveViaMcp.isError, false);
      assert.deepEqual(liveViaMcp.structuredContent, liveProgress);
      assert.equal(child.aborted, false);
      const notified = await write(
        `tasks/${draft.id}/attempts/${queued.attemptId}/cancel`,
        {},
      );
      assert.equal(notified.status, 202);
      assert.equal(notified.headers.get("Location"), firstLocation);
      assert.deepEqual(await notified.json(), {
        status: "cancellation_requested",
        taskId: draft.id,
        attemptId: queued.attemptId,
      });
      assert.equal(child.aborted, true);
      const stoppingProgress = await (await fetch(progressUrl)).json();
      assert.deepEqual(publishDetail(), {
        status: "available",
        value: {
          ...liveDetail,
          availableActions: stoppingProgress.availableActions,
        },
      });
      assert.equal(
        stoppingProgress.tasks[0]?.attempt?.availableActions,
        undefined,
      );
      assert.equal(
        (
          await fetch(`${http.baseUrl}${firstLocation}`).then((value) =>
            value.json(),
          )
        ).state,
        "dispatching",
      );
      assert.equal(
        (
          await write(
            `tasks/${draft.id}/attempts/${queued.attemptId}/cancel`,
            {},
          )
        ).status,
        409,
      );
    } finally {
      finishObjective.resolve();
      await currentObjective.completed;
    }
    // 通知と確定の競合では、元の処置が返す終端を優先する。
    assert.equal(
      (
        await objectiveHandoff.settle({
          cleanup: "confirmed",
          outcome: "completed",
        })
      ).status,
      "settled",
    );
    assert.equal(
      (await fetch(`${endpoint}/objectives/${missingWorkId}/progress`)).status,
      404,
    );
    fs.writeFileSync(
      path.join(works, "tasks", `${draft.id}.json.pending`),
      "unconfirmed",
    );
    const pending = await fetch(`${http.baseUrl}${location}`);
    assert.equal((await fetch(progressUrl)).status, 503);
    assert.equal((await fetch(objectivesUrl)).status, 200);
    assert.equal(pending.status, 200);
    const confirmedTask = await pending.json();
    assert.equal(confirmedTask.id, draft.id);
    const pendingTool = (
      await invokeWorkTool("crdd.get_task", { taskId: draft.id }, signal.signal)
    ).result as CallToolResult;
    assert.equal(pendingTool.isError, false);
    assert.deepEqual(pendingTool.structuredContent, confirmedTask);
    fs.rmSync(path.join(works, "tasks", `${draft.id}.json.pending`));
    const pendingObjective = path.join(
      works,
      "objectives",
      `${objective.id}.json.pending`,
    );
    fs.writeFileSync(pendingObjective, "unconfirmed");
    try {
      assert.equal((await fetch(objectivesUrl)).status, 200);
      assert.equal((await fetch(progressUrl)).status, 503);
    } finally {
      fs.rmSync(pendingObjective);
    }
    const resume = `objectives/${objective.id}/resume`;
    assert.equal(
      (await write(`objectives/${missingWorkId}/resume`, {})).status,
      404,
    );
    assert.equal((await write(resume, { workspaceId: "direct" })).status, 400);
    const badResume = await workMcp(
      "crdd.resume_objective",
      { objectiveId: objective.id, attemptId: queued.attemptId },
      nextSignal,
    );
    assert.equal(
      isMcpInvalidArguments(badResume, "crdd.resume_objective"),
      true,
    );
    await t.test(
      "RESTとMCPのObjective再開はGit確認中に替わった保存先へ進まない",
      async (t) => {
        const objectiveFile = path.join(
          root,
          ".crdd",
          "works",
          "objectives",
          `${objective.id}.json`,
        );
        const taskFile = path.join(
          root,
          ".crdd",
          "works",
          "tasks",
          `${draft.id}.json`,
        );
        const previous = [objectiveFile, taskFile, queue].map((file) =>
          fs.readFileSync(file),
        );
        const gitHead = path.join(root, ".git", "HEAD");
        const objectiveLock = path.join(
          root,
          ".crdd",
          "lock",
          `execution-model.objective.${createHash("sha256").update(objective.id.toLowerCase()).digest("hex")}.lock`,
        );
        for (const transport of ["REST", "MCP"] as const) {
          const directory = path.dirname(
            transport === "REST" ? taskFile : queue,
          );
          const parked = `${directory}.resume-original`;
          const open = fs.openSync;
          let selected = false;
          let released = false;
          let replaced = false;
          const remove = fs.rmSync;
          const observeRelease = t.mock.method(
            fs,
            "rmSync",
            (...args: Parameters<typeof remove>) => {
              remove(...args);
              if (selected && args[0] === objectiveLock) released = true;
            },
          );
          const replaceOnGit = t.mock.method(
            fs,
            "openSync",
            (...args: Parameters<typeof open>) => {
              if (args[0] === objectiveFile && args[1] === "r") selected = true;
              if (released && !replaced && args[0] === gitHead) {
                fs.renameSync(directory, parked);
                replaced = true;
                fs.cpSync(parked, directory, { recursive: true });
              }
              return open(...args);
            },
          );
          try {
            if (transport === "REST") {
              const unavailable = await write(resume, {});
              assert.equal(replaced, true);
              assert.equal(unavailable.status, 503);
              assert.equal(
                (await unavailable.json()).error,
                "execution_definition_unavailable",
              );
            } else {
              const unavailable = (
                await workMcp(
                  "crdd.resume_objective",
                  { objectiveId: objective.id },
                  nextSignal,
                )
              ).result as CallToolResult;
              assert.equal(unavailable.isError, true);
              assert.deepEqual(unavailable.structuredContent, {
                status: "blocked",
                reason: "storage_unavailable",
              });
            }
            assert.equal(replaced, true);
            assert.deepEqual(
              [objectiveFile, taskFile, queue].map((file) =>
                fs.readFileSync(file),
              ),
              previous,
            );
          } finally {
            observeRelease.mock.restore();
            replaceOnGit.mock.restore();
            if (replaced) {
              fs.rmSync(directory, { recursive: true });
              fs.renameSync(parked, directory);
            }
          }
        }
      },
    );
    await t.test(
      "Objective再開は保存後の差替え先を予約せず、応答直前も確定結果を隠す",
      async (t) => {
        const tasks = path.join(root, ".crdd", "works", "tasks");
        const parked = `${tasks}.resume-original`;
        const objectiveFile = path.join(
          root,
          ".crdd",
          "works",
          "objectives",
          `${objective.id}.json`,
        );
        const initialObjective = fs.readFileSync(objectiveFile);
        const dispatchName = `execution-model.dispatch.${createHash("sha256").update("direct").digest("hex")}.lock`;
        const dispatch = path.join(root, ".crdd", "lock", dispatchName);
        for (const phase of [
          "before_reservation",
          "before_response",
          "after_save_disconnect",
        ] as const) {
          let replacements = 0;
          let reservations = 0;
          let event: Promise<void> | undefined;
          let replaceOnDisclosure = false;
          const request = new AbortController();
          const replace = () => {
            fs.renameSync(tasks, parked);
            replacements++;
            fs.cpSync(parked, tasks, { recursive: true });
          };
          const runs = {
            ...workRuns,
            wake() {
              reservations++;
              return true;
            },
          };
          const remove = fs.rmSync;
          const afterRelease = t.mock.method(
            fs,
            "rmSync",
            (...args: Parameters<typeof remove>) => {
              remove(...args);
              if (
                args[0] === dispatch &&
                phase !== "before_response" &&
                !event
              ) {
                event = Promise.resolve().then(() => {
                  if (phase === "before_reservation") replace();
                  else request.abort();
                });
              }
            },
          );
          try {
            const publish = await prepareWorkAttemptReply(
              { kind: "local", repository: repo.capability },
              runs,
              manifestValue.repositoryId,
              {
                ...executionAccess,
                authorizeWorkWrite: () => {
                  if (replaceOnDisclosure && replacements === 0) replace();
                  return (
                    !request.signal.aborted &&
                    executionAccess.authorizeWorkWrite()
                  );
                },
              },
              { kind: "resumeObjective", objectiveId: objective.id },
              request.signal,
            );
            await event;
            if (phase === "after_save_disconnect") {
              assert.equal(request.signal.aborted, true);
              assert.equal(reservations, 1);
              assert.equal(replacements, 0);
              assert.deepEqual(publish(), { kind: "cancelled" });
              continue;
            }
            if (phase === "before_response") {
              assert.deepEqual(publish(), {
                kind: "result",
                value: { status: "continuation_accepted" },
              });
              replaceOnDisclosure = true;
            }
            assert.equal(reservations, phase === "before_response" ? 1 : 0);
            assert.deepEqual(publish(), {
              kind: "result",
              value: { status: "unconfirmed" },
            });
            assert.equal(replacements, 1);
          } finally {
            afterRelease.mock.restore();
            if (replacements > 0) {
              fs.rmSync(tasks, { recursive: true });
              fs.renameSync(parked, tasks);
            }
            fs.writeFileSync(objectiveFile, initialObjective);
          }
        }
      },
    );
    const resumedObjective = await write(resume, {});
    assert.equal(resumedObjective.status, 202);
    assert.equal(
      resumedObjective.headers.get("Location"),
      new URL(progressUrl).pathname,
    );
    assert.deepEqual(await resumedObjective.json(), {
      status: "continuation_accepted",
    });
    const deadline = performance.now() + 5_000;
    let finishedProgress: unknown;
    do {
      const progress = await fetch(progressUrl);
      if (progress.ok) {
        const value = await progress.json();
        if (value.coordinationState === "ended") {
          finishedProgress = value;
          break;
        }
      }
      await waitForWorkTimer(50);
    } while (performance.now() < deadline);
    assert.deepEqual(finishedProgress, {
      ...expectedProgress,
      coordinationState: "ended",
      availableActions: ["rename", "update", "delete"],
      tasks: [
        {
          taskId: draft.id,
          title: draft.title,
          attempt: {
            attemptId: queued.attemptId,
            state: "terminal",
            outcome: "completed",
          },
        },
      ],
    });
    assert.deepEqual(JSON.parse(fs.readFileSync(queue, "utf8")), []);
    const retryObjectiveTitle = "再試行のObjective";
    const retryObjective = await write("objectives", {
      ...objectiveInput,
      title: retryObjectiveTitle,
    });
    assert.equal(retryObjective.status, 201);
    const retryObjectiveId = (await retryObjective.json()).id as string;
    const retryCreated = await write("tasks", {
      ...draftInput,
      title: "再試行するTask",
      objectiveId: retryObjectiveId,
    });
    assert.equal(retryCreated.status, 201);
    const retryTask = {
      id: (await retryCreated.json()).id as string,
      objectiveId: retryObjectiveId,
    };
    const retryProgress = `objectives/${retryTask.objectiveId}/progress`;
    const retryResume = `objectives/${retryTask.objectiveId}/resume`;
    const objectivePageItems = [
      {
        objectiveId: draft.objectiveId,
        title: objective.title,
        coordinationState: "ended",
        workspaceId: "direct",
      },
      {
        objectiveId: retryTask.objectiveId,
        title: retryObjectiveTitle,
        coordinationState: "idle",
        workspaceId: null,
      },
    ].sort((a, b) => a.objectiveId.localeCompare(b.objectiveId));
    const firstObjectiveId = objectivePageItems[0]?.objectiveId;
    assert.deepEqual(await (await fetch(`${objectivesUrl}?limit=1`)).json(), {
      objectives: [objectivePageItems[0]],
      continuation: firstObjectiveId,
    });
    assert.deepEqual(
      await (
        await fetch(`${objectivesUrl}?limit=1&cursor=${firstObjectiveId}`)
      ).json(),
      {
        objectives: [objectivePageItems[1]],
        continuation: null,
      },
    );
    await t.test(
      "HTTPとMCPで定義の登録・個別取得・ページングを共有する",
      async () => {
        const tool = async (name: string, args: object) =>
          (await invokeWorkTool(`crdd.${name}`, args, signal.signal))
            .result as CallToolResult;
        const createdId = (result: CallToolResult) => {
          assert.equal(result.isError, false);
          const value = result.structuredContent;
          assert.ok(value && typeof value === "object" && "id" in value);
          assert.ok(typeof value.id === "string");
          return value.id;
        };
        const loaded = await tool("get_task", { taskId: draft.id });
        assert.equal(loaded.isError, false);
        assert.deepEqual(
          loaded.structuredContent,
          await (await fetch(`${endpoint}/tasks/${draft.id}`)).json(),
        );
        const page = await tool("list_objectives", {
          limit: 1,
          cursor: firstObjectiveId,
        });
        assert.equal(page.isError, false);
        assert.deepEqual(
          page.structuredContent,
          await (
            await fetch(`${objectivesUrl}?limit=1&cursor=${firstObjectiveId}`)
          ).json(),
        );
        const draftFile = path.join(
          works,
          "objectives",
          "00000000-0000-4000-8000-000000feed06.json.pending",
        );
        fs.writeFileSync(draftFile, "{", { flag: "wx" });
        try {
          const first = await fetch(`${objectivesUrl}?limit=1`);
          assert.equal(first.status, 200);
          const listed = await tool("list_objectives", { limit: 1 });
          assert.equal(listed.isError, false);
          const confirmed = await first.json();
          assert.equal(confirmed.objectives[0].objectiveId, firstObjectiveId);
          assert.deepEqual(listed.structuredContent, confirmed);
        } finally {
          fs.unlinkSync(draftFile);
        }
        const missing = await tool("get_objective", {
          objectiveId: missingWorkId,
        });
        assert.equal(missing.isError, true);
        assert.deepEqual(missing.structuredContent, { status: "missing" });
        const taskRequest = {
          ...record,
          title: "通信のTask",
        };
        const deniedField = {
          ...taskRequest,
          definition: {
            ...taskRequest.definition,
            extra: "not part of the definition",
          },
        };
        const savedBefore = fs.readdirSync(path.join(works, "tasks")).sort();
        assert.equal((await write("tasks", deniedField)).status, 400);
        assert.equal(
          isMcpInvalidArguments(
            await invokeWorkTool(
              "crdd.create_task",
              deniedField,
              signal.signal,
            ),
            "crdd.create_task",
          ),
          true,
        );
        assert.deepEqual(
          fs.readdirSync(path.join(works, "tasks")).sort(),
          savedBefore,
        );
        const createdObjective = await tool("create_objective", {
          ...objectiveInput,
          title: "通信のObjective",
        });
        const newObjective = { id: createdId(createdObjective) };
        const newTaskInput = { ...taskRequest, objectiveId: newObjective.id };
        const createdTask = await tool("create_task", newTaskInput);
        const newTask = {
          ...newTaskInput,
          id: createdId(createdTask),
        };
        const createConflict = await write("tasks", newTask);
        assert.equal(createConflict.status, 400);
        await createConflict.body?.cancel();
        assert.ok(
          isMcpInvalidArguments(
            await invokeWorkTool("crdd.create_task", newTask, signal.signal),
            "crdd.create_task",
          ),
        );
        const readObjective = await tool("get_objective", {
          objectiveId: newObjective.id,
        });
        assert.equal(readObjective.isError, false);
        assert.deepEqual(
          readObjective.structuredContent,
          await (await fetch(`${objectivesUrl}/${newObjective.id}`)).json(),
        );
        const restDependent = await write("tasks", {
          ...newTaskInput,
          title: "RESTの依存元",
          requires: [newTask.id],
        });
        assert.equal(restDependent.status, 201);
        const restId = (await restDependent.json()).id as string;
        const mcpDependent = await tool("create_task", {
          ...newTaskInput,
          title: "MCPの依存元",
          requires: [newTask.id],
        });
        const mcpId = createdId(mcpDependent);
        const graph = await (
          await fetch(`${objectivesUrl}/${newObjective.id}`)
        ).json();
        assert.deepEqual(graph.taskIds, [newTask.id, restId, mcpId]);
        assert.deepEqual(
          graph.dependencies,
          [restId, mcpId].map((taskId) => ({
            taskId,
            requires: newTask.id,
          })),
        );
        assert.deepEqual(
          (await tool("get_objective", { objectiveId: newObjective.id }))
            .structuredContent,
          graph,
        );
        {
          const prior = fs.readdirSync(path.join(works, "tasks")).sort();
          const suspicious = {
            ...newTaskInput,
            definition: {
              ...newTaskInput.definition,
              instruction: `ghp_${"A".repeat(36)}`,
            },
          };
          const refused = await write("tasks", suspicious);
          assert.equal(refused.status, 403);
          assert.deepEqual(await refused.json(), { error: "request_rejected" });
          const toolRefused = await tool("create_task", suspicious);
          assert.equal(toolRefused.isError, true);
          assert.deepEqual(toolRefused.structuredContent, {
            status: "blocked",
            reason: "definition_not_permitted",
          });
          assert.deepEqual(
            fs.readdirSync(path.join(works, "tasks")).sort(),
            prior,
          );
          assert.deepEqual(
            await (await fetch(`${objectivesUrl}/${newObjective.id}`)).json(),
            graph,
          );
        }
        const busyTask = {
          ...record,
          title: "競合するTask",
          objectiveId: newObjective.id,
        };
        const key = createHash("sha256").update(newObjective.id).digest("hex");
        const beforeLock = fs.readdirSync(path.join(works, "tasks")).sort();
        const held = acquireLock({
          directory: path.join(root, ".crdd", "lock"),
          name: `execution-model.objective.${key}.lock`,
          identity: "parity-fixture",
        });
        assert.equal(held.status, "acquired");
        try {
          const busy = await write("tasks", busyTask);
          assert.equal(busy.status, 503);
          assert.equal(busy.headers.get("Retry-After"), "1");
          const failure = await busy.json();
          assert.deepEqual(failure, {
            error: "lock_contended",
            details: { status: "blocked", reason: "lock_contended" },
          });
          const busyTool = await tool("create_task", busyTask);
          assert.equal(busyTool.isError, true);
          assert.deepEqual(busyTool.structuredContent, failure.details);
          assert.equal(held.lock.assertLive(), true);
          assert.deepEqual(
            fs.readdirSync(path.join(works, "tasks")).sort(),
            beforeLock,
          );
        } finally {
          assert.equal(held.lock.release(), true);
        }
      },
    );
    // 合成環境には実行するAIの選定がなく、Serverが引き渡すと起動前に失敗で閉じる。
    // 再試行の確定を試験から順に行うため、この区間だけ取り出し役を起こさない代役にする。
    const idleRun = t.mock.method(workRuns, "wake", () => true);
    const retryStart = await write(
      `objectives/${retryTask.objectiveId}/start`,
      { workspaceId: "direct" },
    );
    assert.equal(retryStart.status, 202);
    const original = await retryStart.json();
    const settleRetry = async (
      attemptId: string,
      outcome: "failed" | "cancelled",
    ) => {
      const attempt = await prepareWorkspaceWorkAttempt(
        {
          root: executionAccess.root,
          principalId: executionAccess.principalId,
          revalidate: executionAccess.authorizeWorkWrite,
        },
        "direct",
        { taskId: retryTask.id, attemptId },
        {
          objectiveId: retryTask.objectiveId,
          first: { taskId: retryTask.id, attemptId: original.attemptId },
        },
      );
      assert.equal(attempt.status, "prepared");
      assert.equal(
        (await attempt.settle({ cleanup: "confirmed", outcome })).status,
        "settled",
      );
    };
    await settleRetry(original.attemptId, "failed");
    const retryTarget = { id: retryTask.objectiveId, taskId: retryTask.id };
    await t.test(
      "Objectiveの終了・再開は短期ロック競合なら両入口で再試行を案内する",
      () =>
        withHeldWorkLock("objective", retryTarget.id, async () => {
          await objectiveConflict(retryTarget, "end", 503, "lock_contended");
          await objectiveConflict(retryTarget, "resume", 503, "lock_contended");
        }),
    );
    const retried = await write(retryResume, {});
    assert.equal(retried.status, 202);
    assert.deepEqual(await retried.json(), { status: "continuation_accepted" });
    assert.equal(
      retried.headers.get("Location"),
      new URL(`${endpoint}/${retryProgress}`).pathname,
    );
    const afterFailed = await (
      await fetch(`${endpoint}/${retryProgress}`)
    ).json();
    const reentryId = afterFailed.tasks[0]?.attempt?.attemptId;
    assert.ok(typeof reentryId === "string");
    assert.notEqual(reentryId, original.attemptId);
    const retryRead = await fetch(
      `${endpoint}/tasks/${retryTask.id}/attempts/${reentryId}`,
    );
    assert.equal(retryRead.status, 200);
    assert.deepEqual(await retryRead.json(), {
      taskId: retryTask.id,
      attemptId: reentryId,
      workspaceId: "direct",
      availableActions: [],
      state: "accepted",
    });
    assert.equal((await write(retryResume, {})).status, 202);
    const repeatedContinuation = await (
      await fetch(`${endpoint}/${retryProgress}`)
    ).json();
    assert.equal(repeatedContinuation.tasks[0]?.attempt?.attemptId, reentryId);
    await settleRetry(reentryId, "cancelled");
    const mcpResume = (
      await workMcp(
        "crdd.resume_objective",
        { objectiveId: retryTask.objectiveId },
        nextSignal,
      )
    ).result as CallToolResult;
    assert.equal(mcpResume.isError, false);
    assert.deepEqual(mcpResume.structuredContent, {
      status: "continuation_accepted",
    });
    const mcpProgressAfterResume = await (
      await fetch(`${endpoint}/${retryProgress}`)
    ).json();
    const newTrial = mcpProgressAfterResume.tasks[0]?.attempt?.attemptId;
    assert.ok(typeof newTrial === "string");
    assert.notEqual(newTrial, reentryId);
    const retryEnd = `objectives/${retryTask.objectiveId}/end`;
    await t.test("待機中の試行があればObjective終了を両入口で拒否する", () =>
      objectiveConflict(retryTarget, "end", 409, "attempt_in_progress"),
    );
    await settleRetry(newTrial, "failed");
    const httpResume = await write(retryResume, {});
    assert.equal(httpResume.status, 202);
    assert.equal(
      httpResume.headers.get("Location"),
      new URL(`${endpoint}/${retryProgress}`).pathname,
    );
    assert.deepEqual(await httpResume.json(), {
      status: "continuation_accepted",
    });
    const httpProgressAfterResume = await (
      await fetch(`${endpoint}/${retryProgress}`)
    ).json();
    const finalTrial = httpProgressAfterResume.tasks[0]?.attempt?.attemptId;
    assert.ok(typeof finalTrial === "string");
    assert.notEqual(finalTrial, newTrial);
    await settleRetry(finalTrial, "failed");
    assert.ok(idleRun.mock.callCount() > 0);
    idleRun.mock.restore();
    const endedMcp = (
      await workMcp(
        "crdd.end_objective",
        {
          objectiveId: retryTask.objectiveId,
        },
        nextSignal,
      )
    ).result as CallToolResult;
    assert.equal(endedMcp.isError, false);
    const ended = await write(retryEnd, {});
    assert.equal(ended.status, 200);
    assert.deepEqual(await ended.json(), { status: "saved", state: "ended" });
    assert.deepEqual(endedMcp.structuredContent, {
      status: "saved",
      state: "ended",
    });
    assert.deepEqual(
      await (
        await fetch(`${endpoint}/objectives/${retryTask.objectiveId}/progress`)
      ).json(),
      {
        objectiveId: retryTask.objectiveId,
        coordinationState: "ended",
        availableActions: ["rename", "update", "delete"],
        workspaceId: "direct",
        tasks: [
          {
            taskId: retryTask.id,
            title: "再試行するTask",
            attempt: {
              attemptId: finalTrial,
              state: "terminal",
              outcome: "failed",
            },
          },
        ],
      },
    );
    const recoveryDir = path.join(root, ".crdd", "recovery");
    let unfinished: string | undefined;
    const renameTask = fs.renameSync;
    const interruptPublication = t.mock.method(
      fs,
      "renameSync",
      (...args: Parameters<typeof renameTask>) => {
        const candidate = args[0];
        if (
          typeof candidate === "string" &&
          candidate.endsWith(".json.pending") &&
          path.dirname(candidate) === path.join(works, "tasks")
        ) {
          unfinished = candidate;
          throw Error("fixture_task_publication_interrupted");
        }
        return renameTask(...args);
      },
    );
    const unfinishedTitle = "出版が中断したTask";
    let unavailable: Response;
    try {
      unavailable = await write("tasks", { ...record, title: unfinishedTitle });
    } finally {
      interruptPublication.mock.restore();
    }
    assert.ok(unfinished);
    const unfinishedId = path.basename(unfinished, ".json.pending");
    assert.equal(unavailable.status, 503);
    const unavailableBody = await unavailable.json();
    assert.match(
      unavailableBody.details.recoveryId,
      /^work-write\.[a-f0-9]{64}$/u,
    );
    assert.deepEqual(unavailableBody, {
      error: "execution_definition_unavailable",
      details: {
        status: "unconfirmed",
        recoveryId: unavailableBody.details.recoveryId,
      },
    });
    const unfinishedRecoveryFile = `work-write.t-${unfinishedId}.${unavailableBody.details.recoveryId.slice("work-write.".length)}.json`;
    assert.deepEqual(
      JSON.parse(
        fs.readFileSync(path.join(recoveryDir, unfinishedRecoveryFile), "utf8"),
      ).locks,
      [],
    );
    assert.equal(
      JSON.parse(fs.readFileSync(unfinished, "utf8")).title,
      unfinishedTitle,
    );
    assert.equal(
      fs.existsSync(path.join(works, "tasks", `${unfinishedId}.json`)),
      false,
    );
    const lockDir = path.join(root, ".crdd", "lock");
    const remove = fs.rmSync;
    await t.test(
      "試行取消のロック解放失敗はREST・MCP HTTP・MCP stdioに元の試行と回復IDを返す",
      async (t) => {
        const factory = createMcpServerFactory({
          workAttempts: {
            runs: workRuns,
            repository: { kind: "local", directory: root },
          },
        });
        const bearerToken = "synthetic-work-recovery-transport";
        const mcp = await startMcpHttpFixture(factory, {
          port: 0,
          bearerToken,
        });
        t.after(async () => {
          assert.equal((await mcp.close()).cleanupConfirmed, true);
        });
        const meta = {
          "io.modelcontextprotocol/protocolVersion":
            MCP_COORDINATOR_PROTOCOL_VERSION,
          "io.modelcontextprotocol/clientCapabilities": {},
        };
        async function sendMcp(
          surface: "mcp-http" | "mcp-stdio",
          operation:
            | { method: "server/discover" }
            | { method: "tools/call"; name: string; arguments: object },
        ): Promise<McpResponse> {
          const params =
            operation.method === "server/discover"
              ? { _meta: meta }
              : {
                  _meta: meta,
                  name: operation.name,
                  arguments: operation.arguments,
                };
          const frame = {
            jsonrpc: "2.0",
            id: 1,
            method: operation.method,
            params,
          };
          if (surface === "mcp-http") {
            const response = await fetch(
              `http://${mcp.host}:${mcp.port}${mcp.endpoint}`,
              {
                method: "POST",
                headers: {
                  authorization: `Bearer ${bearerToken}`,
                  accept: "application/json, text/event-stream",
                  "content-type": "application/json",
                  "mcp-protocol-version": MCP_COORDINATOR_PROTOCOL_VERSION,
                  "mcp-method": operation.method,
                  ...(operation.method === "tools/call" && {
                    "mcp-name": operation.name,
                  }),
                },
                body: JSON.stringify(frame),
              },
            );
            assert.equal(response.status, 200);
            return response.json();
          }
          const input = new PassThrough();
          let body = "";
          const output = new Writable({
            write(chunk, _encoding, done) {
              body += String(chunk);
              done();
              input.end();
            },
          });
          try {
            const result = runMcpStdio(
              factory,
              input,
              output,
              AbortSignal.timeout(5_000),
            );
            input.write(`${JSON.stringify(frame)}\n`);
            assert.equal((await result).transportCleanupConfirmed, true);
            return JSON.parse(body);
          } finally {
            input.destroy();
            output.destroy();
          }
        }
        const discover = { method: "server/discover" } as const;
        const reference = await sendMcp("mcp-http", discover);
        assert.deepEqual(await sendMcp("mcp-stdio", discover), reference);
        assert.ok(reference.result);
        const discovery = reference.result as {
          capabilities?: unknown;
          ttlMs?: unknown;
          cacheScope?: unknown;
        };
        assert.deepEqual(discovery.capabilities, {
          tools: { listChanged: false },
        });
        assert.equal(discovery.ttlMs, 0);
        assert.equal(discovery.cacheScope, "private");
        for (const surface of ["http", "mcp-http", "mcp-stdio"] as const) {
          const created = await write("tasks", {
            ...record,
            title: `取消排他の試験 ${surface}`,
          });
          assert.equal(created.status, 201);
          const id = (await created.json()).id as string;
          const admitted = await executeWorkAttemptOperation(executionAccess, {
            kind: "admit",
            input: { kind: "task", taskId: id, workspaceId: "direct" },
          });
          assert.equal(admitted.status, "queued");
          const pair = { taskId: id, attemptId: admitted.attemptId };
          const key = createHash("sha256").update(id).digest("hex");
          const lockName = `execution-model.task.${key}.lock`;
          const lockPath = path.join(lockDir, lockName);
          const fault = t.mock.method(
            fs,
            "rmSync",
            (...args: Parameters<typeof remove>) => {
              if (args[0] === lockPath)
                throw Error("fixture_lock_release_unconfirmed");
              return remove(...args);
            },
          );
          let details: unknown;
          try {
            if (surface === "http") {
              const response = await write(
                `tasks/${id}/attempts/${pair.attemptId}/cancel`,
                {},
              );
              assert.equal(response.status, 503);
              assert.equal(response.headers.has("Retry-After"), false);
              const body = await response.json();
              assert.equal(body.error, "execution_definition_unavailable");
              details = body.details;
            } else {
              const name = "crdd.cancel_work_attempt";
              const fields = {
                repositoryId: manifestValue.repositoryId,
                ...pair,
              };
              const invalid = await sendMcp(surface, {
                method: "tools/call",
                name,
                arguments: { ...fields, unexpected: true },
              });
              assert.ok(isMcpInvalidArguments(invalid, name));
              assert.equal(fs.existsSync(lockPath), false);
              const result = await sendMcp(surface, {
                method: "tools/call",
                name,
                arguments: fields,
              });
              const tool = result.result as CallToolResult;
              assert.equal(tool?.isError, true, JSON.stringify(result));
              details = tool.structuredContent;
            }
          } finally {
            fault.mock.restore();
          }
          assert.ok(
            details && typeof details === "object" && "recoveryId" in details,
          );
          const { recoveryId } = details;
          assert.ok(typeof recoveryId === "string");
          assert.match(recoveryId, /^work-write\.[a-f0-9]{64}$/u);
          assert.deepEqual(details, {
            status: "unconfirmed",
            reason: "lock_unconfirmed",
            recoveryId,
            ...pair,
          });
          const durable = JSON.parse(
            fs.readFileSync(
              path.join(
                recoveryDir,
                `work-write.t-${id}.${recoveryId.slice("work-write.".length)}.json`,
              ),
              "utf8",
            ),
          );
          const lock = JSON.parse(fs.readFileSync(lockPath, "utf8"));
          assert.deepEqual(durable.source, {
            kind: "attempt",
            ...pair,
            workspaceId: "direct",
          });
          assert.equal(durable.locks[0].name, lockName);
          assert.equal(durable.locks[0].generation, lock.generation);
        }
      },
    );
    const preexistingRecoveryFiles = new Set(fs.readdirSync(recoveryDir));
    let retainedLock: string | undefined;
    const fault = t.mock.method(
      fs,
      "rmSync",
      (...args: Parameters<typeof remove>) => {
        const [file] = args;
        if (
          typeof file === "string" &&
          path.dirname(file) === lockDir &&
          path.basename(file).startsWith("execution-model.task.")
        ) {
          retainedLock = file;
          fs.writeFileSync(
            manifest,
            JSON.stringify({
              ...manifestValue,
              displayName: "Changed before reply",
            }),
          );
          throw Error("fixture_lock_release_unconfirmed");
        }
        return remove(...args);
      },
    );
    try {
      const uncertain = await write("tasks", {
        ...record,
        title: "保存後に認可が失効するTask",
      });
      assert.equal(uncertain.status, 503);
      assert.deepEqual(await uncertain.json(), {
        error: "execution_definition_unavailable",
      });
    } finally {
      fault.mock.restore();
    }
    assert.ok(retainedLock);
    const lockRecord = JSON.parse(fs.readFileSync(retainedLock, "utf8"));
    const recoveries = fs
      .readdirSync(recoveryDir)
      .filter(
        (name) =>
          /^work-write\..*\.json$/u.test(name) &&
          !preexistingRecoveryFiles.has(name),
      );
    assert.equal(recoveries.length, 1);
    const recoveryPath = path.join(recoveryDir, recoveries[0] ?? "");
    const recovery = JSON.parse(fs.readFileSync(recoveryPath, "utf8"));
    const savedId = recovery.source.id;
    assert.match(
      path.basename(recoveryPath),
      new RegExp(`^work-write\\.t-${savedId}\\.[a-f0-9]{64}\\.json$`, "u"),
    );
    assert.equal(
      JSON.parse(
        fs.readFileSync(path.join(works, "tasks", `${savedId}.json`), "utf8"),
      ).title,
      "保存後に認可が失効するTask",
    );
    assert.deepEqual(recovery.source, {
      kind: "definition",
      definitionKind: "task",
      id: savedId,
      objectiveId: record.objectiveId,
    });
    assert.equal(recovery.locks[0].generation, lockRecord.generation);
    assert.equal(recovery.locks[0].name, path.basename(retainedLock));
    assert.equal(Object.hasOwn(recovery.locks[0], "directory"), false);
    const { readRecovery } = await import("@qual-lab/crdd-coordinator");
    const observation = readRecovery(
      { recoveryId: recovery.id },
      { rootCapability: repo.capability },
      new AbortController().signal,
    );
    assert.equal(observation.observationState, "recorded");
    assert.deepEqual(observation.record, {
      kind: "work_write",
      lockCount: 1,
      gitIgnoreRecoveryRequired: false,
      definition: {
        kind: "definition",
        definitionKind: "task",
        id: savedId,
      },
    });
  } finally {
    finishActive.resolve();
    await http.close();
  }
});

/**
 * 共有HTTPの本人ごとの本文処理枠を検証する。
 * @responsibility 同じ本人で2件まで、別の本人は独立し、終了時に枠を返すことを確認する。
 * @trace RFD-IT-013
 * @precondition 同じ共有Serverの受付関数と二つの合成本人IDを使う。
 * @stimulus 同一・別本人の受付を重ね、既存受付の終了後に再受付する。
 * @observation 一時枠の取得可否。
 * @oracle 3件目の同一本人だけが拒否され、終了後は再受付される。
 * @cleanup 試験内のすべての枠を返す。
 * @boundary 受付枠。通信・Gitホスト認可の境界は共有の実HTTP試験で確認する。
 */
test("共有HTTPの本文処理枠は本人ごとに2件までで、終了後は再取得できる", () => {
  const reserve = createSharedBodyAdmission();
  const first = reserve("first");
  const second = reserve("first");
  const distinct = reserve("second");
  assert.ok(first);
  assert.ok(second);
  assert.ok(distinct);
  assert.equal(reserve("first"), undefined);
  first();
  const next = reserve("first");
  assert.ok(next);
  assert.equal(reserve("first"), undefined);
  next();
  second();
  distinct();
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
}

/** 共有待受でRESTとMCPの本文受信が同じ本人枠を消費する。 @trace RFD-IT-013 */
test("RESTとMCPの実HTTP受信が同じ本人の2枠を共有する", {
  timeout: 10_000,
}, async (t) => {
  const admission = createSharedBodyAdmission();
  const restEntered = deferred<void>();
  const mcpEntered = deferred<void>();
  const transport = createApiServer();
  const credential = "synthetic-body-admission-credential";
  const access = fixtureMcpHttpAccess((token) =>
    token === credential
      ? {
          createServer: () => assert.fail("本文が揃う前にMCPを開始した"),
        }
      : null,
  );
  const mcp = createMcpHttpRequestHandler(access, {
    closeRejectedSharedBody,
    matchesPublicDeploymentHeaders,
    reserveBody: (auth) => {
      assert.equal(auth.token, credential);
      const release = admission("fixture-user");
      if (release) mcpEntered.resolve();
      return release;
    },
  });
  transport.server.on(
    "request",
    transport.handleRequest(async (incoming, response, signal) => {
      if (incoming.url === mcp.endpoint) {
        await mcp.handle(incoming, response, signal);
        return;
      }
      try {
        await readAdmittedJsonRequestBody(
          incoming,
          64,
          "fixture-user",
          (user) => {
            const release = admission(user);
            if (release) restEntered.resolve();
            return release;
          },
        );
        response.writeHead(200).end();
      } catch (error) {
        if (!(error instanceof SharedBodyAdmissionUnavailable)) throw error;
        closeRejectedSharedBody(incoming, response);
        response.writeHead(503).end();
      }
    }),
  );
  await new Promise<void>((resolve, reject) => {
    transport.server.once("error", reject);
    transport.server.listen(0, "127.0.0.1", resolve);
  });
  const address = transport.server.address();
  assert.ok(address && typeof address !== "string");
  t.after(() => {
    transport.server.closeAllConnections();
    return new Promise<void>((resolve) =>
      transport.server.close(() => resolve()),
    );
  });
  const send = (endpoint: string) => {
    const status = deferred<number | undefined>();
    const body = deferred<string>();
    const outgoing = request(
      {
        hostname: "127.0.0.1",
        port: address.port,
        path: endpoint,
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
          Authorization: `Bearer ${credential}`,
        },
      },
      (incoming) => {
        let text = "";
        incoming.setEncoding("utf8").on("data", (chunk: string) => {
          text += chunk;
        });
        incoming.once("end", () => body.resolve(text));
        status.resolve(incoming.statusCode);
      },
    );
    outgoing.on("error", (error) => status.reject(error));
    t.after(() => {
      outgoing.destroy();
    });
    return { outgoing, status: status.promise, body: body.promise };
  };
  const first = send("/api/body-fixture");
  first.outgoing.write("{");
  await restEntered.promise;
  const second = send("/mcp");
  second.outgoing.write("{");
  await mcpEntered.promise;
  const denied = send("/mcp");
  denied.outgoing.end("{}");
  assert.equal(await denied.status, 503);
  assert.deepEqual(JSON.parse(await denied.body), {
    jsonrpc: "2.0",
    id: null,
    error: { code: -32603, message: "Request body capacity unavailable" },
  });
  first.outgoing.end("}");
  assert.equal(await first.status, 200);
  const next = send("/api/body-fixture");
  next.outgoing.end("{}");
  assert.equal(await next.status, 200);
  // 不完全なMCP本文を閉じ、Toolに届かないことと枠の返却を別々に確認する。
  second.outgoing.end();
  assert.equal(await second.status, 400);
  const after = admission("fixture-user");
  assert.ok(after);
  after();
});

/**
 * 単体受付はManifestの内容だけでなく起動先の実体も再確認する。
 * @trace PRL-IT-012
 * @boundary 合成ディレクトリと正規のManifest Reader。
 */
test("Manifestが同じでも、単体Repositoryの実体の差し替えは拒否する", (t) => {
  const directory = createRepositoryTestDirectory("workbench-manifest-root-");
  t.after(directory.cleanup);
  const root = path.join(directory.path, "current");
  for (const name of ["current", "replacement"]) {
    const config = path.join(directory.path, name, ".crdd", "config");
    fs.mkdirSync(config, { recursive: true });
    fs.writeFileSync(
      path.join(config, "repository-manifest.json"),
      JSON.stringify({
        schema: "crdd/repository-manifest/v2",
        projectId: "project.fixture",
        repositoryId: "repository.fixture",
        displayName: "合成",
        repositoryRole: "development",
        capabilities: ["domain-model", "mcp-server"],
        contextSurfaces: ["crdd-context"],
        externalSendPolicy: null,
      }),
    );
  }
  const initial = readLocalManifestBinding(root, "repository.fixture");
  assert.equal(initial.status, "ready");
  assert.equal(initial.isCurrent(), true);
  fs.renameSync(root, path.join(directory.path, "original"));
  fs.renameSync(path.join(directory.path, "replacement"), root);
  const next = readLocalManifestBinding(root, "repository.fixture");
  assert.equal(next.status, "ready");
  assert.equal(next.identity, initial.identity);
  assert.equal(initial.isCurrent(), false);
});

/**
 * Manifestの再観測をWBと配布MCPの実Closureへ接続する。
 * @responsibility Hash比較を手書きせず、実Sourceの再確認位置とReader呼出し回数を固定する。
 * @trace PRL-IT-012
 * @precondition 型を除去した現Sourceと非秘密の有限読取り代役だけを使う。
 * @stimulus 同Hash、別Hash、不在、観測不能、Root変更、取消を各Closureへ渡す。
 * @observation 判定と毎回のReader呼出し数。
 * @oracle 同Hashだけtrue。WBは読取り後、MCPは外側のSignal／Root確認後に再読取りする。
 * @cleanup N/A: 同Process内の値と関数だけを作り、File・HTTP・AIを起動しない。
 * @boundary 製品の再認可Closure。代役から実AM認可・File安定性の成立を推定しない。
 */
test("WBと配布MCPはManifestを毎回再読取りしIdentity差を拒否する", async () => {
  const workspaceSource = fs.readFileSync(
    new URL("../../src/service/scope.ts", import.meta.url),
    "utf8",
  );
  const localWorkspaceDeclaration = sourceDeclaration(
    workspaceSource,
    "resolveLocalWorkspaceAccess",
  );
  const localDefinitionDeclaration = sourceDeclaration(
    fs.readFileSync(
      new URL("../../src/service/work-access.ts", import.meta.url),
      "utf8",
    ),
    "resolveLocalWorkAccess",
  );
  const observeDefinitionDeclaration = sourceDeclaration(
    fs.readFileSync(
      new URL("../../src/service/work-access.ts", import.meta.url),
      "utf8",
    ),
    "observeLocalWorkAccess",
  );
  const manifestBindingDeclaration = sourceDeclaration(
    fs.readFileSync(
      new URL("../../src/service/scope.ts", import.meta.url),
      "utf8",
    ),
    "readLocalManifestBinding",
  );
  const capability = {};
  const root = "fixture-root";
  for (const owner of ["workbench", "mcp"] as const) {
    for (const condition of [
      "same",
      "changed",
      "missing",
      "blocked",
      "root",
      "cancelled",
    ] as const) {
      let reads = 0;
      let currentRoot: string | null = root;
      let current: unknown = {
        status: "ready",
        identity: "original-bytes-hash",
        manifest: { repositoryId: "repository.fixture", projectId: "project" },
      };
      const signal = { aborted: false };
      const read = () => {
        reads++;
        return current;
      };
      const bindManifest = new Function(
        "readRepositoryManifest",
        "observeDirectoryIdentity",
        `${manifestBindingDeclaration};return readLocalManifestBinding;`,
      )(read, () => root);
      let authorizers: readonly (() => boolean)[];
      if (owner === "workbench") {
        const resolveAccess = new Function(
          "getRepository",
          "readLocalManifestBinding",
          "resolveVerifiedRepositoryRoot",
          `${localWorkspaceDeclaration};return resolveLocalWorkspaceAccess;`,
        )(
          () => ({ status: "completed", capability }),
          bindManifest,
          () => currentRoot,
        );
        const context = resolveAccess(root, "repository.fixture", signal);
        assert.ok(context);
        assert.equal(reads, 1, "Workbenchは初回に対象Manifestを読む");
        authorizers = [context.authorize];
      } else {
        const resolveAccess = new Function(
          "readLocalManifestBinding",
          "resolveVerifiedRepositoryRoot",
          "resolveVerifiedRepositoryRootFromWorkingDirectory",
          "readLocalGitPrincipal",
          "createWorkStorageTarget",
          "observeDirectoryIdentity",
          "observeGitEntryIdentity",
          `${observeDefinitionDeclaration};${localDefinitionDeclaration};return resolveLocalWorkAccess;`,
        )(
          bindManifest,
          () => currentRoot,
          () => root,
          () => "local-principal",
          createWorkStorageTarget,
          // 軽い確認の識別はこの試験の対象外。認可ごとのManifest再読取りだけを数える。
          () => "fixture-directory",
          () => "fixture-git",
        );
        const context = resolveAccess(capability, "repository.fixture", signal);
        assert.ok(context);
        assert.equal(reads, 1, "MCPの初回Contextは実workspace Closureで読む");
        assert.equal(context.projectId, "project");
        authorizers = [context.authorizeWorkRead, context.authorizeWorkWrite];
      }
      if (condition === "changed")
        current = { status: "ready", identity: "changed-bytes-hash" };
      if (condition === "missing")
        current = { status: "missing", reason: "repository_manifest_missing" };
      if (condition === "blocked")
        current = {
          status: "blocked",
          reason: "repository_manifest_unavailable",
        };
      if (condition === "root") currentRoot = "different-root";
      if (condition === "cancelled") signal.aborted = true;
      for (const authorize of authorizers) {
        reads = 0;
        for (let call = 1; call <= 2; call++) {
          assert.equal(
            authorize(),
            condition === "same",
            `${owner}:${condition}`,
          );
          const expectedReads =
            condition === "root" || condition === "cancelled" ? 0 : call;
          assert.equal(reads, expectedReads, `${owner}:${condition}:Reader`);
        }
      }
    }
  }
});

/**
 * 公開binの既定Core構成と明示Automation構成を区別する。
 * @responsibility Library起動だけでbinの依存閉包を成立扱いしない。
 * @trace PRL-IT-012
 * @precondition Library・公開HTTPの実接続は上段で別途確認する。
 * @stimulus 専門Ownerだけを有限代役へ差し替え、実binへ各引数を渡す。
 * @observation load・Session構成回数、help、終了値。
 * @oracle 既定load零、明示時だけ一回、重複と不正形式64。
 * @cleanup 子Process終了をjoinする。Filesystem生成なし。
 * @boundary binの構成だけ。代役からAI・AM・保存の成立を推定しない。
 */
test("Server binの単体・共有・文書用の起動構成を区別する", () => {
  const entry = new URL("../../bin/crdd-server.ts", import.meta.url).href;
  const command = new URL("../../src/cli/command.ts", import.meta.url).href;
  const run = (args: string[]) => {
    try {
      return {
        status: 0,
        output: execFileSync(
          process.execPath,
          [
            "--eval",
            `
      import {registerHooks} from 'node:module';
      const entry=${JSON.stringify(entry)};
      const command=${JSON.stringify(command)};
      const moduleUrl=s=>'data:text/javascript,'+encodeURIComponent(s);
      registerHooks({resolve(s,c,n){
        if(c.parentURL===command&&s==='../transport/mcp.ts')return {shortCircuit:true,url:moduleUrl("export const createMcpServerFactory=()=>({});export const readMcpServerConfiguration=async()=>({})")};
        if(c.parentURL===command&&s==='../transport/mcp-stdio.ts')return {shortCircuit:true,url:moduleUrl("export const runMcpStdio=async()=>({status:'completed',cleanupConfirmed:true})")};
        if(c.parentURL===command&&s==='../app.ts')return {shortCircuit:true,url:moduleUrl("export async function readWorkbenchServerConfiguration(){return {}};const ready=label=>{process.stdout.write(label+'|');setImmediate(()=>process.emit('SIGTERM'));return {publicUrl:'http://127.0.0.1:1',close:async()=>{}}};export async function startWorkbench(input){return ready(input.apiDocumentation?'DOCS_STARTED':'CORE_STARTED')};export async function startCrddServer(input){if(!input.sharedAccessRoot||!input.mcpOAuth||!input.loginProviders?.google||input.gitHosts?.testIdentity!=='configured-fixture')throw Error('shared_missing');return ready('SHARED_STARTED')}")};
        if(c.parentURL===command&&s==='./environment.ts')return {shortCircuit:true,url:moduleUrl("export const consumeOAuthEnvironment=(_environment,shared)=>shared?{loginProviders:{google:{clientId:'synthetic-cli',clientSecret:'synthetic-secret'}},mcpOAuth:{},gitHosts:{testIdentity:'configured-fixture'}}:undefined;")};
        if(c.parentURL===command&&s==='@qual-lab/crdd-access-management')return {shortCircuit:true,url:moduleUrl("export const resolveHostRootInput=()=>({});export const readExistingHostRoot=()=>({});export const readHostInitializationState=(_root,{acceptsAdministratorIssuer})=>({status:'existing',administratorLinked:acceptsAdministratorIssuer('https://accounts.google.com')&&!acceptsAdministratorIssuer('https://fixture.invalid')});")};
        if(s==='@qual-lab/crdd-coordinator')return {shortCircuit:true,url:moduleUrl("process.stdout.write('AUTOMATION_LOADED|');")};
        if(s.includes('coordinator/'))throw Error('coordinator_source_path_not_allowed');
        return n(s,c);
      }});
      process.argv=['node',new URL(entry).pathname,...${JSON.stringify(args)}];
      await import(entry);
    `,
          ],
          {
            cwd: path.resolve(import.meta.dirname, "../../../.."),
            encoding: "utf8",
            stdio: "pipe",
            timeout: 10000,
            windowsHide: true,
          },
        ),
      };
    } catch (error) {
      const child = error as { status: number; stdout: string; stderr: string };
      return {
        status: child.status,
        output: child.stdout,
        error: child.stderr,
      };
    }
  };
  for (const args of [[], ["--shared"]]) {
    const result = run(args);
    assert.equal(result.status, 0, JSON.stringify(result));
    assert.match(
      result.output,
      args.length ? /SHARED_STARTED/u : /CORE_STARTED/u,
    );
    assert.doesNotMatch(result.output, /AUTOMATION_LOADED|SESSION_CREATED/u);
  }
  assert.equal(run(["--automation"]).status, 64);
  assert.equal(run(["--port", "0", "--shared", "--docs"]).status, 64);
  const docs = run(["--docs", "--mcp-stdio"]);
  assert.equal(docs.status, 0);
  assert.doesNotMatch(docs.output, /AUTOMATION_LOADED|SESSION_CREATED/u);
  const help = run(["--help"]);
  assert.equal(help.status, 0);
  assert.match(help.output, /crdd-server \[--shared \| --mcp-stdio\]/u);
  assert.doesNotMatch(help.output, /AUTOMATION_LOADED|CORE_STARTED/u);
});

/**
 * 確定した単体の対象からDomainの実保存までを結合する。
 * @responsibility 認可Contextの模擬成功と本番Writer接続を区別する。
 * @trace RFD-IT-013
 * @precondition 自己生成の管理StoreとGit構造だけを使う。
 * @stimulus 明示初期化・Task作成・再読取りを同じ要求Contextで行う。
 * @observation 保存結果、再読取り、各操作の有限計測。
 * @oracle 起動対象だけで同じDomain Writerへ接続し、認可区画を変更しない。
 * @cleanup 既存Fixtureが今回のRootだけを回収する。
 * @boundary 確定した単体リポジトリ→Domain実Writerと既存OS排他。
 */
test("Core定義Contextを分割Writerの初回Task作成・再読取りへ接続する", async (t) => {
  const f = contentFixture(t);
  const signal = new AbortController().signal;
  execFileSync("git", ["init", "--quiet", f.target.directory], {
    windowsHide: true,
  });
  execFileSync(
    "git",
    [
      "-C",
      f.target.directory,
      "config",
      "--local",
      "user.email",
      "fixture@example.invalid",
    ],
    {
      windowsHide: true,
    },
  );
  fs.writeFileSync(
    path.join(f.target.directory, ".git", "HEAD"),
    "ref: refs/heads/main\n",
  );
  fs.writeFileSync(
    path.join(f.target.directory, ".git", "refs", "heads", "main"),
    `${"1".repeat(40)}\n`,
  );
  const repository = getRepository(f.target.directory);
  assert.equal(repository.status, "completed");
  for (const [method, resource] of [
    ["POST", "objectives"],
    ["POST", "tasks"],
    ["POST", "tasks/task-one/attempts"],
    ["POST", "objectives/objective-one/start"],
    ["POST", "objectives/objective-one/pause"],
    ["DELETE", "workspaces/47ef0906-e7a3-4e51-8bcb-6bc73b1f0440"],
    ["POST", "objectives/objective-one/resume"],
    ["GET", "tasks/task-one/attempts/latest"],
    ["GET", "tasks/task-one/attempts/attempt-one"],
    ["HEAD", "tasks/task-one/attempts/attempt-one"],
    ["POST", "tasks/task-one/attempts/attempt-one/cancel"],
  ] as const)
    await t.test(
      `共有セッションがない要求は対象を読まず拒否する: ${method} ${resource}`,
      async (context) => {
        const origin = new URL("http://127.0.0.1:3000");
        const socket = new Socket();
        context.after(() => socket.destroy());
        const incoming = new IncomingMessage(socket);
        incoming.method = method;
        incoming.url = `/api/repositories/${f.target.manifest.repositoryId}/${resource}`;
        incoming.headers = {
          host: origin.host,
          origin: origin.origin,
          "content-type": "application/json",
        };
        incoming.headersDistinct = {
          host: [origin.host],
          origin: [origin.origin],
          "content-type": ["application/json"],
        };
        const readBody = context.mock.method(incoming, "iterator", () =>
          assert.fail("共有セッション確認前に本文を読んだ"),
        );
        const readSharedSession = context.mock.fn(() => null);
        const handler = createExecutionDefinitionHandler({
          getOrigin: () => origin,
          capability: repository.capability,
          accessRoot: f.root,
          readSharedSession,
        });
        const response = new ServerResponse(incoming);
        await handler(incoming, response, signal);
        assert.equal(response.statusCode, 401);
        assert.equal(readSharedSession.mock.callCount(), 1);
        assert.equal(readBody.mock.callCount(), 0);
        assert.equal(
          fs.existsSync(path.join(f.target.directory, ".crdd", "works")),
          false,
        );
      },
    );
  assert.equal(
    resolveLocalWorkAccess(repository.capability, "repository.other", signal),
    null,
  );
  const access = resolveLocalWorkAccess(
    repository.capability,
    f.target.manifest.repositoryId,
    signal,
  );
  assert.ok(access);
  assert.equal(access.projectId, f.target.manifest.projectId);
  const before = fs.readFileSync(
    path.join(f.directory, "access-management.json"),
  );
  const started = performance.now();
  const task = {
    kind: "task",
    title: "定義文脈のTask",
    objectiveId: null,
    definition: {
      instruction: "確認",
      acceptanceCriteria: ["確認"],
      allowedPaths: ["src/code.ts"],
      readPaths: [],
    },
  };
  const saved = await executeWorkDefinitionOperation(access, {
    kind: "create",
    definition: task,
  });
  const savedAt = performance.now();
  assert.equal(saved.status, "created");
  const read = await executeWorkDefinitionOperation(access, {
    kind: "read",
    resource: "task",
    id: saved.id,
  });
  assert.deepEqual(read, {
    status: "available",
    value: { ...task, id: saved.id },
  });
  assert.deepEqual(
    fs.readFileSync(path.join(f.directory, "access-management.json")),
    before,
  );
  t.diagnostic(
    JSON.stringify({
      firstCreateMs: Math.round(savedAt - started),
      readMs: Math.round(performance.now() - savedAt),
    }),
  );
});
