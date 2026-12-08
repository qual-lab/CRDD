/**
 * Workbench合成診断の説明文観測を、Providerなしで検査する。
 * @packageDocumentation
 * @responsibility 試行の診断要約から内部情報を外し、実行に用いる子モジュールの読込み境界を確認する。
 * @trace ERB-IT-002
 * @level IT
 * @scope 元normalizerとの同値、表示の閉形式、専用子のModule接続と終了。
 * @boundary 合成JSONLと試験専用観測。実AI／Docker／認証を使わない。
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { parseExecutionContent } from "../../../../ai-adapter/src/provider/result.ts";
import { extractProviderResult } from "../../../../ai-adapter/tests/support/ai-adapter-test.ts";
import { containsRecognizedSecretMaterial } from "../../../../coordinator/src/lifecycle/validation.ts";
import { createRepositoryTestDirectory } from "../../../../execution-model/tests/support/repository-test-directory.ts";
import { createTaskSummaryObservation } from "../../support/task-summary-observation.ts";

/** 専用入口で実Executor通知と独立した保存証跡がそろった場合だけ端末に表示する。 @trace ERB-IT-002 */
for (const rejected of [false, true])
  test(
    rejected
      ? "Direct要約は非承認でも再照合済みの試行なら表示し検証先を保持する"
      : "Direct要約は分割試行と実Executor通知を照合し説明文を保存しない",
    (t) => {
      const repository = path.resolve(import.meta.dirname, "../../../..", "..");
      const home = createRepositoryTestDirectory("workspace-summary-home-");
      t.after(home.cleanup);
      for (const provider of ["codex", "claude"])
        fs.mkdirSync(
          path.join(home.path, "Qual-Lab", "CRDD", "ProviderHomes", provider),
          {
            recursive: true,
          },
        );
      const child = spawnSync(
        process.execPath,
        [
          "--experimental-test-module-mocks",
          fileURLToPath(
            new URL(
              "../../fixtures/workspace-summary-surrogate.ts",
              import.meta.url,
            ),
          ),
          ...(rejected ? ["--reject-review"] : []),
        ],
        {
          cwd: repository,
          encoding: "utf8",
          windowsHide: true,
          timeout: 180_000,
          env: {
            ...Object.fromEntries(
              Object.entries(process.env).filter(([key]) =>
                /^(?:systemroot|windir|path|programfiles|programw6432|programfiles\(x86\)|comspec|temp|tmp)$/iu.test(
                  key,
                ),
              ),
            ),
            LOCALAPPDATA: home.path,
          },
        },
      );
      assert.ifError(child.error);
      assert.equal(child.signal, null);
      assert.equal(
        child.status,
        rejected ? 2 : 0,
        `${child.stdout}\n${child.stderr}`,
      );
      const lines = child.stdout.split(/\r?\n/u);
      assert.equal(lines.filter((line) => line === "fixture edit").length, 1);
      const jsonRows = lines
        .filter((line) => line.startsWith("{"))
        .map((line) => JSON.parse(line));
      assert.equal(jsonRows.length, 2);
      const [report, summary] = jsonRows;
      assert.deepEqual(summary.summaryInspection, {
        displayed: true,
        reason: "summary_displayed_after_task_close",
      });
      assert.equal(report.instrumentedDiagnostic, true);
      assert.equal(report.fixtureRootsRemoved, !rejected);
      assert.equal(report.sourceUnchanged, true);
      assert.equal(report.results.length, 1);
      const row = report.results[0];
      assert.equal(row.mode, "direct");
      assert.equal(row.splitAttempt.attemptId, row.completion.attemptId);
      assert.equal(row.completion.settlements.length, 2);
      assert.equal(row.attemptOutcome, rejected ? "failed" : "completed");
      assert.equal(report.fixtureRemovalGates[0].terminalVerified, true);
      assert.equal(row.requestId, undefined);
      const trial = report.trialRoot;
      assert.equal(
        path.dirname(trial),
        path.join(repository, ".crdd", "tests"),
      );
      assert.match(path.basename(trial), /^workspace-ai-[a-z0-9]+$/iu);
      assert.equal(fs.realpathSync.native(trial), trial);
      const parent = path.join(trial, "edit");
      assert.equal(fs.realpathSync.native(parent), parent);
      assert.deepEqual(
        fs.readdirSync(parent),
        rejected ? ["direct", "result.json"] : ["result.json"],
      );
      const resultFile = path.join(parent, "result.json");
      assert.equal(fs.lstatSync(resultFile).isFile(), true);
      const saved = fs.readFileSync(resultFile, "utf8");
      assert.doesNotMatch(saved, /fixture edit/u);
      assert.deepEqual(JSON.parse(saved), report);
      if (rejected) {
        const direct = path.join(parent, "direct");
        assert.equal(fs.realpathSync.native(direct), direct);
        const visit = (file: string) => {
          const entry = fs.lstatSync(file);
          assert.equal(entry.isSymbolicLink(), false);
          if (entry.isDirectory())
            for (const name of fs.readdirSync(file))
              visit(path.join(file, name));
        };
        visit(direct);
        // 保全判定と全資源の終了を確認した上で、代役専用の子リポジトリだけを試験側で片付ける。
        fs.rmSync(direct, { recursive: true });
      }
      fs.unlinkSync(resultFile);
      fs.rmdirSync(parent);
      fs.rmdirSync(trial);
    },
  );

const workload = {
  readPathCount: 1,
  allowedPathCount: 1,
  acceptanceCriterionCount: 1,
  remediationFindingCount: 0,
};
const raw = (summary: unknown) =>
  [
    {
      type: "item.completed",
      item: {
        type: "agent_message",
        text: JSON.stringify({
          status: "completed",
          summary,
          changedPaths: [],
          verification: [],
        }),
      },
    },
    { type: "turn.completed" },
  ]
    .map((value) => JSON.stringify(value))
    .join("\n");
const args = (summary: string) =>
  ({
    provider: "codex",
    purpose: "task",
    taskRole: "executor",
    selectedEffort: "medium",
    raw: raw(summary),
    taskWorkload: workload,
  }) as const;
const report = (remediation = false) => {
  const settlements = Array.from(
    { length: remediation ? 4 : 2 },
    (_, index) => ({
      provider: index % 2 === 0 ? "codex" : "claude",
      taskRole: index % 2 === 0 ? "executor" : "reviewer",
      round: Math.floor(index / 2),
      recoveryId: `docker-task.00000000-0000-4000-8000-${(index + 3).toString(16).padStart(12, "0")}`,
    }),
  );
  const target = {
    taskId: "synthetic-task",
    attemptId: "synthetic-attempt",
    workspaceId: "direct",
  };
  return {
    instrumentedDiagnostic: true,
    sourceUnchanged: true,
    resources: { status: "verified" },
    fixtureRootsRemoved: true,
    fixtureCleanupFailures: [] as string[],
    fixtureRemovalGates: [
      {
        mode: "direct",
        eligible: true,
        reason: "fixture_closed_and_unreferenced",
        terminalVerified: true,
      },
    ],
    results: [
      {
        mode: "direct",
        attemptStatus: "terminal",
        attemptOutcome: "completed",
        splitAttempt: target,
        completion: {
          ...target,
          status: "settled",
          outcome: "completed",
          launchGeneration: "synthetic-launch",
          operationId: "OP-123456",
          stageCount: settlements.length,
          settlements,
        },
        closeConfirmed: true,
        runtimeClean: true,
        workspaceClean: true,
      },
    ],
  };
};

/** 元のreturn objectと例外を変えず、別role・検査失敗・異常順序で表示しない。
 * @trace ERB-IT-002
 * @boundary 合成値だけ。display代役へ渡った文字列はFileへ保存しない。
 */
test("summary観測は元結果を保全し、検査・順序・清掃の不成立を非表示へ閉じる", () => {
  for (const scenario of [
    "ok",
    "remediation",
    "control",
    "path",
    "secret",
    "oversize",
    "parse-throw",
    "screen-throw",
    "zero",
    "extra",
    "wrong-role",
    "two-tasks",
    "cleanup-unknown",
    "boundary-unknown",
    "different-attempt",
    "paused",
    "review-failed",
    "cleanup-readback-unknown",
    "fixture-retained",
    "fixture-missing",
    "write-failed",
    "cancelled-after-cleanup",
    "signal-release-unconfirmed",
    "display-throw",
  ] as const) {
    let normalizations = 0;
    const returned = parseExecutionContent(args("synthetic"));
    const observer = createTaskSummaryObservation({
      normalize: () => {
        normalizations++;
        return returned;
      },
      parse:
        scenario === "parse-throw"
          ? () => {
              throw Error("PRIVATE");
            }
          : extractProviderResult,
      secret:
        scenario === "screen-throw"
          ? () => {
              throw Error("PRIVATE");
            }
          : containsRecognizedSecretMaterial,
    });
    const summary =
      scenario === "control"
        ? "text\nPRIVATE"
        : scenario === "path"
          ? "Look at C:\\PRIVATE\\file"
          : scenario === "secret"
            ? `api_key=sk-${"a".repeat(32)}`
            : scenario === "oversize"
              ? "あ".repeat(683)
              : "The tool was unavailable.";
    if (scenario !== "zero") {
      assert.equal(
        scenario === "wrong-role"
          ? observer.wrapped({
              provider: "claude",
              purpose: "task",
              taskRole: "reviewer",
              selectedEffort: "medium",
              raw: "{}",
              taskWorkload: workload,
            })
          : observer.wrapped(args(summary)),
        returned,
      );
      assert.equal(
        observer.wrapped({
          provider: "claude",
          purpose: "task",
          taskRole: "reviewer",
          selectedEffort: "medium",
          raw: "{}",
          taskWorkload: workload,
        }),
        returned,
      );
    }
    if (scenario === "extra")
      assert.equal(observer.wrapped(args(summary)), returned);
    if (scenario === "remediation") {
      assert.equal(observer.wrapped(args("SECOND_PRIVATE_SUMMARY")), returned);
      assert.equal(
        observer.wrapped({
          provider: "claude",
          purpose: "task",
          taskRole: "reviewer",
          selectedEffort: "medium",
          raw: "{}",
          taskWorkload: workload,
        }),
        returned,
      );
    }
    const outer = report(scenario === "remediation");
    const row = outer.results[0];
    assert.ok(row);
    if (scenario === "two-tasks") outer.results.push(row);
    if (scenario === "cleanup-unknown") row.closeConfirmed = false;
    if (scenario === "different-attempt") row.completion.attemptId = "other";
    if (scenario === "paused") row.attemptStatus = "paused";
    if (scenario === "review-failed") {
      row.attemptOutcome = "failed";
      row.completion.outcome = "failed";
    }
    if (
      [
        "fixture-retained",
        "review-failed",
        "cleanup-readback-unknown",
      ].includes(scenario)
    ) {
      outer.fixtureRootsRemoved = false;
      outer.fixtureCleanupFailures = ["direct_fixture_removal_failed"];
      outer.fixtureRemovalGates = [
        {
          mode: "direct",
          eligible: false,
          reason: "fixture_cleanup_unconfirmed",
          terminalVerified: scenario !== "cleanup-readback-unknown",
        },
      ];
    }
    if (scenario === "fixture-missing") outer.fixtureRemovalGates = [];
    const input =
      scenario === "write-failed"
        ? { ...outer, resultWriteFailure: "verification_result_write_failed" }
        : scenario === "cancelled-after-cleanup"
          ? { ...outer, cancellationRequested: true }
          : scenario === "signal-release-unconfirmed"
            ? { ...outer, signalListenerCleanupUnconfirmed: true }
            : outer;
    const displayed: string[] = [];
    const result = observer.finish(
      input,
      (text) => {
        if (scenario === "display-throw") throw Error("PRIVATE");
        displayed.push(text);
      },
      (operationId, expected) => {
        assert.equal(operationId, "OP-123456");
        assert.deepEqual(
          expected,
          row.completion.settlements.map(
            ({ round: _round, ...stage }) => stage,
          ),
        );
        return scenario !== "boundary-unknown";
      },
    );
    const expectedDisplay = [
      "ok",
      "remediation",
      "fixture-retained",
      "review-failed",
      "oversize",
    ].includes(scenario);
    assert.equal(result.displayed, expectedDisplay);
    assert.deepEqual(displayed, expectedDisplay ? [summary] : []);
    assert.equal(
      observer.finish(
        outer,
        () => {
          throw Error("second display");
        },
        () => assert.fail("second observation"),
      ).displayed,
      false,
    );
    assert.equal(
      normalizations,
      scenario === "zero"
        ? 0
        : scenario === "extra"
          ? 3
          : scenario === "remediation"
            ? 4
            : 2,
    );
  }
  for (const invalidInput of [
    { ...args("synthetic"), extra: true },
    Object.defineProperty({ ...args("synthetic") }, "raw", {
      get() {
        throw Error("accessor_evaluated");
      },
      enumerable: true,
    }),
    new Proxy(args("synthetic"), {
      get() {
        throw Error("proxy_evaluated");
      },
    }),
  ]) {
    const expected = parseExecutionContent(
      invalidInput as Parameters<typeof parseExecutionContent>[0],
    );
    const probe = createTaskSummaryObservation({
      normalize: (input) => {
        assert.equal(input, invalidInput);
        return parseExecutionContent(input);
      },
      parse: extractProviderResult,
      secret: containsRecognizedSecretMaterial,
    });
    assert.deepEqual(
      probe.wrapped(
        invalidInput as Parameters<typeof parseExecutionContent>[0],
      ),
      expected,
    );
  }
  const failure = {};
  const observer = createTaskSummaryObservation({
    normalize: () => {
      throw failure;
    },
    parse: extractProviderResult,
    secret: containsRecognizedSecretMaterial,
  });
  assert.throws(
    () => observer.wrapped(args("synthetic")),
    (error) => error === failure,
  );
  assert.equal(
    observer.finish(
      report(),
      () => {
        throw Error("display forbidden");
      },
      () => assert.fail("unsettled observation"),
    ).displayed,
    false,
  );
});

/** 新品子でconsumer import前に実Moduleを観測し、子終了を確認する。
 * @trace ERB-IT-002
 * @boundary 実Controllerと有限Command代役。実Docker・認証・Provider実行・File作成なし。
 */
test("summary観測は新品子Processの正式consumerへ接続する", () => {
  const entry = fileURLToPath(
    new URL("../../system/manual/verify-workspace-summary.ts", import.meta.url),
  );
  const composition = fs.readFileSync(entry, "utf8");
  assert.match(
    composition,
    /containsRecognizedSecretMaterial\s*\}\s*=\s*await import\(\s*["'](?:\.\.\/){4}coordinator\/src\/lifecycle\/validation\.ts["']/u,
  );
  assert.match(
    composition,
    /installTaskSummaryObservation\(\s*containsRecognizedSecretMaterial,?\s*\)/u,
  );
  const forbidScannerImport = `data:text/javascript,${encodeURIComponent(
    "import {registerHooks} from 'node:module';registerHooks({resolve(s,c,next){const r=next(s,c);if(r.url.includes('/coordinator/src/lifecycle/validation.ts'))throw Error('unapproved_scanner_import');return r;}});",
  )}`;
  for (const argv of [[], ["--external-send-and-summary-confirmed"]]) {
    const rejected = spawnSync(
      process.execPath,
      ["--import", forbidScannerImport, entry, ...argv],
      {
        encoding: "utf8",
        windowsHide: true,
        timeout: 15_000,
        maxBuffer: 4096,
      },
    );
    assert.equal(rejected.error, undefined);
    assert.equal(rejected.signal, null);
    assert.equal(rejected.status, 64);
    assert.equal(rejected.stdout, "");
  }
  const helper = new URL(
    "../../support/task-summary-observation.ts",
    import.meta.url,
  ).href;
  const consumer = new URL(
    "../../../../executor/tests/support/executor-test.ts",
    import.meta.url,
  ).href;
  const child = spawnSync(
    process.execPath,
    [
      "--experimental-test-module-mocks",
      "--input-type=module",
      "-e",
      `
    import assert from 'node:assert/strict';
    import {registerHooks} from 'node:module';
    registerHooks({resolve(s,c,next){const r=next(s,c);if(r.url.includes('/coordinator/')||r.url.includes('/plain-data/secret-validation.ts'))throw Error('diagnostic_owner_dependency_forbidden');return r;}});
    const {installTaskSummaryObservation}=await import(${JSON.stringify(helper)});
    let secretChecks=0;
    const observer=installTaskSummaryObservation((relativePath,value)=>{assert.equal(relativePath,'summary.txt');assert.equal(typeof value,'string');secretChecks++;return false;});
    const {bindIsolationSteps}=await import(${JSON.stringify(new URL("../../../../executor/tests/support/isolation-steps.ts", import.meta.url).href)});
    try { const module=await import(${JSON.stringify(consumer)});
      const purposes=['create_subscription_auth_probe','start_subscription_auth_probe_attached','create_internal_network','create_egress_network','create_proxy','connect_proxy_egress','create_provider','start_proxy','start_provider_attached'];
      for (const provider of ['codex','claude']) {
        const role=provider==='codex'?'executor':'reviewer';
        const management={}, recovery={};
        const recoveryId='docker-task.00000000-0000-4000-8000-dddddddddddd';
        const root='C:/synthetic-not-accessed';
        const plan=module.prepareAttempt({randomBytes:size=>Buffer.alloc(size,1)},{
          kind:'attempt',purpose:'task',taskRole:role,input:'synthetic',additionalHosts:[],taskWorkload:${JSON.stringify(workload)},
          selection:{provider,modelIdentifier:provider==='codex'?'gpt-6.1-sol':'opus',identifierKind:provider==='codex'?'exact':'alias',reasoningEffort:'medium',purpose:'task'},
          target:{provider,operationId:'OP-123456',workspaceSourcePath:root+'/work',temporarySourcePath:root+'/tmp',
            providerHomeSourcePath:root+'/home',providerHomeIdentityHash:'a'.repeat(64),stableLogicalHomeBindingHash:'d'.repeat(64),
            workspaceProtection:{gitSourcePath:root+'/git',internalSourcePath:root+'/internal'},
            ...(role==='reviewer'?{reviewerMasks:[]}:{}),
          },
        },{tmp:root+'/tmp',management:root+'/management'});
        assert.ok(plan,provider);
        const output=provider==='codex'?${JSON.stringify(raw("synthetic"))}:JSON.stringify({type:'result',subtype:'success',is_error:false,num_turns:1,total_cost_usd:0,result:JSON.stringify({decision:'approved',summary:'synthetic',findings:[]})});
        const calls=[];let cleanups=0;
        const runtime=module.createExecutorTestCandidate({
          verifyRevision:(m,p)=>m===management&&p.operationId===plan.operationId,
          beginRecovery:()=>({status:'ready',recoveryId,recoveryCapability:recovery}),verifyRecoveryBinding:()=>true,
          isolation:bindIsolationSteps({
            start(step){
              calls.push(step.key);
              const auth=step.key==='start_subscription_auth_probe_attached';
              return {wait:async()=>({status:0,signal:null,stderr:'',
                outputExceeded:false,stdout:step.key==='start_provider_attached'?output:auth
                  ?provider==='codex'?'Logged in using ChatGPT':JSON.stringify({loggedIn:true,authMethod:'claude.ai',apiProvider:'firstParty',forcedLoginMethod:'claudeai',subscriptionType:'max'})
                  :step.action==='create'?'a'.repeat(64):''
              })};
            },
            cleanup(snapshot,terminated){
              assert.equal(terminated,true);cleanups++;
              assert.equal(snapshot.resources.length,5);
              return {confirmed:true,configCleanupConfirmed:true,observations:snapshot.resources.map(({key,request,identity})=>{
                assert.equal(request,'issued');assert.equal(identity.dockerId,'a'.repeat(64));
                return {key,observation:'absent'};
              })};
            },
          }),
          completeRecovery:()=>({status:'completed',recoveryFinalizationCapability:{}}),verifyHomeLeaseRelease:()=>true,recordDockerAbsence:()=>true,markResourceSubmission:()=>true,recordResourceReceipt:()=>true,recordProviderSubmission:()=>true
        });
        const started=runtime.start(plan,management);
        assert.equal(started.status,'started',provider);
        const result=await started.completion;
        assert.equal(result.status,'completed',JSON.stringify(result));
        assert.equal(result.cleanupConfirmed,true);assert.equal(cleanups,1);assert.deepEqual(calls,purposes);
      }
      const seen=[];
      assert.equal(observer.finish(${JSON.stringify(report())},text=>seen.push(text),(operation, stages)=>operation==='OP-123456'&&stages.length===2).displayed,true);
      assert.deepEqual(seen,['synthetic']);
      assert.ok(secretChecks>0);
    } finally {observer.close();}
    console.log('SUMMARY_CONNECTION_OK');
  `,
    ],
    { encoding: "utf8", windowsHide: true, timeout: 15_000, maxBuffer: 4096 },
  );
  assert.equal(child.error, undefined);
  assert.equal(child.signal, null);
  assert.equal(child.status, 0, child.stderr);
  assert.equal(child.stdout.trim(), "SUMMARY_CONNECTION_OK");
});
