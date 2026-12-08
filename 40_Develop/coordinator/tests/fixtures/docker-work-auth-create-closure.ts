/**
 * 承認付き認証作成試験を、分割保存と公開回復APIで統括する。
 * @packageDocumentation
 * @trace PRL-IT-013
 * @boundary 固定Windows試験Root・固定Engine・自己生成の停止コンテナ一件のみ。
 */
import assert from "node:assert/strict";
import cp, { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  parseDockerTaskRecoveryId,
  planWorkDockerRecovery,
  readWorkAttemptState,
  readWorkDockerRecovery,
  readWorkHostRecovery,
  waitForWorkTimer,
} from "@qual-lab/crdd-execution-model";
import { observeLockGeneration, type LockReference } from "@qual-lab/crdd-lock";
import {
  getRepository,
  resolveVerifiedRepositoryRoot,
  type Repository,
} from "@qual-lab/crdd-version-control";
import { observeDockerRecoveryConfigIdentity } from "../../../docker-isolation/src/cleanup/execute.ts";
import { createDockerCliEnvironment } from "../../../docker-isolation/src/docker-cli/environment.ts";
import {
  observeTrustedDockerCli,
  verifyTrustedDockerCliSnapshot,
} from "../../../docker-isolation/src/docker-cli/trust.ts";
import { DIAGNOSTIC_IMAGE } from "../../../docker-isolation/src/image/assets.ts";
import { recoverExecution, restartDockerForRecovery } from "../../src/api.ts";
import {
  getIsolationSettings,
  PROVIDER_HOME_ROOT_SEGMENTS,
} from "../../src/lifecycle/environment.ts";
import { observeExecutionProcess } from "../../src/lifecycle/execution-process.ts";
import {
  borrowCoordinatorRecoveryRepository,
  ensureRepositoryExecutionDataAreaFromWorkingDirectory,
  recoveryStorageInput,
  requireReadyRepositoryExecutionDataArea,
} from "../../src/lifecycle/host.ts";
import {
  assertRecordedAuthReceipt,
  captureAuthCreateCleanupTree,
  observeWorkAuthCreateIntent,
  projectAuthCreateDefaultBridge,
} from "./docker-auth-create-closure-verifier.ts";

const endpoint = "npipe:////./pipe/dockerDesktopLinuxEngine";
const authKey = "create_subscription_auth_probe";
const dockerIdPattern = /^[a-f0-9]{64}$/u;
const outputContract = "crdd-coordinator/auth-create-closure-verification";

type Intent = Parameters<typeof observeWorkAuthCreateIntent>[1] &
  Readonly<{
    pid: number;
    event: "intent";
    startRevision: number;
    intentRevision: number;
    dispatch: LockReference;
    processIdentity: unknown;
  }>;

type LockTarget = Pick<LockReference, "directory" | "name" | "identity">;

function fileIdentity(file: string, directory: boolean) {
  const info = fs.lstatSync(file, { bigint: true });
  assert.equal(fs.realpathSync.native(file), file);
  assert.equal(info.isSymbolicLink(), false);
  assert.ok(
    directory ? info.isDirectory() : info.isFile() && info.nlink === 1n,
  );
  return [info.dev, info.ino, info.birthtimeNs];
}

/** 停止を要求する前に捕捉した一つの物理ロックと、その照合。 @trace PRL-IT-013 */
function captureLock(target: LockTarget, pid: number) {
  assert.equal(path.basename(target.name), target.name);
  const file = path.join(target.directory, target.name);
  const directory = fileIdentity(target.directory, true);
  const current = fileIdentity(file, false);
  const bytes = fs.readFileSync(file);
  assert.deepEqual(fileIdentity(file, false), current);
  const record = JSON.parse(bytes.toString("utf8"));
  assert.equal(record.identity, target.identity);
  assert.equal(record.owner.processId, pid);
  assert.equal(typeof record.generation, "string");
  const check = () => {
    assert.deepEqual(fileIdentity(target.directory, true), directory);
    assert.deepEqual(fileIdentity(file, false), current);
    assert.deepEqual(fs.readFileSync(file), bytes);
    assert.deepEqual(fileIdentity(file, false), current);
    assert.deepEqual(observeLockGeneration(target), {
      status: "present",
      generation: record.generation,
    });
  };
  check();
  return { file, target, generation: record.generation as string, check };
}

/** 手動試験の工程を一度ずつ進める。途中で拒否された操作の次は実行しない。 @trace PRL-IT-013 */
export async function runWorkAuthCreateSequence<Produced, Stopped, Restarted>(
  actions: Readonly<{
    produce: () => Promise<Produced>;
    stop: (target: Produced) => Promise<Stopped>;
    restart: (target: Stopped) => Promise<Restarted>;
    recover: (target: Restarted) => Promise<void>;
    cleanup: () => void;
  }>,
) {
  const produced = await actions.produce();
  const stopped = await actions.stop(produced);
  const restarted = await actions.restart(stopped);
  await actions.recover(restarted);
  actions.cleanup();
}

/** 固定Engineの観測と、元IDを照合した単一削除だけを許す。 @trace PRL-IT-013 */
export function verifyWorkAuthDockerCommand(
  argv: readonly string[],
  target: Readonly<{
    id: string;
    stage: string;
    absentAuth: boolean;
    priorRemovals: number;
  }>,
  verifyReceipt: () => void,
) {
  assert.deepEqual(argv.slice(0, 2), ["--host", endpoint]);
  if (argv[2] !== "--config") {
    const command = argv.slice(2);
    if (command[0] === "version")
      assert.deepEqual(command, ["version", "--format", "{{json .Server}}"]);
    else
      assert.deepEqual(command, ["container", "ls", "--quiet", "--no-trunc"]);
    return "observe";
  }
  assert.ok(argv[3] && path.isAbsolute(argv[3]));
  const action = argv.slice(4);
  if (
    action[0] === "version" ||
    action[0] === "info" ||
    (["container", "network", "image", "volume"].includes(action[0] ?? "") &&
      ["ls", "inspect"].includes(action[1] ?? ""))
  )
    return "observe";
  assert.match(target.id, dockerIdPattern);
  assert.deepEqual(action, ["container", "rm", "--force", target.id]);
  assert.equal(target.priorRemovals, 0);
  if (target.absentAuth && target.stage === "prepare_absence")
    return "prepare_absence";
  assert.equal(target.stage, "recover");
  assert.equal(target.absentAuth, false);
  verifyReceipt();
  return "recover";
}

/** 監視を通過した元引数と元終了結果だけを搬送する。 @trace PRL-IT-013 */
export function routeWorkAuthDockerSpawn<
  Arguments extends readonly unknown[],
  Result,
>(
  args: Arguments,
  options: Readonly<{
    executable: string;
    verifyRoot: () => void;
    target: () => Parameters<typeof verifyWorkAuthDockerCommand>[1];
    verifyReceipt: () => void;
    record: (purpose: ReturnType<typeof verifyWorkAuthDockerCommand>) => void;
  }>,
  forward: (args: Arguments) => Result,
): Result {
  const [command, argv] = args;
  if (
    typeof command === "string" &&
    /^docker(?:\.exe)?$/iu.test(path.basename(command))
  ) {
    options.verifyRoot();
    assert.equal(command, options.executable);
    assert.ok(
      Array.isArray(argv) && argv.every((part) => typeof part === "string"),
    );
    options.record(
      verifyWorkAuthDockerCommand(
        argv,
        options.target(),
        options.verifyReceipt,
      ),
    );
  }
  return forward(args);
}

/** 同じ回復先の確定再起動だけを受理し、停止と起動の診断を混ぜない。 @trace PRL-IT-013 */
export async function restartWorkAuthCreate(
  recoveryId: string,
  restart: (
    request: Readonly<{ recoveryId: string }>,
  ) => ReturnType<typeof restartDockerForRecovery>,
  report: (
    diagnostic: Readonly<{
      stopFailure: string | null;
      startFailure: string | null;
    }>,
  ) => void,
) {
  const result = await restart({ recoveryId });
  report({
    stopFailure: "stopFailure" in result ? result.stopFailure : null,
    startFailure: "startFailure" in result ? result.startFailure : null,
  });
  assert.equal(result.status, "completed");
  assert.equal(result.recoveryId, recoveryId);
  assert.equal(result.restartCompleted, true);
  assert.equal(result.cleanupConfirmed, true);
}

/** 別資源は保持し、指定された境界だけ標準bridgeのID差を許す。 @trace PRL-IT-013 */
export function verifyWorkAuthInventory(
  before: Readonly<{
    bridge: ReturnType<typeof projectAuthCreateDefaultBridge>;
    untouched: unknown;
  }>,
  after: Readonly<{
    bridge: ReturnType<typeof projectAuthCreateDefaultBridge>;
    untouched: unknown;
  }>,
  allowBridgeIdChange = false,
) {
  assert.deepEqual(after.untouched, before.untouched);
  assert.deepEqual(after.bridge.configuration, before.bridge.configuration);
  if (!allowBridgeIdChange) assert.equal(after.bridge.id, before.bridge.id);
}

/** 準備削除は指定資源だけで、元版の保持が確認できなければ製品回復へ渡さない。 @trace PRL-IT-013 */
export function prepareWorkAuthAbsence<Observation>(
  actions: Readonly<{
    observe: () => Observation;
    remove: () => void;
    confirmAbsence: () => void;
  }>,
) {
  const before = actions.observe();
  actions.remove();
  actions.confirmAbsence();
  assert.deepEqual(actions.observe(), before);
}

/** 清掃前の変化は削除せず、清掃後の不明も完了にしない。 @trace PRL-IT-013 */
export function finishWorkAuthRoot<Observation>(
  actions: Readonly<{
    checkRoot: () => void;
    capture: () => Observation;
    remove: () => void;
    confirmAbsent: () => void;
  }>,
) {
  actions.checkRoot();
  const before = actions.capture();
  assert.deepEqual(actions.capture(), before);
  actions.checkRoot();
  actions.remove();
  actions.confirmAbsent();
}

/** 現行の通知、技術記録、生きた元プロセス、ロックを許可前に照合する。 @trace PRL-IT-013 */
export async function observePendingWorkAuthCreate(
  root: string,
  repository: Repository,
  pid: number,
  value: unknown,
) {
  assert.ok(value && typeof value === "object" && !Array.isArray(value));
  const packet = value as Intent;
  assert.equal(packet.event, "intent");
  assert.equal(packet.pid, pid);
  assert.match(
    packet.taskId,
    /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u,
  );
  assert.equal(packet.workspaceId, "direct");
  assert.equal(packet.startRevision, 1);
  assert.equal(packet.intentRevision, 2);
  const parsed = parseDockerTaskRecoveryId(packet.recoveryId);
  assert.ok(parsed);
  const proof = borrowCoordinatorRecoveryRepository(repository, root);
  assert.ok(proof);
  const read = () => observeWorkAuthCreateIntent(proof, packet);
  const observed = read();
  assert.equal(observed.version.revision, packet.intentRevision);
  const processIdentity = await observeExecutionProcess(pid);
  assert.ok(processIdentity?.started);
  assert.deepEqual(processIdentity, packet.processIdentity);
  const dispatch = observed.host.dispatch;
  assert.equal(dispatch?.status, "matching");
  assert.equal(dispatch.generation, packet.dispatch.generation);
  assert.equal(dispatch.name, packet.dispatch.name);
  const lockRoot = path.join(root, ".crdd", "lock");
  assert.equal(packet.dispatch.directory, lockRoot);
  const { operationId } = observed.host.record;
  assert.match(operationId, /^OP-[0-9]{6,}$/u);
  const binding: string = JSON.parse(
    observed.operation.identityJson,
  ).stableLogicalHomeBindingHash;
  assert.match(binding, /^[a-f0-9]{64}$/u);
  const locks = [
    captureLock(
      {
        directory: lockRoot,
        name: "coordinator." + packet.hostRecoveryId + ".lock",
        identity: "host-operation:" + operationId,
      },
      pid,
    ),
    captureLock(
      {
        directory: path.join(
          root,
          ".crdd",
          "fixture-profile",
          ...PROVIDER_HOME_ROOT_SEGMENTS,
        ),
        name: "executor.provider-home." + binding + ".lock",
        identity: "provider-home:" + binding,
      },
      pid,
    ),
    captureLock(
      {
        directory: lockRoot,
        name: dispatch.name,
        identity: proof.repositoryBinding + ":" + dispatch.name,
      },
      pid,
    ),
  ];
  assert.equal(locks[2]?.generation, dispatch.generation);
  return { packet, proof, read, locks, processIdentity, operationId };
}

/** 作成通知は許可前に確定したものと同じ操作だけを受理する。 @trace PRL-IT-013 */
export function verifyWorkAuthCreationPacket(
  value: unknown,
  packet: Omit<Intent, "event" | "dispatch" | "processIdentity">,
  operation: ReturnType<typeof observeWorkAuthCreateIntent>["operation"],
) {
  assert.ok(value && typeof value === "object" && !Array.isArray(value));
  const created = value as Record<string, unknown>;
  assert.equal(created.event, "created");
  for (const key of [
    "pid",
    "recoveryId",
    "hostRecoveryId",
    "taskId",
    "attemptId",
    "workspaceId",
    "startRevision",
    "intentRevision",
    "stateSha256",
  ] as const)
    assert.equal(created[key], packet[key]);
  const resource = operation.resources?.snapshot.resources.find(
    (row) => row.key === authKey,
  );
  assert.ok(resource);
  assert.equal(created.containerName, resource.identity.name);
  assert.equal(created.ownershipLabel, resource.identity.ownershipLabel);
  assert.equal(created.image, DIAGNOSTIC_IMAGE);
  assert.equal(created.receiptRegistered, false);
  assert.equal(created.providerStarted, false);
  assert.ok(
    typeof created.dockerId === "string" &&
      dockerIdPattern.test(created.dockerId),
  );
  const reply = created.createCli as Record<string, unknown>;
  assert.ok(reply && typeof reply === "object");
  assert.equal(reply.status, 0);
  assert.equal(reply.signal, null);
  assert.equal(reply.stderrBytes, 0);
  assert.ok(
    typeof reply.pid === "number" &&
      Number.isSafeInteger(reply.pid) &&
      reply.pid > 0,
  );
  assert.ok(
    reply.stdoutBytes === 64 ||
      reply.stdoutBytes === 65 ||
      reply.stdoutBytes === 66,
  );
  return {
    id: created.dockerId,
    name: resource.identity.name,
    label: resource.identity.ownershipLabel,
  };
}

function lines(out: string) {
  return out.trim().split(/\r?\n/u).filter(Boolean).sort();
}

/** 新品の試験Rootだけを、既存の隔離Git呼出しで初期化する。 @trace PRL-IT-013 */
export function prepareWorkAuthFixtureRepository(root: string) {
  assert.equal(process.platform, "win32");
  const identity = fileIdentity(root, true);
  assert.deepEqual(fs.readdirSync(root), []);
  const trustedGit = [
    process.env.ProgramW6432,
    process.env.ProgramFiles,
    process.env["ProgramFiles(x86)"],
  ].flatMap((directory) => {
    if (!directory || !/^[A-Za-z]:[\\/]/u.test(directory)) return [];
    const file = path.resolve(directory, "Git", "cmd", "git.exe");
    try {
      const canonical = fs.realpathSync.native(file);
      return canonical.toLowerCase() === file.toLowerCase() &&
        fs.lstatSync(canonical).isFile()
        ? [canonical]
        : [];
    } catch {
      return [];
    }
  })[0];
  assert.ok(trustedGit, "work_auth_create_trusted_git_required");
  const git = (args: readonly string[]) => {
    assert.deepEqual(fileIdentity(root, true), identity);
    const result = spawnSync(
      trustedGit,
      [
        "--no-pager",
        "--no-optional-locks",
        "--no-replace-objects",
        `--git-dir=${path.join(root, ".git")}`,
        `--work-tree=${root}`,
        "-c",
        "core.hooksPath=NUL",
        "-c",
        "core.fsmonitor=false",
        "-c",
        "commit.gpgSign=false",
        ...args,
      ],
      {
        cwd: root,
        env: {
          ...Object.fromEntries(
            Object.entries(process.env).filter(([key]) => !/^GIT_/iu.test(key)),
          ),
          GIT_CONFIG_GLOBAL: "NUL",
          GIT_CONFIG_NOSYSTEM: "1",
          GIT_TERMINAL_PROMPT: "0",
          GIT_NO_LAZY_FETCH: "1",
        },
        shell: false,
        windowsHide: true,
        timeout: 10_000,
      },
    );
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    assert.equal(result.status, 0);
  };
  git(["init", "--quiet", "--template="]);
  const verified = getRepository(root);
  assert.equal(verified.status, "completed");
  assert.equal(resolveVerifiedRepositoryRoot(verified.capability), root);
  assert.deepEqual(fileIdentity(root, true), identity);
  git([
    "-c",
    "user.name=CRDD Test",
    "-c",
    "user.email=test@example.invalid",
    "commit",
    "--allow-empty",
    "--quiet",
    "-m",
    "fixture",
  ]);
  return verified;
}

/** 旧履歴ではなく、同じHost・試行・資源の現行確定を観測する。 @trace PRL-IT-013 */
export async function executeApprovedWorkAuthCreateClosure(
  absentAuth: boolean,
) {
  assert.deepEqual(
    process.argv.slice(2),
    absentAuth
      ? ["--execute-approved", "--verify-absent-auth"]
      : ["--execute-approved"],
  );
  assert.equal(process.platform, "win32");
  assert.ok(process.execArgv.includes("--experimental-test-module-mocks"));
  const distribution = fs.realpathSync.native(
    fileURLToPath(new URL("../../../..", import.meta.url)),
  );
  const outer = getRepository(distribution);
  assert.equal(outer.status, "completed");
  assert.equal(resolveVerifiedRepositoryRoot(outer.capability), distribution);
  const area = requireReadyRepositoryExecutionDataArea(
    ensureRepositoryExecutionDataAreaFromWorkingDirectory(
      distribution,
      "tests",
    ),
    "auth_create_closure",
  );
  const root = path.join(distribution, ".crdd", "tests", "auth-create-closure");
  assert.equal(path.dirname(root), area.directory);
  assert.equal(fs.realpathSync.native(area.directory), area.directory);
  assert.throws(() => fs.lstatSync(root), { code: "ENOENT" });
  fs.mkdirSync(root);
  const rootIdentity = fileIdentity(root, true);
  const controller = new AbortController();
  const cancel = () => controller.abort();
  process.on("SIGINT", cancel);
  const initialProfile = process.env.LOCALAPPDATA;
  const profile = path.join(root, ".crdd", "fixture-profile");
  const originalSpawnSync = cp.spawnSync;
  let child: ReturnType<typeof spawn> | undefined;
  let childClosed: Promise<unknown[]> | undefined;
  let stopping = false;
  let stage = "prepare";
  let recoveryId: string | null = null;
  let restartCalls = 0;
  let productRemovals = 0;
  let preparationRemovals = 0;
  let restartStopFailure: string | null = null;
  let restartStartFailure: string | null = null;
  try {
    const verified = prepareWorkAuthFixtureRepository(root);
    const context = { rootCapability: verified.capability };
    const checkRoot = () => {
      assert.equal(controller.signal.aborted, false);
      assert.equal(resolveVerifiedRepositoryRoot(verified.capability), root);
      assert.deepEqual(fileIdentity(root, true), rootIdentity);
    };
    checkRoot();
    const config = path.join(root, "docker-config");
    fs.mkdirSync(config);
    const configIdentity = observeDockerRecoveryConfigIdentity(config);
    const trust = observeTrustedDockerCli();
    const selectedEnvironment = createDockerCliEnvironment(
      getIsolationSettings(),
      {
        dockerConfig: null,
        dockerHome: null,
      },
    );
    assert.ok(selectedEnvironment);
    const environment = selectedEnvironment;
    function runDocker(argv: readonly string[]) {
      checkRoot();
      assert.equal(observeDockerRecoveryConfigIdentity(config), configIdentity);
      const trusted = verifyTrustedDockerCliSnapshot(trust);
      const result = spawnSync(
        trusted,
        ["--host", endpoint, "--config", config, ...argv],
        {
          shell: false,
          windowsHide: true,
          encoding: "utf8",
          env: environment,
          timeout: 10_000,
          maxBuffer: 1_048_576,
        },
      );
      assert.ifError(result.error);
      assert.equal(result.signal, null);
      assert.equal(result.status, 0);
      assert.equal(result.stderr, "");
      return result.stdout;
    }
    const inventory = (exclude?: string) => {
      const containers = lines(
        runDocker([
          "container",
          "ls",
          "--all",
          "--no-trunc",
          "--format",
          "{{.ID}}",
        ]),
      );
      const networks = lines(
        runDocker(["network", "ls", "--no-trunc", "--format", "{{.ID}}"]),
      );
      assert.ok(containers.every((id) => dockerIdPattern.test(id)));
      assert.ok(networks.length > 0 && networks.length <= 128);
      assert.ok(networks.every((id) => dockerIdPattern.test(id)));
      assert.equal(new Set(networks).size, networks.length);
      assert.equal(new Set(containers).size, containers.length);
      const bridge = projectAuthCreateDefaultBridge(
        networks.map((id) => ({
          id,
          value: JSON.parse(
            runDocker(["network", "inspect", id, "--format", "{{json .}}"]),
          ),
        })),
      );
      return {
        bridge,
        untouched: {
          containers: containers
            .filter((id) => id !== exclude)
            .map((id) => {
              const observed = JSON.parse(
                runDocker([
                  "container",
                  "inspect",
                  id,
                  "--format",
                  "[{{json .Id}},{{json .Name}},{{json .Image}},{{json .State.Status}},{{json .State.Running}}]",
                ]),
              );
              assert.equal(observed.length, 5);
              assert.equal(observed[0], id);
              assert.equal(observed[4], false);
              return observed;
            }),
          networks: networks.filter((id) => id !== bridge.id),
          volumes: lines(runDocker(["volume", "ls", "--format", "{{.Name}}"])),
          images: [
            ...new Set(
              lines(runDocker(["image", "ls", "--quiet", "--no-trunc"])),
            ),
          ],
        },
      };
    };
    const initial = inventory();
    assert.equal(
      runDocker([
        "image",
        "inspect",
        DIAGNOSTIC_IMAGE,
        "--format",
        "{{.Id}}",
      ]).trim(),
      DIAGNOSTIC_IMAGE.split("@")[1],
    );
    await runWorkAuthCreateSequence({
      produce: async () => {
        checkRoot();
        stage = "producer";
        const childProcess = spawn(
          process.execPath,
          [
            fileURLToPath(
              new URL("./docker-auth-create-worker.ts", import.meta.url),
            ),
            "--approved-work-auth-create",
          ],
          {
            cwd: root,
            env: {
              ...Object.fromEntries(
                Object.entries(process.env).filter(
                  ([key]) => !/^(?:GIT_|NODE_OPTIONS$)/iu.test(key),
                ),
              ),
              LOCALAPPDATA: profile,
            },
            windowsHide: true,
            stdio: ["pipe", "ignore", "inherit", "ipc"],
          },
        );
        child = childProcess;
        const observedChild = childProcess;
        const close = once(childProcess, "close");
        childClosed = close;
        const waitForPacket = async () => {
          const [value] = await Promise.race([
            once(observedChild, "message", {
              signal: AbortSignal.timeout(25_000),
            }),
            close.then(() => {
              throw Error("work_auth_create_child_closed");
            }),
          ]);
          return value;
        };
        const first = await waitForPacket();
        assert.ok(childProcess.pid);
        verifyWorkAuthInventory(initial, inventory());
        const owner = await observePendingWorkAuthCreate(
          root,
          verified.capability,
          childProcess.pid,
          first,
        );
        recoveryId = owner.packet.recoveryId;
        checkRoot();
        const createdPacket = waitForPacket();
        // 一回だけ許可する。応答が不明でも再送しない。
        assert.equal(
          childProcess.send({
            event: "create",
            recoveryId,
            stateSha256: owner.packet.stateSha256,
          }),
          true,
        );
        const created = verifyWorkAuthCreationPacket(
          await createdPacket,
          owner.packet,
          owner.read().operation,
        );
        for (const lock of owner.locks) lock.check();
        assert.deepEqual(
          await observeExecutionProcess(childProcess.pid),
          owner.processIdentity,
        );
        const confirmContainer = () => {
          const found = JSON.parse(
            runDocker(["container", "inspect", created.id]),
          );
          assert.equal(found.length, 1);
          assert.equal(found[0].Id, created.id);
          assert.equal(found[0].Name, "/" + created.name);
          assert.deepEqual(
            found[0].Config.Labels,
            Object.fromEntries([created.label.split("=")]),
          );
          assert.equal(found[0].Image, DIAGNOSTIC_IMAGE.split("@")[1]);
          assert.equal(found[0].State.Status, "created");
        };
        confirmContainer();
        return {
          owner,
          childProcess,
          close,
          pid: childProcess.pid,
          created,
          confirmContainer,
        };
      },
      stop: async ({
        owner,
        childProcess,
        close,
        pid,
        created,
        confirmContainer,
      }) => {
        stopping = true;
        assert.equal(childProcess.kill("SIGKILL"), true);
        const closed = await Promise.race([
          close,
          waitForWorkTimer(10_000, []),
        ]);
        assert.deepEqual(closed, [null, "SIGKILL"]);
        assert.equal((await observeExecutionProcess(pid))?.started, null);
        assert.equal(
          owner.read().version.payloadSha256,
          owner.packet.stateSha256,
        );
        checkRoot();
        for (const lock of owner.locks) lock.check();
        for (const lock of owner.locks) {
          lock.check();
          fs.unlinkSync(lock.file);
          assert.deepEqual(observeLockGeneration(lock.target), {
            status: "missing",
          });
        }
        const beforeRestart = inventory(created.id);
        verifyWorkAuthInventory(initial, beforeRestart, true);
        return { owner, created, confirmContainer };
      },
      restart: async ({ owner, created, confirmContainer }) => {
        const storage = recoveryStorageInput(owner.proof);
        const current = () => {
          const observed = readWorkDockerRecovery(
            storage,
            owner.packet.recoveryId,
            true,
          );
          assert.equal(observed.status, "recorded");
          assert.deepEqual(observed.attempt, {
            taskId: owner.packet.taskId,
            attemptId: owner.packet.attemptId,
            workspaceId: owner.packet.workspaceId,
          });
          return observed.record;
        };
        const removal = ["container", "rm", "--force", created.id];
        cp.spawnSync = ((...args: Parameters<typeof cp.spawnSync>) =>
          routeWorkAuthDockerSpawn(
            args,
            {
              executable: trust.executablePath,
              verifyRoot: checkRoot,
              target: () => ({
                id: created.id,
                stage,
                absentAuth,
                priorRemovals: productRemovals + preparationRemovals,
              }),
              verifyReceipt: () => {
                const operation = current();
                const request = operation.resources?.snapshot.resources.find(
                  (row) => row.key === authKey,
                )?.request;
                assert.ok(request === "unknown" || request === "issued");
                assertRecordedAuthReceipt(operation, created.id, request);
              },
              record: (purpose) => {
                if (purpose === "prepare_absence")
                  assert.equal(++preparationRemovals, 1);
                if (purpose === "recover") assert.equal(++productRemovals, 1);
              },
            },
            (sameArgs) => Reflect.apply(originalSpawnSync, cp, sameArgs),
          )) as typeof cp.spawnSync;
        syncBuiltinESMExports();
        process.env.LOCALAPPDATA = profile;
        stage = "restart";
        restartCalls++;
        await restartWorkAuthCreate(
          owner.packet.recoveryId,
          (request) =>
            restartDockerForRecovery(request, context, controller.signal),
          ({ stopFailure, startFailure }) => {
            restartStopFailure = stopFailure;
            restartStartFailure = startFailure;
          },
        );
        const checkpoint = current().dockerRestart;
        assert.equal(checkpoint?.request, "confirmed");
        assert.equal(checkpoint?.cleanup, "confirmed");
        assert.equal(checkpoint?.result?.status, "completed");
        const afterRestart = inventory(created.id);
        verifyWorkAuthInventory(initial, afterRestart, true);
        confirmContainer();
        return {
          owner,
          created,
          storage,
          removal,
          current,
          checkpoint,
          afterRestart,
        };
      },
      recover: async ({
        owner,
        created,
        storage,
        removal,
        current,
        checkpoint,
        afterRestart,
      }) => {
        function assertAbsent() {
          for (const filter of [
            "id=" + created.id,
            "name=^/" + created.name + "$",
            "label=" + created.label,
          ])
            assert.equal(
              runDocker([
                "container",
                "ls",
                "--all",
                "--no-trunc",
                "--filter",
                filter,
                "--format",
                "{{.ID}}",
              ]).trim(),
              "",
            );
        }
        if (absentAuth) {
          stage = "prepare_absence";
          prepareWorkAuthAbsence({
            observe: () => {
              const plan = planWorkDockerRecovery(
                storage,
                owner.packet.recoveryId,
              );
              assert.ok(
                plan?.status === "ready" &&
                  plan.step === "resources" &&
                  plan.pending === null,
              );
              const attempt = readWorkAttemptState(
                {
                  root: { directory: root },
                  principalId: "test-owner",
                  revalidate: owner.proof.revalidate,
                },
                owner.packet.taskId,
                owner.packet.attemptId,
              );
              assert.equal(attempt.status, "available");
              assert.ok(plan.checkCurrent());
              return {
                version: plan.version,
                hostVersion: plan.hostVersion,
                attempt,
              };
            },
            remove: () => assert.equal(runDocker(removal).trim(), created.id),
            confirmAbsence: assertAbsent,
          });
          verifyWorkAuthInventory(afterRestart, inventory());
          assert.equal(preparationRemovals, 1);
        }
        stage = "recover";
        const recovered = await recoverExecution(
          { recoveryId: owner.packet.recoveryId },
          context,
          controller.signal,
        );
        assert.equal(recovered.status, "recovered");
        assert.equal(recovered.recoveryId, recoveryId);
        assert.ok(
          "technicalRecoveryCompleted" in recovered &&
            "taskRecoveryCompleted" in recovered,
        );
        assert.equal(recovered.technicalRecoveryCompleted, true);
        assert.equal(recovered.taskRecoveryCompleted, true);
        assert.deepEqual(
          readWorkAttemptState(
            {
              root: { directory: root },
              principalId: "test-owner",
              revalidate: owner.proof.revalidate,
            },
            owner.packet.taskId,
            owner.packet.attemptId,
          ),
          {
            status: "available",
            value: {
              taskId: owner.packet.taskId,
              attemptId: owner.packet.attemptId,
              workspaceId: owner.packet.workspaceId,
              state: "terminal",
              outcome: "interrupted",
            },
          },
        );
        assert.equal(productRemovals, absentAuth ? 0 : 1);
        const operation = current();
        assert.deepEqual(operation.dockerRestart, checkpoint);
        const auth = operation.resources?.checkpoints.find(
          (item) => item.key === authKey,
        );
        assert.equal(auth?.observation, "absent");
        assert.equal(
          auth.receiptSource,
          absentAuth ? null : "docker_observation",
        );
        assert.match(auth.absenceEvidenceSha256 ?? "", dockerIdPattern);
        const host = readWorkHostRecovery(storage, owner.packet.hostRecoveryId);
        assert.equal(host.status, "recorded");
        assert.equal(host.record.cleanup, "confirmed");
        assert.equal(host.record.phase, "terminal");
        assert.throws(
          () =>
            fs.lstatSync(
              path.join(root, ".crdd", "coordinator", owner.operationId),
            ),
          { code: "ENOENT" },
        );
        for (const lock of owner.locks)
          assert.deepEqual(observeLockGeneration(lock.target), {
            status: "missing",
          });
        stage = "absence";
        assertAbsent();
        await waitForWorkTimer(250, undefined, { signal: controller.signal });
        assertAbsent();
        verifyWorkAuthInventory(afterRestart, inventory());
      },
      cleanup: () => {
        stage = "root_cleanup";
        finishWorkAuthRoot({
          checkRoot,
          capture: () => captureAuthCreateCleanupTree(root),
          remove: () => fs.rmSync(root, { recursive: true, force: true }),
          confirmAbsent: () =>
            assert.throws(() => fs.lstatSync(root), { code: "ENOENT" }),
        });
      },
    });
    process.stdout.write(
      JSON.stringify({
        contract: outputContract,
        status: "completed",
        recoveryId,
        restartCalls,
        productRemovals,
        preparationRemovals,
        absenceSamples: 2,
        rootCleanupConfirmed: true,
      }) + "\n",
    );
  } catch (error) {
    process.exitCode = 2;
    process.stdout.write(
      JSON.stringify({
        contract: outputContract,
        status: "blocked",
        stage,
        recoveryId,
        restartCalls,
        productRemovals,
        preparationRemovals,
        rootMayRemain: true,
        automaticRetryIssued: false,
        diagnostic: {
          failureClass:
            error instanceof assert.AssertionError ? "assertion" : "exception",
          restartStopFailure,
          restartStartFailure,
        },
      }) + "\n",
    );
  } finally {
    cp.spawnSync = originalSpawnSync;
    syncBuiltinESMExports();
    if (initialProfile === undefined) delete process.env.LOCALAPPDATA;
    else process.env.LOCALAPPDATA = initialProfile;
    if (
      child &&
      !stopping &&
      child.exitCode === null &&
      child.signalCode === null
    )
      child.kill("SIGKILL");
    if (childClosed)
      await Promise.race([
        childClosed.catch(() => []),
        waitForWorkTimer(5_000, []),
      ]);
    if (child?.connected) child.disconnect();
    child?.stdin?.destroy();
    child?.unref();
    process.off("SIGINT", cancel);
  }
}
