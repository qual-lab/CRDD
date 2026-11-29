/**
 * 編集試験のPackage直結・実Git・Domain保存を外部実行なしで確認する。
 * @packageDocumentation
 * @responsibility Docker観測だけを合成化し、AI開始を禁止して既存事前確認を駆動する。
 * @trace ERB-IT-021
 * @boundary 試験専用子Process→Coordinator／Domain／Version Control。HTTPなし。
 * @security Provider資格・外部AI・実Dockerへ接続しない。
 */
import assert from "node:assert/strict";
import { mock } from "node:test";

const coordinatorUrl = new URL(
  import.meta.resolve("@qual-lab/crdd-coordinator"),
);
const coordinator = await import(coordinatorUrl.href);
const workspaceCalls: unknown[] = [];
await mock.module(coordinatorUrl.href, {
  namedExports: {
    ...coordinator,
    openTaskSession: (
      ...args: Parameters<typeof coordinator.openTaskSession>
    ) => {
      const session = coordinator.openTaskSession(...args);
      return {
        ...session,
        start: async () => {
          throw Error("external_ai_forbidden");
        },
      };
    },
  },
});
const workspaceUrl = new URL("../../src/service/workspace.ts", import.meta.url);
const workspace = await import(workspaceUrl.href);
await mock.module(workspaceUrl.href, {
  namedExports: {
    ...workspace,
    executeWorkspace: (
      ...args: Parameters<typeof workspace.executeWorkspace>
    ) => {
      const operation = args[2] as { operation?: string };
      workspaceCalls.push(operation.operation);
      return workspace.executeWorkspace(...args);
    },
  },
});
const inventoryUrl = new URL(
  "../support/ai-verification-http.ts",
  import.meta.url,
);
const inventory = await import(inventoryUrl.href);
let inventoryCalls = 0;
await mock.module(inventoryUrl.href, {
  namedExports: {
    ...inventory,
    observeVerificationDockerInventory: () => {
      inventoryCalls++;
      return {
        containers: [],
        networks: ["bridge", "host", "none"].map((name, index) => ({
          id: String(index + 1).repeat(64),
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
process.argv.splice(2, process.argv.length - 2, "--preflight");
await import("../system/manual/verify-workspace-ai.ts");
assert.equal(process.exitCode, 0);
assert.equal(inventoryCalls, 2);
assert.deepEqual(workspaceCalls, ["create", "get", "merge", "discard"]);
