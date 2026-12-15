/**
 * 現在Revision・形式と固定Identityの契約・Git読取りを所有する。
 * @responsibility 現在Revision・形式と固定Identityの契約・Git読取りを所有する。
 * @trace ARCH-000002
 */

import { createHash } from "node:crypto";
import path from "node:path";
import { executeGit } from "./execute.ts";
import { inspectGitCommitTree } from "./objects.ts";
import {
  inspectRepositoryGitObjectFormat,
  isEnoent,
  isLooseRefAbsent,
  type RepositoryGitLayout,
  readStableFileBytes,
} from "./layout.ts";
import {
  observeExactRepositoryLayout,
  observeVerifiedRepositoryLayout,
  type Repository,
  resolveVerifiedRepositoryRoot,
} from "./location.ts";

const OBJECT_ID = /^[a-f0-9]{40}$/u;
const SAFE_REF = /^refs\/(?:heads|tags)\/[A-Za-z0-9._/-]{1,1024}$/u;

/**
 * fixed-revisionで使用するFixed Revision Identityの値契約を定義する。
 *
 * @responsibility Fixed Revision IdentityのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000002
 * @shape FixedRevisionIdentityが表すProperty、識別子およびRelationを型として固定する。
 * @invariant FixedRevisionIdentityで宣言した値と責務の対応を維持する。
 * @boundary N/A: FixedRevisionIdentityの宣言は外部境界を開かない。
 * @security N/A: FixedRevisionIdentityはAuthority、秘密値または信頼判断を扱わない。
 * @compatibility FixedRevisionIdentityの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
export type FixedRevisionIdentity = Readonly<{
  status: "observed";
  repositoryIdentity: string;
  repositoryInstanceIdentity: string;
  repositoryForm: "primary" | "linked" | "embedded";
  revisionIdentity: string;
  snapshotIdentity: string;
  objectFormat: "sha1";
  observationComplete: true;
  repositoryPathReported: false;
}>;

/**
 * 同じRepository実体の現在Commit・TreeとIdentityを一度の完成観測として返す。
 * @responsibility 前後の実体・HEADと中央のCommit／Treeを照合し、混在と観測不能を拒否する。
 * @trace ARCH-000002
 * @effect Git管理情報とObjectの有界読取りのみ。書込み・Git Process起動なし。
 * @failure 未Commit、不正原本、欠測Object、途中変更はnull。
 * @security Pathを返さず、観測を操作許可へ昇格しない。
 */
export function readRepositorySnapshot(
  capability: Repository | null,
): FixedRevisionIdentity | null {
  try {
    if (capability === null) return null;
    const initial = observeVerifiedRepositoryLayout(capability);
    if (initial === null) return null;
    const before = readLayoutRevision(initial);
    if (before?.objectFormat !== "sha1") return null;
    const snapshot = inspectGitCommitTree({
      commonDirectory: initial.layout.commonDirectory.realPath,
      revision: before.revisionIdentity,
    });
    const observed = observeVerifiedRepositoryLayout(capability);
    if (observed === null || observed.root !== initial.root) return null;
    const after = readLayoutRevision(observed);
    const final = observeVerifiedRepositoryLayout(capability);
    if (
      snapshot?.status !== "candidate" ||
      snapshot.commit !== before.revisionIdentity ||
      JSON.stringify(before) !== JSON.stringify(after) ||
      final === null ||
      final.root !== initial.root ||
      final.layout.kind !== initial.layout.kind ||
      before.repositoryIdentity !==
        identity("crdd-logical-repository", initial.layout.commonDirectory) ||
      before.repositoryInstanceIdentity !==
        identity("crdd-repository-instance", initial.layout.root) ||
      before.repositoryIdentity !==
        identity("crdd-logical-repository", final.layout.commonDirectory) ||
      before.repositoryInstanceIdentity !==
        identity("crdd-repository-instance", final.layout.root)
    )
      return null;
    return Object.freeze({
      status: "observed",
      ...before,
      objectFormat: before.objectFormat,
      snapshotIdentity: snapshot.tree,
    });
  } catch {
    return null;
  }
}

/**
 * Controlを検証済み値へ復号する。
 *
 * @responsibility Controlの入力形式、復号結果、不正byte列の拒否境界を所有する。
 * @trace ARCH-000002
 * @input bytes: Buffer
 * @returns stringを返す。
 * @precondition 「bytes: Buffer」がdecodeControlの入力契約を満たす。
 * @postcondition decodeControlの責務を完了した結果だけを返す。
 * @effect N/A: decodeControlは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure decodeControlは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant decodeControlは入力から導いた結果以外の共有状態を変更しない。
 * @boundary 外部ProcessまたはTransportとProcess内処理の境界。
 * @security N/A: decodeControlはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: decodeControlは共有非同期状態を持たない同期処理である。
 */
function decodeControl(bytes: Buffer): string {
  const source = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  if (/\0|\r(?!\n)/u.test(source))
    throw new Error("fixed_revision_file_invalid");
  return source.replace(/\r?\n$/u, "");
}

/**
 * Packedを読み取る。
 *
 * @responsibility Packedの読取り元、上限、読取不能時の結果境界を所有する。
 * @trace ARCH-000002
 * @input layout: 観測済みGit配置、ref: string
 * @returns stringを返す。
 * @precondition 「commonDirectory: string、ref: string」がreadPackedの入力契約を満たす。
 * @postcondition readPackedの責務を完了した結果だけを返す。
 * @effect packed-refsを有界で読み取る。書込みは行わない。
 * @failure readPackedは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant readPackedは入力から導いた結果以外の共有状態を変更しない。
 * @boundary 外部ProcessまたはTransportとProcess内処理の境界。
 * @security N/A: readPackedはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: readPackedは共有非同期状態を持たない同期処理である。
 */
function readPacked(layout: RepositoryGitLayout, ref: string): string {
  const matches = decodeControl(
    readStableFileBytes(
      path.join(layout.commonDirectory.realPath, "packed-refs"),
      [layout.commonDirectory],
    ).value,
  )
    .split("\n")
    .filter((line) => !line.startsWith("#") && !line.startsWith("^"))
    .map((line) => line.split(" "))
    .filter((parts) => parts.length === 2 && parts[1] === ref);
  if (matches.length !== 1 || !OBJECT_ID.test(matches[0]?.[0] ?? ""))
    throw new Error("fixed_revision_ref_invalid");
  return matches[0]?.[0] as string;
}

/**
 * Revisionを読み取る。
 *
 * @responsibility Revisionの読取り元、上限、読取不能時の結果境界を所有する。
 * @trace ARCH-000002
 * @input layout: RepositoryGitLayout
 * @returns stringを返す。
 * @precondition 「layout: RepositoryGitLayout」がreadRevisionの入力契約を満たす。
 * @postcondition readRevisionの責務を完了した結果だけを返す。
 * @effect HEADとRefを有界で読み取る。書込みは行わない。
 * @failure readRevisionは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant readRevisionは入力から導いた結果以外の共有状態を変更しない。
 * @boundary 外部ProcessまたはTransportとProcess内処理の境界。
 * @security N/A: readRevisionはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: readRevisionは共有非同期状態を持たない同期処理である。
 */
function readRevision(layout: RepositoryGitLayout): string {
  const head = decodeControl(
    readStableFileBytes(path.join(layout.gitDirectory.realPath, "HEAD"), [
      layout.gitDirectory,
    ]).value,
  );
  if (OBJECT_ID.test(head)) return head;
  if (!head.startsWith("ref: ")) throw new Error("fixed_revision_head_invalid");
  const ref = head.slice(5);
  if (
    !SAFE_REF.test(ref) ||
    ref.includes("..") ||
    ref.includes("//") ||
    ref.endsWith("/")
  )
    throw new Error("fixed_revision_ref_invalid");
  try {
    const revision = decodeControl(
      readStableFileBytes(
        path.join(layout.commonDirectory.realPath, ...ref.split("/")),
        [layout.commonDirectory],
      ).value,
    );
    if (!OBJECT_ID.test(revision))
      throw new Error("fixed_revision_ref_invalid");
    return revision;
  } catch (error) {
    if (!isEnoent(error) || !isLooseRefAbsent(layout.commonDirectory, ref))
      throw error;
    return readPacked(layout, ref);
  }
}

/**
 * identityを決定する。
 *
 * @responsibility identityの導出に必要な入力、判定規則、返却結果の境界を所有する。
 * @trace ARCH-000002
 * @input domain: string、entity: RepositoryGitLayout["root"]
 * @returns stringを返す。
 * @precondition 「domain: string、entity: RepositoryGitLayout["root"]」がidentityの入力契約を満たす。
 * @postcondition identityの責務を完了した結果だけを返す。
 * @effect N/A: identityは入力と局所値だけを扱い、外部または共有Effectを発行しない。
 * @failure N/A: identityは独自の失敗分岐を所有しない。
 * @invariant identityは入力から導いた結果以外の共有状態を変更しない。
 * @boundary 外部ProcessまたはTransportとProcess内処理の境界。
 * @security N/A: identityはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency N/A: identityは共有非同期状態を持たない同期処理である。
 */
function identity(domain: string, entity: RepositoryGitLayout["root"]): string {
  return createHash("sha256")
    .update(domain)
    .update("\0")
    .update(entity.identity.dev.toString())
    .update("\0")
    .update(entity.identity.ino.toString())
    .update("\0")
    .update(entity.identity.birthtimeNs.toString())
    .digest("hex");
}

type RepositoryLocation = Readonly<{ directory: string; linked: boolean }>;
type RepositoryPlacement = RepositoryLocation &
  Readonly<{
    instanceIdentity: string;
    commonIdentity: string;
    gitDirectoryIdentity: string;
    head: string | null;
  }>;
type RepositoryLocationObservation =
  | "placement"
  | "placement_and_head"
  | "placement_and_commit";

/**
 * 正規ディレクトリと、明示された場合だけ配置実体・現在HEADを同一の配置から観測する。
 * @responsibility 配置、Ref、固定Commitの必要な範囲だけを一回の配置から観測する。
 * @trace ARCH-000002
 * @effect Git管理情報の読取りだけ。子Process起動・書込みなし。
 * @failure 不明な配置又は、要求したHEADを読めない場合はnull。
 * @invariant 既定の結果は配置パスと連結区分だけ。観測は後続操作の許可にならない。
 * @concurrency 前後の比較が必要な呼出し側は各時点で観測する。
 */
export function readRepositoryLocation(
  candidate: unknown,
): RepositoryLocation | null;
export function readRepositoryLocation(
  candidate: unknown,
  observation: RepositoryLocationObservation,
): RepositoryPlacement | null;
export function readRepositoryLocation(
  candidate: unknown,
  observation?: RepositoryLocationObservation,
): RepositoryLocation | RepositoryPlacement | null {
  if (
    observation !== undefined &&
    observation !== "placement" &&
    observation !== "placement_and_head" &&
    observation !== "placement_and_commit"
  )
    return null;
  const layout = observeExactRepositoryLayout(candidate);
  if (!layout) return null;
  const location = {
    directory: layout.root.realPath,
    linked: layout.kind === "linked_worktree",
  };
  if (observation === undefined) return Object.freeze(location);
  try {
    const head = observation === "placement" ? null : readRevision(layout);
    if (observation === "placement_and_commit") {
      const commit = inspectGitCommitTree({
        commonDirectory: layout.commonDirectory.realPath,
        revision: head,
      });
      if (commit?.status !== "candidate" || commit.commit !== head) return null;
    }
    return Object.freeze({
      ...location,
      instanceIdentity: identity("crdd-repository-instance", layout.root),
      commonIdentity: identity(
        "crdd-logical-repository",
        layout.commonDirectory,
      ),
      gitDirectoryIdentity: identity(
        `crdd-git-directory:${layout.kind}`,
        layout.gitDirectory,
      ),
      head,
    });
  } catch {
    return null;
  }
}

/** 現在観測したGit配置からHEADを読み、共有RepositoryとWorktreeの実体Identityを対応付ける。
 * @responsibility 同じ観測段階の配置を利用し、Main／LinkedのHEADと共有Object領域を混同しない。
 * @trace ARCH-000002
 * @precondition 呼出し元が同じ同期処理内で配置を観測済み。別のI/O段階へ持ち越さない。
 */
function readLayoutRevision(
  { root, layout }: { root: string; layout: RepositoryGitLayout },
  selector?: string,
): RepositoryRevisionObservation | null {
  try {
    const revision =
      selector === undefined
        ? readRevision(layout)
        : readSelectedRevision(root, selector);
    if (revision === null) return null;
    const repositoryForm =
      layout.kind === "normal_worktree"
        ? ("primary" as const)
        : layout.kind === "linked_worktree"
          ? ("linked" as const)
          : ("embedded" as const);
    return Object.freeze({
      repositoryIdentity: identity(
        "crdd-logical-repository",
        layout.commonDirectory,
      ),
      repositoryInstanceIdentity: identity(
        "crdd-repository-instance",
        layout.root,
      ),
      repositoryForm,
      revisionIdentity: revision,
      objectFormat:
        revision.length === 64 ? ("sha256" as const) : ("sha1" as const),
      observationComplete: true as const,
      repositoryPathReported: false as const,
    });
  } catch {
    return null;
  }
}

/**
 * repository-revisionで使用するRepository Revision Observationの値契約を定義する。
 *
 * @responsibility Repository Revision ObservationのProperty、Identity、状態制約を型境界として所有する。
 * @trace ARCH-000002
 * @shape RepositoryRevisionObservationが表すProperty、識別子およびRelationを型として固定する。
 * @invariant RepositoryRevisionObservationで宣言した値と責務の対応を維持する。
 * @boundary N/A: RepositoryRevisionObservationの宣言は外部境界を開かない。
 * @security N/A: RepositoryRevisionObservationはAuthority、秘密値または信頼判断を扱わない。
 * @compatibility RepositoryRevisionObservationの利用側は宣言済みPropertyと型制約だけへ依存する。
 */
export type RepositoryRevisionObservation = Readonly<{
  repositoryIdentity: string;
  repositoryInstanceIdentity: string;
  repositoryForm: "primary" | "linked" | "embedded";
  revisionIdentity: string;
  objectFormat: "sha1" | "sha256";
  observationComplete: true;
  repositoryPathReported: false;
}>;

/**
 * 検証済みRepositoryの現在HEADと技術的Identityを読み取る。
 * @responsibility Git実装を固定し、読取り対象の原本確認とRevision観測を一つの完成操作で行う。
 * @trace ARCH-000002
 * @effect Git管理領域の読取りのみ。外部Process・書込みなし。
 * @failure 不正Root、未Commit、破損または観測不能はnull。
 * @security 絶対Pathや生のGit診断を返さない。
 */
export function readRepositoryRevision(
  capability: Repository | null,
  request: Readonly<{ revision: string }>,
): RepositoryRevisionObservation | null;
export function readRepositoryRevision(
  capability: Repository | null,
): RepositoryRevisionObservation | null;
export function readRepositoryRevision(
  capability: Repository | null,
  request?: Readonly<{ revision: string }>,
): RepositoryRevisionObservation | null {
  if (capability === null) return null;
  const observed = observeVerifiedRepositoryLayout(capability);
  if (observed === null) return null;
  if (request === undefined) return readLayoutRevision(observed);
  // 明示selectorの取得後は、従来どおり現在の配置で照合する。
  const selector = request.revision;
  const current = observeVerifiedRepositoryLayout(capability);
  return current === null ? null : readLayoutRevision(current, selector);
}

/** 検証済みRepositoryのObject形式を読み取る。未CommitのRepositoryも対象とする。 */
export function readRepositoryFormat(
  capability: Repository | null,
): Readonly<{ objectFormat: "sha1" | "sha256" }> | null {
  const root =
    capability === null ? null : resolveVerifiedRepositoryRoot(capability);
  if (root === null) return null;
  const result = inspectRepositoryGitObjectFormat(root);
  return result?.status === "candidate"
    ? Object.freeze({ objectFormat: result.objectFormat })
    : null;
}

/** 固定selectorを同じGit実行条件でOIDへ読む。解析・文字列置換を上位へ分散させない。 */
function readSelectedRevision(root: string, selector: string): string | null {
  if (
    typeof selector !== "string" ||
    selector.length === 0 ||
    selector.length > 1024 ||
    /[\x00-\x1f\x7f]/u.test(selector) ||
    selector.startsWith("-")
  )
    return null;
  const result = executeGit(root, ["rev-parse", "--verify", selector]);
  if (result.error || result.signal || result.status !== 0) return null;
  const value = result.stdout.toString("utf8").trim().toLowerCase();
  return /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u.test(value) ? value : null;
}
