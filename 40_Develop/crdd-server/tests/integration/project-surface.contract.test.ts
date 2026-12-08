/**
 * workbench:integration:project-surfaceの検証範囲を定義する。
 *
 * @packageDocumentation
 * @responsibility Workbenchが共通Project Context Readerを利用し、未構成Capabilityを0件へ畳まないことを検証する。
 * @trace CPR-IT-008
 * @trace PPR-IT-019
 * @level IT
 * @scope workbench、project-context、topic、meeting、read-model
 * @boundary PPR-IT-019=Direct Boundary: Repository→Project Operation Reader→Workbench Project Surface
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";
import test from "node:test";
import {
  parseRepositoryProjectContextMarkdown,
  parseRepositoryReleaseProjectionMarkdown,
} from "@qual-lab/crdd-document-model";
import { resolveVerifiedRepositoryRootFromWorkingDirectory } from "@qual-lab/crdd-version-control";
import {
  type OwnerArtifactCatalog,
  readArtifactSelection,
  readAuthorizedOwnerArtifactCatalog,
  readLocalProjectContextDocument,
  readOwnerArtifact,
} from "../../src/service/project-context.ts";
import { createLocalRecordOperations } from "../../src/service/record-access.ts";
import { readRepositoryReleaseProjection } from "../../src/service/roadmap.ts";

const repositoryRoot = resolveVerifiedRepositoryRootFromWorkingDirectory(
  import.meta.dirname,
);

/** 概要とは独立した、選んだリポジトリの記録一覧を取得する。 */
async function readDedicatedRecordLists(root: string, repositoryId: string) {
  const records = createLocalRecordOperations(
    root,
    repositoryId,
    new AbortController().signal,
  );
  const topics = await records.list({ kind: "topic" });
  const meetings = await records.list({ kind: "meeting" });
  assert.equal(topics.status, "complete");
  assert.equal(meetings.status, "complete");
  assert.ok(topics.page && meetings.page);
  return { topics: topics.page, meetings: meetings.page };
}

/**
 * Project Contextと専用の記録一覧を同じRepositoryから取得できることを検証する。
 *
 * @responsibility Consumer固有Storeなしで五場面を取得し、未配置Topic／Meetingをnot_configuredとして保持する。
 * @trace PPR-IT-019
 * @precondition 現行RepositoryにPROJECT_CONTEXT.mdがあり、22_Topics／23_Meetingsは未配置である。
 * @stimulus 検証済みRepository RootからWorkbench Project Surfaceと専用の記録一覧を読む。
 * @observation Identity、場面Key、Topic状態およびMeeting状態を観測する。
 * @oracle 五場面が同じ順序で返り、Topic／Meetingを0件またはavailableへ誤分類しない。
 * @cleanup N/A: 固定FileとMetadataの読取りだけである。
 * @boundary PPR-IT-019=Direct Boundary: workbench Test Source→対象契約
 */
test("共通Project Contextと専用一覧は未構成Capabilityを明示する", async () => {
  const surface = await readLocalProjectContextDocument(repositoryRoot);

  assert.equal(surface.projectId, "qual-lab.crdd");
  assert.deepEqual(
    surface.scenes.map((scene) => scene.key),
    ["current", "risk", "decision", "reason", "next"],
  );
  assert.equal(Object.hasOwn(surface, "topics"), false);
  assert.equal(Object.hasOwn(surface, "meetings"), false);
  const records = await readDedicatedRecordLists(
    repositoryRoot,
    surface.repositoryId,
  );
  assert.equal(records.topics.status, "not_configured");
  assert.deepEqual(records.topics.records, []);
  assert.equal(records.meetings.status, "not_configured");
  const catalog = await readAuthorizedOwnerArtifactCatalog(
    repositoryRoot,
    surface,
    () => {},
  );
  assert.equal(catalog.state, "available");
  const plan = await readRepositoryReleaseProjection(repositoryRoot);
  assert.equal(plan.state, "available");
  const release = parseRepositoryReleaseProjectionMarkdown(
    await readFile(
      path.join(repositoryRoot, "99_Roadmap", "03_Releases.md"),
      "utf8",
    ),
  );
  assert.equal(release.targetVersion, "v0.22.0");
  assert.deepEqual(plan.projection, release);
  assert.ok(
    catalog.artifacts.some(
      (artifact) => artifact.relativePath === "99_Roadmap/01_Roadmap.md",
    ),
  );
  assert.ok(
    catalog.artifacts.some(
      (artifact) => artifact.relativePath === "99_Roadmap/03_Releases.md",
    ),
  );
  assert.ok(
    catalog.artifacts.some(
      (artifact) => artifact.relativePath === "07_Quality/01_Quality_Center.md",
    ),
  );
  assert.ok(
    catalog.artifacts.some(
      (artifact) =>
        artifact.origin === "project_context" &&
        artifact.sourceSection === "1. 今どうなっているか",
    ),
  );
  assert.deepEqual(records.meetings.records, []);
});

/**
 * 文書の容量で見出し・本文を欠落させないことを検証する。
 * @responsibility 元の容量境界を超える文書と読取り失敗・終了条件を確認する。
 * @trace PPR-IT-019
 * @precondition Repository内の自己生成通常Fileだけを使う。
 * @stimulus 旧容量・Path長境界、後方の見出し、不正文法・Link・越境とread／close失敗・実体差。
 * @observation Catalog状態、表示名、本文可否、実読取り量とclose回数。
 * @oracle 全文を読み、容量だけでは拒否・切詰めず、観測不能はunknown。
 * @cleanup handleを終了し、代役を復元して自己生成Rootを回収する。
 * @boundary 実FilesystemからOwner Catalog／本文API。
 */
test("Owner文書は旧容量境界を超えて見出しと本文を返し終了条件を守る", async (t) => {
  const parent = path.join(repositoryRoot, ".crdd", "tests");
  await mkdir(parent, { recursive: true });
  const fixtureRoot = await mkdtemp(path.join(parent, "owner-header-"));
  const root = path.join(fixtureRoot, "repository");
  let relative = "case.md";
  let file = path.join(root, relative);
  const originalOpen = fs.promises.open;
  let fault = "",
    reads = 0,
    closes = 0;
  const mocked = t.mock.method(
    fs.promises,
    "open",
    async (...args: Parameters<typeof originalOpen>) => {
      const handle = await originalOpen(...args);
      if (String(args[0]) !== file) return handle;
      const read = handle.read.bind(handle),
        close = handle.close.bind(handle);
      handle.read = (async (...parameters: unknown[]) => {
        if (fault === "read") throw new Error("synthetic_read");
        const result = await Reflect.apply(read, handle, parameters);
        reads += result.bytesRead;
        if (fault === "replace") {
          await fs.promises.rename(file, `${file}.old`);
          await writeFile(file, "# replacement\n");
        }
        return result;
      }) as typeof handle.read;
      handle.close = async () => {
        await close();
        closes++;
        if (fault === "close") throw new Error("synthetic_close");
      };
      return handle;
    },
  );
  syncBuiltinESMExports();
  const expected = {
    projectId: "project.fixture",
    repositoryId: "project.fixture.owner-header",
    repositoryRole: "development",
  };
  const readCatalog = async (references: string) => {
    const sections = [
      "今どうなっているか",
      "何が危ない、または止まっているか",
      "今、人間が決めることは何か",
      "なぜこの状態・判断になったか",
      "次に何をすべきか",
    ];
    await writeFile(
      path.join(root, "PROJECT_CONTEXT.md"),
      [
        "# Project Context",
        `Project ID: ${expected.projectId}`,
        `Repository ID: ${expected.repositoryId}`,
        `Repository Role: ${expected.repositoryRole}`,
        ...sections.map(
          (heading, index) =>
            `\n## ${index + 1}. ${heading}\n\n| 項目 | 内容 |\n| --- | --- |\n| 試験 | 固定 |\n`,
        ),
        references.startsWith("## ")
          ? references
          : `## 正本の参照\n${references}`,
      ].join("\n"),
    );
    return readAuthorizedOwnerArtifactCatalog(root, expected, () => {});
  };
  try {
    for (const fixed of [
      "99_Roadmap/01_Roadmap.md",
      "99_Roadmap/03_Releases.md",
      "07_Quality/01_Quality_Center.md",
    ]) {
      await mkdir(path.dirname(path.join(root, fixed)), { recursive: true });
      await writeFile(path.join(root, fixed), "# fixed\n");
    }
    relative = `${"segment/".repeat(80)}long.md`;
    assert.ok(relative.length > 512);
    assert.equal(readArtifactSelection("owner", relative).identity, relative);
    file = path.join(root, ...relative.split("/"));
    await mkdir(path.dirname(file), { recursive: true });
    const longBody = "# long path\ncomplete body\n";
    await writeFile(file, longBody);
    const longCatalog = await readCatalog(
      [
        "## 正本の参照",
        `[long](${relative}#first)`,
        "## 再掲",
        `[same](${relative})`,
        "<!-- [comment](missing-comment.md) -->",
        "`[inline code](missing-code.md)`",
        "```markdown",
        "[example](missing-example.md)",
        "```",
      ].join("\n"),
    );
    assert.equal(longCatalog.state, "available");
    assert.equal(
      longCatalog.artifacts.find((entry) => entry.relativePath === relative)
        ?.sourceSection,
      "正本の参照",
    );
    assert.equal(
      longCatalog.artifacts.find((entry) => entry.relativePath === relative)
        ?.title,
      "long path",
    );
    assert.equal(
      await readOwnerArtifact(root, longCatalog, relative),
      longBody,
    );
    assert.equal(
      await readOwnerArtifact(root, longCatalog, `${relative}.md`),
      null,
    );
    const firstArtifact = longCatalog.artifacts[0];
    assert.ok(firstArtifact);
    for (const invalid of [
      "../outside.md",
      "/absolute.md",
      "bad\\path.md",
      "not-markdown.txt",
      "a//b.md",
    ]) {
      const invalidCatalog: OwnerArtifactCatalog = {
        ...longCatalog,
        artifacts: [{ ...firstArtifact, relativePath: invalid }],
      };
      assert.equal(
        await readOwnerArtifact(root, invalidCatalog, invalid),
        null,
        invalid,
      );
    }
    for (const [body, title, bodyAllowed] of [
      ["# small\n", "small", true],
      [`# exact\n${"x".repeat(524288 - 8)}`, "exact", true],
      [`# large\n${"x".repeat(524289)}`, "large", true],
      [`${"x".repeat(8192)}\n# late\n`, "late", true],
      [`${"\n".repeat(8190)}# long heading\n`, "long heading", true],
      [`${"\n".repeat(8188)}# あいう\n`, "あいう", true],
      [`${"\n".repeat(8188)}# a\nmore`, "a", true],
      ["no heading", relative, true],
    ] as const) {
      await writeFile(file, body);
      reads = closes = 0;
      const catalog = await readCatalog(`[case](${relative})`);
      assert.equal(catalog.state, "available");
      assert.equal(
        catalog.artifacts.find((entry) => entry.relativePath === relative)
          ?.title,
        title,
      );
      assert.equal(reads, Buffer.byteLength(body));
      assert.equal(closes, 1);
      assert.equal(
        await readOwnerArtifact(root, catalog, relative),
        bodyAllowed ? body : null,
      );
    }
    for (fault of ["read", "close", "replace"]) {
      await writeFile(file, "# original\n");
      closes = 0;
      assert.equal(
        (await readCatalog(`[case](${relative})`)).state,
        "unknown",
        fault,
      );
      assert.equal(closes, 1, fault);
      if (fault === "replace") assert.equal(fs.existsSync(`${file}.old`), true);
    }
    fault = "";
    await rm(file);
    assert.equal((await readCatalog(`[case](${relative})`)).state, "unknown");
    await mkdir(file);
    assert.equal((await readCatalog(`[case](${relative})`)).state, "unknown");
    const outside = path.join(fixtureRoot, "outside");
    await mkdir(outside);
    const outsideFile = path.join(outside, "outside.md");
    await writeFile(outsideFile, "# outside\n");
    await fs.promises.symlink(
      outsideFile,
      path.join(root, "linked.md"),
      "file",
    );
    assert.equal((await readCatalog("[linked](linked.md)")).state, "unknown");
    await fs.promises.symlink(
      outside,
      path.join(root, "external"),
      process.platform === "win32" ? "junction" : "dir",
    );
    assert.equal(
      (await readCatalog("[external](external/outside.md)")).state,
      "unknown",
    );
  } finally {
    mocked.mock.restore();
    syncBuiltinESMExports();
    assert.equal(path.dirname(fixtureRoot), parent);
    assert.equal(await fs.promises.realpath(fixtureRoot), fixtureRoot);
    await rm(fixtureRoot, { recursive: true, force: true });
    assert.equal(fs.existsSync(fixtureRoot), false);
  }
});

/**
 * Topic／Meeting正本をWorkbenchの検証済み一覧へ投影できることを検証する。
 *
 * @responsibility Directory Identityと本文Identityを照合し、実Recordを一覧へ接続する。
 * @trace CPR-IT-008
 * @precondition Repository-local試験領域にProject Contextと正しいTopic／Meeting正本を配置する。
 * @stimulus 一時Repository Rootから概要と専用の記録一覧を読む。
 * @observation Topic／Meetingの構成状態、Identity、状態およびpending Outcome数を観測する。
 * @oracle 両集合がavailableとなり、正本の値だけが一件ずつ返る。
 * @cleanup Repository-local試験領域をfinallyで再帰削除する。
 * @boundary CPR-IT-008=Direct Boundary: workbench Test Source→対象契約
 */
test("TopicとMeetingの正本を検証済み一覧へ投影する", async () => {
  const testRoot = path.join(repositoryRoot, ".crdd", "tests");
  await mkdir(testRoot, { recursive: true });
  const fixtureRoot = await mkdtemp(
    path.join(testRoot, "workbench-project-surface-"),
  );
  try {
    const completeContext = await readFile(
      path.join(repositoryRoot, "PROJECT_CONTEXT.md"),
      "utf8",
    );
    assert.equal(
      parseRepositoryProjectContextMarkdown(completeContext).status,
      "complete",
    );
    const partialContext = completeContext.replace(/^- \[x\]/mu, "- [ ]");
    const intake = parseRepositoryProjectContextMarkdown(partialContext);
    assert.equal(intake.status, "partial");
    assert.ok(intake.result);
    await writeFile(
      path.join(fixtureRoot, "PROJECT_CONTEXT.md"),
      partialContext,
      "utf8",
    );
    const configDirectory = path.join(fixtureRoot, ".crdd", "config");
    await mkdir(configDirectory, { recursive: true });
    await writeFile(
      path.join(configDirectory, "repository-manifest.json"),
      JSON.stringify({
        schema: "crdd/repository-manifest/v2",
        projectId: intake.result.projectId,
        repositoryId: intake.result.repositoryId,
        repositoryRole: intake.result.repositoryRole,
        displayName: "記録一覧の試験",
        capabilities: [],
        contextSurfaces: [],
        externalSendPolicy: null,
      }),
      "utf8",
    );
    await mkdir(path.join(fixtureRoot, "22_Topics", "TOPIC-000042"), {
      recursive: true,
    });
    await writeFile(
      path.join(fixtureRoot, "22_Topics", "TOPIC-000042", "topic.md"),
      `# Workbench Topic\n\nTopic ID: \`TOPIC-000042\`\nProject ID: \`qual-lab.crdd\`\n状態: \`open\`\n改訂: \`1\`\n維持責任者: \`Product Owner\`\n\n### 結論\n\nWorkbenchの一覧投影を確認する。\n`,
      "utf8",
    );
    await mkdir(path.join(fixtureRoot, "23_Meetings", "MTG-000042"), {
      recursive: true,
    });
    await writeFile(
      path.join(fixtureRoot, "23_Meetings", "MTG-000042", "meeting.md"),
      `# Workbench Meeting\n\nMeeting ID: \`MTG-000042\`\nProject ID: \`qual-lab.crdd\`\n状態: \`recorded\`\n開催日時: \`2026-09-27 18:00 JST\`\n改訂: \`1\`\n維持責任者: \`Facilitator\`\n\n### 結論\n\nWorkbenchのMeeting投影を確認する。\n\n## 4. Outcome\n\n| Local ID | 種別 | 内容 | 状態 | Owner | 期限／再評価契機 | 追跡先 |\n|---|---|---|---|---|---|---|\n| \`OUT-001\` | Action | Reader確認 | \`pending\` | Developer | 次回確認 | \`TOPIC-000042\` |\n`,
      "utf8",
    );

    const surface = await readLocalProjectContextDocument(fixtureRoot);
    assert.deepEqual(surface, intake.result);
    assert.equal(
      await readFile(path.join(fixtureRoot, "PROJECT_CONTEXT.md"), "utf8"),
      partialContext,
    );

    const records = await readDedicatedRecordLists(
      fixtureRoot,
      surface.repositoryId,
    );
    assert.equal(records.topics.status, "available");
    assert.equal(records.topics.records.length, 1);
    const topic = records.topics.records[0];
    assert.ok(topic && "topicId" in topic);
    assert.equal(topic.topicId, "TOPIC-000042");
    assert.equal(records.meetings.status, "available");
    assert.equal(records.meetings.records.length, 1);
    const meeting = records.meetings.records[0];
    assert.ok(meeting && "meetingId" in meeting);
    assert.equal(meeting.meetingId, "MTG-000042");
    assert.equal(meeting.pendingOutcomeCount, 1);
    assert.equal(
      (await readRepositoryReleaseProjection(fixtureRoot)).state,
      "not_configured",
    );

    const roadmapDirectory = path.join(fixtureRoot, "99_Roadmap");
    await mkdir(roadmapDirectory, { recursive: true });
    await writeFile(
      path.join(roadmapDirectory, "03_Releases.md"),
      "# Releases\n\n日付: 不明\n",
      "utf8",
    );
    assert.deepEqual(await readRepositoryReleaseProjection(fixtureRoot), {
      state: "unknown",
      projection: null,
      reason: "release_projection_invalid",
    });
    assert.deepEqual(
      await readLocalProjectContextDocument(fixtureRoot),
      surface,
    );
  } finally {
    await rm(fixtureRoot, { recursive: true, force: true });
  }
});
