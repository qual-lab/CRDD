/**
 * 分割保存と技術処置が共用するDocker修復値の契約を確認する。
 * @packageDocumentation
 * @responsibility 修復記録の復号と処置・セッション遷移を独立した期待値で反証する。
 * @trace ERB-IT-014
 * @level IT
 * @scope 欠測・余剰・不正値の全母集団と、八処置・保持・廃棄の各遷移。
 * @boundary 実行モデルの修復値。物理保存と回収の確認は分割保存の契約試験が担う。
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import * as storedContract from "../../src/recovery/validation.ts";
import * as storedTransitions from "../../src/recovery/transition.ts";

/**
 * 修復値の全field母集団を、他Ownerのdecoderではなく独立した受理表へ照合する。
 * @responsibility 欠測・余剰・置換・実行Propertyの拒否と合法な置換の出力を区別する。
 * @trace ERB-IT-014
 * @precondition 固定4profileは非秘密の期待DTOとして構成し、実装から生成しない。
 * @stimulus 全Objectパスと全fieldへ元の15置換値・欠測・getter・Proxyを与える。
 * @observation 受理値・凍結・独立参照とhook未評価。
 * @oracle profile別literal表の受理時だけ入力と同じDTO、その他はnull。
 * @cleanup 値のみ。Process・File・Docker・保存を使わない。
 * @boundary EM保存モデルの値契約。保存や実処置の成立は主張しない。
 */
test("修復保存codecは全field母集団を独立期待値で検証する", () => {
  const actionNames = [
    "stop_runtime",
    "stop_backend",
    "retain_runtime",
    "start_runtime",
    "stop_failed_runtime",
    "retain_failed_runtime",
    "retain_auxiliary_runtime",
    "restart_runtime",
  ] as const;
  const purposes = ["primary", "failed", "auxiliary"] as const;
  const checkpoint = (continuation: boolean) => ({
    actions: Object.fromEntries(
      actionNames.map((name, index) => [
        name,
        continuation && (index === 2 || index === 3)
          ? { intent: "saved", request: "issued", result: "confirmed" }
          : {
              intent: "not_saved",
              request: "not_issued",
              result: continuation && index < 4 ? "not_required" : "unobserved",
            },
      ]),
    ),
    directories: Object.fromEntries(
      purposes.map((name) => [
        name,
        {
          expected:
            continuation && name === "primary"
              ? { dev: "1", ino: "4", birthtimeNs: "3" }
              : null,
          source: { state: "absent", identity: null },
          retained:
            continuation && name === "primary"
              ? {
                  state: "present",
                  identity: { dev: "1", ino: "4", birthtimeNs: "3" },
                }
              : { state: "absent", identity: null },
        },
      ]),
    ),
    engine: "unavailable",
    stale: continuation ? "retained" : "absent",
    hostSafety: "safe",
    cleanup: "pending",
    cleanupFailure: null,
  });
  const profiles = [
    {
      decode: storedContract.decodeEnvironmentRepairCheckpoint,
      base: checkpoint(false),
      kind: "initial",
    },
    {
      decode: storedContract.decodeEnvironmentRepairCheckpoint,
      base: checkpoint(true),
      kind: "continuation",
    },
    {
      decode: storedContract.decodeEnvironmentRepairDisposalCheckpoint,
      base: {
        directories: Object.fromEntries(
          purposes.map((name) => [
            name,
            {
              intent: "not_saved",
              request: "not_issued",
              absence: "unobserved",
            },
          ]),
        ),
      },
      kind: "disposal",
    },
    {
      decode: storedContract.decodeEnvironmentRepairRetentionTargets,
      base: {
        primary: { dev: "1", ino: "2", birthtimeNs: "3" },
        failed: null,
        auxiliary: null,
      },
      kind: "targets",
    },
  ] as const;
  const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
  const frozen = (value: unknown): void => {
    if (!value || typeof value !== "object") return;
    assert.equal(Object.isFrozen(value), true);
    for (const child of Object.values(value)) frozen(child);
  };
  const corpus: string[] = [];
  for (const profile of profiles) {
    const { decode, base, kind } = profile;
    const allowed = new Map<string, readonly unknown[]>();
    const allow = (field: string, ...values: unknown[]) =>
      allowed.set(field, values);
    if (kind === "initial" || kind === "continuation") {
      allow("engine", "unknown", "ready");
      if (kind === "initial") allow("stale", "absent");
      allow("hostSafety", "unknown");
      allow("cleanup", "pending", "confirmed", "unknown");
      allow("cleanupFailure", null);
      for (const [index, name] of actionNames.entries()) {
        if (index === 0 || (kind === "continuation" && index <= 4))
          allow(`actions.${name}.intent`, "saved");
        if (kind === "continuation" && (index === 2 || index === 3)) {
          allow(`actions.${name}.request`, "issued");
          // 後処置start_runtimeがsavedの継続profileでは、先行retainの未確定化は不正。
          allow(
            `actions.${name}.result`,
            ...(index === 2 ? ["confirmed"] : ["unknown", "confirmed"]),
          );
        }
      }
      for (const purpose of purposes) {
        const prefix = `directories.${purpose}`;
        const retained = kind === "continuation" && purpose === "primary";
        if (!retained) {
          allow(`${prefix}.expected`, null);
          allow(`${prefix}.retained.identity`, null);
        }
        allow(`${prefix}.source.identity`, null);
        allow(
          `${prefix}.source.state`,
          ...(retained ? ["absent"] : ["unknown", "absent"]),
        );
        allow(
          `${prefix}.retained.state`,
          ...(retained
            ? ["present"]
            : kind === "continuation"
              ? ["unknown", "absent"]
              : ["absent"]),
        );
      }
    } else if (kind === "disposal") {
      for (const purpose of purposes)
        allow(`directories.${purpose}.intent`, "saved");
    } else {
      for (const purpose of purposes) allow(purpose, null);
    }
    const check = (value: unknown, expected: unknown = null) => {
      const actual = decode(value);
      assert.deepEqual(actual, expected, `${kind}:${corpus.at(-1)}`);
      frozen(actual);
      if (actual && value && typeof value === "object")
        assert.notEqual(actual, value);
      return actual;
    };
    check(base, base);
    for (const [index, value] of [
      null,
      undefined,
      false,
      0,
      "unknown",
      [],
      {},
      new Proxy(
        {},
        {
          get() {
            throw Error("proxy_read");
          },
        },
      ),
    ].entries()) {
      corpus.push(`${kind}:root:${index}`);
      check(value);
    }
    const paths: string[][] = [[]];
    for (let index = 0; index < paths.length; index++) {
      let object: unknown = base;
      for (const key of paths[index] ?? [])
        object = (object as Record<string, unknown>)[key];
      if (!object || typeof object !== "object") continue;
      for (const key of Object.keys(object)) {
        const value = (object as Record<string, unknown>)[key];
        if (value && typeof value === "object")
          paths.push([...(paths[index] ?? []), key]);
      }
    }
    for (const at of paths) {
      const mutate = (change: (record: Record<string, unknown>) => void) => {
        const value = copy(base);
        let record: unknown = value;
        for (const key of at) record = (record as Record<string, unknown>)[key];
        change(record as Record<string, unknown>);
        return value;
      };
      corpus.push(`${kind}:${at.join(".")}:extra`);
      check(
        mutate((record) => {
          record.unexpected = true;
        }),
      );
      let original: unknown = base;
      for (const key of at)
        original = (original as Record<string, unknown>)[key];
      for (const key of Object.keys(original as object)) {
        const field = [...at, key].join(".");
        corpus.push(`${kind}:${field}:missing`);
        check(
          mutate((record) => {
            delete record[key];
          }),
        );
        for (const [index, invalid] of [
          undefined,
          null,
          false,
          0,
          "invalid",
          [],
          {},
          "saved",
          "issued",
          "unknown",
          "confirmed",
          "pending",
          "ready",
          "absent",
          "present",
        ].entries()) {
          corpus.push(`${kind}:${field}:replace:${index}`);
          const value = mutate((record) => {
            record[key] = invalid;
          });
          check(
            value,
            allowed.get(field)?.some((v) => Object.is(v, invalid))
              ? value
              : null,
          );
        }
        let reads = 0;
        corpus.push(`${kind}:${field}:getter`);
        check(
          mutate((record) => {
            Object.defineProperty(record, key, {
              enumerable: true,
              get() {
                reads++;
                throw Error("accessor_read");
              },
            });
          }),
        );
        assert.equal(reads, 0);
        corpus.push(`${kind}:${field}:proxy`);
        check(
          mutate((record) => {
            record[key] = new Proxy(
              {},
              {
                get() {
                  reads++;
                  throw Error("proxy_read");
                },
              },
            );
          }),
        );
        assert.equal(reads, 0);
      }
    }
    const mutable = copy(base),
      observed = check(mutable, base);
    (mutable as Record<string, unknown>).unexpected = true;
    assert.deepEqual(observed, base);
  }
  assert.equal(
    createHash("sha256").update(corpus.join("\n")).digest("hex"),
    "e9026a98858c8e37c2b5ad75758fe1e47ff780bed21b6785acc84269008ab30c",
  );
});

/**
 * 保存モデルの通知辺・終端・新Session準備を独立した状態列で確認する。
 * @responsibility 各slotの意図→発行→確定と回収巻戻し拒否をDIなしで反証する。
 * @trace ERB-IT-014
 * @precondition 前slotは明示不要、後slotは未観測の固定DTOを使う。
 * @stimulus 八slotの三段階、回収済み状態と三用途の不正な初回進捗。
 * @observation 復号値、遷移・終端・Session候補の結果。
 * @oracle 各合法辺はtrue、処置終端は最終slot確定後のみ。新Sessionだけcleanupをpendingへ戻す。
 * @cleanup メモリ値のみ。DI・保存・外部Processを使用しない。
 * @boundary EM自身の保存値契約。
 */
test("修復保存値の八処置辺・終端・Sessionと廃棄条件を独立検証する", () => {
  const actions = [
    "stop_runtime",
    "stop_backend",
    "retain_runtime",
    "start_runtime",
    "stop_failed_runtime",
    "retain_failed_runtime",
    "retain_auxiliary_runtime",
    "restart_runtime",
  ] as const;
  const purposes = ["primary", "failed", "auxiliary"] as const;
  for (const [index, action] of actions.entries()) {
    const raw = {
      actions: Object.fromEntries(
        actions.map((name, position) => [
          name,
          {
            intent: "not_saved",
            request: "not_issued",
            result: position < index ? "not_required" : "unobserved",
          },
        ]),
      ),
      directories: Object.fromEntries(
        purposes.map((name) => [
          name,
          {
            expected: null,
            source: { state: "absent", identity: null },
            retained: { state: "absent", identity: null },
          },
        ]),
      ),
      engine: "unavailable",
      stale: "absent",
      hostSafety: "safe",
      cleanup: "pending",
      cleanupFailure: null,
    };
    let previous = storedContract.decodeEnvironmentRepairCheckpoint(raw);
    assert.ok(previous);
    assert.deepEqual(previous, raw);
    for (const state of [
      { intent: "saved", request: "not_issued", result: "unobserved" },
      { intent: "saved", request: "issued", result: "unobserved" },
      { intent: "saved", request: "issued", result: "confirmed" },
    ]) {
      const expected = JSON.parse(JSON.stringify(previous));
      Object.assign(expected.actions[action], state);
      if (state.result === "confirmed" && action.startsWith("retain_")) {
        const purpose =
          action === "retain_runtime"
            ? "primary"
            : action === "retain_failed_runtime"
              ? "failed"
              : "auxiliary";
        const identity = { dev: "1", ino: String(index + 1), birthtimeNs: "3" };
        expected.directories[purpose] = {
          expected: identity,
          source: { state: "absent", identity: null },
          retained: { state: "present", identity },
        };
        expected.stale = "retained";
      }
      const next = storedContract.decodeEnvironmentRepairCheckpoint(expected);
      assert.ok(next);
      assert.deepEqual(next, expected);
      assert.equal(
        storedTransitions.validateEnvironmentRepairCheckpointTransition(
          previous,
          next,
        ),
        true,
      );
      assert.equal(
        storedContract.isRepairCheckpointSettled(next),
        index === 7 && state.result === "confirmed",
      );
      assert.equal(
        storedContract.prepareEnvironmentRepairSessionCheckpoint(next),
        null,
      );
      previous = next;
    }
    const completed = { ...previous, cleanup: "confirmed" };
    const fresh = { ...completed, cleanup: "pending" };
    assert.deepEqual(
      storedContract.prepareEnvironmentRepairSessionCheckpoint(completed),
      fresh,
    );
    assert.equal(
      storedTransitions.validateEnvironmentRepairCheckpointTransition(
        completed,
        fresh,
      ),
      false,
    );
  }
  const disposal = {
    directories: Object.fromEntries(
      purposes.map((name) => [
        name,
        { intent: "not_saved", request: "not_issued", absence: "unobserved" },
      ]),
    ),
  };
  for (const purpose of purposes)
    for (const request of ["not_issued", "issued", "unknown"] as const) {
      const next = JSON.parse(JSON.stringify(disposal));
      Object.assign(next.directories[purpose], {
        intent: "saved",
        request,
        absence: "unknown",
      });
      assert.equal(
        storedTransitions.validateEnvironmentRepairDisposalTransition(
          disposal,
          next,
          purpose,
        ),
        false,
      );
      assert.equal(storedContract.isRepairDisposalSettled(next), false);
    }
});
