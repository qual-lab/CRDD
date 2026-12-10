/**
 * Workspaceの破棄回復を、公開MCPの受付へ接続する。
 * @packageDocumentation
 * @responsibility 保全した対象の照合と取消境界を確認する。
 * @trace PRL-IT-012
 * @level IT
 * @scope 要求の対象、遅延読込み、取消。
 * @boundary 子Process→MCP Tool→Domain→自己生成Filesystemと既存短期排他。
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { executeWorkDecisionOperation } from "../../src/service/decision.ts";

/** 判断の読取り・適用は、実装読込み後にも同じ権限を確認する。 @trace PRL-IT-012 */
test("判断の読取りと適用は、読込み中に元の許可を失ったら処置へ進まない", async () => {
  for (const kind of ["read", "apply"] as const) {
    let checks = 0;
    const current = () => ++checks === 1;
    const wrongAuthority = () => assert.fail("different_authority_checked");
    const access = {
      root: { directory: "no-fixture-storage" },
      principalId: "fixture",
      projectId: "fixture",
      requester: { kind: "local", principalId: "fixture" } as const,
      prepareDirectory: () => assert.fail("storage_prepared"),
      authorizeWorkRead: kind === "read" ? current : wrongAuthority,
      authorizeWorkWrite: kind === "apply" ? current : wrongAuthority,
      canOfferWorkActions: wrongAuthority,
    };
    const result = await executeWorkDecisionOperation(
      access,
      { kind, id: "00000000-0000-4000-8000-000000000001" },
      () => assert.fail("attempt_queued"),
      () => assert.fail("storage_observed"),
    );
    assert.deepEqual(result, { status: "blocked", reason: "not_authorized" });
    assert.equal(checks, 2);
  }
});

/** Workspace破棄の回復を、受付済みIDと読込み中の取消に結び付ける。 @trace PRL-IT-012 */
test("Workspace破棄の回復は読込み前のIDを使い、取消と読込み失敗が重なれば処置しない", () => {
  const adapter = new URL("../../src/transport/mcp.ts", import.meta.url).href;
  for (const mode of ["capture", "cancel"]) {
    const output = execFileSync(
      process.execPath,
      [
        "--eval",
        `
      import assert from "node:assert/strict";
      import {registerHooks} from "node:module";
      const adapter=${JSON.stringify(adapter)}, mode=${JSON.stringify(mode)};
      const control = globalThis.fixture = {
        abort: new AbortController(),
        arguments: {repositoryId:"repository", workspaceId:"original"},
        loads: 0,
        calls: [],
      };
      const replacement = source => ({
        shortCircuit:true, url:"data:text/javascript,"+encodeURIComponent(source),
      });
      registerHooks({resolve(specifier, context, next){
        if (context.parentURL === adapter && specifier === "../service/work-access.ts")
          return replacement("export async function evaluateWorkRequestPermission(){return {status:'ready',access:{authorizeWorkWrite:()=>true}}}");
        if (context.parentURL === adapter && specifier === "../service/attempt-operation.ts")
          return replacement("export const isWorkAttemptRead=()=>false;");
        if (context.parentURL === adapter && specifier === "../service/workspace.ts") {
          control.loads++;
          if (mode === "cancel") {
            control.abort.abort();
            throw Error("workspace_module_unavailable");
          }
          control.arguments.workspaceId="changed-during-load";
          return replacement("export const canPublishWorkspaceRegistrationResult=()=>true; export function executeWorkspaceRegistrationMutation(_access, workspace, operation){globalThis.fixture.calls.push([workspace, operation.kind]);return {status:'discarded'}}");
        }
        return next(specifier, context);
      }});
      const {dispatchWorkAttemptTool}=await import(adapter);
      const result=await dispatchWorkAttemptTool(
        {id:1,name:"crdd.delete_workspace",arguments:control.arguments},
        {repository:{kind:"shared"}},control.abort.signal);
      assert.equal(control.loads,1);
      if (mode === "cancel") {
        assert.equal(result.error?.code,-32800);
        assert.deepEqual(control.calls,[]);
      } else {
        assert.equal(result.result?.structuredContent?.status,"discarded");
        assert.deepEqual(control.calls,[["original","delete"]]);
      }
      process.stdout.write("workspace_recovery_boundary_passed");
    `,
      ],
      { encoding: "utf8", stdio: "pipe", windowsHide: true, timeout: 10000 },
    );
    assert.equal(output, "workspace_recovery_boundary_passed");
  }
});
