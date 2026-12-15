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
import { execFileSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import * as timers from "node:timers/promises";
import {
  createRepositoryEnvironment,
  finishDirectInitialization,
} from "../../src/index.ts";
import { readRepositoryEnvironment } from "../../src/lifecycle/capability.ts";
import {
  type DoctorReport,
  getIsolationSettings,
} from "../../src/lifecycle/environment.ts";
import { createObservedTestRepositoryEnvironment } from "../support/repository-environment.ts";

/** 不正な取消入力で直接初期化のRoot・配置の観測を始めない。 @trace PRL-IT-013 */
test("公開直接初期化は偽のSignalを例外にし、現在の状態による拒否と区別する", () => {
  const observed: string[] = [];
  const environment = createObservedTestRepositoryEnvironment("fixture", {
    isolationSettings: null,
    observeRoot: () => {
      observed.push("root");
      return "fixture";
    },
    observePlacement: () => {
      observed.push("placement");
      return null;
    },
  });
  let externalReads = 0;
  const source = new AbortController().signal;
  const accessor = Object.defineProperty(
    new AbortController().signal,
    "aborted",
    {
      get() {
        externalReads++;
        return false;
      },
    },
  );
  for (const signal of [
    undefined,
    Object.create(AbortSignal.prototype),
    accessor,
    new Proxy(source, {
      getPrototypeOf: () => {
        externalReads++;
        return AbortSignal.prototype;
      },
    }),
  ]) {
    assert.throws(
      () => finishDirectInitialization({ environment }, signal as AbortSignal),
      /coordinator_execution_signal_invalid/u,
    );
  }
  assert.deepEqual(observed, []);
  assert.equal(externalReads, 0);
  assert.deepEqual(finishDirectInitialization({ environment }, source), {
    status: "blocked",
    reason: "direct_initialization_not_recoverable",
  });
  assert.deepEqual(observed, ["root", "placement"]);
});

/** 検査した環境操作と診断先を発行時に固定し、悪い入力では参照を発行しない。 @trace PRL-IT-013 */
test("リポジトリ環境は操作を呼ばずに確認し、発行後の差替えを採用しない", async () => {
  const valid = readRepositoryEnvironment(
    createObservedTestRepositoryEnvironment("fixture", {
      isolationSettings: null,
    }),
  );
  assert.ok(valid);
  let externalReads = 0;
  const intercepted = () => {
    externalReads++;
    throw new Error("fixture_property_executed");
  };
  for (const invalid of [
    Object.defineProperty({ ...valid }, "observeRoot", { get: intercepted }),
    new Proxy(valid, {
      get: intercepted,
      getOwnPropertyDescriptor: intercepted,
    }),
    {
      ...valid,
      diagnostics: {
        get activity() {
          return intercepted();
        },
        lifecycle: async () => {},
      },
    },
  ]) {
    assert.throws(
      () => createRepositoryEnvironment(invalid),
      /coordinator_repository_environment_invalid/u,
    );
  }
  assert.equal(externalReads, 0);

  const notifications: string[] = [];
  const diagnostics = {
    owner: "fixture",
    async lifecycle() {
      notifications.push(this.owner);
    },
    async activity() {},
  };
  const prototype = { observeRoot: () => "captured" };
  const input = Object.assign(Object.create(prototype), valid, { diagnostics });
  Reflect.deleteProperty(input, "observeRoot");
  const captured = readRepositoryEnvironment(
    createRepositoryEnvironment(input),
  );
  assert.ok(captured);
  assert.deepEqual(notifications, []);
  prototype.observeRoot = () => assert.fail("fixture_observer_changed");
  input.directory = "changed";
  diagnostics.lifecycle = async () => assert.fail("fixture_reporter_changed");
  assert.equal(captured.directory, "fixture");
  assert.equal(captured.observeRoot(), "captured");
  assert.ok(captured.diagnostics);
  await captured.diagnostics.lifecycle({});
  assert.deepEqual(notifications, ["fixture"]);
});

/** 同一のRoot・Signal・借用参照を、公開診断の実入口で順序まで照合する。 @trace PRL-IT-013 */
test("公開診断は同じRootのDoctor完了を待って保存先を一度照会する", async (t) => {
  const environmentModule = await import("../../src/lifecycle/environment.ts");
  const host = await import("../../src/lifecycle/host.ts");
  const root = path.resolve("synthetic-diagnosis-root");
  const otherRoot = path.resolve("synthetic-other-root");
  const borrowed = Object.freeze({ repositoryRoot: root });
  const controller = new AbortController();
  const admission = Object.freeze({
    status: "available",
    reason: "coordinator_current_admission_available",
    lockReleased: true,
  });
  // 返値の搬送だけを観測する。Doctor本体の入力環境や報告の全体は別の試験が担う。
  const passive = {
    diagnosticMode: "passive_preflight",
    status: "blocked",
  } as const satisfies Pick<DoctorReport, "diagnosticMode" | "status">;
  const events: string[] = [];
  let currentRoot: string | null = root;
  let observations = 0;
  const environment = createObservedTestRepositoryEnvironment(root, {
    isolationSettings: null,
    observeRoot() {
      events.push("observe-root");
      observations++;
      if (currentRoot === null) return null;
      return observations === 1 ? currentRoot : otherRoot;
    },
  });
  let activeIsolation = false;
  let doctorResult: Promise<typeof passive> = Promise.resolve(passive);
  const hostMock = t.mock.module(
    import.meta.resolve("../../src/lifecycle/host.ts"),
    {
      namedExports: {
        ...host,
        borrowCoordinatorRecoveryRepository(
          actual: unknown,
          directory: unknown,
        ) {
          events.push("borrow");
          assert.equal(actual, environment);
          assert.equal(directory, root);
          return borrowed;
        },
      },
    },
  );
  const environmentMock = t.mock.module(
    import.meta.resolve("../../src/lifecycle/environment.ts"),
    {
      namedExports: {
        ...environmentModule,
        runDoctor(options: unknown, actual: unknown, signal: unknown) {
          events.push("doctor");
          assert.deepEqual(options, { cwd: root, activeIsolation });
          assert.equal(actual, environment);
          assert.equal(signal, controller.signal);
          return doctorResult;
        },
        inspectWorkStorageAdmission(actual: unknown) {
          events.push("admission");
          assert.equal(actual, borrowed);
          return admission;
        },
      },
    },
  );
  try {
    const { diagnoseEnvironment }: typeof import("../../src/api.ts") =
      await import(
        new URL("../../src/api.ts?diagnosis-admission-owner", import.meta.url)
          .href
      );
    const diagnose = (request: { activeIsolation?: boolean } = {}) =>
      diagnoseEnvironment(request, { environment }, controller.signal);

    // Rootを二度読むと別の値が返る。元の値を保存照会とDoctorに共用する。
    const defaultReport = await diagnose();
    assert.equal(defaultReport.diagnosticMode, "passive_preflight");
    assert.equal(defaultReport.dockerTaskRecovery, admission);
    assert.equal(observations, 1);
    assert.deepEqual(events, ["observe-root", "borrow", "doctor", "admission"]);

    // 後続の受付照会は、同じDoctorの成功まで呼ばれない。
    activeIsolation = true;
    for (const reject of [false, true]) {
      events.length = 0;
      observations = 0;
      let finish!: (report: typeof passive) => void;
      let fail!: (cause: Error) => void;
      doctorResult = new Promise((resolve, reject) => {
        finish = resolve;
        fail = reject;
      });
      const failure = Error("synthetic_doctor_rejection");
      const pending = diagnose({ activeIsolation: true });
      const outcome = pending.then(
        (value) => ({ status: "fulfilled", value }) as const,
        (cause: unknown) => ({ status: "rejected", cause }) as const,
      );
      try {
        assert.equal(
          await Promise.race([
            outcome.then(() => "settled"),
            timers.setImmediate("waiting"),
          ]),
          "waiting",
        );
        assert.deepEqual(events, ["observe-root", "borrow", "doctor"]);
        if (reject) {
          fail(failure);
          assert.deepEqual(await outcome, {
            status: "rejected",
            cause: failure,
          });
          assert.deepEqual(events, ["observe-root", "borrow", "doctor"]);
        } else {
          finish(passive);
          assert.deepEqual(await outcome, {
            status: "fulfilled",
            value: { ...passive, dockerTaskRecovery: admission },
          });
          assert.deepEqual(events, [
            "observe-root",
            "borrow",
            "doctor",
            "admission",
          ]);
        }
        assert.equal(observations, 1);
      } finally {
        finish(passive);
        await outcome;
      }
    }

    events.length = 0;
    currentRoot = null;
    await assert.rejects(diagnose(), /coordinator_execution_context_invalid/u);
    assert.deepEqual(events, ["observe-root"]);
  } finally {
    environmentMock.restore();
    hostMock.restore();
  }
});

/** 未読込みの子プロセスで、公開入口を読み込むだけではHostの所在を観測しない。 @trace PRL-IT-013 */
test("Host Process: Coordinatorの初回読込みは隔離設定を観測しない", () => {
  const entry = new URL("../../src/index.ts", import.meta.url).href;
  const output = execFileSync(
    process.execPath,
    [
      "--input-type=module",
      "--eval",
      `
      import assert from "node:assert/strict";
      import os from "node:os";
      import {syncBuiltinESMExports} from "node:module";
      let observations=0;
      os.userInfo=()=>{observations++;throw Error("test_host_observation_forbidden")};
      syncBuiltinESMExports();
      const coordinator=await import(${JSON.stringify(entry)});
      assert.equal(typeof coordinator.createRepositoryEnvironment,"function");
      assert.equal(observations,0);
      process.stdout.write("coordinator_loaded_without_host_observation");
    `,
    ],
    { encoding: "utf8", stdio: "pipe", windowsHide: true, timeout: 10000 },
  );
  assert.equal(output, "coordinator_loaded_without_host_observation");
});

/**
 * @trace PRL-IT-013
 * @precondition Host所在の取得を禁止し、設定を明示指定できる試験用環境を用意する。
 * @stimulus 設定なし、発行後の元設定の変更。
 * @observation Host所在の読取り回数、設定の欠測、発行参照に結び付いた値。
 * @oracle 暗黙観測せず、補わず、提供元の設定変更を発行済みの参照に反映しない。
 * @cleanup メモリだけ。Docker・試験Fileは作成しない。
 */
test("Coordinatorは発行した環境の隔離設定だけを使う", (t) => {
  const host = t.mock.method(os, "userInfo", () => {
    throw Error("test_host_observation_forbidden");
  });
  const environment = createObservedTestRepositoryEnvironment("fixture", {
    isolationSettings: null,
  });
  assert.throws(
    () =>
      getIsolationSettings(
        readRepositoryEnvironment(environment)?.isolationSettings,
      ),
    /isolation_settings_unavailable/u,
  );
  const windows = process.platform === "win32";
  if (windows || process.platform === "linux") {
    const original = windows ? "C:\\Users\\fixture" : "/home/fixture";
    const desktop = { userDataDirectory: "C:\\Users\\fixture\\AppData\\Local" };
    const supplied = {
      userHomeDirectory: original,
      ...(windows && { windowsDirectory: "C:\\Windows", desktop }),
    };
    const configured = createObservedTestRepositoryEnvironment("fixture", {
      isolationSettings: supplied,
    });
    supplied.userHomeDirectory = "changed";
    desktop.userDataDirectory = "changed";
    const settings = getIsolationSettings(
      readRepositoryEnvironment(configured)?.isolationSettings,
    );
    assert.equal(settings.userHomeDirectory, original);
    assert.equal(
      settings.desktop?.userDataDirectory,
      windows ? "C:\\Users\\fixture\\AppData\\Local" : undefined,
    );
    assert.equal(Object.isFrozen(settings), true);
  }
  assert.equal(host.mock.callCount(), 0);
});
