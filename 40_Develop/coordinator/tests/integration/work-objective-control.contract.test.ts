/**
 * 定義一覧・Objective制御が実行モデルの結果を公開の形へ写すことを検証する。
 *
 * @packageDocumentation
 * @responsibility 一覧・進捗の機密検査と、終了・一時停止・再開下見の公開結果を検証する。状態遷移そのものは実行モデルの試験が所有する。
 * @trace PRL-IT-012
 * @level IT
 * @scope 定義一覧・Objective制御
 * @boundary PRL-IT-012=Direct Boundary: Coordinator公開入口→実行モデル公開入口（代役）。保存・実行は行わない。
 */
import assert from "node:assert/strict";
import test, { mock } from "node:test";
import * as executionModel from "@qual-lab/crdd-execution-model";

type ObjectiveResults = {
  taskList: unknown;
  objectiveList: unknown;
  progress: unknown;
  end: unknown;
  pause: unknown;
  resume: unknown;
};

const results: ObjectiveResults = {
  taskList: null,
  objectiveList: null,
  progress: null,
  end: null,
  pause: null,
  resume: null,
};
const calls: unknown[][] = [];
const access = Object.freeze({ fixture: "access" });

mock.module("@qual-lab/crdd-execution-model", {
  namedExports: {
    ...executionModel,
    listAuthorizedWorkTasks: (...args: unknown[]) => {
      calls.push(["taskList", ...args]);
      return results.taskList;
    },
    listAuthorizedWorkObjectives: (...args: unknown[]) => {
      calls.push(["objectiveList", ...args]);
      return results.objectiveList;
    },
    readAuthorizedWorkObjectiveProgress: (...args: unknown[]) => {
      calls.push(["progress", ...args]);
      return results.progress;
    },
    endAuthorizedWorkObjective: (...args: unknown[]) => {
      calls.push(["end", ...args]);
      return results.end;
    },
    setAuthorizedWorkObjectivePaused: (...args: unknown[]) => {
      calls.push(["pause", ...args]);
      return results.pause;
    },
    prepareAuthorizedWorkObjectiveResume: (...args: unknown[]) => {
      calls.push(["resume", ...args]);
      return results.resume;
    },
  },
});

const coordinator = await import("../../src/index.ts");

/**
 * 一覧・進捗では公開する表示名だけを機密検査し、保存を観測できない場合と区別する。
 * @trace PRL-IT-012
 * @precondition 実行モデルの進捗読取りを代役にする。
 * @stimulus 通常題名・機密題名・利用不可の結果を順に返す。
 * @observation 公開結果と、代役へ渡した引数。
 * @oracle 機密表示名はblocked/definition_not_permittedで題名を返さない。通常と観測不能は元の結果を返す。
 * @cleanup N/A: メモリ内の代役だけ。
 * @boundary Coordinator公開入口の写像。
 */
test("Objective進捗は機密を含むTask表示名をdefinition_not_permittedで拒否する", () => {
  const plain = {
    status: "available",
    value: { tasks: [{ title: "通常の題名" }] },
  } as const;
  results.progress = plain;
  calls.length = 0;
  assert.equal(
    coordinator.getRepositoryWorkObjectiveProgress(access, "objective-1"),
    plain,
  );
  assert.equal(calls[0]?.[0], "progress");
  assert.equal(calls[0]?.[1], access);
  assert.equal(calls[0]?.[2], "objective-1");

  results.progress = {
    status: "available",
    value: {
      tasks: [
        { title: "通常の題名" },
        {
          title:
            "-----BEGIN PRIVATE KEY-----\nfixture\n-----END PRIVATE KEY-----",
        },
      ],
    },
  };
  const secret = coordinator.getRepositoryWorkObjectiveProgress(
    access,
    "objective-1",
  );
  assert.deepEqual(secret, {
    status: "blocked",
    reason: "definition_not_permitted",
  });
  assert.equal(JSON.stringify(secret).includes("PRIVATE KEY"), false);

  const blocked = { status: "blocked", reason: "objective_not_found" } as const;
  results.progress = blocked;
  assert.equal(
    coordinator.getRepositoryWorkObjectiveProgress(access, "objective-1"),
    blocked,
  );
});

/** 一覧は元のページと認可を維持し、機密表示名があれば結果全体を伏せる。 @trace PRL-IT-012 */
test("Task・Objective一覧の機密拒否と保存観測不能を区別する", () => {
  const page = { limit: 1, cursor: "fixture-cursor", milestoneId: "0.22" };
  const mayDiscoverDeletion = () => true;
  for (const [name, field, read] of [
    [
      "taskList",
      "tasks",
      () => coordinator.listRepositoryWorkTasks(access, page),
    ],
    [
      "objectiveList",
      "objectives",
      () =>
        coordinator.listRepositoryWorkObjectives(
          access,
          page,
          mayDiscoverDeletion,
        ),
    ],
  ] as const) {
    const ordinary = {
      status: "available",
      value: { [field]: [{ title: "通常" }], continuation: "next" },
    };
    results[name] = ordinary;
    calls.length = 0;
    assert.equal(read(), ordinary);
    assert.deepEqual(calls, [
      [
        name,
        access,
        page,
        ...(name === "objectiveList" ? [mayDiscoverDeletion] : []),
      ],
    ]);
    results[name] = {
      ...ordinary,
      value: {
        [field]: [{ title: `ghp_${"A".repeat(36)}` }],
        continuation: "next",
      },
    };
    assert.deepEqual(read(), {
      status: "blocked",
      reason: "definition_not_permitted",
    });
    const unavailable = { status: "blocked", reason: "storage_unavailable" };
    results[name] = unavailable;
    assert.equal(read(), unavailable);
  }
});

/**
 * 終了は確定した終了だけを保存済みとし、受付・継続へ進んだ結果は確認不能とする。
 * @trace PRL-IT-012
 * @precondition 実行モデルの明示終了を代役にする。
 * @stimulus ended・queued・continued・blockedを順に返す。
 * @observation 公開結果。
 * @oracle ended→saved/ended、queued/continued→unconfirmed、その他は元の結果。
 * @cleanup N/A: メモリ内の代役だけ。
 * @boundary Coordinator公開入口の写像。
 */
test("Objectiveの終了は確定だけを保存済みとし後続へ進んだ結果を確認不能にする", () => {
  calls.length = 0;
  results.end = { status: "ended" };
  assert.deepEqual(coordinator.endRepositoryWorkObjective(access, "o"), {
    status: "saved",
    state: "ended",
  });
  assert.deepEqual(calls[0], ["end", access, "o"]);
  for (const status of ["queued", "continued"]) {
    results.end = { status };
    assert.deepEqual(coordinator.endRepositoryWorkObjective(access, "o"), {
      status: "unconfirmed",
    });
  }
  const blocked = { status: "blocked", reason: "objective_active" } as const;
  results.end = blocked;
  assert.equal(coordinator.endRepositoryWorkObjective(access, "o"), blocked);
});

/**
 * 一時停止は保存済みの結果だけをpausedとして公開する。
 * @trace PRL-IT-012
 * @precondition 実行モデルの一時停止を代役にする。
 * @stimulus saved・blockedを順に返す。
 * @observation 公開結果と停止指定の引数。
 * @oracle saved→saved/paused、その他は元の結果。停止はtrueで依頼する。
 * @cleanup N/A: メモリ内の代役だけ。
 * @boundary Coordinator公開入口の写像。
 */
test("Objectiveの一時停止は保存済みだけをpausedとして返す", () => {
  calls.length = 0;
  results.pause = { status: "saved" };
  assert.deepEqual(coordinator.pauseRepositoryWorkObjective(access, "o"), {
    status: "saved",
    state: "paused",
  });
  assert.deepEqual(calls[0], ["pause", access, "o", true]);
  const blocked = { status: "blocked", reason: "objective_not_found" } as const;
  results.pause = blocked;
  assert.equal(coordinator.pauseRepositoryWorkObjective(access, "o"), blocked);
});

/**
 * 再開の下見は再開の実行が終了へ進んだ場合を確認不能として返す。
 * @trace PRL-IT-012
 * @precondition 実行モデルの再開下見を代役にする。
 * @stimulus 下見はavailable、再開はended・queued、下見がblockedの各場合。
 * @observation 公開結果と、再開へ渡した引数。
 * @oracle ended→unconfirmed、その他の再開結果は元のまま。下見の他の値は保持し、下見がblockedなら元の結果。
 * @cleanup N/A: メモリ内の代役だけ。
 * @boundary Coordinator公開入口の写像。
 */
test("Objective再開の下見は終了へ進んだ再開を確認不能として返す", () => {
  const resumeCalls: unknown[][] = [];
  let resumeResult: unknown = { status: "ended" };
  results.resume = {
    status: "available",
    value: {
      coordination: { workspaceId: "workspace-1" },
      resume: (...args: unknown[]) => {
        resumeCalls.push(args);
        return resumeResult;
      },
    },
  };
  const target = coordinator.prepareRepositoryWorkObjectiveResume(access, "o");
  assert.equal(target.status, "available");
  assert.ok(target.status === "available");
  assert.deepEqual(target.value.coordination, { workspaceId: "workspace-1" });
  const canWrite = () => true;
  const requester = { principalId: "fixture" };
  assert.deepEqual(target.value.resume(canWrite, requester as never), {
    status: "unconfirmed",
  });
  assert.deepEqual(resumeCalls[0], [canWrite, requester]);
  const queued = { status: "queued" };
  resumeResult = queued;
  assert.equal(target.value.resume(canWrite), queued);

  const blocked = { status: "blocked", reason: "objective_not_found" } as const;
  results.resume = blocked;
  assert.equal(
    coordinator.prepareRepositoryWorkObjectiveResume(access, "o"),
    blocked,
  );
});
