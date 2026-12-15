/**
 * 作業領域の依存欠落と、REST・MCPの処置前拒否を確認する。
 * @packageDocumentation
 * @responsibility 作業領域の依存不成立・対象の固定・取消・認可失効で、待受や処置に進まない条件を確認する。
 * @trace PRL-IT-012
 * @level IT
 * @scope 起動時の依存、要求の対象、認可待機、取消。
 * @boundary 子Processの起動→HTTP待受、およびREST・MCPの受付→認可・作業操作の発行境界。
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { executeWorkDecisionOperation } from "../../src/service/decision.ts";

/** 同一パッケージの依存が不足した版は、HTTP受付を作る前に止まる。 @trace PRL-IT-012 */
test("Host Process: 作業領域の処置先が読めない版はHTTPを待ち受けない", () => {
  const app = new URL("../../src/app.ts", import.meta.url).href;
  const workspace = new URL("../../src/service/workspace.ts", import.meta.url)
    .href;
  const output = execFileSync(
    process.execPath,
    [
      "--eval",
      `
    import assert from "node:assert/strict";
    import { registerHooks } from "node:module";
    import { Server } from "node:net";
    let listenCalls=0, dependencyChecks=0;
    Server.prototype.listen=()=>{listenCalls++; throw Error("fixture_unexpected_listener")};
    registerHooks({resolve(specifier, context, next){
      const resolved=next(specifier,context);
      if (resolved.url===${JSON.stringify(workspace)}) {
        dependencyChecks++;
        throw Error("fixture_static_dependency_unavailable");
      }
      return resolved;
    }});
    await assert.rejects(import(${JSON.stringify(app)}),/fixture_static_dependency_unavailable/u);
    assert.equal(dependencyChecks,1);
    assert.equal(listenCalls,0);
    process.stdout.write("workspace_startup_boundary_passed");
  `,
    ],
    { encoding: "utf8", stdio: "pipe", windowsHide: true, timeout: 10000 },
  );
  assert.equal(output, "workspace_startup_boundary_passed");
});

/** 共有Git書込みの発行前拒否では、本文を待たず接続を閉じる。 @trace PRL-IT-012 */
test("Host Process: 共有Git書込みは権限の確認後の失効で未受信の本文を閉じる", () => {
  const adapter = new URL("../../src/transport/http.ts", import.meta.url).href;
  {
    const output = execFileSync(
      process.execPath,
      [
        "--eval",
        `
      import assert from "node:assert/strict";
      import {once} from "node:events";
      import {Agent, createServer, request} from "node:http";
      import {registerHooks} from "node:module";
      const adapter=${JSON.stringify(adapter)};
      const control=globalThis.fixture={writeChecks:0, reserves:0, writes:0};
      const replacement=source=>({shortCircuit:true,url:"data:text/javascript,"+encodeURIComponent(source)});
      registerHooks({resolve(specifier, context, next){
        if (context.parentURL===adapter && specifier==="../session/access.ts")
          return replacement("export * from "+JSON.stringify(new URL("../session/access.ts",adapter).href)+"; export async function evaluateWorkRequestPermission(){return {status:'ready',access:{observeWriteAccess:()=>++globalThis.fixture.writeChecks===1?'denied':assert.fail('write_rechecked')}}}");
        if (context.parentURL===adapter && specifier==="../service/git.ts")
          return replacement("export * from "+JSON.stringify(new URL("../service/git.ts",adapter).href)+"; export function executeWorkspaceGitOperation(){globalThis.fixture.writes++;throw Error('unexpected_git_dispatch')}");
        return next(specifier, context);
      }});
      const {handleRepositoryAction}=await import(adapter);
      let origin;
      const server=createServer((incoming,response)=>{
        void handleRepositoryAction({incoming,response,requestSignal:new AbortController().signal,
          requestUrl:new URL(incoming.url,origin),origin,actionToken:"fixture-token",
          sharedAccessRoot:{directory:"unused"},readSharedSession:()=>({principal:{userId:"fixture"}}),
          reserveSharedBody:()=>{control.reserves++;throw Error("unexpected_body_reservation")},
        }).catch(error=>response.destroy(error));
      });
      const agent=new Agent({keepAlive:true});
      let outgoing;
      try {
        server.listen(0,"127.0.0.1");
        await once(server,"listening");
        origin="http://127.0.0.1:"+server.address().port;
        outgoing=request(origin+"/api/repositories/repository/workspaces/direct/fetch",{
          agent,method:"POST",headers:{origin,connection:"keep-alive","x-crdd-action-token":"fixture-token",
            "content-type":"application/json","content-length":"2"},
        });
        const socketClosed=once(outgoing,"close");
        const received=once(outgoing,"response");
        outgoing.flushHeaders();
        const [response]=await received;
        let raw="";
        for await(const chunk of response) raw+=chunk;
        await socketClosed;
        assert.equal(response.headers.connection,"close");
        assert.equal(response.statusCode,404);
        assert.deepEqual(JSON.parse(raw),{error:"resource_not_found"});
        assert.equal(control.writeChecks,1);
        assert.equal(control.reserves,0);
        assert.equal(control.writes,0);
        process.stdout.write("shared_git_rejected_before_body");
      } finally {
        outgoing?.destroy();
        agent.destroy();
        await new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve()));
      }
    `,
      ],
      { encoding: "utf8", stdio: "pipe", windowsHide: true, timeout: 10000 },
    );
    assert.equal(output, "shared_git_rejected_before_body");
  }
});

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

/** Workspace破棄の回復を、受付済みIDと認可の待機期間に結び付ける。 @trace PRL-IT-012 */
test("Host Process: Workspace破棄は認可待ち前のIDを使い、取消では発行しない", () => {
  const adapter = new URL("../../src/transport/mcp.ts", import.meta.url).href;
  const workspace = new URL("../service/workspace.ts", adapter).href;
  for (const mode of ["capture", "cancel"]) {
    const output = execFileSync(
      process.execPath,
      [
        "--eval",
        `
      import assert from "node:assert/strict";
      import {registerHooks} from "node:module";
      const adapter=${JSON.stringify(adapter)}, workspace=${JSON.stringify(workspace)}, mode=${JSON.stringify(mode)};
      const control = globalThis.fixture = {
        abort: new AbortController(),
        arguments: {repositoryId:"repository", workspaceId:"original"},
        mode,
        calls: [],
      };
      const replacement = source => ({
        shortCircuit:true, url:"data:text/javascript,"+encodeURIComponent(source),
      });
      registerHooks({resolve(specifier, context, next){
        if (context.parentURL === adapter && specifier === "../session/access.ts")
          return replacement("export * from "+JSON.stringify(new URL("../session/access.ts", adapter).href)+"; export async function evaluateWorkRequestPermission(){await Promise.resolve(); const control=globalThis.fixture; control.arguments.workspaceId='changed-during-permission'; if(control.mode==='cancel'){control.abort.abort(); throw Error('permission_observation_unavailable')} return {status:'ready',access:{authorizeWorkWrite:()=>true}}}");
        if (context.parentURL === adapter && specifier === "../service/attempt.ts")
          return replacement("export * from "+JSON.stringify(new URL("../service/attempt.ts", adapter).href)+"; export const isWorkAttemptRead=()=>false;");
        if (context.parentURL === adapter && specifier === "../service/workspace.ts") {
          return replacement("export * from "+JSON.stringify(workspace)+"; export const canPublishWorkspaceRegistrationResult=()=>true; export function executeWorkspaceRegistrationMutation(_secrets, _access, workspace, operation){globalThis.fixture.calls.push([workspace, operation.kind]);return {status:'discarded'}}");
        }
        return next(specifier, context);
      }});
      const {dispatchWorkAttemptTool}=await import(adapter);
      assert.deepEqual(control.calls,[]);
      const result=await dispatchWorkAttemptTool(
        {id:1,name:"crdd.delete_workspace",arguments:control.arguments},
        {repository:{kind:"shared"}},control.abort.signal);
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
