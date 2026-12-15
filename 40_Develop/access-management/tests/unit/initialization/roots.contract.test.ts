/**
 * access-management:unit:path-resolverの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility access-management:unit:path-resolverが所有する検証責務を実行する。
 * @trace RDL-UT-005
 * @level UT
 * @scope runtime-data、windows、linux、path
 * @boundary RDL-UT-005=N/A: Path分類、保持、清掃、回復判定規則は外部実行境界を持たない。
 */
import assert from "node:assert/strict";
import test from "node:test";

import { resolveHostStoragePaths } from "../../../src/initialization/root.ts";

/**
 * Windowsのホスト保存先を検証する。
 *
 * @responsibility Windowsのホスト保存先がOSユーザーのLocal AppDataに固定されることを確認する。
 * @trace RDL-UT-005
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Windows用の絶対Local AppDataを渡す。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RDL-UT-005=Direct Boundary: runtime-data Test Source→対象契約
 */
test("Windowsのホスト保存先はLocal AppData配下のqual-lab/crdd-server", () => {
  const roots = resolveHostStoragePaths({
    platform: "win32",
    localAppData: "C:\\Users\\example\\AppData\\Local",
  });
  assert.equal(
    roots?.state,
    "C:\\Users\\example\\AppData\\Local\\qual-lab\\crdd-server",
  );
});

/**
 * Linux ホスト保存先はXDGのconfig/state/runtimeを混在させないを検証する。
 *
 * @responsibility Linux ホスト保存先はXDGのconfig/state/runtimeを混在させないの合否判定を所有する。
 * @trace RDL-UT-005
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus Linux ホスト保存先はXDGのconfig/state/runtimeを混在させないの対象操作を実行する。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RDL-UT-005=Direct Boundary: runtime-data Test Source→対象契約
 */
test("Linux ホスト保存先はXDGのconfig/state/runtimeを混在させない", () => {
  const roots = resolveHostStoragePaths({
    platform: "linux",
    homeDirectory: "/home/example",
    xdgRuntimeDirectory: "/run/user/1000",
  });
  assert.equal(roots?.config, "/home/example/.config/qual-lab/crdd-server");
  assert.equal(roots?.state, "/home/example/.local/state/qual-lab/crdd-server");
  assert.equal(roots?.temporary, "/run/user/1000/qual-lab/crdd-server");
});

/**
 * 相対OS Rootを拒否することを検証する。
 *
 * @responsibility Windows・Linuxの相対OS Rootの拒否を検証する。
 * @trace RDL-UT-005
 * @precondition Test Fileが構築するfixtureと入力を使用する。
 * @stimulus 相対PathをWindowsとLinuxの入力へ渡す。
 * @observation 結果、状態、Effectおよび終了後条件を観測する。
 * @oracle Test本文のassertionが期待条件を満たす。
 * @cleanup Test本文または登録済みhookが作成資源を清掃する。
 * @boundary RDL-UT-005=Direct Boundary: runtime-data Test Source→対象契約
 */
test("相対OS Rootは拒否する", () => {
  assert.equal(
    resolveHostStoragePaths({ platform: "win32", localAppData: "relative" }),
    null,
  );
  assert.equal(
    resolveHostStoragePaths({
      platform: "linux",
      homeDirectory: "relative",
    }),
    null,
  );
});

/**
 * OSユーザーの保存領域が分離することを検証する。
 * @responsibility 複数のOSユーザーの領域が同じ保存先を指さないことを確認する。
 * @trace RDL-UT-005
 * @precondition 実在しない二つのHomeを使う。
 * @stimulus ユーザーごとにLinux用の保存先を求める。
 * @observation 各ユーザーの状態保存先。
 * @oracle 同じ固定サブディレクトリを、別々のHome配下に解決する。
 * @cleanup N/A: Filesystem操作なし。
 * @boundary AM内部の保存先のパス計算。
 */
test("Linuxのホスト保存先はOSユーザーの領域ごとに分離する", () => {
  for (const user of ["first", "second"]) {
    const roots = resolveHostStoragePaths({
      platform: "linux",
      homeDirectory: `/home/${user}`,
    });
    assert.equal(
      roots?.state,
      `/home/${user}/.local/state/qual-lab/crdd-server`,
    );
  }
});
