/**
 * visual-preview:integration:preview-serverの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility localhost限定の読取り配信、Path拒否およびListener清掃を直接境界で検証する。
 * @trace ERB-IT-018
 * @level IT
 * @scope visual-preview、localhost、read-only、path-boundary、cleanup
 * @boundary ERB-IT-018=Direct Boundary: Repository内Visual Root→localhost HTTP Listener→Browser相当Consumer
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { request } from "node:http";
import path from "node:path";
import test from "node:test";
import { once } from "node:events";
import { createConnection } from "node:net";

import { createVerificationTemporaryDirectory } from "../../src/browser/temporary.ts";
import { observeLocalListener, startVisualPreview } from "../../src/index.ts";
import { createRepositoryTestDirectory } from "../support/repository-test-directory.ts";

const repositoryRoot = path.resolve(import.meta.dirname, "../../../..");

/**
 * Visual Preview用のRepository内Fixtureを作成する。
 *
 * @responsibility 通常File、DirectoryおよびLink反例を同じRepository境界へ決定論的に用意する。
 * @trace ERB-IT-018
 * @precondition Repository Rootが検証済みである。
 * @stimulus 実体を確認した`.crdd-tmp/tests`直下へ一意な実行単位のFixtureを作成する。
 * @observation 作成したRepository相対Root、内容の再照合および清掃操作を返す。
 * @oracle 呼出し側が配信・拒否・清掃条件を判定できる。
 * @cleanup 返却したcleanupが作成時と同じ実体のFixture全体を削除し、ENOENTを直接確認する。
 * @boundary ERB-IT-018=Direct Boundary: visual-preview Test Source→対象契約
 */
function createFixture(): Readonly<{
  absoluteRoot: string;
  assertUnchanged: () => void;
  cleanup: () => void;
}> {
  const area = createRepositoryTestDirectory("visual-preview-");
  const absoluteRoot = area.path;
  fs.mkdirSync(path.join(absoluteRoot, "assets"));
  fs.writeFileSync(
    path.join(absoluteRoot, "index.html"),
    "<!doctype html><title>Visual Preview Fixture</title>",
  );
  fs.writeFileSync(path.join(absoluteRoot, "assets", "style.css"), "body{}\n");
  const linkedDirectory = path.join(absoluteRoot, "linked");
  fs.symlinkSync(
    path.join(absoluteRoot, "assets"),
    linkedDirectory,
    "junction",
  );
  return Object.freeze({
    absoluteRoot,
    /**
     * 固定Fixtureの内容と構造が変わっていないことを確認する。
     *
     * @responsibility HTTP操作前後のFile内容、Directory集合とJunction解決先を照合する。
     * @trace ERB-IT-018
     * @precondition 当該Fixtureが作成済みで清掃前である。
     * @stimulus File、DirectoryとLinkを再読取りする。
     * @observation 固定内容、entry集合、Link種別と解決先。
     * @oracle 作成時の期待値と全項目が一致する。
     * @cleanup N/A: 読取りだけであり、Fixture削除はcleanupが所有する。
     * @boundary Repository内FixtureのFilesystem直接観測。
     */
    assertUnchanged: () => {
      assert.deepEqual(fs.readdirSync(absoluteRoot).sort(), [
        "assets",
        "index.html",
        "linked",
      ]);
      assert.deepEqual(fs.readdirSync(path.join(absoluteRoot, "assets")), [
        "style.css",
      ]);
      assert.equal(
        fs.readFileSync(path.join(absoluteRoot, "index.html"), "utf8"),
        "<!doctype html><title>Visual Preview Fixture</title>",
      );
      assert.equal(
        fs.readFileSync(path.join(absoluteRoot, "assets", "style.css"), "utf8"),
        "body{}\n",
      );
      assert.equal(fs.lstatSync(linkedDirectory).isSymbolicLink(), true);
      assert.equal(
        fs.realpathSync.native(linkedDirectory),
        fs.realpathSync.native(path.join(absoluteRoot, "assets")),
      );
    },
    /**
     * 所有Fixtureを削除し不存在を直接確認する。
     *
     * @responsibility 当該Fixtureの包含・非Link確認、明示削除と終了後観測を所有する。
     * @trace ERB-IT-018
     * @precondition 当該Fixtureが存在し、試験のListener終了後である。
     * @stimulus 包含とRootのLink種別を確認し、Fixtureを削除する。
     * @observation 削除結果と削除後lstatのError code。
     * @oracle 包含確認が成功し、削除後のlstatがexact ENOENTになる。
     * @cleanup 当該Fixture全体の不存在を確認する。
     * @boundary Repository内の試験所有Fixture清掃。
     */
    cleanup: () => {
      const relative = path.relative(repositoryRoot, absoluteRoot);
      assert.equal(relative.startsWith(`..${path.sep}`), false);
      assert.equal(path.isAbsolute(relative), false);
      assert.equal(relative.split(path.sep)[0], ".crdd-tmp");
      assert.equal(fs.lstatSync(absoluteRoot).isSymbolicLink(), false);
      area.cleanup();
      assert.throws(
        () => fs.lstatSync(absoluteRoot),
        (error: unknown) =>
          error instanceof Error && "code" in error && error.code === "ENOENT",
      );
    },
  });
}

/**
 * Raw HTTP Pathをlocalhost Previewへ送信する。
 *
 * @responsibility URL正規化を介さず、Traversalを含むRequest TargetとResponseを直接観測する。
 * @trace ERB-IT-018
 * @precondition baseUrlが起動済みVisual Previewを指す。
 * @stimulus methodとrequestPathをNode HTTP Clientから送信する。
 * @observation Status、Headerおよび本文を取得する。
 * @oracle 呼出し側が許可・拒否と情報非開示を判定できる。
 * @cleanup Request SocketはResponse完了時に閉じる。
 * @boundary ERB-IT-018=Direct Boundary: visual-preview Test Source→対象契約
 */
async function requestRaw(
  baseUrl: string,
  requestPath: string,
  method = "GET",
  hostHeader?: string,
): Promise<
  Readonly<{
    status: number;
    headers: NodeJS.Dict<string | string[]>;
    body: string;
  }>
> {
  const url = new URL(baseUrl);
  return await new Promise((resolve, reject) => {
    const outgoing = request(
      {
        hostname: url.hostname,
        port: url.port,
        method,
        path: requestPath,
        ...(hostHeader === undefined ? {} : { headers: { host: hostHeader } }),
      },
      (incoming) => {
        const chunks: Buffer[] = [];
        incoming.on("data", (chunk: Buffer) => chunks.push(chunk));
        incoming.once("end", () =>
          resolve(
            Object.freeze({
              status: incoming.statusCode ?? 0,
              headers: incoming.headers,
              body: Buffer.concat(chunks).toString("utf8"),
            }),
          ),
        );
      },
    );
    outgoing.once("error", reject);
    outgoing.end();
  });
}

/**
 * 通常FileだけをGET／HEADで配信し共通Security Headerを返すことを検証する。
 *
 * @responsibility Visual Previewの正常な読取り境界と公開Response契約の合否判定を所有する。
 * @trace ERB-IT-018
 * @precondition Repository内にLinkでないHTMLとCSSのFixtureが存在する。
 * @stimulus GET、HEADおよびHealth Requestを送信する。
 * @observation Status、Content、Content-Type、Security HeaderおよびHealth結果を観測する。
 * @oracle GETは内容を返し、HEADは本文0、HealthはPathを含まないready結果を返す。
 * @cleanup Handleを閉じ、Fixtureを削除する。
 * @boundary ERB-IT-018=Direct Boundary: visual-preview Test Source→対象契約
 */
test("通常FileだけをGET／HEADで配信し共通Security Headerを返す", async () => {
  const fixture = createFixture();
  const handle = await startVisualPreview({
    rootDirectory: fixture.absoluteRoot,
  });
  try {
    assert.match(handle.baseUrl, /^http:\/\/127\.0\.0\.1:\d+$/u);
    const html = await requestRaw(handle.baseUrl, "/index.html");
    assert.equal(html.status, 200);
    assert.match(html.body, /Visual Preview Fixture/u);
    assert.equal(html.headers["content-type"], "text/html; charset=utf-8");
    assert.equal(html.headers["cache-control"], "no-store");
    assert.equal(html.headers["x-content-type-options"], "nosniff");
    // 配信する文書どうしは枠で開け、別の配信元からは埋め込めない。
    assert.match(
      String(html.headers["content-security-policy"]),
      /(?:^|; )frame-ancestors 'self'$/u,
    );
    assert.equal(html.headers["access-control-allow-origin"], undefined);

    const head = await requestRaw(handle.baseUrl, "/assets/style.css", "HEAD");
    assert.equal(head.status, 200);
    assert.equal(head.body, "");
    assert.equal(head.headers["content-type"], "text/css; charset=utf-8");

    const health = await requestRaw(
      handle.baseUrl,
      "/.well-known/crdd-visual-preview-health",
    );
    assert.deepEqual(JSON.parse(health.body), {
      contract: "crdd/visual-preview",
      status: "ready",
      host: "127.0.0.1",
      readOnly: true,
    });
    assert.doesNotMatch(health.body, /CRDD|test-tmp|visual-preview-/u);
  } finally {
    await handle.close();
    fixture.assertUnchanged();
    fixture.cleanup();
  }
});

/**
 * 待受Addressと一致しないHost Headerを421で拒否することを検証する。
 *
 * @responsibility DNS Rebinding対策として、Host Header照合の許可・拒否の合否判定を所有する。
 * @trace ERB-IT-018
 * @precondition Repository内FixtureとPreviewが起動済みである。
 * @stimulus 許可名（127.0.0.1／localhostと実Port、大文字差）と、別名・別Port・Port欠落のHost Headerで要求する。
 * @observation StatusとResponse本文を観測する。
 * @oracle 許可名は200、それ以外はFile内容を返さず421とmisdirected_requestを返す。Healthも同じ照合に従う。
 * @cleanup Handleを閉じ、Fixtureを削除する。
 * @boundary ERB-IT-018=Direct Boundary: visual-preview Test Source→対象契約
 */
test("待受Addressと一致しないHost Headerを421で拒否する", async () => {
  const fixture = createFixture();
  const handle = await startVisualPreview({
    rootDirectory: fixture.absoluteRoot,
  });
  try {
    const port = new URL(handle.baseUrl).port;
    for (const allowed of [
      `127.0.0.1:${port}`,
      `localhost:${port}`,
      `LocalHost:${port}`,
    ]) {
      const result = await requestRaw(
        handle.baseUrl,
        "/index.html",
        "GET",
        allowed,
      );
      assert.equal(result.status, 200, allowed);
    }
    for (const rejected of [
      `attacker.example:${port}`,
      `127.0.0.1.nip.io:${port}`,
      "127.0.0.1",
      "localhost",
      `127.0.0.1:${Number(port) === 65535 ? 1 : Number(port) + 1}`,
      `[::1]:${port}`,
    ]) {
      for (const requestPath of [
        "/index.html",
        "/.well-known/crdd-visual-preview-health",
      ]) {
        const result = await requestRaw(
          handle.baseUrl,
          requestPath,
          "GET",
          rejected,
        );
        assert.equal(result.status, 421, `${rejected} ${requestPath}`);
        assert.equal(result.body, "misdirected_request\n");
        assert.doesNotMatch(result.body, /Visual Preview Fixture|ready/u);
      }
    }
  } finally {
    await handle.close();
    fixture.assertUnchanged();
    fixture.cleanup();
  }
});

/**
 * 越境・Link・Directory・書込みMethodを拒否して終了後Listenerを残さないことを検証する。
 *
 * @responsibility Visual Previewの拒否境界とListener資源清掃の合否判定を所有する。
 * @trace ERB-IT-018
 * @precondition Repository内FixtureとLink反例が存在しPreviewが起動済みである。
 * @stimulus Traversal、Encode済みSeparator、Link、DirectoryおよびPOSTを要求し、未完了HTTP Connectionを保持してHandleを閉じる。
 * @observation Status、Allow Header、公開本文、保持Connectionのcloseおよび終了後の直接接続拒否を観測する。
 * @oracle 禁止Pathは404、POSTは405、内容は不変、保持Connectionは終了し、close後Listenerはabsentである。timeoutや未知Errorは合格にしない。
 * @cleanup Handleを冪等に閉じ、Fixtureを削除する。
 * @boundary ERB-IT-018=Direct Boundary: visual-preview Test Source→対象契約
 */
test("越境・Link・Directory・書込みMethodを拒否して終了後Listenerを残さない", async () => {
  const fixture = createFixture();
  const handle = await startVisualPreview({
    rootDirectory: fixture.absoluteRoot,
  });
  const baseUrl = handle.baseUrl;
  const url = new URL(baseUrl);
  const heldConnection = createConnection({
    host: url.hostname,
    port: Number(url.port),
  });
  try {
    await once(heldConnection, "connect", {
      signal: AbortSignal.timeout(5_000),
    });
    heldConnection.write("GET /index.html HTTP/1.1\r\nHost: localhost\r\n");
    for (const forbidden of [
      "/../package.json",
      "/..%2fpackage.json",
      "/%2e%2e/package.json",
      "/linked/style.css",
      "/assets/",
    ]) {
      const result = await requestRaw(baseUrl, forbidden);
      assert.equal(result.status, 404, forbidden);
      assert.doesNotMatch(result.body, /C:\\|CRDD|test-tmp/u);
    }
    const post = await requestRaw(baseUrl, "/index.html", "POST");
    assert.equal(post.status, 405);
    assert.equal(post.headers.allow, "GET, HEAD");
    fixture.assertUnchanged();
    assert.equal(heldConnection.destroyed, false);
    const connectionClosed = once(heldConnection, "close", {
      signal: AbortSignal.timeout(5_000),
    });
    await handle.close();
    await connectionClosed;
    assert.equal(heldConnection.destroyed, true);
    assert.equal(await observeLocalListener(Number(url.port)), "absent");
  } finally {
    await handle.close();
    await handle.close();
    heldConnection.destroy();
    fixture.assertUnchanged();
    fixture.cleanup();
  }
  await assert.rejects(
    requestRaw(baseUrl, "/index.html"),
    (error: unknown) =>
      error instanceof Error &&
      "code" in error &&
      error.code === "ECONNREFUSED",
  );
});

/**
 * 相対Path・非Directory・Link RootをListener開始前に拒否することを検証する。
 *
 * @responsibility 公開Rootの事前検証失敗をNetwork Effect 0で閉じる合否判定を所有する。
 * @trace ERB-IT-018
 * @precondition Repository内FixtureとそのJunctionが存在する。
 * @stimulus 相対Path、非DirectoryおよびLink Rootで開始を要求する。
 * @observation startVisualPreviewの拒否理由を観測する。
 * @oracle すべてListener Handleを返さずErrorになる。
 * @cleanup Fixtureを削除する。
 * @boundary ERB-IT-018=Direct Boundary: visual-preview Test Source→対象契約
 */
test("相対Path・非Directory・Link RootをListener開始前に拒否する", async () => {
  const fixture = createFixture();
  try {
    await assert.rejects(
      startVisualPreview({
        rootDirectory: "../outside",
      }),
      /visual_preview_root_invalid/u,
    );
    await assert.rejects(
      startVisualPreview({
        rootDirectory: path.join(fixture.absoluteRoot, "index.html"),
      }),
      /visual_preview_root_invalid/u,
    );
    await assert.rejects(
      startVisualPreview({
        rootDirectory: path.join(fixture.absoluteRoot, "linked"),
      }),
      /visual_preview_root_invalid|visual_preview_root_link_forbidden/u,
    );
  } finally {
    fixture.assertUnchanged();
    fixture.cleanup();
  }
});

/** 指定済み一時領域の外や別の実体を作業物として処置しない。 @trace ERB-IT-018 */
test("一時領域はGitなしで使え、未準備・Link・差し替えを拒否する", async () => {
  const fixture = createFixture();
  try {
    assert.throws(
      () =>
        createVerificationTemporaryDirectory(
          path.join(fixture.absoluteRoot, "missing"),
          "visual-browser-zoom-",
        ),
      { message: "visual_temporary_directory_invalid" },
    );
    assert.throws(
      () =>
        createVerificationTemporaryDirectory(
          path.join(fixture.absoluteRoot, "linked"),
          "visual-browser-zoom-",
        ),
      /visual_temporary_directory_invalid/u,
    );
    const operation = createVerificationTemporaryDirectory(
      fixture.absoluteRoot,
      "visual-browser-zoom-",
    );
    const retired = `${operation.directory}-retired`;
    fs.renameSync(operation.directory, retired);
    fs.mkdirSync(operation.directory);
    try {
      await assert.rejects(
        operation.remove(),
        /visual_temporary_directory_changed/u,
      );
      assert.equal(fs.statSync(operation.directory).isDirectory(), true);
    } finally {
      fs.rmdirSync(operation.directory);
      fs.renameSync(retired, operation.directory);
    }
    assert.equal(await operation.remove(), true);
    fixture.assertUnchanged();
  } finally {
    fixture.cleanup();
  }
});
