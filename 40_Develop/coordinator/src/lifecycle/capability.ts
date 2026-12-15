/**
 * Coordinatorが発行した不透明な参照と、その用途別の内部値を扱う。
 * @responsibility 元参照の照合、一回消費と、同じ操作に属する参照の失効を管理する。利用側が組み立てたリポジトリ環境の参照も発行する。
 * @trace ARCH-000004
 * @trace ARCH-000008
 * @boundary プロセス内だけ。現在の認可・永続化・外部処置は各所有者が判断する。
 */

import { types } from "node:util";
import type { IsolationSettings } from "@qual-lab/crdd-docker-isolation";
import type {
  CoordinatorDiagnosticSink,
  RepositoryEnvironment,
  RepositoryEnvironmentOperations,
} from "./types.ts";

type CapabilityEntry = Readonly<{
  value: object;
  lifetime: CapabilityLifetime | undefined;
}>;

type EnvironmentOperationName = Exclude<
  keyof RepositoryEnvironmentOperations,
  "directory" | "diagnostics" | "isolationSettings"
>;

// 管理参照など、一つの参照が複数の用途を持つ。用途ごとの欄を上書きしない。
const capabilities = new WeakMap<object, Map<symbol, CapabilityEntry>>();

/** 同じ操作に属する参照の失効状態。別名の一覧は保持しない。 */
export class CapabilityLifetime {
  #revoked = false;

  get revoked(): boolean {
    return this.#revoked;
  }

  revoke(): void {
    this.#revoked = true;
  }
}

function isReference(value: unknown): value is object {
  return (
    (value !== null && typeof value === "object") || typeof value === "function"
  );
}

/** 発行元に固有の用途を作る。型が同じでも別の用途の値は取得できない。 */
export function createCapabilityKind<T extends object>() {
  const kind = Symbol();

  function entry(reference: unknown): CapabilityEntry | undefined {
    if (!isReference(reference)) return undefined;
    const current = capabilities.get(reference)?.get(kind);
    return current?.lifetime?.revoked ? undefined : current;
  }

  function revoke(reference: unknown): boolean {
    if (!isReference(reference)) return false;
    const entries = capabilities.get(reference);
    if (!entries?.delete(kind)) return false;
    if (entries.size === 0) capabilities.delete(reference);
    return true;
  }

  return {
    issue(reference: object, value: T, lifetime?: CapabilityLifetime): void {
      const entries =
        capabilities.get(reference) ?? new Map<symbol, CapabilityEntry>();
      const scope = entries.get(kind)?.lifetime ?? lifetime;
      // 同じ欄への更新も失効を戻さず、発行時とは別の操作へ移さない。
      if (scope?.revoked || (lifetime !== undefined && scope !== lifetime))
        throw Error("coordinator_capability_lifetime_invalid");
      entries.set(kind, { value, lifetime: scope });
      capabilities.set(reference, entries);
    },
    read(reference: unknown): T | undefined {
      return entry(reference)?.value as T | undefined;
    },
    take(reference: unknown, matches: (value: T) => boolean): T | undefined {
      const current = entry(reference);
      if (!current) return undefined;
      const value = current.value as T;
      // 照合から再入して消費・失効・差替えされた場合は取得しない。
      if (!matches(value) || entry(reference) !== current || !revoke(reference))
        return undefined;
      return value;
    },
    revoke,
  };
}

const repositoryEnvironments =
  createCapabilityKind<RepositoryEnvironmentOperations>();

/** 環境の入力値を一度だけ取得する。継承されたメソッドも、アクセサーを呼ばずに確かめる。 @trace ARCH-000004 */
function readEnvironmentProperty<Input extends object, Key extends keyof Input>(
  input: Input,
  key: Key,
): Input[Key] | undefined {
  let current: object | null = input;
  while (current !== null) {
    if (types.isProxy(current))
      throw new Error("coordinator_repository_environment_invalid");
    const property = Object.getOwnPropertyDescriptor(current, key);
    if (property) {
      if (!Object.hasOwn(property, "value"))
        throw new Error("coordinator_repository_environment_invalid");
      return property.value as Input[Key];
    }
    current = Object.getPrototypeOf(current);
  }
  return undefined;
}

/** 実際に参照へ格納する同じコールバックを検査する。 @trace ARCH-000004 */
function readEnvironmentOperation<Name extends EnvironmentOperationName>(
  input: RepositoryEnvironmentOperations,
  name: Name,
): RepositoryEnvironmentOperations[Name] {
  const operation = readEnvironmentProperty(input, name);
  if (typeof operation !== "function")
    throw new Error("coordinator_repository_environment_invalid");
  return operation;
}

/** 診断先の現在の二つの操作を固定し、操作に渡す元の受け手を変えない。 @trace ARCH-000004 */
function captureEnvironmentDiagnostics(
  input: CoordinatorDiagnosticSink | undefined,
): CoordinatorDiagnosticSink | undefined {
  if (input === undefined) return undefined;
  if (!isReference(input))
    throw new Error("coordinator_repository_environment_invalid");
  const lifecycle = readEnvironmentProperty(input, "lifecycle");
  const activity = readEnvironmentProperty(input, "activity");
  if (typeof lifecycle !== "function" || typeof activity !== "function")
    throw new Error("coordinator_repository_environment_invalid");
  return Object.freeze<CoordinatorDiagnosticSink>({
    lifecycle: (notice) => Reflect.apply(lifecycle, input, [notice]),
    activity: (notice) => Reflect.apply(activity, input, [notice]),
  });
}

/**
 * 利用側が組み立てたリポジトリ環境の操作を、不透明な参照として発行する。
 * @responsibility 操作の形を検査し、発行元だけが照合できる参照へ結び付ける。Host所在の技術的な取込みは渡された関数に任せ、この表はPlatformへ依存しない。
 * @trace ARCH-000004
 * @input operations: 正規ディレクトリと、呼出しごとに現在を観測する操作・設定を読む操作。captureIsolation: Host所在を検査・固定する技術Ownerの関数。
 * @returns 中身を持たない参照。
 * @precondition 利用側が対象Repositoryの認可と正規ディレクトリを確認済みである。
 * @postcondition アクセサーや操作を呼ばない。受け入れた操作だけを保持し、観測結果は保持しない。
 * @effect N/A: プロセス内の参照発行だけ。
 * @failure 形の不正は固定Errorで停止する。
 * @invariant 書込み・除外登録の操作を受け取らない。
 * @boundary 利用側の環境準備とCoordinator。
 * @security 参照から操作を取り出せるのはCoordinatorだけである。
 * @concurrency N/A: 同期の発行だけ。
 */
export function issueRepositoryEnvironment(
  operations: RepositoryEnvironmentOperations,
  captureIsolation: (supplied: IsolationSettings) => IsolationSettings,
): RepositoryEnvironment {
  if (!operations || typeof operations !== "object")
    throw new Error("coordinator_repository_environment_invalid");
  const directory = readEnvironmentProperty(operations, "directory");
  if (typeof directory !== "string" || directory.length === 0)
    throw new Error("coordinator_repository_environment_invalid");
  const reads = {
    observeRoot: readEnvironmentOperation(operations, "observeRoot"),
    observePlacement: readEnvironmentOperation(operations, "observePlacement"),
    readRevision: readEnvironmentOperation(operations, "readRevision"),
    readSnapshot: readEnvironmentOperation(operations, "readSnapshot"),
    readLocation: readEnvironmentOperation(operations, "readLocation"),
    workspaceTreeDirectory: readEnvironmentOperation(
      operations,
      "workspaceTreeDirectory",
    ),
    assessWorkspace: readEnvironmentOperation(operations, "assessWorkspace"),
    readManifest: readEnvironmentOperation(operations, "readManifest"),
    readNetworkPolicy: readEnvironmentOperation(
      operations,
      "readNetworkPolicy",
    ),
    readAiSelection: readEnvironmentOperation(operations, "readAiSelection"),
    readExecutionIntelligenceConfig: readEnvironmentOperation(
      operations,
      "readExecutionIntelligenceConfig",
    ),
    readCoordinatorConfig: readEnvironmentOperation(
      operations,
      "readCoordinatorConfig",
    ),
  };
  const diagnostics = captureEnvironmentDiagnostics(
    readEnvironmentProperty(operations, "diagnostics"),
  );
  let isolationSettings = null;
  try {
    const supplied = readEnvironmentProperty(operations, "isolationSettings");
    if (supplied) isolationSettings = captureIsolation(supplied);
  } catch {
    // 設定の不成立は、Docker資源を使う入口の既存の失敗経路で扱う。
  }
  const reference = Object.freeze({}) as RepositoryEnvironment;
  repositoryEnvironments.issue(
    reference,
    Object.freeze({
      directory,
      ...(diagnostics && { diagnostics }),
      isolationSettings,
      ...reads,
    }),
  );
  return reference;
}

/** 発行済みの環境参照から操作を読む。偽造・未発行の参照はnull。 @trace ARCH-000004 */
export function readRepositoryEnvironment(
  environment: unknown,
): RepositoryEnvironmentOperations | null {
  return repositoryEnvironments.read(environment) ?? null;
}

/** 環境の現在の検証済みRootを、呼出しごとに観測する。 @trace ARCH-000004 */
export function observeEnvironmentRoot(environment: unknown): string | null {
  return readRepositoryEnvironment(environment)?.observeRoot() ?? null;
}
