/**
 * Topic／Meeting正本のRepository CRUD Adapter。
 *
 * @packageDocumentation
 * @responsibility 固定Path、Markdown検証、改訂競合、Relation付き削除拒否および同一Repository内置換を所有する。
 * @trace ARCH-000006
 * @boundary Project Operation ApplicationとRepository Filesystemの境界。
 * @effect Topic／Meeting Markdownを作成・置換・削除する。
 * @security 検証済みRepository Root外へPathを解決せず、Symlinkを辿らない。
 */
import {
  closeSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmdirSync,
  type Stats,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { acquireLock } from "@qual-lab/crdd-lock";
import type {
  ProjectOperationRecord,
  ProjectOperationRecordKind,
  TopicMeetingRepository,
  TopicMeetingWriteResult,
} from "../activity/types.ts";
import { recordIdPatterns, recordIdSources } from "../artifact/id.ts";
import { parseMeetingMarkdown } from "../meeting/parse.ts";
import { parseTopicMarkdown } from "../topic/parse.ts";

const KIND_CONTRACT = Object.freeze({
  topic: Object.freeze({
    directory: "22_Topics",
    location: new RegExp(
      `^22_Topics/${recordIdSources.topic}/topic\\.md$`,
      "u",
    ),
  }),
  meeting: Object.freeze({
    directory: "23_Meetings",
    location: new RegExp(
      `^23_Meetings/${recordIdSources.meeting}/meeting\\.md$`,
      "u",
    ),
  }),
});

/**
 * Topic／Meeting MarkdownをKind固有Recordへ検証変換する。
 *
 * @responsibility 入力Kindに対応する固定Parserだけを選び、検証済みRecordへ変換する。
 * @trace ARCH-000006
 * @input kind: Record種別、markdown: 正本文字列、expectedProjectId: 呼出し元の期待Project（指定時）。
 * @returns Kindに対応する検証済みTopicまたはMeeting Record。
 * @precondition kindは閉じたRecord種別である。
 * @postcondition Parser検証と、指定時の期待Project一致を通過したRecordだけを返す。
 * @effect N/A: 入力文字列の解析だけを行う。
 * @failure Markdown不正は選択したParserの例外として呼出し元へ返す。
 * @invariant TopicをMeetingとして、またはMeetingをTopicとして解釈しない。
 * @boundary 未信頼MarkdownとProject Operation Recordの境界。
 * @security Markdown内の命令やLinkを実行しない。
 * @concurrency N/A: 共有状態を持たない同期処理である。
 */
function parseRecord(
  kind: ProjectOperationRecordKind,
  markdown: string,
  expectedProjectId?: string,
): ProjectOperationRecord {
  const record =
    kind === "topic"
      ? parseTopicMarkdown(markdown)
      : parseMeetingMarkdown(markdown);
  if (expectedProjectId !== undefined && record.projectId !== expectedProjectId)
    throw new Error("project_operation_record_project_mismatch");
  return record;
}

/**
 * Recordの安定IDをKindに依存せず取得する。
 *
 * @responsibility Topic／Meetingの識別Property差をRepository内部の単一IDへ縮約する。
 * @trace ARCH-000006
 * @input record: 検証済みTopicまたはMeeting Record。
 * @returns Recordが所有する安定ID。
 * @precondition recordはProjectOperationRecordの閉じたUnionである。
 * @postcondition TopicはtopicId、MeetingはmeetingIdを返す。
 * @effect N/A: Propertyを読むだけである。
 * @failure N/A: 閉じた型入力だけを扱う。
 * @invariant ID文字列を変換しない。
 * @boundary Record型差とRepository共通処理の内部境界。
 * @security ID以外のRecord内容を公開しない。
 * @concurrency N/A: 共有状態を持たない同期処理である。
 */
function recordId(record: ProjectOperationRecord): string {
  return "topicId" in record ? record.topicId : record.meetingId;
}

/**
 * Repository内MarkdownをSymlink非追跡で列挙する。
 *
 * @responsibility 許可Root配下の通常Directoryだけを再帰し、Markdown Pathを決定論的に集める。
 * @trace ARCH-000006
 * @input root: 許可済みRepository Root、current: 現在探索中のDirectory。
 * @returns 発見したMarkdownの絶対Path集合。
 * @precondition rootとcurrentは検証済みRepository Root配下にある。
 * @postcondition Symlink、管理領域およびMarkdown以外を結果へ含めない。
 * @effect N/A: Filesystemを読取るだけである。
 * @failure Filesystem観測失敗は例外として呼出し元へ返す。
 * @invariant 再帰中にroot外へ移動しない。
 * @boundary Repository FilesystemとTopic／Meeting Indexの境界。
 * @security Symlinkを追跡せず、`.git`、`.crdd`、`node_modules`を探索しない。
 * @concurrency Filesystem Snapshotの変化は上位の安定読取り検証へ委ねる。
 */
function walkMarkdown(root: string, current = root): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(current, { withFileTypes: true })) {
    if ([".git", ".crdd", "node_modules"].includes(entry.name)) continue;
    const absolute = path.join(current, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) results.push(...walkMarkdown(root, absolute));
    else if (entry.isFile() && entry.name.endsWith(".md"))
      results.push(path.relative(root, absolute).replaceAll("\\", "/"));
  }
  return results;
}

/**
 * 検証済みRepository RootへTopic／Meeting CRUDを接続する。
 *
 * @responsibility 一つのRepository内でID、Revision、Path、RelationおよびFilesystem Effectを同期させる。
 * @trace ARCH-000006
 * @input 検証済み絶対Root、任意の期待Project、一時本文書込み・正式反映直前の同期確認。
 * @returns Topic／Meetingの取得・一覧・登録・編集・削除Portを返す。
 * @precondition Rootは実在Directoryで、現在の書込み許可Repositoryである。
 * @postcondition 登録・更新の成功時は保存後の同一読取りでbytes、ID、改訂とProject IDの一致を確認する。
 * @effect create、update、deleteだけがRepository Filesystemを一回変更する。
 * @failure Identity、Revision、Relationまたは確認不足ではEffect 0でblockedを返す。保存・cleanupの例外は失敗段階を保持し、実保存後もEffect 0へ変換しない。
 * @invariant Topicは`22_Topics/TOPIC-xxxxxx/topic.md`、Meetingは`23_Meetings/MTG-xxxxxx/meeting.md`だけを使う。
 * @boundary 検証済みRepository RootとTopic／Meeting Canonical Pathの境界。
 * @security Root外Path、Symlink Recordおよび未確認削除を拒否する。期待Project指定時は異なる本文を保存・返却しない。
 * @concurrency expectedRevision不一致を拒否し、自動Mergeまたは再試行を行わない。
 */
export function createTopicMeetingRepository(
  repositoryRoot: string,
  expectedProjectId?: string,
  beforeWrite?: (phase: "stage" | "publish") => void,
): TopicMeetingRepository {
  if (
    expectedProjectId !== undefined &&
    (typeof expectedProjectId !== "string" ||
      !/^[a-z0-9](?:[a-z0-9._-]{0,126}[a-z0-9])?$/u.test(expectedProjectId))
  )
    throw new Error("project_operation_expected_project_invalid");
  const root = path.resolve(repositoryRoot);
  const rootMetadata = lstatSync(root);
  if (
    !path.isAbsolute(repositoryRoot) ||
    !rootMetadata.isDirectory() ||
    rootMetadata.isSymbolicLink()
  )
    throw new Error("project_operation_repository_root_invalid");

  /**
   * 保存先の既存Directory部品を順に観測する。
   * @responsibility linkを辿らず、ENOENTだけを未作成として扱う。
   * @trace ARCH-000006
   * @input directory: Root内の固定Directory、create: 未作成部品の作成許可。
   * @returns 全部品が通常Directoryならtrue、作成しない不存在ならfalse。
   * @precondition directoryはこのAdapterが固定Pathから導出する。
   * @postcondition 観測した各部品は非linkのDirectoryである。
   * @effect create時はRoot配下の未作成部品を一階層ずつ作成する。
   * @failure Root外、link、非Directory、観測不能は例外を返す。
   * @invariant Root自身を作成せず、recursive mkdirを使用しない。
   * @boundary Repository Rootと保存Directory chain。
   * @security 観測直後の非協調Process差替え防止を保証しない。
   * @concurrency EEXIST後も実体を再観測し、競合作成を成功と推定しない。
   */
  const observeDirectoryChain = (
    directory: string,
    create = false,
  ): boolean => {
    const relative = path.relative(root, directory);
    if (
      path.isAbsolute(relative) ||
      relative === ".." ||
      relative.startsWith(`..${path.sep}`)
    )
      throw new Error("project_operation_record_path_invalid");
    const components = [root];
    let current = root;
    for (const part of relative.split(path.sep).filter(Boolean)) {
      current = path.join(current, part);
      components.push(current);
    }
    for (const component of components) {
      let metadata: Stats;
      try {
        metadata = lstatSync(component);
      } catch (error) {
        if (
          typeof error !== "object" ||
          error === null ||
          !("code" in error) ||
          error.code !== "ENOENT"
        )
          throw error;
        if (component === root)
          throw new Error("project_operation_repository_root_invalid", {
            cause: error,
          });
        if (!create) return false;
        try {
          mkdirSync(component);
        } catch (creationError) {
          if (
            typeof creationError !== "object" ||
            creationError === null ||
            !("code" in creationError) ||
            creationError.code !== "EEXIST"
          )
            throw creationError;
        }
        metadata = lstatSync(component);
      }
      if (metadata.isSymbolicLink())
        throw new Error("project_operation_record_symlink_rejected");
      if (!metadata.isDirectory())
        throw new Error("project_operation_record_directory_invalid");
    }
    return true;
  };

  const location = (kind: ProjectOperationRecordKind, id: string) => {
    const contract = KIND_CONTRACT[kind];
    if (!recordIdPatterns[kind].test(id))
      throw new Error("project_operation_record_id_invalid");
    const directory = path.resolve(root, contract.directory, id);
    const file = path.resolve(
      directory,
      kind === "topic" ? "topic.md" : "meeting.md",
    );
    if (!file.startsWith(`${root}${path.sep}`))
      throw new Error("project_operation_record_path_invalid");
    observeDirectoryChain(directory);
    return {
      directory,
      file,
      rootDirectory: path.join(root, contract.directory),
    };
  };

  const readDocument = (
    kind: ProjectOperationRecordKind,
    id: string,
    expected?: { record: ProjectOperationRecord; markdown: string },
  ) => {
    const target = location(kind, id);
    let metadata: Stats;
    try {
      metadata = lstatSync(target.file);
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "ENOENT"
      )
        return null;
      throw error;
    }
    if (metadata.isSymbolicLink())
      throw new Error("project_operation_record_symlink_rejected");
    if (!metadata.isFile())
      throw new Error("project_operation_record_path_invalid");
    const bytes = readFileSync(target.file);
    const markdown = bytes.toString("utf8");
    const record = parseRecord(kind, markdown, expectedProjectId);
    if (
      expected &&
      (recordId(record) !== recordId(expected.record) ||
        record.revision !== expected.record.revision ||
        record.projectId !== expected.record.projectId ||
        !bytes.equals(Buffer.from(expected.markdown, "utf8")))
    )
      throw new Error("project_operation_record_readback_mismatch");
    return Object.freeze({ record, markdown });
  };
  const read = (kind: ProjectOperationRecordKind, id: string) =>
    readDocument(kind, id)?.record ?? null;

  const relations = (kind: ProjectOperationRecordKind, id: string) => {
    const target = location(kind, id);
    return Object.freeze(
      walkMarkdown(root)
        .filter((relative) => path.resolve(root, relative) !== target.file)
        .filter((relative) => {
          const markdown = readFileSync(path.resolve(root, relative), "utf8");
          if (!markdown.includes(id)) return false;
          if (expectedProjectId !== undefined) {
            const normalized = relative.split(path.sep).join("/");
            if (KIND_CONTRACT.topic.location.test(normalized))
              parseRecord("topic", markdown, expectedProjectId);
            if (KIND_CONTRACT.meeting.location.test(normalized))
              parseRecord("meeting", markdown, expectedProjectId);
          }
          return true;
        })
        .sort(),
    );
  };

  const withRecordLock = <T>(
    kind: ProjectOperationRecordKind,
    id: string,
    operation: () => T,
  ): T | null => {
    const target = location(kind, id);
    if (!observeDirectoryChain(target.rootDirectory, true))
      throw new Error("project_operation_record_directory_invalid");
    const directory = path.join(root, ".crdd", "lock");
    if (!observeDirectoryChain(directory, true))
      throw new Error("project_operation_record_directory_invalid");
    const lockPath = path.join(directory, `document-model.${kind}.${id}.lock`);
    const acquired = acquireLock({
      directory,
      name: path.basename(lockPath),
      identity: `project-record:${kind}:${id}`,
    });
    if (acquired.status === "blocked") {
      if (acquired.reason === "lock_exists") return null;
      throw new Error("project_operation_record_lock_acquisition_failed", {
        cause: acquired,
      });
    }
    let outcome: { failed: false; value: T } | { failed: true; error: unknown };
    try {
      outcome = { failed: false, value: operation() };
    } catch (error) {
      outcome = { failed: true, error };
    }
    const cleanupFailures: unknown[] = [];
    if (!acquired.lock.release())
      cleanupFailures.push(
        new Error("project_operation_record_lock_release_failed"),
      );
    if (cleanupFailures.length > 0)
      throw new AggregateError(
        cleanupFailures,
        "project_operation_record_lock_cleanup_failed",
        outcome.failed ? { cause: outcome.error } : undefined,
      );
    if (outcome.failed) throw outcome.error;
    return outcome.value;
  };

  const blocked = (
    reason: TopicMeetingWriteResult["reason"],
    record: ProjectOperationRecord | null,
    relationPaths: readonly string[] = [],
  ): TopicMeetingWriteResult =>
    Object.freeze({
      status: "blocked" as const,
      reason,
      record,
      relationPaths: Object.freeze([...relationPaths]),
      filesystemEffectCount: 0 as const,
    });

  const publish = (
    kind: ProjectOperationRecordKind,
    record: ProjectOperationRecord,
    markdown: string,
  ) => {
    const target = location(kind, recordId(record));
    if (!observeDirectoryChain(target.directory, true))
      throw new Error("project_operation_record_directory_invalid");
    const temporary = path.join(
      target.directory,
      `.${path.basename(target.file)}.${process.pid}.${Date.now()}.tmp`,
    );
    const descriptor = openSync(temporary, "wx");
    let failed = false;
    let primaryFailure: unknown;
    const cleanupFailures: unknown[] = [];
    try {
      beforeWrite?.("stage");
      writeFileSync(descriptor, markdown, { encoding: "utf8" });
    } catch (error) {
      failed = true;
      primaryFailure = error;
    }
    try {
      closeSync(descriptor);
    } catch (error) {
      if (failed) cleanupFailures.push(error);
      else {
        failed = true;
        primaryFailure = error;
      }
    }
    if (!failed) {
      try {
        if (!observeDirectoryChain(target.directory))
          throw new Error("project_operation_record_directory_invalid");
        beforeWrite?.("publish");
        renameSync(temporary, target.file);
      } catch (error) {
        failed = true;
        primaryFailure = error;
      }
    }
    if (failed) {
      try {
        if (!observeDirectoryChain(target.directory))
          throw new Error("project_operation_record_directory_invalid");
        unlinkSync(temporary);
      } catch (cleanupError) {
        if (
          typeof cleanupError !== "object" ||
          cleanupError === null ||
          !("code" in cleanupError) ||
          cleanupError.code !== "ENOENT"
        )
          cleanupFailures.push(cleanupError);
      }
      if (cleanupFailures.length > 0)
        throw new AggregateError(
          cleanupFailures,
          "project_operation_record_publish_cleanup_failed",
          { cause: primaryFailure },
        );
      throw primaryFailure;
    }
    if (readDocument(kind, recordId(record), { record, markdown }) === null)
      throw new Error("project_operation_record_readback_missing");
  };

  return Object.freeze({
    get: read,
    getDocument: (kind, id) => readDocument(kind, id),
    list: (kind, include) => {
      const contract = KIND_CONTRACT[kind];
      const rootDirectory = path.join(root, contract.directory);
      if (!observeDirectoryChain(rootDirectory))
        return Object.freeze({
          status: "not_configured" as const,
          records: Object.freeze([]),
        });
      const records = readdirSync(rootDirectory, { withFileTypes: true })
        .filter(
          (entry) =>
            entry.isDirectory() || recordIdPatterns[kind].test(entry.name),
        )
        .flatMap((entry) => {
          const document = readDocument(kind, entry.name);
          return document &&
            (include === undefined || include(entry.name, document))
            ? [document.record]
            : [];
        })
        .sort((left, right) => recordId(left).localeCompare(recordId(right)));
      return Object.freeze({
        status: "available" as const,
        records: Object.freeze(records),
      });
    },
    hasChange: (id) => {
      if (!recordIdPatterns.change.test(id))
        throw new Error("project_operation_change_id_invalid");
      const file = path.resolve(root, "99_Roadmap", "Changes", id, "change.md");
      if (!file.startsWith(`${root}${path.sep}`))
        throw new Error("project_operation_record_path_invalid");
      if (!observeDirectoryChain(path.dirname(file))) return false;
      let metadata: Stats;
      try {
        metadata = lstatSync(file);
      } catch (error) {
        if (
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          error.code === "ENOENT"
        )
          return false;
        throw error;
      }
      if (metadata.isSymbolicLink())
        throw new Error("project_operation_record_symlink_rejected");
      if (!metadata.isFile())
        throw new Error("project_operation_record_path_invalid");
      return true;
    },
    create: (kind, markdown) => {
      const record = parseRecord(kind, markdown, expectedProjectId);
      const id = recordId(record);
      if (record.revision !== 1)
        return blocked("record_revision_conflict", record);
      const result = withRecordLock(kind, id, () => {
        if (read(kind, id) !== null)
          return blocked("record_already_exists", record);
        publish(kind, record, markdown);
        return Object.freeze({
          status: "completed" as const,
          reason: "record_created" as const,
          record,
          relationPaths: Object.freeze([]),
          filesystemEffectCount: 1 as const,
        });
      });
      return result ?? blocked("record_revision_conflict", record);
    },
    update: (kind, id, expectedRevision, markdown) => {
      const next = parseRecord(kind, markdown, expectedProjectId);
      const result = withRecordLock(kind, id, () => {
        const current = read(kind, id);
        if (current === null) return blocked("record_not_found", null);
        if (current.revision !== expectedRevision)
          return blocked("record_revision_conflict", current);
        if (
          recordId(next) !== id ||
          next.projectId !== current.projectId ||
          next.revision !== expectedRevision + 1
        )
          return blocked("record_identity_changed", current);
        publish(kind, next, markdown);
        return Object.freeze({
          status: "completed" as const,
          reason: "record_updated" as const,
          record: next,
          relationPaths: Object.freeze([]),
          filesystemEffectCount: 1 as const,
        });
      });
      return result ?? blocked("record_revision_conflict", read(kind, id));
    },
    updateCurrent: (kind, id, change, replaceRevision = false) => {
      const result = withRecordLock(kind, id, () => {
        const current = readDocument(kind, id);
        if (!current) return blocked("record_not_found", null);
        const candidate = change(current);
        if ("reason" in candidate)
          return blocked(candidate.reason, current.record);
        const markdown = replaceRevision
          ? candidate.markdown.replace(
              /^改訂:[^\r\n]*/mu,
              `改訂: \`${current.record.revision + 1}\``,
            )
          : candidate.markdown;
        const next = parseRecord(kind, markdown, expectedProjectId);
        if (
          recordId(next) !== id ||
          next.projectId !== current.record.projectId ||
          next.revision !== current.record.revision + 1
        )
          return blocked("record_identity_changed", current.record);
        publish(kind, next, markdown);
        return Object.freeze({
          status: "completed" as const,
          reason: "record_updated" as const,
          record: next,
          relationPaths: Object.freeze([]),
          filesystemEffectCount: 1 as const,
        });
      });
      return result ?? blocked("record_revision_conflict", read(kind, id));
    },
    inspectDeletion: (kind, id) =>
      Object.freeze({
        record: read(kind, id),
        relationPaths: relations(kind, id),
      }),
    delete: ({ kind, id }) => {
      const result = withRecordLock(kind, id, () => {
        const current = read(kind, id);
        if (current === null) return blocked("record_not_found", null);
        const relationPaths = relations(kind, id);
        if (relationPaths.length > 0)
          return blocked(
            "record_relations_require_resolution",
            current,
            relationPaths,
          );
        const target = location(kind, id);
        if (!observeDirectoryChain(target.directory))
          throw new Error("project_operation_record_directory_invalid");
        beforeWrite?.("publish");
        unlinkSync(target.file);
        rmdirSync(target.directory);
        return Object.freeze({
          status: "completed" as const,
          reason: "record_deleted" as const,
          record: current,
          relationPaths: Object.freeze([]),
          filesystemEffectCount: 1 as const,
        });
      });
      return result ?? blocked("record_revision_conflict", read(kind, id));
    },
  });
}
