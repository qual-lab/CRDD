/**
 * 公開診断が実体を確認した保存先を、診断と分割保存の照会へ結び付ける。
 * @packageDocumentation
 * @responsibility 診断への入口で作業領域と認可を確認し、拒否後に後続の観測へ進まないことを確かめる。
 * @trace PRL-IT-013
 * @trace ERB-IT-014
 * @level IT
 * @scope 公開診断の入力搬送と非同期の結果。実資源は作成しない。
 * @boundary 公開APIと分割保存・Doctorの接続。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import test from "node:test";
import { runInNewContext } from "node:vm";

/**
 * 公開診断の保存先を照合し、診断対象の差替えを拒否する。
 * @responsibility 実体確認済みの同じリポジトリを、保存先の借用と診断に渡すことを確認する。
 * @trace PRL-IT-013
 * @precondition 対象Sourceの一意な構成式を使い下位観測だけを置き換える。
 * @stimulus 入力Root、別Root、引数差替え変異を構成式へ渡す。
 * @observation Inspectorへ到達した引数と診断時のRoot解決回数を確認する。
 * @oracle 確認済みのRootを一度だけ解決し、別Rootで診断を始めない。
 * @cleanup N/A: VM内の同期式評価だけで外部Effectを発行しない。
 * @boundary 本番構成式の入力搬送。Task全体の成立は別の実行試験が所有する。
 */
test("公開診断は保存先照会と実行診断に同じリポジトリを渡す", async () => {
  const api = fs.readFileSync(
    new URL("../../src/api.ts", import.meta.url),
    "utf8",
  );
  const apiStart = api.indexOf("export async function diagnoseEnvironment(");
  const bodyStart = api.indexOf(
    "  const root = executionRoot(context);",
    apiStart,
  );
  const apiEnd = api.indexOf("\n}", bodyStart);
  assert.ok(apiStart > 0 && bodyStart > apiStart && apiEnd > bodyStart);
  const doctor = `(async () => {\n${api.slice(bodyStart, apiEnd)}\n})()`;
  const expected = "C:\\fixture-root";
  const capability = Object.freeze({});
  const context = { rootCapability: capability };
  const borrowed = Object.freeze({});
  /**
   * 本番構成式を同じRoot相関Oracleへ接続する。
   * @responsibility 元式と差替え変異を同じ観測条件で評価する。
   * @trace PRL-IT-013
   * @precondition 対象Sourceから抽出した単一property式を使う。
   * @stimulus 同Root・別Rootを渡す。
   * @observation 下位呼出しのRoot列。
   * @oracle 正常一回だけ同Rootに到達し別Rootを許可しない。
   * @cleanup N/A: 局所VMだけ。
   * @boundary 構成式→Inspectorの引数。
   */
  const verify = async (snippet: string) => {
    const calls: unknown[] = [];
    const doctorRoots: unknown[] = [];
    let resolutions = 0;
    const configured = await runInNewContext(snippet, {
      context,
      signal: undefined,
      value: { activeIsolation: false },
      executionRoot: (actual: unknown) => {
        assert.equal(actual, context);
        return ++resolutions === 1 ? expected : "C:\\other-root";
      },
      borrowCoordinatorRecoveryRepository: (actual: unknown, root: unknown) => {
        assert.equal(actual, capability);
        assert.equal(root, expected);
        return borrowed;
      },
      inspectWorkStorageAdmission: (actual: unknown) => {
        assert.equal(actual, borrowed);
        const root = expected;
        calls.push(root);
        return { status: "available" };
      },
      runDoctor: (options: { cwd: unknown }) => {
        doctorRoots.push(options.cwd);
        return { status: "observed" };
      },
    });
    assert.equal(configured.status, "observed");
    assert.deepEqual(calls, [expected]);
    assert.equal(resolutions, 1);
    assert.deepEqual(doctorRoots, [expected]);
  };
  await verify(doctor);
  await assert.rejects(() =>
    verify(
      doctor.replace(
        /borrowCoordinatorRecoveryRepository\(\s*context\.rootCapability,\s*root,?\s*\)/u,
        "borrowCoordinatorRecoveryRepository(context.rootCapability, executionRoot(context))",
      ),
    ),
  );
  await assert.rejects(() =>
    verify(doctor.replace("cwd: root", "cwd: 'wrong'")),
  );
  let requests = 0;
  await assert.rejects(() =>
    runInNewContext(doctor, {
      context: {},
      signal: undefined,
      value: {},
      executionRoot: () => {
        throw new Error("resolver_failed");
      },
      borrowCoordinatorRecoveryRepository: () => {
        requests++;
      },
      runDoctor: () => {
        requests++;
      },
      inspectWorkStorageAdmission: () => {
        requests++;
      },
    }),
  );
  assert.equal(requests, 0);
});

/**
 * 非同期doctorの結果が公開APIへ搬送される順序を検証する。
 * @responsibility Promiseを結果Objectへ展開せず、完了・拒否を待機する接続を確認する。
 * @trace PRL-IT-013
 * @precondition 公開API本体の構成式と有限PromiseをVM内で使う。
 * @stimulus doctorを保留してから正常終了又は拒否する。
 * @observation 入場照会の回数・順序と公開結果。
 * @oracle 正常終了後だけ入場照会し、拒否は成功結果へ畳まない。
 * @cleanup すべての有限Promiseを確定し待機する。外部資源は使わない。
 * @boundary 公開診断API→doctor。実Probe成立は検証しない。
 */
test("診断APIは同じdoctorの完了を待ち、拒否時に入場照会を進めない", async () => {
  const source = fs.readFileSync(
    new URL("../../src/api.ts", import.meta.url),
    "utf8",
  );
  const start = source.indexOf(
    "  const root = executionRoot(context);",
    source.indexOf("export async function diagnoseEnvironment("),
  );
  const end = source.indexOf("\n}", start);
  assert.ok(start > 0 && end > start);
  const body = `(async () => {\n${source.slice(start, end)}\n})()`;
  for (const rejected of [false, true]) {
    let finish: (value: object) => void = () => undefined;
    let fail: (error: Error) => void = () => undefined;
    const pending = new Promise((resolve, reject) => {
      finish = resolve;
      fail = reject;
    });
    const events: string[] = [];
    const borrower = { root: "original" };
    const result = runInNewContext(body, {
      context: {},
      signal: undefined,
      value: { activeIsolation: true },
      executionRoot: () => "fixture-root",
      borrowCoordinatorRecoveryRepository: (
        _context: unknown,
        root: unknown,
      ) => {
        assert.equal(root, "fixture-root");
        events.push("root");
        return borrower;
      },
      runDoctor: (options: { cwd: string }) => {
        assert.equal(options.cwd, "fixture-root");
        events.push("doctor");
        return pending;
      },
      inspectWorkStorageAdmission: (actual: unknown) => {
        assert.equal(actual, borrower);
        events.push("admission");
        return { status: "available" };
      },
    });
    assert.deepEqual(events, ["root", "doctor"]);
    if (rejected) {
      fail(new Error("fixture-rejection"));
      await assert.rejects(result, /fixture-rejection/u);
      assert.deepEqual(events, ["root", "doctor"]);
    } else {
      finish({ status: "observed" });
      const report = await result;
      assert.equal(report.status, "observed");
      assert.deepEqual(events, ["root", "doctor", "admission"]);
    }
  }
});

/**
 * @trace PRL-IT-013
 * @precondition 起動設定の実本文だけをメモリで実行し、DI初期化は有限代役にする。
 * @stimulus Desktop所在の有無と、起動後の親環境変更。
 * @observation 初期化回数と渡された共通設定・任意Desktop設定。
 * @oracle 欠測時はdesktop自体を省略し、設定は起動時に一回だけ搬送する。
 * @cleanup メモリだけ。Native・Docker・試験Fileは作成しない。
 */
test("起動設定はDesktop所在を任意搬送し操作中に環境を再取得しない", () => {
  const source = fs.readFileSync(
    new URL("../../src/lifecycle/environment.ts", import.meta.url),
    "utf8",
  );
  const start = source.indexOf("const isolationSettings =");
  const reader = source.indexOf("export function getIsolationSettings(", start);
  const end = source.indexOf("\n}", reader);
  assert.ok(start >= 0 && reader > start && end > reader);
  const body = stripTypeScriptTypes(source.slice(start, end + 2)).replace(
    "export function",
    "function",
  );
  for (const local of [undefined, "C:\\Users\\fixture\\AppData\\Local"]) {
    const env = { SystemRoot: "C:\\Windows", LOCALAPPDATA: local };
    let calls = 0;
    let supplied: unknown;
    const settings = {};
    const get = runInNewContext(`${body};getIsolationSettings`, {
      process: { env },
      os: { userInfo: () => ({ homedir: "C:\\Users\\fixture" }) },
      initializeIsolation: (input: unknown) => {
        calls++;
        supplied = input;
        return settings;
      },
    }) as () => unknown;
    const expected = {
      windowsDirectory: "C:\\Windows",
      userHomeDirectory: "C:\\Users\\fixture",
      ...(local ? { desktop: { userDataDirectory: local } } : {}),
    };
    assert.deepEqual(JSON.parse(JSON.stringify(supplied)), expected);
    env.LOCALAPPDATA = "Z:\\changed";
    assert.equal(get(), settings);
    assert.equal(get(), settings);
    assert.equal(calls, 1);
    assert.deepEqual(JSON.parse(JSON.stringify(supplied)), expected);
  }
});
