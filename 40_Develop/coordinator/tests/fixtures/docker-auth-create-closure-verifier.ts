/**
 * 承認済み認証create切断試験を、実Producerから現在回収まで統括する手動入口。
 * @packageDocumentation
 * @responsibility 新品の専用Root、一回のDesktop再起動、削除前保存と終了観測を検査する。
 * @trace PRL-IT-013
 * @trace ERB-IT-003
 * @level IT
 * @scope 固定Imageの停止Container一件のみ。通常runnerからは実行しない。
 * @boundary 実Docker／実Owner／現在保存。daemon queueや将来の遅延createを証明しない。
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type {
  IsolationRequest,
  ResourceSnapshot,
} from "@qual-lab/crdd-docker-isolation";
import {
  planWorkDockerRecovery,
  readWorkDockerRecovery,
  readWorkHostRecovery,
} from "@qual-lab/crdd-execution-model";
import { createResourceBookFixture } from "../support/resource-operation.ts";
import {
  type borrowCoordinatorRecoveryRepository,
  recoveryStorageInput,
} from "../../src/lifecycle/host.ts";

const fixedImage =
  "python@sha256:d67a7b66b989ad6b6d6b10d428dcc5e0bfc3e5f88906e67d490c4d3daac57047";

/**
 * 固定Imageと空の専用Homeだけを使う、認証作成刺激の構成。
 * 空のHomeは同じ操作の一時領域の中に試験が作る。
 * @trace PRL-IT-013
 */
export function prepareAuthCreateRequest(
  emptyHome: string,
  name: string,
  ownershipLabel: string,
) {
  const resource = {
    kind: "container",
    key: "create_subscription_auth_probe",
    name,
    ownershipLabel,
    image: fixedImage,
    argv: ["python", "-c", "pass"],
    environment: { HOME: "/provider-home" },
    mounts: [
      {
        source: emptyHome,
        target: "/provider-home",
        readOnly: true,
      },
    ],
    network: null,
    networkAlias: null,
    user: "65532:65532",
    workingDirectory: null,
    entrypoint: null,
    tmpfsBytes: null,
    interactive: false,
    tty: false,
    init: false,
    seccomp: null,
  } satisfies IsolationRequest["resources"][number];
  const request = {
    resources: [resource],
    steps: [
      {
        key: "create",
        action: "create",
        resource: resource.key,
        timeoutMs: 15000,
      },
    ],
    cleanupOrder: [resource.key],
    setupTimeoutMs: 15000,
    unreceiptedAbsence: "retain",
    verifyLabelAbsence: true,
  } satisfies IsolationRequest;
  return { resource, request };
}

/**
 * 単一Containerの認証作成要求を未発行の非秘密Snapshotへ投影する。
 * @responsibility Docker Isolationの準備投影と同じ固定形を、試験の固定要求だけから構成する。
 * @trace PRL-IT-013
 * @boundary 試験の固定要求だけ。Network資源や実観測は扱わない。
 */
function plannedAuthCreateSnapshot(
  request: IsolationRequest,
): ResourceSnapshot {
  return Object.freeze({
    resources: Object.freeze(
      request.resources.map((resource) => {
        assert.equal(resource.kind, "container");
        if (resource.kind !== "container") throw Error("fixture_kind_invalid");
        return Object.freeze({
          key: resource.key,
          identity: Object.freeze({
            kind: resource.kind,
            dockerId: null,
            name: resource.name,
            ownershipLabel: resource.ownershipLabel,
          }),
          request: "not_issued" as const,
          configuration: Object.freeze({
            image: resource.image,
            command: Object.freeze(resource.argv.map(() => "<redacted>")),
            environmentNames: Object.freeze(Object.keys(resource.environment)),
            mounts: resource.mounts,
            networks: Object.freeze(["none"]),
            internal: null,
          }),
        });
      }),
    ),
  }) as ResourceSnapshot;
}

/** 分割回復が要求する全資源のうち、実際に発行する認証の1件だけを発行不明にする。 @trace PRL-IT-013 */
export function prepareWorkAuthCreateSubmission(request: IsolationRequest) {
  const authKey = "create_subscription_auth_probe";
  const planned = plannedAuthCreateSnapshot(request);
  const [auth] = planned.resources;
  assert.equal(planned.resources.length, 1);
  assert.equal(auth?.key, authKey);
  const label = auth.identity.ownershipLabel;
  const book = createResourceBookFixture(label, "planned", [
    "create_provider",
    "create_proxy",
    "create_internal_network",
    "create_egress_network",
  ]);
  // 回復用の記録には未発行を明示する。認証以外の要求を構築・発行しない。
  const unused = book.snapshot.resources.map((row) => ({
    ...row,
    identity: {
      ...row.identity,
      name: `crdd-${row.key.replaceAll("_", "-")}-${label.slice(-16)}`,
    },
  }));
  return {
    kind: "resource",
    value: {
      key: authKey,
      event: "submission",
      snapshot: { resources: [{ ...auth, request: "unknown" }, ...unused] },
      cleanup: {
        cleanupOrder: [...request.cleanupOrder, ...book.cleanup.cleanupOrder],
        setupTimeoutMs: request.setupTimeoutMs,
        unreceiptedAbsence: request.unreceiptedAbsence,
        verifyLabelAbsence: request.verifyLabelAbsence,
      },
    },
  } as const;
}

/** 元のHost・試行・保存版を同じ回復IDに結び付け、発行前後の照合に使う。 @trace PRL-IT-013 */
export function observeWorkAuthCreateIntent(
  repository: NonNullable<
    ReturnType<typeof borrowCoordinatorRecoveryRepository>
  >,
  expected: Readonly<{
    recoveryId: string;
    hostRecoveryId: string;
    taskId: string;
    attemptId: string;
    workspaceId: string;
    stateSha256: string;
  }>,
) {
  const { recoveryId, taskId, attemptId, workspaceId } = expected;
  const access = recoveryStorageInput(repository);
  const host = readWorkHostRecovery(access, expected.hostRecoveryId, true);
  assert.equal(host.status, "recorded");
  assert.equal(host.record.purpose, "task");
  assert.equal(host.record.phase, "active");
  assert.equal(host.record.cleanup, "not_requested");
  const { operationId } = host.record;
  assert.equal(host.record.recoveryId, `host-operation.${operationId}`);
  const observed = readWorkDockerRecovery(access, recoveryId, true);
  assert.equal(observed.status, "recorded");
  assert.deepEqual(observed.attempt, { taskId, attemptId, workspaceId });
  assert.deepEqual(observed.attempt, {
    taskId: host.attempt?.taskId,
    attemptId: host.attempt?.attemptId,
    workspaceId: host.attempt?.workspaceId,
  });
  assert.equal(observed.hostCleanup, host.record.cleanup);
  const operation = observed.record;
  assert.equal(operation.recoveryId, recoveryId);
  const identity = JSON.parse(operation.identityJson);
  assert.equal(identity.operationId, operationId);
  assert.equal(identity.workspaceMountMode, "read_write");
  assert.equal(operation.execution.providerStart, "not_started");
  assert.equal(operation.execution.externalSend, "not_issued");
  assert.equal(operation.execution.sharedWrite, "not_issued");
  const plan = planWorkDockerRecovery(access, recoveryId);
  assert.ok(plan?.status === "ready" && plan.step === "resources");
  assert.equal(plan.pending, null);
  assert.equal(plan.operationId, operationId);
  assert.deepEqual(
    Object.fromEntries(
      Object.keys(operation).map((key) => [
        key,
        plan.operation[key as keyof AuthCreateOperation],
      ]),
    ),
    operation,
  );
  assert.equal(plan.version.payloadSha256, expected.stateSha256);
  assert.equal(plan.checkCurrent(), true);
  const checkpoint = operation.resources?.checkpoints.find(
    ({ key }) => key === "create_subscription_auth_probe",
  );
  const resource = operation.resources?.snapshot.resources.find(
    ({ key }) => key === "create_subscription_auth_probe",
  );
  assert.ok(resource);
  assert.equal(resource.request, "unknown");
  assert.equal(resource.configuration.image, fixedImage);
  assert.equal(resource?.identity.dockerId, null);
  assert.equal(checkpoint?.submission, "intent_saved");
  assert.equal(checkpoint?.receiptSource, null);
  assert.equal(checkpoint?.observation, "unobserved");
  assert.equal(checkpoint?.absenceEvidenceSha256, null);
  return { host, operation, version: plan.version };
}

// 親が照合するのは技術記録だけ。単一保存の履歴や終了要約を検証入力にしない。
type AuthCreateOperation = Extract<
  ReturnType<typeof readWorkDockerRecovery>,
  { status: "recorded" }
>["record"];

/**
 * 自己生成試験Rootの削除前実体を上限付きで捕捉する。
 * @responsibility 未知のトップ領域、reparse、未知種別と走査中の不一致を拒否する。
 * @trace PRL-IT-013
 * @trace ERB-IT-003
 * @precondition 呼出し元がexact Rootと元実体を所有している。
 * @stimulus 通常file／Directoryだけを最大2048entry・合計16MiBまで読む。
 * @observation 相対Path・種別・実体・Directory名集合・File SHA-256。
 * @oracle 二走査の不一致を拒否し、観測一致を原子的差替え防止とは扱わない。
 * @cleanup N/A: この関数自体は削除しない。
 * @boundary 試験Root配下だけのFilesystem観測。
 */
export function captureAuthCreateCleanupTree(root: string) {
  assert.equal(fs.realpathSync(root), root);
  assert.deepEqual(fs.readdirSync(root).sort(), [
    ".crdd",
    ".git",
    "docker-config",
  ]);
  for (const name of [".git", ".crdd", "docker-config"])
    assert.equal(fs.lstatSync(path.join(root, name)).isDirectory(), true);
  const pending = [""];
  const entries: Array<{
    relative: string;
    kind: string;
    identity: string[];
    names: string[] | null;
    sha256: string | null;
  }> = [];
  let totalBytes = 0;
  while (pending.length) {
    assert.ok(entries.length < 2048);
    const relative = pending.pop();
    assert.notEqual(relative, undefined);
    const location = path.join(root, relative ?? "");
    const before = fs.lstatSync(location, { bigint: true });
    assert.equal(before.isSymbolicLink(), false);
    assert.equal(fs.realpathSync(location), location);
    assert.ok(before.isDirectory() || before.isFile());
    const identity = [before.dev, before.ino, before.birthtimeNs].map(String);
    let names: string[] | null = null;
    let sha256: string | null = null;
    if (before.isDirectory()) {
      names = fs.readdirSync(location).sort();
      for (const name of names) pending.push(path.join(relative ?? "", name));
    } else {
      assert.equal(before.nlink, 1n);
      totalBytes += Number(before.size);
      assert.ok(totalBytes <= 16 * 1024 * 1024);
      const bytes = fs.readFileSync(location);
      assert.equal(BigInt(bytes.length), before.size);
      sha256 = createHash("sha256").update(bytes).digest("hex");
    }
    const after = fs.lstatSync(location, { bigint: true });
    assert.deepEqual(
      [after.dev, after.ino, after.birthtimeNs].map(String),
      identity,
    );
    assert.equal(after.size, before.size);
    assert.equal(after.mtimeNs, before.mtimeNs);
    if (before.isFile()) assert.equal(after.nlink, 1n);
    entries.push({
      relative: relative ?? "",
      kind: before.isDirectory() ? "directory" : "file",
      identity,
      names,
      sha256,
    });
  }
  return entries;
}

/**
 * 現行の受領記録と元資源の実IDを削除の直前に照合する。
 * @responsibility 通知や予定名だけで削除を許さない。
 * @trace PRL-IT-013
 * @trace ERB-IT-003
 * @precondition 呼出し元が実Readerのcodec・Root・解放確認を完了している。
 * @stimulus 資源、受領元、現在の存在、元IDを照合する。
 * @observation 元資源の受領が確認できない場合は拒否する。
 * @oracle 受領前、別ID、観測不能または不存在を拒否する。
 * @cleanup N/A: 値の観測のみ。
 * @boundary 実Readerの検証済みSnapshotと試験相関。
 */
export function assertRecordedAuthReceipt(
  operation: Pick<AuthCreateOperation, "resources">,
  dockerId: string,
  expectedRequest: "issued" | "unknown",
) {
  assert.ok(operation.resources);
  const resource = operation.resources.snapshot.resources.find(
    (r) => r.key === "create_subscription_auth_probe",
  );
  assert.ok(resource);
  assert.equal(resource.identity.dockerId, dockerId);
  assert.equal(resource.request, expectedRequest);
  assert.deepEqual(
    operation.resources.checkpoints.find((c) => c.key === resource.key),
    {
      key: resource.key,
      submission: "intent_saved",
      receiptSource: "docker_observation",
      observation: "present",
      absenceEvidenceSha256: null,
    },
  );
}

/**
 * 一覧実IDへ結合した標準bridgeの比較材料を固定する。
 * @responsibility 名前だけの除外をせず、一件の未使用標準bridgeと閉じた構成を要求する。
 * @trace PRL-IT-013
 * @trace ERB-IT-003
 * @precondition inspectionsは成功した実ID指定inspectのJSON本文である。
 * @stimulus 全一覧IDとの一致、標準指定、空Containerと既知shapeを照合する。
 * @observation 実IDと、Id／Createdだけを除いた比較対象の全field。
 * @oracle 欠測・重複・未知shape・名前だけのbridge・使用中を拒否する。
 * @cleanup N/A: 同期の値検査だけで資源を取得しない。
 * @boundary 手動試験内の非対象Network比較。削除対象やAuthorityを生成しない。
 */
export function projectAuthCreateDefaultBridge(
  inspections: ReadonlyArray<{ id: string; value: Record<string, unknown> }>,
) {
  assert.ok(inspections.length > 0 && inspections.length <= 128);
  assert.equal(
    new Set(inspections.map(({ id }) => id)).size,
    inspections.length,
  );
  for (const { id, value } of inspections) {
    assert.match(id, /^[a-f0-9]{64}$/u);
    assert.ok(value && typeof value === "object" && !Array.isArray(value));
    assert.equal(value.Id, id);
    assert.equal(typeof value.Name, "string");
  }
  const bridges = inspections.filter(({ value }) => value.Name === "bridge");
  assert.equal(bridges.length, 1);
  const bridge = bridges[0]?.value;
  assert.ok(bridge);
  assert.deepEqual(
    Object.keys(bridge).sort(),
    [
      "Name",
      "Id",
      "Created",
      "Scope",
      "Driver",
      "EnableIPv4",
      "EnableIPv6",
      "IPAM",
      "Internal",
      "Attachable",
      "Ingress",
      "ConfigFrom",
      "ConfigOnly",
      "Options",
      "Labels",
      "Containers",
      "Status",
    ].sort(),
  );
  assert.equal(bridge.Driver, "bridge");
  assert.equal(bridge.Scope, "local");
  assert.equal(typeof bridge.Created, "string");
  assert.ok(!Number.isNaN(Date.parse(bridge.Created as string)));
  for (const name of ["EnableIPv4", "EnableIPv6"])
    assert.equal(typeof bridge[name], "boolean");
  for (const name of ["Internal", "Attachable", "Ingress", "ConfigOnly"])
    assert.equal(bridge[name], false);
  for (const name of [
    "IPAM",
    "ConfigFrom",
    "Options",
    "Labels",
    "Containers",
    "Status",
  ])
    assert.ok(
      bridge[name] &&
        typeof bridge[name] === "object" &&
        !Array.isArray(bridge[name]),
    );
  assert.deepEqual(bridge.Containers, {});
  assert.deepEqual(bridge.ConfigFrom, { Network: "" });
  const options = bridge.Options as Record<string, unknown>;
  assert.equal(options["com.docker.network.bridge.default_bridge"], "true");
  assert.ok(Object.values(options).every((value) => typeof value === "string"));
  assert.ok(
    Object.values(bridge.Labels as object).every(
      (value) => typeof value === "string",
    ),
  );
  const ipam = bridge.IPAM as Record<string, unknown>;
  assert.deepEqual(Object.keys(ipam).sort(), ["Config", "Driver", "Options"]);
  assert.equal(ipam.Driver, "default");
  assert.ok(
    ipam.Options === null ||
      (typeof ipam.Options === "object" && !Array.isArray(ipam.Options)),
  );
  assert.ok(
    Array.isArray(ipam.Config) &&
      ipam.Config.length > 0 &&
      ipam.Config.length <= 2,
  );
  for (const config of ipam.Config) {
    assert.deepEqual(Object.keys(config).sort(), ["Gateway", "Subnet"]);
    assert.ok(typeof config.Subnet === "string" && config.Subnet.length > 0);
    assert.ok(typeof config.Gateway === "string" && config.Gateway.length > 0);
  }
  const { Id, Created: _created, ...configuration } = bridge;
  return { id: Id as string, configuration };
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const args = process.argv.slice(2);
  assert.deepEqual(
    args,
    args[1] === "--verify-absent-auth"
      ? ["--execute-approved", "--verify-absent-auth"]
      : ["--execute-approved"],
  );
  const { executeApprovedWorkAuthCreateClosure } = await import(
    "./docker-work-auth-create-closure.ts"
  );
  await executeApprovedWorkAuthCreateClosure(
    args[1] === "--verify-absent-auth",
  );
}
