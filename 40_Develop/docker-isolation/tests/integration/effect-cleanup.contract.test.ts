/**
 * 通常清掃と回復が共有するInit構成判定を検証する。
 * @packageDocumentation
 * @responsibility inspect JSONのInit観測を必須／対象外で区別し、不正構造を拒否する。
 * @trace ERB-IT-004
 * @level IT
 * @scope 局所値だけ。実Docker・Processは使用しない。
 * @boundary inspect JSON→本番の共有Init判定（cleanup/init.ts）。
 */
import assert from "node:assert/strict";
import test from "node:test";
import { dockerContainerInitObservationMatches } from "../../src/cleanup/init.ts";

/**
 * Initの省略と不正なHostConfigを混同しない。
 *
 * @responsibility 通常清掃と回復が共有するwire判定の拒否境界を確認する。
 * @trace ERB-IT-004
 * @precondition DockerのJSON形と、JSONでは到達しない不正構造を用意する。
 * @stimulus 必須／対象外の両方で判定を呼び出す。
 * @observation 判定値とaccessor呼出し回数を観測する。
 * @oracle 必須はown trueのみ、対象外は未記載／null／falseのみ、不正構造と型は拒否する。
 * @cleanup N/A: 局所値だけを使い外部資源を作らない。
 * @boundary ERB-IT-004=Direct Boundary: inspect JSON→共有構成判定
 */
test("Initの省略と不正なHostConfigを混同しない", () => {
  let getterCalls = 0;
  const accessor = Object.defineProperty({}, "Init", {
    get: () => {
      getterCalls += 1;
      return true;
    },
  });
  for (const isInitRequired of [false, true]) {
    for (const invalid of [
      undefined,
      null,
      [],
      "HostConfig",
      { Init: undefined },
      { Init: "false" },
      { Init: 1 },
      { Init: {} },
      Object.create({ Init: true }),
      accessor,
    ])
      assert.equal(
        dockerContainerInitObservationMatches(invalid, isInitRequired),
        false,
      );
    assert.equal(
      dockerContainerInitObservationMatches({}, isInitRequired),
      !isInitRequired,
    );
    assert.equal(
      dockerContainerInitObservationMatches({ Init: null }, isInitRequired),
      !isInitRequired,
    );
    assert.equal(
      dockerContainerInitObservationMatches({ Init: false }, isInitRequired),
      !isInitRequired,
    );
    assert.equal(
      dockerContainerInitObservationMatches({ Init: true }, isInitRequired),
      isInitRequired,
    );
  }
  assert.equal(getterCalls, 0);
});
