/**
 * Topic・Meetingの対象照合と記録操作の認可を共有する。
 * @responsibility 現在の許可集合を関連文書の読取りと書込み時の再確認に結び、書込み後の不明を区別する。
 * @trace ARCH-000006
 * @trace ARCH-000012
 * @boundary 各通信の受付とDocument ModelのTopic／Meeting操作。
 */

import { waitForWorkTimer } from "@qual-lab/crdd-execution-model";

import type {
  AuthorizedRepository,
  FilesystemStoreRoot,
} from "@qual-lab/crdd-access-management";
import {
  createMeetingOperations,
  createTopicOperations,
  federateTopicMeetingRelations,
  type MeetingOutcomeCommandResult,
  type ProjectOperationRecord,
  type ProjectOperationRecordKind,
  readRepositoryProjectContext,
  readTopicMeetingList,
  type RepositoryProjectContext,
  type TopicMeetingAccess,
  type TopicMeetingListQuery,
  type TopicMeetingListReadResult,
  type TopicMeetingRelation,
  type TopicMeetingWriteResult,
  type TopicPromotionCommandResult,
} from "@qual-lab/crdd-document-model";
import {
  observeAuthorizedManifest,
  resolveSharedRepositories,
  type SharedAccessSession,
  type SharedRepositoryAccess,
} from "../session/access.ts";
import { executeMeetingAction, type MeetingTreatment } from "./meeting.ts";
import { readLocalManifestBinding } from "./scope.ts";
import { executeTopicAction, type TopicPromotionAction } from "./topic.ts";

/** TopicとMeetingが共用する種別確定済みの書込み入力。 @trace ARCH-000006 */
export type RecordWriteCommand =
  | Readonly<{
      operation: "create";
      input: Parameters<TopicMeetingAccess["topic"]["create"]>[0];
    }>
  | Readonly<{
      operation: "update";
      input: Parameters<TopicMeetingAccess["topic"]["update"]>[0];
    }>
  | Readonly<{
      operation: "delete";
      input: Parameters<TopicMeetingAccess["topic"]["delete"]>[0];
    }>;

export type RecordAction =
  | { kind: ProjectOperationRecordKind; command: RecordWriteCommand }
  | { kind: "topic"; command: TopicPromotionAction }
  | { kind: "meeting"; command: MeetingTreatment };
type RecordReadAccess = Readonly<{
  access: TopicMeetingAccess;
  repositoryId: string;
  writable: boolean;
  verify?: () => void;
  repositoryOnly?: true;
}>;

type RecordWriteResult =
  | TopicMeetingWriteResult
  | TopicPromotionCommandResult
  | MeetingOutcomeCommandResult
  | {
      status: "unavailable";
      reason: "record_publication_unconfirmed";
      effectState: "unknown";
    }
  | null;

/** 通信が渡す一覧の対象、ページと絞込み。 */
type RecordListInput = {
  kind: ProjectOperationRecordKind;
  cursor?: string;
  limit?: number;
  query?: TopicMeetingListQuery;
};

/** 通信から使う、対象決定済みの記録操作。 @trace ARCH-000012 */
export interface RecordOperations {
  write(action: RecordAction): Promise<RecordWriteResult>;
  list(input: RecordListInput): Promise<TopicMeetingListReadResult>;
  get(
    kind: ProjectOperationRecordKind,
    id: string,
    includeAccess?: boolean,
  ): Promise<RecordReadResult | null>;
}

interface RecordReadResult {
  readonly status: "completed" | "not_found";
  readonly record: ProjectOperationRecord | null;
  readonly markdown: string | null;
  readonly relations: readonly TopicMeetingRelation[];
  readonly repositoryId?: string;
  readonly writable?: boolean;
  readonly relationScope?: "repository";
}

function verifySharedRecordAccess(
  hosted: SharedRepositoryAccess,
  selected: AuthorizedRepository,
) {
  if (observeAuthorizedManifest(selected) !== "current")
    throw new Error("topic_meeting_access_unavailable");
  hosted.assertCurrent([selected]);
}

function createRecordOperations(
  signal: AbortSignal,
  prepare: (
    detail: boolean,
  ) => RecordReadAccess | null | Promise<RecordReadAccess | null>,
  write: RecordOperations["write"],
): RecordOperations {
  return {
    write,
    async list(input: RecordListInput) {
      let verify: (() => void) | undefined;
      const result = await readTopicMeetingList(
        input,
        {
          resolve: async () => {
            const chosen = await prepare(false);
            verify = chosen?.verify;
            return chosen?.access ?? null;
          },
        },
        signal,
      );
      if (result.status === "complete") verify?.();
      return result;
    },
    async get(
      kind: ProjectOperationRecordKind,
      id: string,
      includeAccess = false,
    ) {
      const chosen = await prepare(includeAccess);
      if (!chosen || signal.aborted) return null;
      const observed = chosen.access[kind].getDocumentWithRelations(id);
      const document = observed?.document;
      const result = {
        status: document ? ("completed" as const) : ("not_found" as const),
        record: document?.record ?? null,
        markdown: document?.markdown ?? null,
        relations: observed?.relations ?? [],
        ...(includeAccess && {
          repositoryId: chosen.repositoryId,
          writable: chosen.writable,
        }),
        ...(chosen.repositoryOnly
          ? { relationScope: "repository" as const }
          : {}),
      };
      chosen.verify?.();
      return result;
    },
  };
}

/** 起動リポジトリの既存文書操作だけに接続する。 @trace ARCH-000012 */
export function createLocalRecordOperations(
  root: string,
  repositoryId: string | undefined,
  signal: AbortSignal,
  localContext?: Pick<
    RepositoryProjectContext,
    "projectId" | "repositoryId" | "repositoryRole"
  >,
): RecordOperations {
  const resolve = (readOnlyFallback = false) => {
    if (signal.aborted) return null;
    const manifest = readLocalManifestBinding(root, repositoryId);
    if (
      manifest.status === "missing" &&
      readOnlyFallback &&
      localContext &&
      repositoryId === localContext.repositoryId
    ) {
      const observed = readRepositoryProjectContext(root, localContext);
      if (observed.status !== "completed" || !manifest.isCurrent()) return null;
      return {
        projectId: localContext.projectId,
        repositoryId: localContext.repositoryId,
        writable: false,
        verify() {
          const current = readRepositoryProjectContext(root, localContext);
          if (
            signal.aborted ||
            current.status !== "completed" ||
            current.revision !== observed.revision ||
            !manifest.isCurrent()
          )
            throw new Error("topic_meeting_access_unavailable");
        },
      };
    }
    if (manifest.status !== "ready") return null;
    const verify = () => {
      if (signal.aborted || !manifest.isCurrent())
        throw new Error("topic_meeting_access_unavailable");
    };
    return {
      projectId: manifest.manifest.projectId,
      repositoryId: manifest.manifest.repositoryId,
      writable: true,
      verify,
    };
  };
  return createRecordOperations(
    signal,
    (detail) => {
      const selected = resolve(detail);
      return (
        selected && {
          access: {
            topic: createTopicOperations(root, selected.projectId),
            meeting: createMeetingOperations(root, selected.projectId),
          },
          verify: selected.verify,
          repositoryId: selected.repositoryId,
          writable: selected.writable,
        }
      );
    },
    async (action) => {
      const selected = resolve();
      return selected
        ? writeVerifiedRecord(root, selected.projectId, selected.verify, action)
        : null;
    },
  );
}

/** 指定した共有Repositoryの記録操作を、読み書き別の認可に結び付ける。 */
export function createSharedRecordOperations(
  root: FilesystemStoreRoot,
  session: SharedAccessSession,
  repositoryId: string,
  signal: AbortSignal,
  admittedWrite?: Readonly<{
    ownerRoot: string;
    projectId: string;
    authorize(): boolean;
  }>,
): RecordOperations {
  const prepare = async () => {
    const hosted = await resolveSharedRepositories(
      root,
      session,
      signal,
      repositoryId,
    );
    if (signal.aborted) return null;
    const selected = hosted?.repositories[0];
    if (!hosted || !selected) return null;
    hosted.assertDirectory(selected);
    const access = resolveTopicMeetingAccess(
      [selected],
      repositoryId,
      hosted.signal,
      "topic_meeting_access_unavailable",
    );
    return access
      ? {
          access,
          repositoryId,
          writable: hosted.canWrite(repositoryId),
          repositoryOnly: true as const,
          verify: () => verifySharedRecordAccess(hosted, selected),
        }
      : null;
  };
  return createRecordOperations(signal, prepare, (action) => {
    if (!admittedWrite)
      return executeSharedRecordWrite(
        root,
        session,
        repositoryId,
        signal,
        action,
      );
    const verify = () => {
      if (signal.aborted || !admittedWrite.authorize())
        throw new Error("topic_meeting_access_unavailable");
    };
    return writeVerifiedRecord(
      admittedWrite.ownerRoot,
      admittedWrite.projectId,
      verify,
      action,
    );
  });
}

/**
 * 今回の許可集合から指定先のTopic／Meeting操作を構成する。
 * @responsibility Relationと保存Ownerを同じ認可集合へ結合する。
 * @trace ARCH-000006
 * @trace ARCH-000012
 * @trace ARCH-000013
 * @input 今回AM確認済み集合、明示ID、所有Signal、既存入口の固定拒否理由。
 * @returns 指定先のDomain操作またはnull。
 * @precondition 各入口が現在の許可集合を得て、用途固有の最終確認を行う。
 * @postcondition Relationは同Projectの今回許可対象だけ。
 * @effect 検証済みRootから既存Domain操作を構成する。
 * @failure 取消・Root不明は固定例外。
 * @invariant 操作構成を次要求の認可証明として保持しない。
 * @boundary 今回のAM集合と既存Domain操作。
 * @security Root・資格を公開結果へ渡さない。
 * @concurrency AMを再取得せず同じ短命集合を使う。
 */
export function resolveTopicMeetingAccess(
  repositories: readonly Pick<
    AuthorizedRepository,
    "repositoryId" | "manifest" | "root"
  >[],
  repositoryId: string,
  signal: AbortSignal,
  unavailableReason:
    | "workbench_local_records_unavailable"
    | "topic_meeting_access_unavailable",
): TopicMeetingAccess | null {
  const selected = repositories.find(
    (entry) => entry.repositoryId === repositoryId,
  );
  if (!selected) return null;
  const sources = repositories
    .filter((entry) => entry.manifest.projectId === selected.manifest.projectId)
    .map((entry) => {
      if (signal.aborted) throw new Error(unavailableReason);
      return {
        repositoryId: entry.repositoryId,
        projectId: entry.manifest.projectId,
        application: {
          topic: createTopicOperations(entry.root, entry.manifest.projectId),
          meeting: createMeetingOperations(
            entry.root,
            entry.manifest.projectId,
          ),
        },
      };
    });
  if (signal.aborted) throw new Error(unavailableReason);
  return federateTopicMeetingRelations(repositoryId, sources);
}

/** 正式な文書操作への一度の配送。 */
export function executeRecordWrite(
  access: TopicMeetingAccess,
  { kind, command }: RecordAction,
) {
  if (command.operation === "promote")
    return executeTopicAction(access.topic, command);
  if (command.operation === "treat-outcome")
    return executeMeetingAction(access.meeting, command);
  return kind === "topic"
    ? executeTopicAction(access.topic, command)
    : executeMeetingAction(access.meeting, command);
}

/** 外部照会はLock外。Lock内で行うのはローカルの現在確認だけ。 */
async function executeSharedRecordWrite(
  root: FilesystemStoreRoot,
  session: SharedAccessSession,
  repositoryId: string,
  signal: AbortSignal,
  action: RecordAction,
) {
  const hosted = await resolveSharedRepositories(
    root,
    session,
    signal,
    repositoryId,
    "write",
  );
  if (signal.aborted) return null;
  const selected = hosted?.repositories[0];
  if (!hosted || !selected) return null;
  const verify = () => verifySharedRecordAccess(hosted, selected);
  hosted.assertDirectory(selected);
  return writeVerifiedRecord(
    selected.root,
    selected.manifest.projectId,
    verify,
    action,
  );
}

async function writeVerifiedRecord(
  root: string,
  projectId: string,
  verify: () => void,
  action: RecordAction,
) {
  let publicationAttempted = false;
  const beforeWrite = (phase: "stage" | "publish") => {
    verify();
    if (phase === "publish") publicationAttempted = true;
  };
  try {
    const access = {
      topic: createTopicOperations(root, projectId, beforeWrite),
      meeting: createMeetingOperations(root, projectId, beforeWrite),
    };
    const result = executeRecordWrite(access, action);
    // 同期保存中に到着した切断を受け、現在の認可を再照合してから結果を公開する。
    if (publicationAttempted) await waitForWorkTimer(0);
    verify();
    return result;
  } catch (error) {
    if (!publicationAttempted && !(error instanceof AggregateError))
      throw error;
    // Effect発行後は、認可を失っても無保存や巻戻しとは扱わない。
    return {
      status: "unavailable" as const,
      reason: "record_publication_unconfirmed" as const,
      effectState: "unknown" as const,
    };
  }
}
