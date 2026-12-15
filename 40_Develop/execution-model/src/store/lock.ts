/**
 * 実行モデルの保存領域との結び付きと、取得・解放・保全を扱う。
 * @responsibility 現在の保存実体と対象をロックへ結び付け、正しい取得世代だけを解放する。
 * @trace ARCH-000008
 * @boundary ロックの名前・実体・結果はここで扱い、操作全体の部分保存や再試行は判断しない。
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { types } from "node:util";
import {
  acquireLock,
  type Lock,
  type LockReference,
  type LockResult,
  observeLockGeneration,
} from "@qual-lab/crdd-lock";
import type { OperationResources } from "../recovery/types.ts";
import { executionStorageRoot } from "./layout.ts";
import {
  blocked,
  busy,
  done,
  type Outcome,
  type Unconfirmed,
  unconfirmed,
} from "./outcome.ts";
import { isPrincipalId, type RecordVersion } from "./value.ts";

export const workPreparationLockName = "execution-model.state.lock";

/** Rootを再検証し、保存OwnerとしてRepository内の固定Lock所在を準備する。 */
export function acquireWorkPreparationLock(
  repositoryRootHash: unknown,
  repositoryRoot: string,
  observeArea?: (identity: string) => void,
  prepareDirectories = true,
): LockResult {
  const refused: LockResult = Object.freeze({
    status: "blocked",
    reason: "lock_input_invalid",
    reference: null,
    cleanupConfirmed: true,
    descriptorClosed: true,
  });
  if (
    typeof repositoryRootHash !== "string" ||
    !/^[0-9a-f]{64}$/u.test(repositoryRootHash) ||
    typeof repositoryRoot !== "string" ||
    !path.isAbsolute(repositoryRoot)
  )
    return refused;
  try {
    const root = fs.lstatSync(repositoryRoot);
    if (
      !root.isDirectory() ||
      root.isSymbolicLink() ||
      fs.realpathSync.native(repositoryRoot) !== repositoryRoot
    )
      return refused;
    const directory = executionStorageRoot(repositoryRoot);
    if (prepareDirectories) {
      try {
        fs.mkdirSync(directory, { mode: 0o700 });
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") return refused;
      }
    }
    const parent = fs.lstatSync(directory);
    if (
      !parent.isDirectory() ||
      parent.isSymbolicLink() ||
      fs.realpathSync.native(directory) !== directory
    )
      return refused;
    if (observeArea) {
      const observed = fs.lstatSync(directory, { bigint: true });
      if (
        !observed.isDirectory() ||
        observed.isSymbolicLink() ||
        readExecutionStorageBinding(repositoryRoot, repositoryRootHash) !==
          repositoryRootHash
      )
        return refused;
      observeArea(`${observed.dev}:${observed.ino}:${observed.birthtimeNs}`);
    }
    const locks = path.join(directory, "lock");
    if (prepareDirectories) {
      try {
        fs.mkdirSync(locks, { mode: 0o700 });
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") return refused;
      }
    }
    const result = acquireLock({
      directory: locks,
      name: workPreparationLockName,
      identity: `current-state:${repositoryRootHash}`,
    });
    return result;
  } catch {
    return refused;
  }
}

/** 利用側が確定した正規保存ディレクトリ。Gitや操作権限を含まない。 */
export type StorageRootInput = Readonly<{ directory: string }>;

/**
 * Windowsの符号付き64bit File IDを同じ実体の符号なし表現に揃える。
 * @responsibility Readerと保存Writerの同一性比較で同じ表現規則を使う。
 * @trace ARCH-000014
 * @input ino: OSから観測したFile ID。
 * @returns Windowsの有効な負の64bit表現だけを正規化する。
 * @precondition 呼出し側がFile Identity全体の妥当性を検査する。
 * @postcondition 同じ64bit IDの意味を変えず、範囲外の値を補正しない。
 * @effect N/A: 入力値だけを変換する。
 * @failure N/A: 不正値の拒否は呼出し側が所有する。
 * @invariant Windows以外と他のIdentity項目を変更しない。
 * @boundary Process内の保存部品。
 * @security 異なるFile IDを同一と扱わない。
 * @concurrency N/A: 共有状態を持たない。
 */
export function normalizeFileId(ino: bigint): bigint {
  return process.platform === "win32" &&
    typeof ino === "bigint" &&
    ino >= -(1n << 63n) &&
    ino < 0n
    ? BigInt.asUintN(64, ino)
    : ino;
}

/**
 * 保存起点の物理実体に結合する保存識別値を取得する。
 * @trace ARCH-000008
 * @input directory: 利用側が確定した正規絶対ディレクトリ。expectedBinding: すでに捕捉した同じディレクトリの保存識別値（再照合時）。
 * @returns 保存識別値、または不一致・観測不能のnull。
 * @effect Filesystem実体の読取りのみ。
 * @security 操作権限を発行せず、Gitや保存本文から対象を復元しない。
 */
export function readExecutionStorageBinding(
  directory: string,
  expectedBinding?: string,
): string | null {
  if (expectedBinding === undefined)
    return observeStorageBinding(directory, "bind");
  const current = observeStorageBinding(directory, "verify");
  return current === expectedBinding ? current : null;
}

/**
 * 初回は正規パス確認の前後で実体を固定する。再照合は正規パス確認の後に
 * 現物を一度観測し、初回の結合値との照合に使う。
 * @boundary 正規パスと実体は観測であり、非協調Processの置換を原子的に防止しない。
 */
function observeStorageBinding(
  directory: string,
  phase: "bind" | "verify",
): string | null {
  try {
    if (!path.isAbsolute(directory) || path.resolve(directory) !== directory)
      return null;
    if (phase === "verify" && fs.realpathSync.native(directory) !== directory)
      return null;
    const before = fs.lstatSync(directory, { bigint: true });
    const ino = normalizeFileId(before.ino);
    if (
      !before.isDirectory() ||
      before.isSymbolicLink() ||
      typeof before.dev !== "bigint" ||
      typeof before.birthtimeNs !== "bigint" ||
      typeof ino !== "bigint" ||
      before.dev <= 0n ||
      ino <= 0n ||
      before.birthtimeNs <= 0n
    )
      return null;
    if (phase === "bind") {
      if (fs.realpathSync.native(directory) !== directory) return null;
      const after = fs.lstatSync(directory, { bigint: true });
      if (
        !after.isDirectory() ||
        after.isSymbolicLink() ||
        after.dev !== before.dev ||
        normalizeFileId(after.ino) !== ino ||
        after.birthtimeNs !== before.birthtimeNs
      )
        return null;
    }
    return createHash("sha256")
      .update("crdd-execution-storage-directory\0")
      .update(
        JSON.stringify([
          directory,
          String(before.dev),
          String(ino),
          String(before.birthtimeNs),
        ]),
      )
      .digest("hex");
  } catch {
    return null;
  }
}

/**
 * own data propertyだけを読む。
 * @responsibility Proxyとaccessorを評価せずHost入力を取り出す。
 * @trace ARCH-000008
 * @input value: 候補、name: 固定field。
 * @returns data値、又はundefined。
 * @precondition N/A: 不正入力の拒否を所有する。
 * @postcondition Getterやthenを呼ばない。
 * @effect N/A: 値の構造検査だけ。
 * @failure Proxy・非object・accessorはundefined。
 * @invariant 構造の一致をAuthority証明にしない。
 * @boundary 保存内部のHost入力。
 * @security 未検証Propertyを直接評価しない。
 * @concurrency N/A: 同期の局所検査。
 */
function data(value: unknown, name: string): unknown {
  if (!value || typeof value !== "object" || types.isProxy(value))
    return undefined;
  const descriptor = Object.getOwnPropertyDescriptor(value, name);
  return descriptor && "value" in descriptor ? descriptor.value : undefined;
}

/**
 * 同期観測の返却値を限定して得る。
 * @responsibility 非同期値を待たず拒否し、通常関数が返した拒否Promiseも未処理にしない。
 * @trace ARCH-000008
 * @input callback: 用途固定観測、args: 元の有限引数。
 * @returns 同期値、又はundefined。
 * @precondition 呼出し側が結果の用途と値を再検査する。
 * @postcondition then getterを読まず、Promiseの完了を成功へ扱わない。
 * @effect 既存の同期観測を一回呼ぶ。
 * @failure throw・Proxy関数・async関数・Promiseはundefined。
 * @invariant 観測の失敗を不存在へ変換しない。
 * @boundary Host現在性と保存検査。
 * @security callbackを保存又は登録しない。
 * @concurrency 待機・新Worker・Queueを作らない。
 */
function synchronous(callback: unknown, ...args: unknown[]): unknown {
  if (
    typeof callback !== "function" ||
    types.isProxy(callback) ||
    types.isAsyncFunction(callback)
  )
    return undefined;
  try {
    const value: unknown = callback(...args);
    if (types.isPromise(value)) {
      Promise.prototype.then.call(value, undefined, () => undefined);
      return undefined;
    }
    if (value && typeof value === "object") {
      if (types.isProxy(value)) return undefined;
      const prototype = Object.getPrototypeOf(value);
      if (
        (prototype !== Object.prototype && prototype !== null) ||
        "then" in value
      )
        return undefined;
    }
    return value;
  } catch {
    return undefined;
  }
}

/**
 * 検証済みRootの保存実体結合を導く。
 * @responsibility 確定した保存ディレクトリと、その現在の実体を結び付ける。
 * @trace ARCH-000008
 * @input input: 確定した保存ディレクトリ又はその履歴入力。
 * @returns 保存Root、結合、実体観測と再検証、又はnull。
 * @precondition この観測だけを実行Ownerの証明にしない。
 * @postcondition 同じ正規ディレクトリの実体から新形式の同じ結合を導く。
 * @effect 保存ディレクトリの実体を読む。Git配置は観測しない。
 * @failure 不正Root・実体観測不能はnull。
 * @invariant Path又はHashからCapabilityを再発行しない。
 * @boundary 利用側の保存入力と保存内部。
 * @security Root Capabilityを返却DTO・JSONへ複製しない。
 * @concurrency 再検証は元のI/O境界で呼ぶ。
 */
export function observeExecutionStorageRepository(root: StorageRootInput) {
  try {
    const repositoryRoot = data(root, "directory");
    if (typeof repositoryRoot !== "string") return null;
    const repositoryBinding = readExecutionStorageBinding(repositoryRoot);
    if (!repositoryBinding) return null;
    return Object.freeze({
      repositoryRoot,
      repositoryBinding,
      revalidate: () =>
        readExecutionStorageBinding(repositoryRoot, repositoryBinding) !== null,
    });
  } catch {
    return null;
  }
}

/** 作業記録の利用を本人と同じ保存先に結び付ける。 */
export type WorkRecordAuthority = Readonly<{
  repositoryRoot: string;
  repositoryBinding: string;
  principalId: string;
  revalidate: () => boolean;
}>;

/** リポジトリ単位のWork定義書込みを既存保存実体と現在認可に結合する。 @trace ARCH-000008 */
export function observeWorkDefinitionRepository(
  input: unknown,
): WorkRecordAuthority | null {
  const root = data(input, "root") as StorageRootInput;
  const principalId = data(input, "principalId");
  const check = data(input, "revalidate");
  // 主体の形式は観測時に一度だけ確かめ、利用側で同じ検査を重ねない。
  if (
    !isPrincipalId(principalId) ||
    typeof check !== "function" ||
    synchronous(check) !== true
  )
    return null;
  const repository = observeExecutionStorageRepository(root);
  if (!repository) return null;
  return Object.freeze({
    ...repository,
    principalId,
    revalidate: () => repository.revalidate() && synchronous(check) === true,
  });
}

/**
 * 通常実行のfresh借用を保存内部へ変換する。
 * @responsibility 元の操作Owner観測を呼び、真正Rootから同じ物理結合を導く。
 * @trace ARCH-000008
 * @input access: Host構成の通常実行保存入力。
 * @returns 元operationIdと再検証を保つ内部結合、又はnull。
 * @precondition identityは元のopaque相関キーとして別に使用する。
 * @postcondition 回復・業務・終端用途を通常用途へ昇格しない。
 * @effect 既存Owner観測とRoot実体の読取り。
 * @failure 不正Context・用途・Root・非同期観測はnull。
 * @invariant 現在性callback単独をAuthorityにしない。
 * @boundary 元の操作Ownerと単一Writer。
 * @security 生Path・任意bindingをCallerから受けない。
 * @concurrency 借用を呼出し間でcacheしない。
 */
export function observeOperationRepository(access: unknown) {
  const context = synchronous(data(access, "observeRepository"));
  const root = data(context, "root") as StorageRootInput;
  const operationId = data(context, "operationId");
  const revalidate = data(context, "revalidate");
  if (
    data(context, "purpose") !== "execution" ||
    typeof operationId !== "string" ||
    !operationId ||
    typeof revalidate !== "function" ||
    synchronous(revalidate) !== true
  )
    return null;
  const repository = observeExecutionStorageRepository(root);
  return repository
    ? Object.freeze({
        ...repository,
        operationId,
        revalidate: () =>
          repository.revalidate() && synchronous(revalidate) === true,
      })
    : null;
}

/**
 * 回復読取り・保存に、確定した保存先と現在性確認を結び付ける。
 * @responsibility 操作Authorityを復元せず、物理保存先と上位の失効確認を維持する。
 * @trace ARCH-000008
 * @input input: 上位が確定した保存ディレクトリと同期現在性確認。
 * @returns 再入場読取り用の内部結合、又はnull。
 * @precondition 固定読取り入口からだけ使用する。
 * @postcondition 書込み・回復Authorityを発行しない。
 * @effect 保存先の実体と上位の現在性を読む。
 * @failure 旧入力・実体差・上位の失効や観測不能はnull又はfalse。
 * @invariant 記録からRootや旧Ownerを復元しない。
 * @boundary Root検証と回復Reader。
 * @security 元の未知を不存在へ補完しない。
 * @concurrency Readerの元の前後観測点で再検証する。
 */
function captureRecoveryRepository(input: unknown) {
  if (data(input, "purpose") !== "recovery") return null;
  const directory = data(data(input, "root"), "directory");
  const current = data(input, "revalidate");
  if (
    typeof directory !== "string" ||
    typeof current !== "function" ||
    synchronous(current) !== true
  )
    return null;
  const storage = observeExecutionStorageRepository({ directory });
  return storage ? { storage, current } : null;
}

/** 分割保存の回復用に、保存先の実体と元の同期認可だけを捕捉する。 @trace ARCH-000008 */
export function observeWorkRecoveryRepository(input: unknown) {
  const captured = captureRecoveryRepository(input);
  if (!captured) return null;
  const { storage, current } = captured;
  return Object.freeze({
    repositoryRoot: storage.repositoryRoot,
    repositoryBinding: storage.repositoryBinding,
    revalidate: () => storage.revalidate() && synchronous(current) === true,
  });
}

/**
 * 元実体に限る終端保存の借用を検証する。
 * @responsibility 終了後の現在性を通常実行のRevision条件へ戻さない。
 * @trace ARCH-000008
 * @input access: Hostが元Ownerへ結合した終端用途。
 * @returns operationIdと元の同期現在性を保つ内部結合、又はnull。
 * @precondition 用途別の一回証拠・assertOwnerをWriterが別に検査する。
 * @postcondition 通常用途・回復読取り・業務保存を終端保存へ昇格しない。
 * @effect Root実体の読取りだけ。
 * @failure 用途・Root・操作相関・同期観測の不正は拒否する。
 * @invariant Contextの形だけで処置許可を成立させない。
 * @boundary 元終了Ownerと固定終端保存入口。
 * @security Path・binding・生Kernelを入力にしない。
 * @concurrency 元のI/O前後の照合位置を維持する。
 */
export function observeExecutionSettlementRepository(access: unknown) {
  const root = data(access, "root") as StorageRootInput;
  const operationId = data(access, "operationId");
  const revalidate = data(access, "revalidate");
  if (
    data(access, "purpose") !== "settlement" ||
    typeof operationId !== "string" ||
    !operationId ||
    typeof revalidate !== "function" ||
    synchronous(revalidate) !== true
  )
    return null;
  const repository = observeExecutionStorageRepository(root);
  return repository
    ? Object.freeze({
        ...repository,
        operationId,
        revalidate: () =>
          repository.revalidate() && synchronous(revalidate) === true,
      })
    : null;
}

/**
 * 同じ実行Ownerが照合した有限の終端観測を表す。
 * @responsibility Docker型への依存なしに元の終了事実だけを保存へ渡す。
 * @trace ARCH-000008
 * @shape 資源観測、一次失敗、Home排他・回復の終了観測。
 * @invariant この構造自体を実終了の証明にしない。
 * @boundary 元の観測Ownerと保存内の相関検査。
 * @security 実行又は回復Authorityを含めない。
 * @compatibility 元のWriterが検査するfieldを維持する。
 */
export type ExecutionTerminalStorageObservation = Readonly<{
  resourceSnapshot: OperationResources["snapshot"] | null;
  resources: readonly unknown[];
  primaryFailure: unknown;
  homeLeaseReleased: boolean;
  recoveryCompleted: boolean;
}>;

/**
 * 通常Ownerが固定した終端用途Rootを照合する。
 * @responsibility 実資源観測を捏造せず元のHost照合を保存へ接続する。
 * @trace ARCH-000008
 * @input access: 元の有限観測入力。
 * @returns 固定用途の同期観測、又はnull。
 * @precondition Hostは既存Ownerの照合だけを渡す。
 * @postcondition 型一致だけを終了Authorityとしない。
 * @effect 元の同期照合だけ。
 * @failure 不正Context・非同期・例外・Proxyを拒否する。
 * @invariant 元の相関とunknownを維持する。
 * @boundary Domain保存と実行Owner。
 * @security 観測を登録・永続化しない。
 * @concurrency 新しい待機・Map・排他を作らない。
 */
export function observeExecutionSettlementStorageAccess(access: unknown) {
  const context = synchronous(data(access, "observeSettlementRepository"));
  return observeExecutionSettlementRepository(context);
}

/**
 * 元の清掃Owner照合を同期の有限観測として捕捉する。
 * @responsibility 実資源観測を捏造せず元のHost照合を保存へ接続する。
 * @trace ARCH-000008
 * @input access: 元の有限観測入力。
 * @returns 固定用途の同期観測、又はnull。
 * @precondition Hostは既存Ownerの照合だけを渡す。
 * @postcondition 型一致だけを終了Authorityとしない。
 * @effect 元の同期照合だけ。
 * @failure 不正Context・非同期・例外・Proxyを拒否する。
 * @invariant 元の相関とunknownを維持する。
 * @boundary Domain保存と実行Owner。
 * @security 観測を登録・永続化しない。
 * @concurrency 新しい待機・Map・排他を作らない。
 */
export function captureExecutionCleanupVerification(access: unknown) {
  const verify = synchronous(data(access, "captureCleanupVerification"));
  if (typeof verify !== "function" || types.isProxy(verify)) return null;
  return (outcome: unknown) => {
    const value = synchronous(verify, outcome);
    return typeof value === "string" ? value : null;
  };
}

/** 元の物理Home解放を、回復参照と回収記録の保存版へ結び付けて観測する。 @trace ARCH-000008 */
export function captureExecutionHomeReleaseVerification(access: unknown) {
  const verify = data(access, "observeHomeRelease");
  if (typeof verify !== "function" || types.isProxy(verify)) return null;
  return (
    release: unknown,
    operationId: string,
    recoveryId: string,
    version: RecordVersion,
  ) => synchronous(verify, release, operationId, recoveryId, version) === true;
}

/** 真正なController終端を照合した後、保存対象の結果だけを読む。 @trace ARCH-000008 */
function observeExecutionCompletionForStorage(
  result: unknown,
  access: unknown,
  operationId: string,
  recoveryId: string,
) {
  const observation = observeExecutionTerminalForStorage(
    result,
    access,
    operationId,
    recoveryId,
  );
  if (!observation) return null;
  const status = data(result, "status");
  const reason = data(result, "reason");
  if (
    data(result, "operationId") !== operationId ||
    (status !== "completed" &&
      status !== "cancelled" &&
      status !== "blocked") ||
    typeof reason !== "string" ||
    data(result, "cleanupConfirmed") !== true
  )
    return null;
  const normalized = data(result, "normalizedResult");
  const decision = data(normalized, "decision");
  const findingCount = data(normalized, "findingCount");
  const { reviewDetails, executorFailure, ...technicalObservation } =
    observation as typeof observation & {
      reviewDetails?: unknown;
      executorFailure?: unknown;
    };
  return {
    observation: technicalObservation,
    outcome: { status, reason, cleanupConfirmed: true },
    review:
      status === "completed" &&
      (decision === "approved" || decision === "changes_requested") &&
      typeof findingCount === "number" &&
      Number.isSafeInteger(findingCount) &&
      findingCount >= 0 &&
      (decision !== "approved" || findingCount === 0)
        ? ({ decision, findingCount } as const)
        : null,
    reviewFindings: data(result, "reviewFindings"),
    reviewDetails,
    // 編集段の内容で実行役が失敗を報告した場合だけ、元の報告を照合の対象にする。
    executorFailed:
      status === "completed" && data(normalized, "status") === "failed",
    executorFailure,
  } as const;
}

/** 終端の元Controller照合を、清掃前の同じ関数へ固定する。 @trace ARCH-000008 */
export function captureExecutionCompletionVerification(access: unknown) {
  const observeTerminal = data(access, "observeTerminal");
  if (typeof observeTerminal !== "function" || types.isProxy(observeTerminal))
    return null;
  const bound = Object.freeze({ observeTerminal });
  return (result: unknown, operationId: string, recoveryId: string) =>
    observeExecutionCompletionForStorage(
      result,
      bound,
      operationId,
      recoveryId,
    );
}

/**
 * 元の終端観測Ownerへ結果とexact相関を照合する。
 * @responsibility 実資源観測を捏造せず元のHost照合を保存へ接続する。
 * @trace ARCH-000008
 * @input result、access、operationId、recoveryId: 元の有限観測入力。
 * @returns 固定用途の同期観測、又はnull。
 * @precondition Hostは既存Ownerの照合だけを渡す。
 * @postcondition 型一致だけを終了Authorityとしない。
 * @effect 元の同期照合だけ。
 * @failure 不正Context・非同期・例外・Proxyを拒否する。
 * @invariant 元の相関とunknownを維持する。
 * @boundary Domain保存と実行Owner。
 * @security 観測を登録・永続化しない。
 * @concurrency 新しい待機・Map・排他を作らない。
 */
export function observeExecutionTerminalForStorage(
  result: unknown,
  access: unknown,
  operationId: unknown,
  recoveryId: unknown,
) {
  const value = synchronous(
    data(access, "observeTerminal"),
    result,
    operationId,
    recoveryId,
  );
  const resources = data(value, "resources");
  if (
    !Array.isArray(resources) ||
    types.isProxy(resources) ||
    ["homeLeaseReleased", "recoveryCompleted"].some(
      (key) => typeof data(value, key) !== "boolean",
    )
  )
    return null;
  return value as ExecutionTerminalStorageObservation;
}

/**
 * Host記録のRootと元操作の現在認可を保存実体へ結合する。
 * @responsibility 入口と各I/O境界で同期認可を再照合する。
 * @trace ARCH-000008
 * @input access: Host接続、target: 元操作ID。
 * @returns 現在の認可済み保存観測、又はnull。
 * @precondition 呼出し元はHost記録から対象を確定する。用途は `operation.record` に固定する。
 * @postcondition 非同期・例外・不正Rootを拒否する。
 * @effect 現在Rootと既存の同期認可だけ。
 * @failure 拒否・不明はnull。
 * @invariant 新しい主体・権限・Registryを作らない。
 * @boundary 元操作の現在認可とHost記録の保存先。
 * @security 生Pathや任意HashからContextを発行しない。
 * @concurrency この呼出し限り。callbackを登録しない。
 */
export function observeHostRecordingRepository(
  access: unknown,
  target: Readonly<{ operationId: string }>,
) {
  const root = data(access, "root") as StorageRootInput;
  const revalidate = data(access, "revalidate");
  if (
    typeof revalidate !== "function" ||
    synchronous(revalidate, "operation.record", target) !== true
  )
    return null;
  const repository = observeExecutionStorageRepository(root);
  return repository
    ? Object.freeze({
        ...repository,
        revalidate: () =>
          repository.revalidate() &&
          synchronous(revalidate, "operation.record", target) === true,
      })
    : null;
}

export function scopeName(
  kind:
    | "objective"
    | "task"
    | "work-topology"
    | "queue"
    | "dispatch"
    | "workspace-admission"
    | "workspace-registration"
    | "technical-retention"
    | "technical-lock"
    | "host-record"
    | "docker-admission"
    | "docker-home",
  id: string,
) {
  // 大小文字だけが異なるIDでも、同じ物理ファイルに別の排他を割り当てない。
  const key = createHash("sha256").update(id.toLowerCase()).digest("hex");
  return `execution-model.${kind}.${key}.lock`;
}

/** Graphを公開する処置と、参照先を削除する処置だけで共有する。 */
export const workTopologyLock = scopeName("work-topology", "repository");

export function workOwnerLockName(taskId: string, objectiveId: string | null) {
  return objectiveId === null
    ? scopeName("task", taskId)
    : scopeName("objective", objectiveId);
}

export function workLockIdentity(binding: string, name: string) {
  return `${binding}:${name}`;
}

/** Workspace実行枠を受動観測する。元世代以外の観測値は利用側で公開しない。 @trace ARCH-000008 */
export function observeWorkDispatchGeneration(
  store: Parameters<typeof acquireWorkLock>[0],
  workspaceId: string,
  expected?: Parameters<typeof observeLockGeneration>[1],
) {
  const name = scopeName("dispatch", workspaceId);
  const observation = observeLockGeneration(
    {
      directory: store.lockDirectory,
      name,
      identity: workLockIdentity(store.binding, name),
    },
    expected,
  );
  return { name, observation };
}

export function acquireWorkLock(
  store: Readonly<{ binding: string; lockDirectory: string }>,
  name: string,
) {
  return acquireLock({
    directory: store.lockDirectory,
    name,
    identity: workLockIdentity(store.binding, name),
  });
}

export function acquireWorkScopeLock(
  store: Parameters<typeof acquireWorkLock>[0],
  kind: Parameters<typeof scopeName>[0],
  id: string,
) {
  return acquireWorkLock(store, scopeName(kind, id));
}

/** 所属Objectiveがあればそのロック、なければTask自身のロックを取得する。 */
export function acquireWorkOwnerLock(
  store: Parameters<typeof acquireWorkLock>[0],
  taskId: string,
  objectiveId: string | null,
) {
  return acquireWorkLock(store, workOwnerLockName(taskId, objectiveId));
}

export function isWorkLockContention(
  result: Exclude<LockResult, { status: "acquired" }>,
) {
  return (
    result.reason === "lock_exists" &&
    result.cleanupConfirmed &&
    result.descriptorClosed
  );
}

type WorkLockFinish =
  | Readonly<{ status: "released" }>
  | Readonly<{ status: "retained" | "unconfirmed"; reference: LockReference }>;

/** 元のロックを一度だけ閉じる。明示保全と解放不能を区別する。 @trace ARCH-000008 */
export function finishWorkLock(
  lock: Lock,
  mode: "release" | "retain" = "release",
): WorkLockFinish {
  try {
    const finished = mode === "retain" ? lock.release(true) : lock.release();
    if (finished)
      return mode === "retain"
        ? { status: "retained", reference: lock.reference }
        : { status: "released" };
  } catch {
    // 例外でも削除済み・保全確認済みにはしない。
  }
  return { status: "unconfirmed", reference: lock.reference };
}

type ScopeInvocation<T> =
  | Readonly<{ status: "returned"; value: T }>
  | Readonly<{ status: "threw"; error: unknown }>;

type WorkScopeResult<T> = Outcome<
  ScopeInvocation<T>,
  "lock_contended",
  "storage_unavailable",
  | Unconfirmed<"lock_acquisition_unconfirmed", null>
  | Unconfirmed<
      "lock_release_unconfirmed" | "lock_retained",
      ScopeInvocation<T>,
      readonly [LockReference]
    >
>;

/** 同期の短期処置を一回実行・解放し、処置と解放の結果を別々に返す。 @trace ARCH-000008 */
export function withWorkScope<T>(
  store: Parameters<typeof acquireWorkLock>[0],
  name: string,
  run: (assertLive: Lock["assertLive"], retainOnExit: () => void) => T,
): WorkScopeResult<T> {
  const acquired = acquireWorkLock(store, name);
  if (acquired.status !== "acquired") {
    if (isWorkLockContention(acquired)) return busy("lock_contended");
    if (acquired.cleanupConfirmed && acquired.descriptorClosed)
      return blocked("storage_unavailable");
    return unconfirmed(
      "lock_acquisition_unconfirmed",
      {
        locks: acquired.reference ? [acquired.reference] : [],
        publication: "not_issued",
      },
      null,
    );
  }
  const { lock } = acquired;
  let retain = false;
  let result: ScopeInvocation<T>;
  try {
    result = {
      status: "returned",
      value: run(lock.assertLive, () => {
        retain = true;
      }),
    };
  } catch (error) {
    result = { status: "threw", error };
  }
  const release = finishWorkLock(lock, retain ? "retain" : "release");
  if (release.status === "released") return done(result);
  return unconfirmed(
    release.status === "retained"
      ? "lock_retained"
      : "lock_release_unconfirmed",
    // 処置と書込み段階は呼出し側が所有し、ロックの結果だけでは推定しない。
    { locks: [release.reference], publication: "unconfirmed" },
    result,
  );
}
