/**
 * Executor単独の非AI検証を明示実行する。
 * @packageDocumentation
 * @responsibility 新品子Processで公開Executorと有限の隔離代役を結び、試行と専用試験資源の終了を検査する。
 * @trace ERB-IT-002
 * @trace ERB-IT-004
 * @boundary 試験専用。実Docker・認証・外部AI・本番Host保存は利用しない。
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRepositoryTestDirectory } from "../../support/repository-test-directory.ts";

/**
 * 同じ有限検証をCLIとITから実行する。
 * @responsibility Coordinator抜きの単段検証入口を一実体へまとめる。
 * @trace ERB-IT-002
 * @trace ERB-IT-004
 * @input N/A: 外部入力・依存注入を受けない。
 * @returns 正常時だけ復帰する。
 * @precondition NodeのModule mock機能を使用できる。
 * @postcondition 全completionと子Process終了を確認する。
 * @effect 明示呼出し時だけGit Root読取りと新品Node子Process・専用試験領域を作る。import時は外部Effectなし。
 * @failure 期限・Oracle・子終了の不成立は例外で停止する。
 * @invariant 製品APIと本番DIを変更しない。
 * @boundary 非AIの試験候補とModule代役。
 * @security Provider認証・実Docker・生出力保存を使用しない。
 * @concurrency 既存十五秒期限内で有限検証を直列実行する。
 */
export function verifyStandaloneProviderAttempt() {
  const owned = createRepositoryTestDirectory("executor-standalone-");
  const fixtureRoot = owned.path;
  const parent = path.dirname(fixtureRoot);
  const fixtureIdentity = fs.statSync(fixtureRoot, { bigint: true });
  const root = new URL("../../../src/index.ts", import.meta.url).href;
  const script = `
    import assert from 'node:assert/strict';
    import fs from 'node:fs';
    import path from 'node:path';
    import {registerHooks} from 'node:module';
    import childProcess from 'node:child_process';
    import {syncBuiltinESMExports} from 'node:module';
    let externalProcessCalls=0;
    for(const method of ['spawn','spawnSync','exec','execSync','execFile','execFileSync','fork'])
      childProcess[method]=()=>{externalProcessCalls++;throw Error('external_process_forbidden');};
    syncBuiltinESMExports();
    let coordinatorResolutions=0;
    registerHooks({resolve(s,c,n){
      const resolved=n(s,c);
      if(resolved.url.includes('/coordinator/')){
        coordinatorResolutions++;
        throw Error('coordinator_unavailable');
      }
      return resolved;
    }});
    const {writeReport,readReport}=await import(${JSON.stringify(new URL("../../support/report.ts", import.meta.url).href)});
    const fixtureRoot=${JSON.stringify(fixtureRoot)};
    const {bindIsolationSteps}=await import(${JSON.stringify(new URL("../../support/isolation-steps.ts", import.meta.url).href)});
    const {mock}=await import('node:test');
    const isolation=await import('@qual-lab/crdd-docker-isolation');
    let finiteIsolation;
    mock.module('@qual-lab/crdd-docker-isolation',{namedExports:{
      ...isolation,
      prepareIsolation:(request)=>finiteIsolation.prepareIsolation(request),
      executeIsolation:(...args)=>finiteIsolation.executeIsolation(...args),
    }});
    const {createExecutor,readProviderHomeLockRequest,verifyReleasedAttemptCompletion}=await import(${JSON.stringify(root)});
    const executorBody={status:'completed',summary:'Synthetic edit.',changedPaths:[],verification:[]};
    const executorResult={
      codex:[{type:'item.completed',item:{type:'agent_message',text:JSON.stringify(executorBody)}},{type:'turn.completed'}].map(v=>JSON.stringify(v)).join('\\n')+'\\n',
      claude:JSON.stringify({type:'result',subtype:'success',is_error:false,num_turns:2,total_cost_usd:0,structured_output:executorBody})+'\\n'
    };
    const purposes=[
      'create_subscription_auth_probe','start_subscription_auth_probe_attached',
      'create_internal_network','create_egress_network','create_proxy',
      'connect_proxy_egress','create_provider','start_proxy','start_provider_attached'
    ];
    for(const provider of ['codex','claude']){
    for(const scenario of ['normal','cancel','cleanup_unknown','submission_throw']){
      const directory=path.join(fixtureRoot,provider+'-standalone-'+scenario);
      const home=path.join(directory,'home');
      fs.mkdirSync(home,{recursive:true});
      const lock=path.join(directory,'fixture.lock');
      const descriptor=fs.openSync(lock,'wx');
      fs.writeFileSync(descriptor,'executor-standalone-fixture');
      assert.throws(()=>fs.openSync(lock,'wx'),{code:'EEXIST'});
      let lockHeld=true,sequence=0;
      const snapshot=()=>fs.readdirSync(directory).filter(name=>name!=='home').sort().map(
        name=>[name,fs.readFileSync(path.join(directory,name)).toString('base64')]
      );
      const management={},recovery={};
      const recoveryId='docker-task.00000000-0000-4000-8000-dddddddddddd';
      const operationId='OP-123456';
      const homeBinding='d'.repeat(64);
      const reference={recoveryId,homeBinding,recoveryCapability:recovery};
      const lockRequest=readProviderHomeLockRequest(homeBinding,directory);
      assert.ok(lockRequest);
      const homeLock=path.join(lockRequest.directory,lockRequest.name);
      const commit=(kind,owner=management,gate=()=>true)=>{
        if(!lockHeld||owner!==management||gate()!==true)return false;
        const name='event-'+String(++sequence).padStart(3,'0')+'.json';
        const value={kind,operationId:'OP-123456',recoveryId,sequence,provider};
        const written=writeReport(directory,name,name,value);
        const read=readReport(written.target,name);
        assert.equal(read.hash,written.hash);
        assert.equal(read.identityText,written.identityText);
        assert.deepEqual(read.value,value);
        return true;
      };
      const filesBefore=snapshot();
      assert.equal(commit('rejected',{},()=>true),false);
      assert.equal(commit('rejected',management,()=>false),false);
      assert.throws(()=>commit('rejected',management,()=>{throw Error('synthetic_gate_throw');}));
      assert.deepEqual(snapshot(),filesBefore);
      assert.equal(fs.readFileSync(lock,'utf8'),'executor-standalone-fixture');
      const paths={tmp:path.join(directory,'tmp')};
      const executor=createExecutor({
        kind:'attempt',purpose:'task',taskRole:'executor',input:'Edit the synthetic candidate.',additionalHosts:[],
        taskWorkload:{readPathCount:1,allowedPathCount:1,acceptanceCriterionCount:1,remediationFindingCount:0},
        selection:{provider,modelIdentifier:provider==='codex'?'gpt-6.1-sol':'opus',
          identifierKind:provider==='codex'?'exact':'alias',reasoningEffort:'medium',purpose:'task'},
        target:{provider,operationId,providerHomeSourcePath:home,
          providerHomeIdentityHash:'a'.repeat(64),stableLogicalHomeBindingHash:homeBinding,
          workspaceSourcePath:path.join(directory,'work'),temporarySourcePath:paths.tmp,
          workspaceProtection:{gitKind:'directory'}}
      },{paths,settings:{windowsDirectory:'C:\\\\Windows',userHomeDirectory:directory}},
      {randomBytes:size=>Buffer.alloc(size,1)});
      assert.ok(executor,provider+':'+scenario);
      const calls=[],events=[],notices=[];
      let terminal=null,terminalResult=null,ownedHome;
      let cleanups=0,completions=0;
      const providerWaiting=Promise.withResolvers();
      const providerWait=Promise.withResolvers();
      const cleanupEntered=Promise.withResolvers();
      const cleanupWait=Promise.withResolvers();
      finiteIsolation=bindIsolationSteps({
        start:(step)=>{
          const count={purpose:step.key,started:0,wait:0,terminated:0};calls.push(count);
          return {
            started:async()=>{count.started++;return true;},
            wait:async()=>{
              count.wait++;
              if(step.key==='start_provider_attached'&&scenario==='cancel'){
                providerWaiting.resolve();await providerWait.promise;events.push('wait_returned');
              }
              return {status:0,signal:null,stderr:'',outputExceeded:false,stdout:
                step.key==='start_subscription_auth_probe_attached'
                  ?(provider==='codex'?'Logged in using ChatGPT':JSON.stringify({loggedIn:true,authMethod:'claude.ai',apiProvider:'firstParty',
                    forcedLoginMethod:'claudeai',subscriptionType:'max'}))
                  :step.key==='start_provider_attached'
                    ?(provider==='codex'?executorResult.codex:executorResult.claude):step.action==='create'?'a'.repeat(64):''};
            },
            terminateAndWait:async()=>{
              count.terminated++;events.push('terminated');providerWait.resolve();return true;
            }
          };
        },
        cleanup:async(snapshot,processTerminated)=>{
          assert.equal(processTerminated,true);
          cleanups++;events.push('cleanup_entered');cleanupEntered.resolve();
          if(scenario==='cancel')await cleanupWait.promise;
          events.push('cleanup_returned');
          return {confirmed:scenario!=='cleanup_unknown',configCleanupConfirmed:true,
            observations:snapshot.resources.map(({key,request,identity})=>{
              assert.equal(request,'issued');
              assert.equal(identity.dockerId,'a'.repeat(64));
              return {key,observation:scenario==='cleanup_unknown'?'unknown':'absent'};
            })};
        },
      });
      const started=executor.start({
        managementCapability:management,reference,
        acquireHomeLease(acquire){
          const result=acquire();
          assert.equal(result.status,'acquired');
          ownedHome=result.lock;
          assert.ok(fs.lstatSync(homeLock).isFile());
          return result;
        },
        callbacks:{
          onCommandSubmitting(){assert.equal(commit('submission_planned'),true);},
          onResourceCreated(_purpose,id){
            assert.equal(id,'a'.repeat(64));
            assert.equal(commit('receipt_recorded'),true);
          },
          onProviderSubmitting(){
            notices.push('provider_submission');
            if(scenario==='submission_throw')throw Error('synthetic_submission_failure');
            assert.equal(commit('provider_submission'),true);
          },
          onResourcesClosed(observation){
            assert.equal(observation.recoveryId,recoveryId);
            assert.equal(observation.homeLeaseReleased,false);
            assert.ok(fs.lstatSync(homeLock).isFile());
            assert.equal(commit('absence_observed'),true);
          },
          onCompleted(result,observation){
            completions++;
            terminal=observation;
            terminalResult=result;
          },
        },
      });
      assert.equal(started.status,'started',scenario);
      assert.equal(executor.start({managementCapability:management,reference}).status,'blocked');
      const cancel=(owner)=>executor.cancel({controlCapability:started.controlCapability,managementCapability:owner});
      let settled=false;
      const completion=started.completion.then(result=>{settled=true;return result;});
      if(scenario==='cancel'){
        await providerWaiting.promise;
        assert.equal((await cancel({})).status,'blocked');
        const cancelling=cancel(management);
        await cleanupEntered.promise;
        assert.equal(settled,false);
        assert.equal(calls.at(-1).terminated,1);
        assert.ok(events.indexOf('terminated')<events.indexOf('wait_returned'));
        assert.ok(events.indexOf('wait_returned')<events.indexOf('cleanup_entered'));
        cleanupWait.resolve();
        const cancelled=await cancelling;
        assert.equal(cancelled.status,'requested');
        assert.equal(cancelled.reason,'provider_cancellation_requested');
        assert.equal(cancelled.cancellationRequested,true);
        assert.equal(cancelled.processTerminationObserved,true);
      }
      const result=await completion;
      assert.equal(cleanups,1);
      const expected=scenario==='submission_throw'?purposes.slice(0,-1):purposes;
      assert.deepEqual(calls.map(c=>c.purpose),expected);
      for(const call of calls){
        assert.equal(call.started,call.purpose==='start_provider_attached'?1:0,call.purpose);
        assert.equal(call.wait,1,call.purpose);
      }
      assert.equal(calls.reduce((n,c)=>n+c.terminated,0),scenario==='cancel'?1:0);
      assert.equal(result.status,scenario==='normal'?'completed':scenario==='cancel'?'cancelled':'blocked',result.reason);
      assert.equal(result.cleanupConfirmed,scenario!=='cleanup_unknown');
      assert.equal(result.manualRecoveryRequired,scenario==='cleanup_unknown');
      assert.equal(result.recoveryId,recoveryId);
      assert.equal(completions,1);
      assert.equal(terminalResult,result);
      assert.equal(terminal?.operationId,operationId);
      assert.equal(terminal?.recoveryId,recoveryId);
      assert.equal(notices.length,1);
      if(scenario==='normal'){
        assert.match(result.resultSha256,/^[a-f0-9]{64}$/);
        assert.ok(result.resultBytes>0);
      } else assert.equal(result.resultSha256,null);
      if(scenario==='cleanup_unknown')
        assert.equal(result.reason,'executor_attempt_cleanup_unconfirmed');
      if(scenario==='submission_throw')
        assert.equal(result.reason,'docker_resource_submission_record_unavailable');
      if(scenario==='cleanup_unknown'){
        assert.ok(terminal);
        assert.equal(terminal.homeLeaseReleased,false);
        assert.equal(terminal.containersAbsent,false);
        assert.ok(terminal.resources.every(r=>r.observation==='unknown'));
        assert.equal(verifyReleasedAttemptCompletion(result,terminal),false);
        assert.ok(fs.lstatSync(homeLock).isFile());
        // 有限代役に外部資源はない。試験が取得した元のHome排他だけを解放する。
        assert.equal(ownedHome?.release(),true);
      }
      else {
        assert.equal(terminal.homeLeaseReleased,true);
        assert.ok(terminal.resources.every(r=>r.observation==='absent'));
        assert.equal(verifyReleasedAttemptCompletion(result,terminal),true);
      }
      assert.throws(()=>fs.lstatSync(homeLock),{code:'ENOENT'});
      assert.equal(commit('terminal_received'),true);
      const count=calls.length;
      providerWait.resolve();cleanupWait.resolve();await Promise.resolve();
      assert.equal(calls.length,count);
      assert.equal((await cancel(management)).status,'blocked');
      fs.closeSync(descriptor);fs.unlinkSync(lock);lockHeld=false;
      const released=fs.openSync(lock,'wx');fs.closeSync(released);fs.unlinkSync(lock);
      const afterRelease=snapshot();
      assert.equal(commit('after_release'),false);
      assert.deepEqual(snapshot(),afterRelease);
      assert.ok(sequence>0);
    }
    }
    assert.equal(externalProcessCalls,0);
    assert.equal(coordinatorResolutions,0);
  `;
  let childClosed = false;
  let primaryFailure: unknown = null;
  try {
    const child = spawnSync(
      process.execPath,
      ["--experimental-test-module-mocks", "--input-type=module", "-e", script],
      {
        cwd: path.dirname(
          fileURLToPath(new URL("../../../package.json", import.meta.url)),
        ),
        encoding: "utf8",
        timeout: 15_000,
        windowsHide: true,
      },
    );
    childClosed =
      child.error === undefined &&
      child.signal === null &&
      child.status !== null;
    assert.equal(child.error, undefined);
    assert.equal(child.signal, null);
    assert.equal(child.status, 0, child.stderr);
  } catch (error) {
    primaryFailure = error;
  }
  let cleanupFailure: unknown = null;
  try {
    if (!childClosed)
      throw new Error(`executor_test_child_unconfirmed: ${fixtureRoot}`);
    assert.equal(
      fs.realpathSync(fixtureRoot).toLowerCase(),
      fixtureRoot.toLowerCase(),
    );
    assert.equal(path.dirname(fixtureRoot).toLowerCase(), parent.toLowerCase());
    const currentIdentity = fs.statSync(fixtureRoot, { bigint: true });
    assert.equal(currentIdentity.dev, fixtureIdentity.dev);
    assert.equal(currentIdentity.ino, fixtureIdentity.ino);
    assert.equal(currentIdentity.birthtimeNs, fixtureIdentity.birthtimeNs);
    for (const entry of fs.readdirSync(fixtureRoot)) {
      assert.match(
        entry,
        /^(codex|claude)-standalone-(normal|cancel|cleanup_unknown|submission_throw)$/,
      );
      const directory = path.join(fixtureRoot, entry);
      assert.equal(fs.lstatSync(directory).isSymbolicLink(), false);
      for (const name of fs.readdirSync(directory)) {
        if (name === "home") {
          const home = path.join(directory, name);
          const stat = fs.lstatSync(home);
          assert.equal(stat.isDirectory(), true);
          assert.equal(stat.isSymbolicLink(), false);
          assert.deepEqual(fs.readdirSync(home), []);
          continue;
        }
        assert.match(
          name,
          /^(fixture\.lock|event-[0-9]{3}\.json(?:\.crdd-commit\.json)?)$/,
        );
        const file = path.join(directory, name);
        const stat = fs.lstatSync(file);
        assert.equal(stat.isFile(), true);
        assert.equal(stat.isSymbolicLink(), false);
        assert.equal(stat.nlink, 1);
        if (name === "fixture.lock")
          assert.equal(
            fs.readFileSync(file, "utf8"),
            "executor-standalone-fixture",
          );
        else {
          assert.ok(fs.statSync(file).size <= 4096);
          const value = JSON.parse(fs.readFileSync(file, "utf8"));
          if (name.endsWith(".crdd-commit.json")) {
            assert.equal(value.schema, "crdd-coordinator-durable-json-commit");
            assert.equal(
              value.logicalKey,
              name.replace(/\.crdd-commit\.json$/u, ""),
            );
          } else {
            assert.equal(value.operationId, "OP-123456");
            assert.equal(value.provider, entry.split("-")[0]);
            assert.equal(
              value.recoveryId,
              "docker-task.00000000-0000-4000-8000-dddddddddddd",
            );
            assert.ok(
              [
                "absence_observed",
                "submission_planned",
                "receipt_recorded",
                "provider_submission",
                "terminal_received",
              ].includes(value.kind),
            );
          }
        }
      }
    }
    owned.cleanup();
  } catch (error) {
    cleanupFailure = new Error(
      `executor_test_cleanup_unconfirmed: ${fixtureRoot}`,
      { cause: error },
    );
  }
  if (primaryFailure !== null && cleanupFailure !== null)
    throw new AggregateError(
      [primaryFailure, cleanupFailure],
      "executor_test_failed_and_cleanup_unconfirmed",
      { cause: primaryFailure },
    );
  if (primaryFailure !== null) throw primaryFailure;
  if (cleanupFailure !== null) throw cleanupFailure;
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  assert.equal(
    process.argv.length,
    2,
    "standalone_non_ai_accepts_no_arguments",
  );
  verifyStandaloneProviderAttempt();
  process.stdout.write(
    `${JSON.stringify({
      status: "passed",
      scope: "standalone_non_ai",
      externalAiIssued: false,
      dockerIssued: false,
    })}\n`,
  );
}
