/**
 * 明示承認付きの要約入口を、合成リポジトリと有限Provider／Dockerだけで動かす。
 * @trace ERB-IT-002
 * @boundary 実AI・実Docker・ネットワークを使わない専用子。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { mock } from "node:test";
import { installWorkAttemptIsolationFixture } from "../../../coordinator/tests/support/work-attempt-isolation.ts";

const tests = path.resolve(import.meta.dirname, "../../../../.crdd/tests");
const rejectReview = process.argv[2] === "--reject-review";
const home = process.env.LOCALAPPDATA;
assert.ok(home && path.dirname(home) === tests);
assert.match(path.basename(home), /^workspace-summary-home-[a-z0-9]+$/iu);
assert.equal(fs.realpathSync.native(home), home);
mock.method(globalThis, "fetch", () => assert.fail("fixture_fetch_forbidden"));
const isolation = await installWorkAttemptIsolationFixture({
  invalidReview: () => false,
  editedPaths: ["source.txt"],
  ...(rejectReview && {
    reviewResult: () => ({
      decision: "changes_requested",
      summary: "fixture review",
      findings: [
        {
          severity: "medium",
          path: "source.txt",
          category: "verification_defect",
          criterionNumber: 1,
          message: "fixture finding",
        },
      ],
    }),
  }),
  waitForStage: async ({ role, provider, workspace }) => {
    const [trial, mode, direct, ...extra] = path
      .relative(tests, workspace)
      .split(path.sep);
    assert.match(trial ?? "", /^workspace-ai-[a-z0-9]+$/iu);
    assert.equal(mode, "edit");
    assert.equal(direct, "direct");
    assert.deepEqual(extra, []);
    assert.equal(fs.realpathSync.native(workspace), workspace);
    const target = path.join(workspace, "source.txt");
    assert.equal(fs.lstatSync(target).isFile(), true);
    if (role === "editor") {
      assert.equal(provider, "codex");
      assert.equal(fs.readFileSync(target, "utf8"), "BASE\n");
      fs.writeFileSync(target, "DIRECT_OK\n");
      // 機密として隠されるパスのため、自動是正を行わず非承認で終える。実資格は置かない。
      if (rejectReview)
        fs.writeFileSync(path.join(workspace, ".env"), "SYNTHETIC_ONLY=1\n", {
          flag: "wx",
        });
    } else {
      assert.equal(provider, "claude");
      assert.equal(fs.readFileSync(target, "utf8"), "DIRECT_OK\n");
    }
  },
});
const inventoryUrl = new URL(
  "../support/ai-verification-http.ts",
  import.meta.url,
);
const inventory = await import(inventoryUrl.href);
let inventories = 0;
const replacement = mock.module(inventoryUrl.href, {
  namedExports: {
    ...inventory,
    observeVerificationDockerInventory: () => {
      inventories++;
      return {
        containers: [],
        networks: ["bridge", "host", "none"].map((name, i) => ({
          id: String(i + 1).repeat(64),
          name,
          driver: name === "none" ? "null" : name,
          scope: "local",
          defaultBridge: name === "bridge",
          configurationHash: "a".repeat(64),
        })),
      };
    },
  },
});
// 実行境界をすべて代役に固定した子の中だけで、承認済み対話端末を再現する。
Object.defineProperty(process.stdin, "isTTY", { value: true });
Object.defineProperty(process.stdout, "isTTY", { value: true });
process.argv.splice(
  2,
  process.argv.length - 2,
  "--external-send-and-summary-confirmed",
);
try {
  await import("../system/manual/verify-workspace-summary.ts");
  assert.equal(process.exitCode, rejectReview ? 2 : 0);
  assert.equal(inventories, 2);
  assert.deepEqual(isolation.stages, ["editor:codex", "reviewer:claude"]);
  assert.deepEqual(isolation.priorResourceCounts, [0, 0]);
  assert.equal(isolation.remaining(), 0);
} finally {
  replacement.restore();
}
