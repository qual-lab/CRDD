/**
 * 作成応答の受領を構成検査より先に通知し、拒否・取消でも同じ元IDを回収することを検証する。
 * @packageDocumentation
 * @responsibility 作成応答・受領通知・構成検査・技術回収を別の事実として反証する。
 * @trace ERB-IT-004
 * @level IT
 * @scope 模擬CLI・Process・Directory。実Docker・AI・保持物は使用しない。
 * @boundary ERB-IT-004=Direct Boundary: 本番DIから有限CLI／Process／Directoryへの接続。上位の資源記録はCoordinatorの試験が所有する。
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { containerCreation } from "../../src/execution/preparation.ts";
import type { IsolationContainer } from "../../src/execution/types.ts";
import { describeIsolationConfiguration } from "../../src/index.ts";
import { createIsolationFixture } from "../support/isolation.ts";

const ISOLATION_SETTINGS = Object.freeze({
  windowsDirectory: "C:\\Windows",
  userHomeDirectory: "C:\\Users\\test",
});

/**
 * 作成の受領を構成検査前に通知し、検査拒否・通知拒否・取消・不正IDでも元資源を回収する。
 * @responsibility 受領通知の時点、後続の実行可否、回収の成立を同じ実行で確認する。
 * @trace ERB-IT-004
 * @precondition 本番DIの共通入口と有限CLI／FS代役だけを使用する。
 * @stimulus 正常、構成・Identity・Image・JSON拒否、通知のthrow・Reject、応答後取消、不正ID。
 * @observation 受領通知時点のinspect数と元ID、後続start、失敗、取消、回収と残存ID。
 * @oracle 完全IDを検査前に通知し、検査拒否を成功にせず、不正IDは推測せず再発見通知で扱い、全Caseで回収を確認する。
 * @cleanup 同じ模擬資源の回収完了を待ち代役を復元する。
 * @boundary 実Docker・AI・保持物は使用しない。物理耐久性の証明ではない。
 */
test("作成の受領は構成検査前に通知され拒否・取消後も元IDを回収する", async (t) => {
  for (const mode of [
    "normal",
    "configuration",
    "identity",
    "image",
    "json",
    "receipt_throw",
    "receipt_reject",
    "cancel",
    "invalid_id",
  ] as const)
    await t.test(mode, async (t) => {
      const f = await createIsolationFixture(t);
      const prepared = f.api.prepareIsolation(f.request, ISOLATION_SETTINGS);
      assert.ok(prepared);
      let receipts = 0,
        identified = 0,
        mutated = false;
      f.observationFilter = (argv, result) => {
        if (!result) return result;
        if (mode === "invalid_id" && argv.includes("create"))
          return { ...result, stdout: "invalid-id\n" };
        if (mutated || !argv.includes("inspect")) return result;
        const image = argv.includes("image");
        if (mode === "image" ? !image : image) return result;
        if (!["configuration", "identity", "image", "json"].includes(mode))
          return result;
        mutated = true;
        if (mode === "json") return { ...result, stdout: "{" };
        const data = JSON.parse(result.stdout);
        if (mode === "configuration") data[0].HostConfig.ReadonlyRootfs = false;
        if (mode === "identity") data[0].Name = "/different";
        if (mode === "image") data[0].Id = `sha256:${"f".repeat(64)}`;
        return { ...result, stdout: JSON.stringify(data) };
      };
      const execution = f.api.executeIsolation(prepared, {
        onObserved: (step) => {
          if (mode === "cancel" && step.action === "create")
            void execution.cancel();
        },
        onCreated: (_step, snapshot) => {
          receipts++;
          assert.equal(f.calls.filter((a) => a.includes("inspect")).length, 0);
          assert.equal(
            snapshot.resources[0]?.identity.dockerId,
            "a".repeat(64),
          );
          if (mode === "receipt_throw") throw Error("synthetic_save_failure");
          if (mode === "receipt_reject")
            return Promise.reject(Error("synthetic_save_failure"));
        },
        onResourceIdentified: (_key, snapshot) => {
          // 不正create応答から推測せず、既存の再発見通知でだけIDを渡す。
          assert.equal(mode, "invalid_id");
          identified++;
          assert.equal(
            snapshot.resources[0]?.identity.dockerId,
            "a".repeat(64),
          );
        },
      });
      const result = await execution.completion;
      assert.equal(receipts, mode === "invalid_id" ? 0 : 1);
      assert.equal(identified, mode === "invalid_id" ? 1 : 0);
      assert.equal(
        f.calls.some((a) => a[0] === "start"),
        mode === "normal",
      );
      assert.equal(
        result.failure === null,
        mode === "normal" || mode === "cancel",
      );
      assert.equal(result.cancellationRequested, mode === "cancel");
      assert.equal(result.cleanup.confirmed, true);
      assert.equal(f.ids.size, 0);
    });
});

/**
 * 作成応答の表記ゆれのうち、完全な小文字64桁IDの一行だけを受領として扱う。
 * @responsibility 改行付き・改行なしの完全IDを受領し、不完全・複数・埋込み・不正文字・大文字・空の応答を受領にしない。
 * @trace ERB-IT-004
 * @precondition 本番DIの共通入口と有限CLI／FS代役だけを使用する。
 * @stimulus 作成応答のstdoutだけを各表記へ置き換える。
 * @observation 受領通知の回数と元ID、再発見通知、後続start、失敗、回収。
 * @oracle 有効表記は受領して実行へ進み、無効表記は推測せず再発見通知で元IDを回収する。
 * @cleanup 同じ模擬資源の回収完了を待ち代役を復元する。
 * @boundary 実Docker・AI・保持物は使用しない。
 */
test("作成応答は完全な小文字64桁IDの一行だけを受領にする", async (t) => {
  const valid = {
    crlf: (id: string) => `${id}\r\n`,
    bare: (id: string) => id,
  } as const;
  const invalid = {
    short: "a".repeat(63),
    multiple: `${"a".repeat(64)}\n${"b".repeat(64)}`,
    embedded: `${"a".repeat(32)}\n${"b".repeat(32)}`,
    character: "g".repeat(64),
    uppercase: "A".repeat(64),
    empty: " \r\n",
  } as const;
  for (const name of [
    ...Object.keys(valid),
    ...Object.keys(invalid),
  ] as readonly (keyof typeof valid | keyof typeof invalid)[])
    await t.test(name, async (t) => {
      const f = await createIsolationFixture(t);
      const prepared = f.api.prepareIsolation(f.request, ISOLATION_SETTINGS);
      assert.ok(prepared);
      const accepted = Object.hasOwn(valid, name);
      f.observationFilter = (argv, result) =>
        result && argv[0] === "create"
          ? {
              ...result,
              stdout: accepted
                ? valid[name as keyof typeof valid](result.stdout.trim())
                : invalid[name as keyof typeof invalid],
            }
          : result;
      const receipts: (string | null | undefined)[] = [];
      let identified = 0;
      const result = await f.api.executeIsolation(prepared, {
        onCreated: (_step, snapshot) => {
          receipts.push(snapshot.resources[0]?.identity.dockerId);
        },
        onResourceIdentified: () => {
          identified++;
        },
      }).completion;
      assert.deepEqual(receipts, accepted ? ["a".repeat(64)] : []);
      assert.equal(identified, accepted ? 0 : 1);
      assert.equal(
        f.calls.some((a) => a[0] === "start"),
        accepted,
      );
      assert.equal(result.failure === null, accepted);
      assert.equal(result.cleanup.confirmed, true);
      assert.equal(f.ids.size, 0);
    });
});

/**
 * 認証作成の単一Container要求を、固定のcreate argvだけへ変換する。
 * @responsibility CoordinatorのDocker explicit手動試験（承認済み認証作成）が発行するargvと、本番の要求変換が一致することを所有する。
 * @trace ERB-IT-004
 * @precondition 上位の承認済み試験と同じ要求形（固定診断Image、読取り専用Home、Networkなし）を使う。
 * @stimulus 要求を本番の作成argv変換へ渡す。
 * @observation 返されたargvの全要素と順序。
 * @oracle 固定セキュリティ設定・名前・label・環境・Mount・Image・argvだけを含む。
 * @cleanup N/A: 純粋な変換だけ。
 * @boundary 実Docker・AI・保持物は使用しない。上位はargvの写しを発行し、この試験が変換との一致を確認する。
 */
test("認証作成の単一Container要求は固定のcreate argvだけへ変換する", () => {
  const image = describeIsolationConfiguration().image;
  const providerHome = "C:\\synthetic\\provider-home";
  const name = "crdd-auth-0123456789abcdef";
  const label = "crdd.executor.runtime=0123456789abcdef";
  const resource = {
    kind: "container",
    key: "create_subscription_auth_probe",
    name,
    ownershipLabel: label,
    image,
    argv: ["python", "-c", "pass"],
    environment: { HOME: "/provider-home" },
    mounts: [
      { source: providerHome, target: "/provider-home", readOnly: true },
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
  } satisfies IsolationContainer;
  assert.deepEqual(containerCreation(resource, null), [
    "create",
    "--pull=never",
    "--network",
    "none",
    "--read-only",
    "--name",
    name,
    "--label",
    label,
    "--cap-drop=ALL",
    "--security-opt=no-new-privileges",
    "--user=65532:65532",
    "--env",
    "HOME=/provider-home",
    "--mount",
    "type=bind,src=" +
      providerHome +
      ",dst=/provider-home,bind-propagation=rprivate,readonly",
    image,
    "python",
    "-c",
    "pass",
  ]);
});

/**
 * 作成argvへ固定Seccomp実物の所在を、同じ実物のIdentityでだけ搬送する。
 * @responsibility 旧試験用Runtimeで確認していたSeccomp搬送を、本番の作成argv変換で確認する。
 * @trace ERB-IT-004
 * @precondition 製品が同梱する唯一のSeccomp実物（src/execution配下のJSON）のHashと容量を求める。
 * @stimulus 正しいIdentity、Hash差、容量差を持つ要求を本番の作成argv変換へ渡す。
 * @observation argvのSeccomp指定と、Identity差での例外。
 * @oracle 一致時だけ同じ実物の絶対Pathを一回だけ搬送し、差があれば作成argvを返さない。
 * @cleanup N/A: 実物の読取りと純粋な変換だけ。
 * @boundary 実Docker・AI・保持物は使用しない。実行時のSeccomp適用は実Docker試験が別に確認する。
 */
test("作成argvは固定Seccomp実物の所在を同じIdentityでだけ搬送する", () => {
  const directory = fileURLToPath(
    new URL("../../src/execution/", import.meta.url),
  );
  const profiles = fs
    .readdirSync(directory)
    .filter((name) => name.endsWith(".json"));
  assert.equal(profiles.length, 1);
  const artifact = path.join(directory, String(profiles[0]));
  const bytes = fs.readFileSync(artifact);
  const identity = {
    sha256: createHash("sha256").update(bytes).digest("hex"),
    bytes: bytes.length,
  };
  const resource = {
    kind: "container",
    key: "create_provider",
    name: "crdd-codex-0123456789abcdef",
    ownershipLabel: "crdd.executor.runtime=0123456789abcdef",
    image: describeIsolationConfiguration().image,
    argv: ["true"],
    environment: {},
    mounts: [],
    network: null,
    networkAlias: null,
    user: "65532:65532",
    workingDirectory: null,
    entrypoint: null,
    tmpfsBytes: null,
    interactive: false,
    tty: false,
    init: false,
    seccomp: identity,
  } satisfies IsolationContainer;
  const argv = containerCreation(resource, null);
  assert.deepEqual(
    argv.filter((value) => value.startsWith("--security-opt=seccomp=")),
    [`--security-opt=seccomp=${artifact}`],
  );
  for (const seccomp of [
    { ...identity, sha256: "0".repeat(64) },
    { ...identity, bytes: identity.bytes + 1 },
  ])
    assert.throws(
      () => containerCreation({ ...resource, seccomp }, null),
      /docker_isolation_seccomp_invalid/u,
    );
});
