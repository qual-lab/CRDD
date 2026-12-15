/**
 * Workbenchの共有公開OriginとTLS終端案内を実HTTPで検証する。
 * @packageDocumentation
 * @responsibility 配置拒否をAM観測より前に処置し、単体の暗黙公開を防ぐ。
 * @trace EST-IT-010
 * @trace RFD-IT-013
 * @level IT
 * @scope loopback Listenerと自己生成AM Rootだけ。実TLS終端は別検証。
 * @boundary 配置HeaderとWorkbench Server。MCP・Providerは使用しない。
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { type FileHandle, open } from "node:fs/promises";
import * as http from "node:http";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";
import test from "node:test";
import { waitForWorkTimer } from "@qual-lab/crdd-execution-model";
import { resolveVerifiedRepositoryRootFromWorkingDirectory } from "@qual-lab/crdd-version-control";
import { startWorkbench } from "../../src/app.ts";
import {
  readServerTransportConfiguration,
  readWorkbenchServerConfiguration,
} from "../../src/service/configuration.ts";
import { prepareAccessStore } from "../support/access-store.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";
import { startSharedFixture } from "../support/shared-sign-in.ts";
import { testWorkbenchAssets } from "../support/workbench-assets.ts";

const repositoryRoot = resolveVerifiedRepositoryRootFromWorkingDirectory(
  import.meta.dirname,
);

/**
 * Workbench専用設定を自己生成Repositoryだけから読む。
 * @responsibility 設定不存在、閉じた値、重複・余剰・容量・不正UTF8を区別する。
 * @trace EST-IT-010
 * @precondition 専用試験Directory内に新しいGit Rootを作る。実Host設定は使用しない。
 * @stimulus 不存在、空設定、正規Origin、不正JSON、重複fieldと禁止Origin。WorkbenchとMCPの設定の同居、最終metadata取得後の実config Directory置換も確認する。
 * @observation 非秘密構成または固定拒否、試験Root終了後不存在。
 * @oracle 不正設定からlocalhost fallbackや補完値を生成しない。
 * @cleanup 自己生成Git Rootと設定を検証済み親Directory内で削除する。
 * @boundary 設定Readerのみ。置換は終了境界への故障注入であり、実OS raceの再現ではない。CLI/TLS配置全体は別検証。
 */
test("Workbench設定Readerは当該Repositoryの閉設定だけを受理する", async (t) => {
  const parent = path.join(repositoryRoot, ".crdd-tmp", "tests");
  const area = createRepositoryTestDirectory("workbench-config-");
  const fixture = area.path;
  assert.equal(path.dirname(fixture), parent);
  try {
    assert.equal(
      spawnSync("git", ["init", "--quiet", fixture], { windowsHide: true })
        .status,
      0,
    );
    assert.deepEqual(await readWorkbenchServerConfiguration(fixture), {});
    const config = path.join(fixture, ".crdd", "config");
    fs.mkdirSync(config, { recursive: true });
    const file = path.join(config, "workbench-server.json");
    fs.writeFileSync(file, "{}");
    assert.deepEqual(await readWorkbenchServerConfiguration(fixture), {});
    fs.writeFileSync(file, '{"publicOrigin":"https://workbench.example:443/"}');
    assert.deepEqual(await readWorkbenchServerConfiguration(fixture), {
      publicOrigin: "https://workbench.example",
    });
    const mcpFile = path.join(config, "mcp-server.json");
    const packageName = "@qual-lab/crdd-server";
    await assert.rejects(import(packageName), {
      code: "ERR_PACKAGE_PATH_NOT_EXPORTED",
    });
    await assert.rejects(import(`${packageName}/browser`), {
      code: "ERR_PACKAGE_PATH_NOT_EXPORTED",
    });
    await assert.rejects(
      Reflect.apply(readServerTransportConfiguration, null, [
        fixture,
        "../unknown",
      ]),
      { message: "crdd_server_connection_invalid" },
    );
    fs.writeFileSync(mcpFile, '{"publicOrigin":"https://mcp.example"}');
    assert.deepEqual(await readServerTransportConfiguration(fixture, "mcp"), {
      publicOrigin: "https://mcp.example",
    });
    assert.deepEqual(await readWorkbenchServerConfiguration(fixture), {
      publicOrigin: "https://workbench.example",
    });
    fs.writeFileSync(mcpFile, '{"publicOrigin":"http://mcp.example"}');
    await assert.rejects(readServerTransportConfiguration(fixture, "mcp"), {
      message: "mcp_server_configuration_invalid",
    });
    assert.deepEqual(await readWorkbenchServerConfiguration(fixture), {
      publicOrigin: "https://workbench.example",
    });
    fs.unlinkSync(mcpFile);
    const probe = await open(file, "r");
    const prototype = Object.getPrototypeOf(probe);
    await probe.close();
    const originalStat = prototype.stat;
    const displaced = path.join(fixture, "displaced-config");
    let replacements = 0;
    let statistics = 0;
    const statMock = t.mock.method(
      prototype,
      "stat",
      async function (this: FileHandle, ...args: unknown[]) {
        const result = await Reflect.apply(originalStat, this, args);
        if (++statistics === 2) {
          // Windowsのopen中rename制約を避け、最終metadata取得後の置換を注入する。
          await this.close();
          fs.renameSync(config, displaced);
          fs.mkdirSync(config);
          fs.writeFileSync(path.join(config, "workbench-server.json"), "{}");
          replacements++;
        }
        return result;
      },
    );
    try {
      await assert.rejects(
        readWorkbenchServerConfiguration(fixture),
        /workbench_server_configuration_invalid/u,
      );
      assert.equal(replacements, 1);
      assert.equal(statistics, 2);
    } finally {
      statMock.mock.restore();
      if (fs.existsSync(displaced)) {
        fs.rmSync(config, { recursive: true });
        fs.renameSync(displaced, config);
      }
    }
    assert.deepEqual(await readWorkbenchServerConfiguration(fixture), {
      publicOrigin: "https://workbench.example",
    });
    for (const size of [16383, 16384, 16385, 65537]) {
      const body = '{"publicOrigin":"https://workbench.example"}';
      fs.writeFileSync(
        file,
        `${" ".repeat(size - Buffer.byteLength(body))}${body}`,
      );
      assert.deepEqual(await readWorkbenchServerConfiguration(fixture), {
        publicOrigin: "https://workbench.example",
      });
    }
    const originalRead = prototype.read;
    const originalOpen = fs.promises.open;
    for (const fault of ["partial", "read", "eof", "close"]) {
      let closes = 0;
      const readMock = t.mock.method(
        prototype,
        "read",
        async function (
          this: FileHandle,
          buffer: Buffer,
          offset: number,
          length: number,
          position: number,
        ) {
          if (fault === "read") throw Error("injected_read");
          if (fault === "eof") return { bytesRead: 0, buffer };
          return Reflect.apply(originalRead, this, [
            buffer,
            offset,
            Math.min(length, 7),
            position,
          ]);
        },
      );
      const closeMock = t.mock.method(
        fs.promises,
        "open",
        async (...args: Parameters<typeof originalOpen>) => {
          const handle = await originalOpen(...args);
          const close = handle.close.bind(handle);
          handle.close = async () => {
            await close();
            closes++;
            if (fault === "close") throw Error("injected_close");
          };
          return handle;
        },
      );
      syncBuiltinESMExports();
      try {
        if (fault === "partial")
          assert.deepEqual(await readWorkbenchServerConfiguration(fixture), {
            publicOrigin: "https://workbench.example",
          });
        else
          await assert.rejects(
            readWorkbenchServerConfiguration(fixture),
            /workbench_server_configuration_invalid/u,
          );
        assert.equal(closes, 1, fault);
      } finally {
        readMock.mock.restore();
        closeMock.mock.restore();
        syncBuiltinESMExports();
      }
    }
    for (const invalid of [
      "null",
      "[]",
      '{"publicOrigin":null}',
      '{"publicOrigin":"https://workbench.example","extra":true}',
      '{"publicOrigin":"https://workbench.example","publicOrigin":"https://other.example"}',
      '{"publicOrigin":"https://workbench.example/path/.."}',
      '{"publicOrigin":"https://workbench.example?"}',
      " ".repeat(16385),
    ]) {
      fs.writeFileSync(file, invalid);
      await assert.rejects(
        readWorkbenchServerConfiguration(fixture),
        /workbench_server_configuration_invalid/u,
      );
    }
    fs.writeFileSync(file, Buffer.from([0xff]));
    await assert.rejects(
      readWorkbenchServerConfiguration(fixture),
      /workbench_server_configuration_invalid/u,
    );
    fs.rmSync(config, { recursive: true, force: true });
    const linked = path.join(fixture, "linked-config");
    fs.mkdirSync(linked);
    fs.writeFileSync(
      path.join(linked, "workbench-server.json"),
      '{"publicOrigin":"https://linked.example"}',
    );
    fs.symlinkSync(
      linked,
      config,
      process.platform === "win32" ? "junction" : "dir",
    );
    await assert.rejects(
      readWorkbenchServerConfiguration(fixture),
      /workbench_server_configuration_invalid/u,
    );
  } finally {
    area.cleanup();
  }
});

/**
 * 不正公開Originと単体の暗黙共有化を起動前に拒否する。
 * @responsibility 正規化で禁止入力を消さず、共有には現在認証Ownerを要求する。
 * @trace EST-IT-010
 * @precondition 実Hostを使用せず、共有AM Rootを構成しない。
 * @stimulus HTTP、userinfo、path、空query/hash、空白、backslash、共有AMなし。
 * @observation 固定構成拒否。
 * @oracle Listenerや単体情報公開を開始しない。
 * @cleanup N/A: 全CaseがListener開始前に終了し、File生成なし。
 * @boundary 構成入力のみ。共有全体の完成証明ではない。
 */
test("共有Workbenchは不正Originと認証Ownerなしを拒否する", async () => {
  for (const publicOrigin of [
    "",
    "http://workbench.example",
    "https://@workbench.example",
    "https://workbench.example/path/..",
    "https://workbench.example?",
    "https://workbench.example#",
    " https://workbench.example ",
    "https://workbench.example\\path",
  ]) {
    await assert.rejects(
      startWorkbench({
        workbenchAssets: testWorkbenchAssets,
        workingDirectory: repositoryRoot,
        publicOrigin,
      }),
      /workbench_public_origin_invalid/u,
    );
  }
  await assert.rejects(
    startWorkbench({
      workbenchAssets: testWorkbenchAssets,
      workingDirectory: repositoryRoot,
      publicOrigin: "https://workbench.example",
    }),
    /workbench_shared_access_required/u,
  );
});

/**
 * 同Host TLS終端案内の不一致をAM排他取得より前に拒否する。
 * @responsibility 生Header重複・欠測・別Originを受理せず、正常GETとPOST Origin必須を分ける。
 * @trace EST-IT-010
 * @trace RFD-IT-013
 * @precondition 空の自己生成AM Rootとloopback Listenerだけを所有する。
 * @stimulus 正常／異常配置Header、OriginなしGET／POST、廃止した手配布鍵の形式。
 * @observation HTTP状態、AM Root内open回数、公開URLと内部URL、終了後接続拒否。
 * @oracle 配置拒否時はAM Root open0。正常配置でも未認証や旧鍵で保存観測・内容開示をしない。
 * @cleanup 差替えを復元、所有Server close・接続拒否後に自己生成Rootだけを削除する。
 * @boundary Header契約のみ。実TLS通信やHost内攻撃防御の証明ではない。
 */
test("共有WorkbenchはTLS配置拒否を認証前に行う", async () => {
  const testRoot = path.join(repositoryRoot, ".crdd-tmp", "tests");
  const area = createRepositoryTestDirectory("workbench-public-origin-");
  const fixture = area.path;
  assert.equal(path.dirname(fixture), testRoot);
  let handle: Awaited<ReturnType<typeof startWorkbench>> | undefined;
  const originalOpen = fs.openSync;
  let opens = 0;
  try {
    const { root } = prepareAccessStore(fixture);
    const observationFile = path.join(fixture, "read-control");
    fs.writeFileSync(observationFile, "fixture");
    handle = await startSharedFixture({
      workbenchAssets: testWorkbenchAssets,
      workingDirectory: repositoryRoot,
      sharedAccessRoot: root,
      publicOrigin: "https://workbench.example",
    });
    assert.equal(handle.publicUrl, "https://workbench.example");
    assert.match(handle.baseUrl, /^http:\/\/127\.0\.0\.1:/u);
    // 空の管理領域を一度走査する起動時監視を、HTTP要求の読取り計測に含めない。
    await waitForWorkTimer(0);
    fs.openSync = ((...args: Parameters<typeof fs.openSync>) => {
      if (
        typeof args[0] === "string" &&
        args[0].startsWith(`${fixture}${path.sep}`)
      )
        opens++;
      return originalOpen(...args);
    }) as typeof fs.openSync;
    fs.closeSync(fs.openSync(observationFile, "r"));
    assert.equal(opens, 1, "fixture_open_observer_active");
    opens = 0;
    const url = `${handle.baseUrl}/api/session`;
    const valid: Record<string, string | string[]> = {
      host: "workbench.example",
      "x-forwarded-proto": "https",
      "x-forwarded-host": "workbench.example",
    };
    /**
     * 自己生成Serverへ一つの実HTTP要求を有限時間で送る。
     * @responsibility 重複Headerを保持し、HTTP状態と非秘密本文だけを取得する。
     * @trace EST-IT-010
     * @precondition 自己生成loopback URLだけを使用する。
     * @stimulus 固定Headerと要求Path。本文待ちの反証ではHeaderだけを送る。
     * @observation HTTP状態と本文。
     * @oracle 送信・受信故障を成功へ補完しない。
     * @cleanup Timeout／終了でTimerを解除し、Responseを最後まで読む。
     * @boundary 実HTTPのみ。外部Host送信なし。
     */
    const send = (
      headers: Record<string, string | string[]>,
      method = "GET",
      requestPath = "/api/session",
      withholdBody = false,
    ) =>
      new Promise<{ status: number; body: string }>((resolve, reject) => {
        const request = http.request(
          url,
          { method, headers, path: requestPath },
          (response) => {
            let body = "";
            response.on("data", (chunk) => {
              body += String(chunk);
              if (body.length > 1024 * 1024)
                request.destroy(new Error("fixture_response_limit"));
            });
            response.on("error", reject);
            response.on("end", () => {
              if (withholdBody) request.destroy();
              resolve({ status: response.statusCode ?? 0, body });
            });
          },
        );
        const timer = setTimeout(
          () => request.destroy(new Error("fixture_http_timeout")),
          5000,
        );
        request.once("close", () => clearTimeout(timer));
        request.once("error", reject);
        if (withholdBody) request.flushHeaders();
        else request.end();
      });
    for (const change of [
      { host: "localhost" },
      { "x-forwarded-proto": "http" },
      { "x-forwarded-proto": ["https", "https"] },
      { "x-forwarded-host": ["workbench.example", "workbench.example"] },
      { "x-forwarded-host": "foreign.example" },
      { origin: "https://foreign.example" },
      { origin: ["https://workbench.example", "https://workbench.example"] },
    ]) {
      assert.equal((await send({ ...valid, ...change })).status, 421);
      assert.equal(opens, 0);
    }
    for (const missing of ["host", "x-forwarded-proto", "x-forwarded-host"]) {
      const headers = { ...valid };
      delete headers[missing];
      assert.equal((await send(headers)).status, 421);
      assert.equal(opens, 0);
    }
    assert.equal((await send(valid, "POST")).status, 421);
    assert.equal(opens, 0);
    const rejectedBeforeUrl = await send(
      { ...valid, host: "localhost" },
      "GET",
      "http://[invalid",
    );
    assert.equal(rejectedBeforeUrl.status, 421);
    assert.equal(rejectedBeforeUrl.body, "workbench_tls_boundary_invalid\n");
    assert.equal(opens, 0);
    const invalidUrl = await send(valid, "GET", "http://[invalid");
    assert.equal(invalidUrl.status, 500);
    assert.equal(invalidUrl.body, "workbench_request_failed\n");
    assert.equal(opens, 0);
    const normalized = await send(valid, "GET", "/x/../api/session");
    assert.equal(normalized.status, 401);
    assert.equal(JSON.parse(normalized.body).error, "login_required");
    assert.equal(opens, 0);
    const normal = await send(valid);
    assert.equal(normal.status, 401);
    const { details: context } = JSON.parse(normal.body);
    assert.deepEqual(Object.keys(context).sort(), [
      "actionToken",
      "loginProviders",
      "mode",
    ]);
    assert.equal(context.mode, "shared");
    assert.equal(Object.hasOwn(context, "portfolio"), false);
    const head = await send(valid, "HEAD");
    assert.equal(head.status, 401);
    assert.equal(head.body, "");
    const repositoryContext = "/api/repositories/repo.fixture/context";
    assert.deepEqual(
      await send(valid, "GET", `${repositoryContext}?unexpected=1`),
      {
        status: 400,
        body: JSON.stringify({ error: "invalid_request" }),
      },
    );
    assert.equal(opens, 0, "接続画面と対象未指定の拒否は保存領域を読まない");
    const bearer = { ...valid, authorization: "Bearer synthetic" };
    for (const [method, route] of [
      ["GET", repositoryContext],
      ["GET", "/api/projects"],
      ["HEAD", repositoryContext],
      ["GET", "/api/unknown"],
    ] as const) {
      const rejected = await send(bearer, method, route);
      assert.equal(rejected.status, 403);
      assert.equal(
        rejected.body,
        method === "HEAD" ? "" : JSON.stringify({ error: "request_rejected" }),
      );
    }
    assert.equal((await send(valid, "GET", "/api/unknown")).status, 404);
    const executionWithoutSession = await send(
      {
        ...valid,
        origin: "https://workbench.example",
        "content-type": "application/json",
        "content-length": "16",
      },
      "POST",
      "/api/repositories/repo.fixture/objectives",
      true,
    );
    assert.deepEqual(executionWithoutSession, {
      status: 401,
      body: JSON.stringify({ error: "login_required" }),
    });
    assert.equal(opens, 0);
  } finally {
    fs.openSync = originalOpen;
    if (handle) {
      await handle.close();
      await assert.rejects(
        fetch(handle.baseUrl, { signal: AbortSignal.timeout(2000) }),
      );
    }
    area.cleanup();
  }
});
