/**
 * Topic／Meetingの検索・更新操作。
 *
 * @packageDocumentation
 * @responsibility 一覧のCursor PaginationとCRUD Commandを、MCP／Workbenchに依存しない形で提供する。
 * @trace ARCH-000006
 * @boundary Project OperationのRepository Portと利用者入口Adapterの境界。
 * @effect 書込みCommandだけが注入されたRepository PortのEffectを発行する。
 * @security Repository RootやFilesystem Pathを公開結果へ含めない。
 */

import {
  recordIdNumberSource,
  recordIdPatterns,
  recordIdSources,
} from "../artifact/id.ts";
import { applyMeetingOutcomeTreatment } from "../meeting/update.ts";
import { applyTopicPromotion } from "../topic/update.ts";
import type {
  MeetingOutcomeCommandResult,
  ProjectOperationRecord,
  ProjectOperationRecordKind,
  TopicMeetingAccess,
  TopicMeetingDocument,
  TopicMeetingListQuery,
  TopicMeetingOperations,
  TopicMeetingPage,
  TopicMeetingRelation,
  TopicMeetingRepository,
  TopicPromotionCommandResult,
} from "./types.ts";

const recordIdAlternatives = Object.values(recordIdSources).join("|");
const recordMentions = new RegExp(`\\b(?:${recordIdAlternatives})\\b`, "gu");

/** 一覧の値制約。通信側も同じ語彙・書式を公開できる。 @trace ARCH-000006 */
export const recordListQueryConstraints = Object.freeze({
  topic: Object.freeze({
    states: Object.freeze(["open", "waiting", "promoted", "closed"]),
    sorts: Object.freeze(["id_asc", "title_asc", "state_asc"]),
  }),
  meeting: Object.freeze({
    states: Object.freeze(["recorded", "closed", "corrected"]),
    sorts: Object.freeze(["id_asc", "title_asc", "state_asc", "occurred_desc"]),
  }),
  relatedId: new RegExp(
    `^\\s*(?:${recordIdAlternatives}|(?:REQ|UX|IA|UI|SPEC|ARCH|QA)-${recordIdNumberSource})\\s*$`,
    "u",
  ),
  date: /^\d{4}-\d{2}-\d{2}$/u,
});

/** Document Modelが確認した一覧入力不正だけを、内部例外と区別する。 */
class TopicMeetingListInputError extends Error {
  readonly reason:
    | "project_operation_list_query_invalid"
    | "project_operation_list_cursor_invalid"
    | "project_operation_list_limit_invalid";

  constructor(reason: TopicMeetingListInputError["reason"]) {
    super(reason);
    this.reason = reason;
  }
}

/**
 * Topic／Meetingの検索・更新Application境界におけるidentityの処理境界を固定する。
 *
 * @responsibility Topic／Meetingの検索・更新Application境界に必要な入力処理、失敗分類および結果生成を所有する。
 * @trace ARCH-000006
 * @input 宣言された引数だけを受け取る。
 * @returns 宣言された結果型を返す。
 * @precondition 呼出し元が型、IdentityおよびAuthorityの契約を満たす。
 * @postcondition 成功時だけ検証済みの結果を返す。
 * @effect 宣言または注入された依存以外へEffectを発行しない。
 * @failure 不正入力、依存失敗または観測不能を成功へ畳まない。
 * @invariant 入力のIdentity、AuthorityおよびScopeを暗黙に拡張しない。
 * @boundary 呼出し元と本Moduleの局所責務境界。
 * @security 秘密値と未許可情報を出力またはlogへ追加しない。
 * @concurrency 共有状態は宣言された所有者とlifecycleに従う。
 */

function identity(record: ProjectOperationRecord): string {
  return "topicId" in record ? record.topicId : record.meetingId;
}

/**
 * 一覧条件を検証して安定した比較用Snapshotへ変換する。
 *
 * @responsibility 種別別の許可条件、文字数、状態、日付およびSortをEffect前に検証する。
 * @trace ARCH-000006
 * @input kindと未信頼Query候補を受け取る。
 * @returns Property順序を固定したTopicMeetingListQueryを返す。
 * @precondition kindはtopicまたはmeetingである。
 * @postcondition TopicへMeeting限定条件を残さず、文字列をtrimした不変値を返す。
 * @effect N/A: 入力値を検証・正規化するだけである。
 * @failure 不正条件はproject_operation_list_query_invalidで拒否する。
 * @invariant 空文字を有効Filterとして保持しない。
 * @boundary Consumer入力とProject Operation Collection Queryの境界。
 * @security 任意正規表現、Pathまたは式を受理しない。
 * @concurrency N/A: 共有状態を持たない同期処理である。
 */
function normalizeQuery(
  kind: ProjectOperationRecordKind,
  query: TopicMeetingListQuery | undefined,
): TopicMeetingListQuery {
  const text = query?.query?.trim();
  const owner = query?.owner?.trim();
  const relation = query?.relation?.trim();
  if (
    relation !== undefined &&
    !recordListQueryConstraints.relatedId.test(relation)
  )
    throw new TopicMeetingListInputError(
      "project_operation_list_query_invalid",
    );
  const { states: allowedStates, sorts: allowedSorts } =
    recordListQueryConstraints[kind];
  const states = Object.freeze(
    [...new Set(query?.states ?? [])].sort((left, right) =>
      left.localeCompare(right),
    ),
  );
  if (!states.every((state) => allowedStates.includes(state)))
    throw new TopicMeetingListInputError(
      "project_operation_list_query_invalid",
    );
  const { date } = recordListQueryConstraints;
  if (
    kind === "topic" &&
    (query?.occurredFrom !== undefined ||
      query?.occurredTo !== undefined ||
      query?.pendingOnly !== undefined)
  )
    throw new TopicMeetingListInputError(
      "project_operation_list_query_invalid",
    );
  if (
    (query?.occurredFrom !== undefined && !date.test(query.occurredFrom)) ||
    (query?.occurredTo !== undefined && !date.test(query.occurredTo)) ||
    (query?.occurredFrom !== undefined &&
      query.occurredTo !== undefined &&
      query.occurredFrom > query.occurredTo)
  )
    throw new TopicMeetingListInputError(
      "project_operation_list_query_invalid",
    );
  const sort = query?.sort ?? (kind === "meeting" ? "occurred_desc" : "id_asc");
  if (!allowedSorts.includes(sort))
    throw new TopicMeetingListInputError(
      "project_operation_list_query_invalid",
    );
  return Object.freeze({
    ...(text ? { query: text } : {}),
    ...(states.length > 0 ? { states } : {}),
    ...(owner ? { owner } : {}),
    ...(relation ? { relation } : {}),
    ...(query?.occurredFrom === undefined
      ? {}
      : { occurredFrom: query.occurredFrom }),
    ...(query?.occurredTo === undefined
      ? {}
      : { occurredTo: query.occurredTo }),
    ...(query?.pendingOnly === undefined
      ? {}
      : { pendingOnly: query.pendingOnly }),
    sort,
  });
}

/**
 * 一覧Recordが指定条件を満たすか判定する。
 *
 * @responsibility Record MetadataとCanonical Markdown Relationを同じ条件集合で絞り込む。
 * @trace ARCH-000006
 * @input kind、record、Canonical Markdownおよび正規化済みQueryを受け取る。
 * @returns 全条件を満たす場合trueを返す。
 * @precondition documentはrecordと同じIdentityの現在Revisionである。
 * @postcondition 未指定条件は判定へ影響しない。
 * @effect N/A: Snapshotを読むだけである。
 * @failure N/A: 入力契約内では真偽値を返す。
 * @invariant RelationはCanonical Markdown内の安定ID一致だけで判定する。
 * @boundary Repository Record／DocumentとCollection Queryの境界。
 * @security Queryを正規表現またはMarkupとして実行しない。
 * @concurrency 一回のRepository list Snapshot内で同期評価する。
 */
function matchesQuery(
  kind: ProjectOperationRecordKind,
  record: ProjectOperationRecord,
  markdown: string,
  query: TopicMeetingListQuery,
): boolean {
  const candidate = [
    identity(record),
    record.title,
    record.summary,
    record.owner,
  ]
    .join("\n")
    .toLocaleLowerCase("ja");
  if (
    query.query !== undefined &&
    !candidate.includes(query.query.toLocaleLowerCase("ja"))
  )
    return false;
  if (query.states !== undefined && !query.states.includes(record.state))
    return false;
  if (query.owner !== undefined && record.owner !== query.owner) return false;
  if (
    query.relation !== undefined &&
    !markdown.includes(`\`${query.relation}\``) &&
    !markdown.includes(query.relation)
  )
    return false;
  if (kind === "meeting" && "meetingId" in record) {
    const date = record.occurredAt.slice(0, 10);
    if (query.occurredFrom !== undefined && date < query.occurredFrom)
      return false;
    if (query.occurredTo !== undefined && date > query.occurredTo) return false;
    if (query.pendingOnly === true && record.pendingOutcomeCount === 0)
      return false;
  }
  return true;
}

/**
 * RecordのSort Keyを取得する。
 *
 * @responsibility 許可した並び順を安定Identity付きの比較Keyへ変換する。
 * @trace ARCH-000006
 * @input recordと正規化済みsortを受け取る。
 * @returns 比較用文字列を返す。
 * @precondition sortはkindに許可された値である。
 * @postcondition 同じ主KeyはIdentityで一意に並べられる。
 * @effect N/A: 値を読むだけである。
 * @failure N/A: 許可済みsortは必ずKeyを持つ。
 * @invariant occurred_desc以外は昇順比較に使う。
 * @boundary Project Operation RecordとCollection順序の境界。
 * @security N/A: 公開Record Metadataだけを扱う。
 * @concurrency N/A: 共有状態を持たない同期処理である。
 */
function sortKey(record: ProjectOperationRecord, sort: string): string {
  if (sort === "title_asc") return record.title.toLocaleLowerCase("ja");
  if (sort === "state_asc") return record.state;
  if (sort === "occurred_desc" && "meetingId" in record)
    return record.occurredAt;
  return identity(record);
}

/**
 * Topic／Meetingの検索・更新Application境界で使用するCollectionCursorの構造を固定する。
 *
 * @responsibility Topic／Meetingの検索・更新Application境界が受け渡す値、状態および制約を一つの型契約として保持する。
 * @trace ARCH-000006
 * @shape 宣言されたPropertyだけを持つ閉じた型として扱う。
 * @invariant Identity、状態およびAuthorityを暗黙に読み替えない。
 * @boundary 本ModuleとConsumerの型境界。
 * @security 秘密値または未許可のPathを公開値へ追加しない。
 * @compatibility 変更時は全Consumer、Schemaおよび契約試験を同時更新する。
 */

type CollectionCursor = readonly [string, string, string, string];

/**
 * Filter付き一覧の継続位置を符号化する。
 *
 * @responsibility Sort、主Key、IdentityおよびQuery Snapshotを不透明Cursorへ結合する。
 * @trace ARCH-000006
 * @input record、sortおよびquerySignatureを受け取る。
 * @returns URL安全なCursorを返す。
 * @precondition recordは現在Pageの最後の要素である。
 * @postcondition Cursor再利用時にFilter／Sort変更を検出できる。
 * @effect N/A: 固定JSONを符号化するだけである。
 * @failure N/A: 検証済み値だけを入力とする。
 * @invariant Filesystem Pathまたは本文をCursorへ含めない。
 * @boundary Project Operation CollectionとConsumer継続Requestの境界。
 * @security 公開MetadataとQuery Signatureだけを含む。
 * @concurrency N/A: 共有状態を持たない同期処理である。
 */
function encodeCursor(
  record: ProjectOperationRecord,
  sort: string,
  querySignature: string,
): string {
  return Buffer.from(
    JSON.stringify([
      sort,
      sortKey(record, sort),
      identity(record),
      querySignature,
    ]),
    "utf8",
  ).toString("base64url");
}

/**
 * 不透明Cursorを現在Queryの継続位置として検証する。
 *
 * @responsibility Cursorの構造、長さ、SortおよびQuery Signature一致をEffect前に検証する。
 * @trace ARCH-000006
 * @input cursor、sortおよびquerySignatureを受け取る。
 * @returns 検証済みCollectionCursorを返す。
 * @precondition cursorはBrowser／MCP由来の未信頼文字列である。
 * @postcondition 現在Queryへだけ再利用できる四要素Cursorを返す。
 * @effect N/A: 文字列を解析するだけである。
 * @failure 不正または別QueryのCursorを拒否する。
 * @invariant Cursor変更から条件を推測・補正しない。
 * @boundary Consumer CursorとProject Operation Collection Queryの境界。
 * @security CursorをPathまたは任意Objectとして解釈しない。
 * @concurrency N/A: 共有状態を持たない同期処理である。
 */
function decodeCursor(
  cursor: string,
  sort: string,
  querySignature: string,
): CollectionCursor {
  if (cursor.length === 0)
    throw new TopicMeetingListInputError(
      "project_operation_list_cursor_invalid",
    );
  let value: unknown;
  try {
    value = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
  } catch {
    throw new TopicMeetingListInputError(
      "project_operation_list_cursor_invalid",
    );
  }
  if (
    !Array.isArray(value) ||
    value.length !== 4 ||
    !value.every((entry) => typeof entry === "string") ||
    value[0] !== sort ||
    value[3] !== querySignature
  )
    throw new TopicMeetingListInputError(
      "project_operation_list_cursor_invalid",
    );
  return Object.freeze(value as string[]) as CollectionCursor;
}

/**
 * 一覧入力をRepository解決・読取り前に検証する。
 * @responsibility 既存の条件正規化とCursor検査を各利用側で共用する。
 * @trace ARCH-000006
 * @input kind: 呼出し元が固定した種別、input: 一覧条件。
 * @returns N/A: 有効入力では正常終了する。
 * @precondition 入力のProperty型は呼出し元が検査済みである。
 * @postcondition limit、種別固有条件、CursorとQueryの結合が成立する。
 * @effect N/A: 入力値の純粋検査だけである。
 * @failure 既存の一覧入力エラーを返し、条件を推測で補正しない。
 * @invariant 正規化とCursorの意味は既存の単一実装を使用する。
 * @boundary 入力検査とRepository解決・読取りの境界。
 * @security CursorをPathや実行命令として使用しない。
 * @concurrency N/A: 共有状態を持たない。
 */
export function validateTopicMeetingListInput(
  kind: ProjectOperationRecordKind,
  input: Omit<Parameters<TopicMeetingOperations["list"]>[0], "kind">,
): void {
  const { cursor, limit = 20, query } = input;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100)
    throw new TopicMeetingListInputError(
      "project_operation_list_limit_invalid",
    );
  const normalized = normalizeQuery(kind, query);
  if (cursor !== undefined) {
    const legacy = recordIdPatterns[kind];
    if (!(legacy.test(cursor) && query === undefined))
      decodeCursor(
        cursor,
        normalized.sort ?? "id_asc",
        JSON.stringify(normalized),
      );
  }
}

/**
 * Topic／Meeting Repositoryを共通Applicationへ接続する。
 *
 * @responsibility 全入口で同じPagination、改訂競合および削除確認を使用させる。
 * @trace ARCH-000006
 * @input repositoryに検証済みRepository Rootへ接続済みのCRUD Portを受け取る。
 * @returns Topic／Meetingの共通Application Portを返す。
 * @precondition repositoryは一つのRepository境界だけを所有する。
 * @postcondition 一覧はID昇順で最大limit件を返し、続きがある場合だけnextCursorを返す。
 * @effect create、update、deleteだけがRepository PortのEffectを発行する。
 * @failure Cursor、limitまたはID不正をEffect 0のErrorとして拒否する。
 * @invariant Cursorは最後に返した安定IDであり、Offsetを永続Identityとして扱わない。
 * @boundary Project Operation ApplicationとRepository Portの境界。
 * @security 任意Path、Cascade Deleteまたは確認省略を追加しない。
 * @concurrency RevisionとRecord LockはRepository Portの契約を維持する。
 */
export function createTopicMeetingOperations(
  repository: TopicMeetingRepository,
): TopicMeetingOperations {
  /**
   * 現在RepositoryにRelation対象が存在するか確認する。
   *
   * @responsibility Topic、MeetingおよびCHGの異なる保存境界を一つの存在確認へ縮約する。
   * @trace ARCH-000006
   * @input kindに対象種別、idに安定IDを受け取る。
   * @returns 現在RepositoryにCanonical対象が存在する場合trueを返す。
   * @precondition kindとidは解析済みRelationから得た値である。
   * @postcondition 対象本文やFilesystem Pathを公開しない。
   * @effect N/A: Repositoryの現在Snapshotを読取るだけである。
   * @failure N/A: 不在をfalseとして返す。
   * @invariant 別Repositoryの存在を推測しない。
   * @boundary Project Operation ApplicationとRepository内Owner Artifactの境界。
   * @security 存在判定はApplicationを取得済みの利用側だけへ公開する。
   * @concurrency 呼出しごとにRepositoryの現在Snapshotを確認する。
   */
  const hasRelationTarget = (
    kind: TopicMeetingRelation["kind"],
    id: string,
  ): boolean =>
    kind === "change"
      ? repository.hasChange(id)
      : repository.get(kind, id) !== null;
  const relationsFor = (document: TopicMeetingDocument) => {
    const ownId = identity(document.record);
    const relationIds = [
      ...new Set(
        [...document.markdown.matchAll(recordMentions)]
          .map((match) => match[0])
          .filter((relationId) => relationId !== ownId),
      ),
    ].sort();
    return Object.freeze(
      relationIds.map((relationId): TopicMeetingRelation => {
        const relationKind = relationId.startsWith("TOPIC-")
          ? ("topic" as const)
          : relationId.startsWith("MTG-")
            ? ("meeting" as const)
            : ("change" as const);
        const isAvailable = hasRelationTarget(relationKind, relationId);
        return Object.freeze({
          id: relationId,
          kind: relationKind,
          state: isAvailable ? ("available" as const) : ("not_found" as const),
        });
      }),
    );
  };
  return Object.freeze({
    list: ({ kind, cursor, limit = 20, query }) => {
      validateTopicMeetingListInput(kind, {
        ...(cursor === undefined ? {} : { cursor }),
        limit,
        ...(query === undefined ? {} : { query }),
      });
      const normalized = normalizeQuery(kind, query);
      const sort = normalized.sort ?? "id_asc";
      const signature = JSON.stringify(normalized);
      const displaced = new Set<ProjectOperationRecord>();
      const result = repository.list(
        kind,
        (directoryId, { record, markdown }) => {
          if (directoryId === identity(record))
            return matchesQuery(kind, record, markdown, normalized);
          displaced.add(record);
          return true;
        },
      );
      const filteredRecords = result.records
        .filter((record) => {
          // 配置名と本文IDが異なる場合だけ、列挙後に従来の本文IDによる照会を行う。
          if (!displaced.has(record)) return true;
          const document = repository.getDocument(kind, identity(record));
          return (
            document !== null &&
            matchesQuery(kind, record, document.markdown, normalized)
          );
        })
        .sort((left, right) => {
          const keyOrder = sortKey(left, sort).localeCompare(
            sortKey(right, sort),
          );
          const stable =
            keyOrder || identity(left).localeCompare(identity(right));
          return sort === "occurred_desc" ? -stable : stable;
        });
      let remainingRecords = filteredRecords;
      if (cursor !== undefined) {
        const legacy = recordIdPatterns[kind];
        if (legacy.test(cursor) && query === undefined) {
          remainingRecords = filteredRecords.filter(
            (record) => identity(record) > cursor,
          );
        } else {
          const decoded = decodeCursor(cursor, sort, signature);
          remainingRecords = filteredRecords.filter((record) => {
            const keyOrder = sortKey(record, sort).localeCompare(decoded[1]);
            const stable =
              keyOrder || identity(record).localeCompare(decoded[2]);
            return sort === "occurred_desc" ? stable < 0 : stable > 0;
          });
        }
      }
      const records = Object.freeze(remainingRecords.slice(0, limit));
      return Object.freeze({
        status: result.status,
        records,
        nextCursor:
          remainingRecords.length > records.length && records.length > 0
            ? query === undefined && sort === "id_asc"
              ? identity(records.at(-1) as ProjectOperationRecord)
              : encodeCursor(
                  records.at(-1) as ProjectOperationRecord,
                  sort,
                  signature,
                )
            : null,
      });
    },
    get: (kind, id) => repository.get(kind, id),
    getDocument: (kind, id) => repository.getDocument(kind, id),
    getDocumentWithRelations: (kind, id) => {
      const document = repository.getDocument(kind, id);
      return document === null
        ? null
        : Object.freeze({ document, relations: relationsFor(document) });
    },
    relations: (kind, id) => {
      const document = repository.getDocument(kind, id);
      return document === null ? Object.freeze([]) : relationsFor(document);
    },
    hasRelationTarget,
    create: (kind, markdown) => repository.create(kind, markdown),
    update: ({ kind, id, expectedRevision, markdown }) =>
      expectedRevision === undefined
        ? repository.updateCurrent(kind, id, () => ({ markdown }), true)
        : repository.update(kind, id, expectedRevision, markdown),
    inspectDeletion: (kind, id) => repository.inspectDeletion(kind, id),
    delete: (input) => repository.delete(input),
    promoteTopic: (input) => {
      let refused: TopicPromotionCommandResult["reason"] | undefined;
      const updated = repository.updateCurrent(
        "topic",
        input.topicId,
        (current) => {
          if (
            input.expectedRevision !== undefined &&
            current.record.revision !== input.expectedRevision
          )
            return { reason: "record_revision_conflict" };
          if (!repository.hasChange(input.changeId)) {
            refused = "topic_promotion_target_not_found";
            return { reason: "record_not_found" };
          }
          try {
            return {
              markdown: applyTopicPromotion(current.markdown, {
                changeId: input.changeId,
                reason: input.reason,
                remainingResponsibility: input.remainingResponsibility,
              }),
            };
          } catch {
            return { reason: "record_identity_changed" };
          }
        },
      );
      return Object.freeze({
        status: updated.status,
        reason:
          updated.status === "completed"
            ? ("topic_promoted" as const)
            : (refused ??
              (updated.reason === "record_revision_conflict" ||
              updated.reason === "record_not_found"
                ? updated.reason
                : ("topic_promotion_invalid" as const))),
        record: updated.record,
        filesystemEffectCount: updated.filesystemEffectCount,
      });
    },
    treatMeetingOutcome: (input) => {
      let refused: MeetingOutcomeCommandResult["reason"] | undefined;
      const blocked = (reason: MeetingOutcomeCommandResult["reason"]) => {
        refused = reason;
        return { reason: "record_identity_changed" as const };
      };
      const updated = repository.updateCurrent(
        "meeting",
        input.meetingId,
        (current) => {
          if (
            input.expectedRevision !== undefined &&
            current.record.revision !== input.expectedRevision
          )
            return { reason: "record_revision_conflict" };

          const isTargetAllowed =
            (input.disposition === "completed" ||
              input.disposition === "rejected") &&
            input.target.kind === "none"
              ? true
              : input.disposition === "transferred" &&
                  ["topic", "owner"].includes(input.target.kind)
                ? true
                : input.disposition === "promoted" &&
                  ["change", "owner"].includes(input.target.kind);
          if (!isTargetAllowed)
            return blocked("meeting_outcome_target_invalid");
          if (input.target.kind === "topic") {
            const target = repository.get("topic", input.target.reference);
            if (target === null)
              return blocked("meeting_outcome_target_not_found");
            if (target.projectId !== current.record.projectId)
              return blocked("meeting_outcome_target_project_mismatch");
          }
          if (
            input.target.kind === "change" &&
            !repository.hasChange(input.target.reference)
          )
            return blocked("meeting_outcome_target_not_found");

          try {
            return {
              markdown: applyMeetingOutcomeTreatment(current.markdown, {
                outcomeId: input.outcomeId,
                disposition: input.disposition,
                owner: input.owner,
                reviewTrigger: input.reviewTrigger,
                targetReference: input.target.reference,
                treatment: input.treatment,
                completionCondition: input.completionCondition,
                result: input.result,
                closeMeeting: input.closeMeeting,
              }),
            };
          } catch {
            return blocked("meeting_outcome_invalid");
          }
        },
      );
      return Object.freeze({
        status: updated.status,
        reason:
          updated.status === "completed"
            ? ("meeting_outcome_treated" as const)
            : (refused ??
              (updated.reason === "record_revision_conflict" ||
              updated.reason === "record_not_found"
                ? updated.reason
                : ("meeting_outcome_invalid" as const))),
        record: updated.record,
        filesystemEffectCount: updated.filesystemEffectCount,
      });
    },
  });
}

/**
 * 一覧入力の受付から現在の操作対象解決と取得までを完了する。
 * @responsibility 不正入力と取消は対象解決前に拒否し、解決後にも取消を確認する。
 * @trace ARCH-000006
 * @input input: 種別と一覧条件。resolveAccess: 呼出し側が所有する今回要求の認可済み対象解決。
 * @returns 正常なPage、入力拒否、取消、非開示の対象未取得を区別する。
 * @effect 許可された一回の対象解決と一回の一覧取得。操作間キャッシュなし。
 * @failure 入力検査以外の例外は呼出し元へ伝播し、入力不正へ畳まない。
 */
export function readTopicMeetingList(
  input: Parameters<TopicMeetingOperations["list"]>[0],
  resolveAccess: () => TopicMeetingAccess | null,
  signal?: AbortSignal,
): TopicMeetingListReadResult;
export function readTopicMeetingList(
  input: Parameters<TopicMeetingOperations["list"]>[0],
  resolveAccess: { resolve: () => Promise<TopicMeetingAccess | null> },
  signal?: AbortSignal,
): Promise<TopicMeetingListReadResult>;
export function readTopicMeetingList(
  input: Parameters<TopicMeetingOperations["list"]>[0],
  resolveAccess:
    | (() => TopicMeetingAccess | null)
    | { resolve: () => Promise<TopicMeetingAccess | null> },
  signal?: AbortSignal,
): TopicMeetingListReadResult | Promise<TopicMeetingListReadResult> {
  const { kind, ...conditions } = input;
  const finish = (result: TopicMeetingListReadResult) =>
    typeof resolveAccess === "function" ? result : Promise.resolve(result);
  try {
    if (kind !== "topic" && kind !== "meeting")
      return finish({ status: "invalid", page: null });
    validateTopicMeetingListInput(kind, conditions);
  } catch {
    return finish({ status: "invalid", page: null });
  }
  if (signal?.aborted) return finish({ status: "cancelled", page: null });
  const read = (
    access: TopicMeetingAccess | null,
    accepted = conditions,
  ): TopicMeetingListReadResult => {
    if (signal?.aborted) return { status: "cancelled", page: null };
    if (access === null) return { status: "unavailable", page: null };
    try {
      return { status: "complete", page: access[kind].list(accepted) };
    } catch (error) {
      if (error instanceof TopicMeetingListInputError)
        return { status: "invalid", page: null };
      throw error;
    }
  };
  if (typeof resolveAccess === "function") return read(resolveAccess());

  const query = conditions.query;
  const accepted = query
    ? {
        ...conditions,
        query: {
          ...query,
          ...(query.states ? { states: [...query.states] } : {}),
        },
      }
    : conditions;
  return resolveAccess.resolve().then((access) => read(access, accepted));
}

/** 一覧受付の完了結果。取消・入力不正・対象拒否を同じ状態にしない。 */
export type TopicMeetingListReadResult =
  | Readonly<{ status: "complete"; page: TopicMeetingPage }>
  | Readonly<{ status: "invalid" | "cancelled" | "unavailable"; page: null }>;
