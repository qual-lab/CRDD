/**
 * Coordinatorの実行通知とHost保存の依存境界を検証する。
 *
 * @packageDocumentation
 * @responsibility Coordinatorが所有するLifecycle通知の出力と、Host記録の書込み担当の依存境界を検証する。
 * @trace ERB-IT-002
 * @trace ERB-IT-004
 * @level IT
 * @scope 実行通知の配送とHost記録の書込み担当。
 * @boundary ERB-IT-002=Adjacent 1 Block: Coordinator Lifecycle通知→出力先Stream。Executor自身の取消と元子の終了はexecutor:integration:attempt-cancellationが所有する。
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { Writable } from "node:stream";
import test from "node:test";
import { createLifecycleNoticeReporter } from "../../src/lifecycle/environment.ts";

/**
 * 実行調整への値依存を照合Ownerへ戻さない。
 * @responsibility 本番Sourceの書込み利用側と値依存の限定を検査する。
 * @trace ERB-IT-002
 * @trace ERB-IT-004
 * @precondition 現在のCoordinator Sourceを読取り可能である。
 * @stimulus 型を消去したSourceの依存と内部writer参照を調べる。
 * @observation Store／Recoveryのimport、writer利用側、Root公開集合。
 * @oracle 実行Ownerは固定callbackへ通知し、保存OwnerはExecutorへ逆照会しない。
 * @cleanup N/A: 読取りだけを行う。
 * @boundary ERB-IT-004=Direct Boundary: Source利用側→内部観測Owner
 */
test("記録の担当はWorkspaceの実行制御に依存せず、Host記録の書込みはHostに閉じる", () => {
  /**
   * 観測Ownerへの依存を調べるSource本文を読む。
   * @responsibility 既存のCoordinator内部Pathだけを読取り検査する。
   * @trace ERB-IT-004
   * @precondition 呼出し側の固定合成値又は既存Sourceを使用する。
   * @stimulus 引数を同じ正規codec又は固定Rootへ接続する。
   * @observation 呼出し元が照合する値と相関。
   * @oracle 元値・拒否条件を補完又は緩和しない。
   * @cleanup 局所値のみ。物理試験物は呼出しCaseが回収する。
   * @boundary 既存契約の試験内接続。実AI・Dockerを実行しない。
   */
  const source = (name: string) =>
    fs.readFileSync(new URL(`../../src/${name}`, import.meta.url), "utf8");
  /**
   * 型依存を除いて実行時importを観測する。
   * @responsibility 型消去後の本文を依存方向の反証へ渡す。
   * @trace ERB-IT-004
   * @precondition 呼出し側の固定合成値又は既存Sourceを使用する。
   * @stimulus 引数を同じ正規codec又は固定Rootへ接続する。
   * @observation 呼出し元が照合する値と相関。
   * @oracle 元値・拒否条件を補完又は緩和しない。
   * @cleanup 局所値のみ。物理試験物は呼出しCaseが回収する。
   * @boundary 既存契約の試験内接続。実AI・Dockerを実行しない。
   */
  const runtime = (name: string) => stripTypeScriptTypes(source(name));
  assert.doesNotMatch(
    runtime("lifecycle/environment.ts"),
    /from\s+["'][^"']*provider-executor\.ts["']/,
  );
  for (const name of ["lifecycle/environment.ts", "lifecycle/host.ts"])
    assert.doesNotMatch(runtime(name), /from\s+["']\.\/workspace\.ts["']/);
  for (const name of [
    "lifecycle/authentication.ts",
    "lifecycle/selection.ts",
    "lifecycle/environment.ts",
  ])
    assert.doesNotMatch(
      runtime(name),
      /from\s+["'][^"']*\/preparation\.ts["']/,
    );
  const owner = "lifecycle/host.ts";
  const writeOperations = [
    "saveWorkHostRecord",
    "saveDockerOperationCheckpoint",
    "completeDockerOperationRecord",
  ];
  const host = runtime(owner);
  for (const name of writeOperations)
    assert.match(host, new RegExp(`\\b${name}\\s*\\(`, "u"));
  const writers = new RegExp(`\\b(?:${writeOperations.join("|")})\\b`, "u");
  for (const entry of fs.readdirSync(new URL("../../src/", import.meta.url), {
    recursive: true,
  })) {
    const name = String(entry).replaceAll("\\", "/");
    if (name.endsWith(".ts") && name !== owner)
      assert.doesNotMatch(runtime(name), writers, name);
  }
});

/**
 * Lifecycle通知はbackpressureを失敗とせずwrite完了を待ち、close先着を拒否するを検証する。
 *
 * @responsibility Lifecycle通知はbackpressureを失敗とせずwrite完了を待ち、close先着を拒否するの合否判定を所有する。
 * @trace ERB-IT-002
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Lifecycle通知はbackpressureを失敗とせずwrite完了を待ち、close先着を拒否するの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary ERB-IT-002=Direct Boundary: coordinator Test Source→対象契約
 */
test("Lifecycle通知はbackpressureを失敗とせずwrite完了を待ち、close先着を拒否する", async () => {
  const notice = {
    event: "coordinator_provider_process_started" as const,
    taskRole: "executor" as const,
    provider: "codex" as const,
    operationId: "OP-123456",
  };
  for (const prefix of [
    "[Coordinator lifecycle]",
    "[Coordinator selection]",
    "[Coordinator authorization]",
  ] as const) {
    let written = "";
    const backpressured = new Writable({
      highWaterMark: 1,
      write(chunk, _encoding, callback) {
        written += chunk.toString("utf8");
        setImmediate(callback);
      },
    });
    assert.equal(
      await createLifecycleNoticeReporter(backpressured, prefix)(notice),
      undefined,
    );
    assert.ok(written.startsWith(`${prefix} `));
    assert.equal(backpressured.listenerCount("error"), 0);
    assert.equal(backpressured.listenerCount("close"), 0);
    backpressured.end();

    const closesBeforeWrite = new Writable({
      write(_chunk, _encoding, _callback) {
        // Keep the callback pending so close is the first observable outcome.
      },
    });
    const reported = createLifecycleNoticeReporter(
      closesBeforeWrite,
      prefix,
    )(notice);
    closesBeforeWrite.destroy();
    await assert.rejects(reported, /lifecycle_notice_unavailable/u);
    assert.equal(closesBeforeWrite.listenerCount("error"), 0);
    assert.equal(closesBeforeWrite.listenerCount("close"), 0);

    const writeFails = new Writable({
      write(_chunk, _encoding, callback) {
        callback(new Error("fixed_notice_write_failure"));
      },
    });
    await assert.rejects(
      createLifecycleNoticeReporter(writeFails, prefix)(notice),
      /lifecycle_notice_unavailable/u,
    );
    assert.equal(writeFails.listenerCount("error"), 0);
    assert.equal(writeFails.listenerCount("close"), 0);
  }
});

/** 複数の通知関数が同じ出力先で監視を共有し、書込み完了は一件ずつ確定する。 @trace ERB-IT-002 */
test("12件のLifecycle通知は同じ出力先の監視を1組だけ共有する", async () => {
  const written: string[] = [];
  const finish: Array<() => void> = [];
  const stream = new Writable({
    highWaterMark: 1,
    write(chunk, _encoding, callback) {
      written.push(chunk.toString("utf8"));
      finish.push(callback);
    },
  });
  const retainedListener = () => {};
  stream.on("error", retainedListener);
  stream.on("close", retainedListener);
  const lifecycle = createLifecycleNoticeReporter(stream);
  const selection = createLifecycleNoticeReporter(
    stream,
    "[Coordinator selection]",
  );
  const notified: number[] = [];
  const expected = Array.from(
    { length: 12 },
    (_, index) =>
      `${index % 2 === 0 ? "[Coordinator lifecycle]" : "[Coordinator selection]"} {"index":${index}}\n`,
  );
  const notifications = expected.map((_, index) =>
    (index % 2 === 0 ? lifecycle : selection)({ index }).then(() => {
      notified.push(index);
    }),
  );
  const counts = () => [
    stream.listenerCount("error"),
    stream.listenerCount("close"),
  ];
  try {
    assert.deepEqual(counts(), [2, 2]);
    assert.equal(stream.writableLength, Buffer.byteLength(expected.join("")));
    for (const [index, notification] of notifications.entries()) {
      const complete = finish.shift();
      assert.ok(complete);
      complete();
      await notification;
      assert.equal(notified.length, index + 1);
      assert.equal(notified[index], index);
      assert.equal(written[index], expected[index]);
      assert.deepEqual(counts(), index < 11 ? [2, 2] : [1, 1]);
    }
    assert.deepEqual(stream.listeners("error"), [retainedListener]);
    assert.deepEqual(stream.listeners("close"), [retainedListener]);
    const resumed = lifecycle({ index: 12 });
    notifications.push(resumed);
    assert.deepEqual(counts(), [2, 2]);
    const complete = finish.shift();
    assert.ok(complete);
    complete();
    await resumed;
    assert.deepEqual(counts(), [1, 1]);
  } finally {
    stream.destroy();
    await Promise.allSettled(notifications);
  }
});

/** 出力先の異常はその出力先の全通知だけを終わらせる。 @trace ERB-IT-002 */
test("Lifecycle通知のerrorとcloseは同じ出力先だけの未完了通知を拒否する", async (t) => {
  for (const mode of ["error", "close"] as const) {
    await t.test(mode, async () => {
      const createStream = (emitClose = true) => {
        const finish: Array<(error?: Error | null) => void> = [];
        const stream = new Writable({
          emitClose,
          write(_chunk, _encoding, callback) {
            finish.push(callback);
          },
        });
        return {
          stream,
          finish,
          report: createLifecycleNoticeReporter(stream),
        };
      };
      // error単独で全件を拒否できるよう、後続closeは発行しない。
      const failed = createStream(mode === "close");
      const peer = createStream();
      const pending = Promise.allSettled(
        Array.from({ length: 12 }, (_, index) => failed.report({ index })),
      );
      const peerPending = peer.report({ index: 0 });
      try {
        assert.equal(failed.stream.listenerCount("error"), 1);
        assert.equal(failed.stream.listenerCount("close"), 1);
        if (mode === "error") {
          const finish = failed.finish.shift();
          assert.ok(finish);
          finish(Error("fixture_lifecycle_notice_write_failed"));
        } else {
          failed.stream.destroy();
        }
        // 5秒の期限を待たず、今回のerror／close自体で共有監視が解除される。
        await new Promise<void>((resolve) => setImmediate(resolve));
        assert.equal(failed.stream.listenerCount("error"), 0);
        assert.equal(failed.stream.listenerCount("close"), 0);
        for (const result of await pending) {
          assert.equal(result.status, "rejected");
          assert.match(
            result.reason.message,
            /^lifecycle_notice_unavailable$/u,
          );
        }
        assert.equal(peer.stream.listenerCount("error"), 1);
        assert.equal(peer.stream.listenerCount("close"), 1);
        const complete = peer.finish.shift();
        assert.ok(complete);
        complete();
        await peerPending;
        assert.equal(peer.stream.listenerCount("error"), 0);
        assert.equal(peer.stream.listenerCount("close"), 0);
      } finally {
        failed.stream.destroy();
        peer.stream.destroy();
        await Promise.allSettled([pending, peerPending]);
      }
    });
  }
});

/** 監視の登録中に同期失敗しても、終了済み通知を書かず、次の通知には影響させない。 @trace ERB-IT-002 */
test("Lifecycle通知は監視登録中の失敗でも監視を残さない", async (t) => {
  for (const mode of ["error発行", "再入と登録例外"] as const) {
    await t.test(mode, async () => {
      let writes = 0;
      const stream = new Writable({
        write(_chunk, _encoding, callback) {
          writes++;
          callback();
        },
      });
      const report = createLifecycleNoticeReporter(stream);
      const reentered: Promise<void>[] = [];
      const failRegistration = (event: string | symbol) => {
        if (event !== "close") return;
        const failure = Error("fixture_notice_registration_failed");
        if (mode === "error発行") stream.emit("error", failure);
        reentered.push(
          assert.rejects(report({ index: 1 }), /lifecycle_notice_unavailable/u),
        );
        if (mode === "再入と登録例外") throw failure;
      };
      stream.on("newListener", failRegistration);
      try {
        await assert.rejects(
          report({ index: 0 }),
          /lifecycle_notice_unavailable/u,
        );
        assert.equal(reentered.length, 1);
        await Promise.all(reentered);
        assert.equal(writes, 0);
        assert.equal(stream.listenerCount("error"), 0);
        assert.equal(stream.listenerCount("close"), 0);
        stream.off("newListener", failRegistration);
        await report({ index: 2 });
        assert.equal(writes, 1);
        assert.equal(stream.listenerCount("error"), 0);
        assert.equal(stream.listenerCount("close"), 0);
      } finally {
        stream.destroy();
      }
    });
  }
});

/**
 * 表示通知の期限をDocker取消設定と独立した5秒として確認する。
 * @responsibility 元Reporterの期限・listener終了と後着writeの無影響を維持する。
 * @trace ERB-IT-002
 * @precondition 本番Reporterと有限timer、合成Writable。
 * @stimulus write未完了のまま期限到達後、write callbackが遅延完了する。
 * @observation 期限前後の結果とerror/close listener数。
 * @oracle 5秒で一度拒否し、後着完了で成功化しない。DIの取消設定を参照しない。
 * @cleanup 合成Writableをdestroyし、timer代役は未登録状態にする。
 */
test("表示通知の5秒期限はDocker取消猶予と独立し後着writeを無視する", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const finishWrite: Array<(error?: Error | null) => void> = [];
  const stream = new Writable({
    write(_chunk, _encoding, callback) {
      finishWrite.push(callback);
    },
  });
  t.after(() => stream.destroy());
  const report = createLifecycleNoticeReporter(stream);
  assert.equal(stream.listenerCount("error"), 0);
  const pending = report({ event: "synthetic_notice" });
  let expired = false;
  void pending.catch(() => {
    expired = true;
  });
  const rejected = assert.rejects(pending, /lifecycle_notice_unavailable/);
  t.mock.timers.tick(200);
  const second = report({ event: "synthetic_second_notice" });
  t.mock.timers.tick(4_799);
  await Promise.resolve();
  assert.equal(expired, false);
  t.mock.timers.tick(1);
  await rejected;
  assert.equal(stream.listenerCount("error"), 1);
  assert.equal(stream.listenerCount("close"), 1);
  const completeFirst = finishWrite.shift();
  assert.ok(completeFirst);
  completeFirst(null);
  await Promise.resolve();
  assert.equal(stream.listenerCount("error"), 1);
  const completeSecond = finishWrite.shift();
  assert.ok(completeSecond);
  completeSecond(null);
  await second;
  assert.equal(stream.listenerCount("error"), 0);
  assert.equal(stream.listenerCount("close"), 0);
  t.mock.timers.tick(200);
  const last = assert.rejects(
    report({ event: "synthetic_last_notice" }),
    /lifecycle_notice_unavailable/,
  );
  assert.equal(stream.listenerCount("error"), 1);
  t.mock.timers.tick(5_000);
  await last;
  assert.equal(stream.listenerCount("error"), 0);
  assert.equal(stream.listenerCount("close"), 0);
  const completeLast = finishWrite.shift();
  assert.ok(completeLast);
  completeLast(null);
  assert.equal(stream.listenerCount("error"), 0);
});
