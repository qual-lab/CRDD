/**
 * 開発計測で参照する固定Sourceを観測する。
 * @responsibility 製品の実行を起動せず、対象範囲の読取りだけを担う。
 * @trace ARCH-000004
 */
import { createHash } from "node:crypto";
import {
  type BigIntStats,
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  opendirSync,
  openSync,
  readSync,
  realpathSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assertSupportedCoordinatorNodeRuntime } from "../src/lifecycle/environment.ts";

const SOURCE_SCOPE = "crdd-development-source-snapshot/v6";

const PACKAGES = [
  "access-management",
  "ai-adapter",
  "coordinator",
  "docker-isolation",
  "configuration-model",
  "document-model",
  "execution-model",
  "executor",
  "execution-intelligence",
  "lock",
  "version-control",
] as const;

const DIRECTORIES = [
  "src",
  "bin",
  "runtime",
  "config",
  "schemas",
  "scripts",
  "policies",
  "tests/support",
  "tests/system/manual",
] as const;

const sourceRoot = path.resolve(
  fileURLToPath(new URL("../../../", import.meta.url)),
);

/**
 * Snapshotの観測事実を保持する。実行許可や配布元真正性は表さない。
 *
 * @responsibility 再現可能な内容Hashと同Session内の実体Hashを区別する。
 * @trace ARCH-000004
 * @shape Scope、内容Hash、実体Hash、件数とbyte数を持つ不変値。
 * @invariant 内容Hashへ絶対RootとOS上の実体番号を含めない。
 * @boundary Repository内の固定Source範囲だけを表す。
 * @security 本文・秘密値・実行Authorityを返さない。
 * @compatibility Scope版が異なるHashを同じ観測契約と解釈しない。
 */
type SourceObservation<Scope extends string> = Readonly<{
  scope: Scope;
  sourceSha256: string;
  sourceIdentitySha256: string;
  fileCount: number;
  totalBytes: number;
}>;

/**
 * Directory名を列挙し、同じhandleを必ず閉じる。
 *
 * @responsibility Source診断の対象名を独自の件数上限で欠落させない。
 * @trace ARCH-000004
 * @input directory: 固定Scope内のDirectory。
 * @returns コード単位順に並べた名前集合。
 * @precondition 呼出し元がDirectory種別を確認している。
 * @postcondition 成功・失敗とも開いたhandleのcloseを一回試行する。
 * @effect Directoryを読取り専用で開閉する。
 * @failure 列挙・close失敗は例外を返す。
 * @invariant 外部への書込みと永続状態を作らない。
 * @boundary Node Directory handleの所有期間。
 * @security File名だけを内部で保持し、対象Scopeを拡張しない。
 * @concurrency 後続の二読取りが追加・欠落差を照合する。
 */
function readDirectoryNames(directory: string): string[] {
  const handle = opendirSync(directory);
  const names: string[] = [];
  try {
    for (;;) {
      const entry = handle.readSync();
      if (!entry) break;
      names.push(entry.name);
    }
    return names.sort();
  } finally {
    handle.closeSync();
  }
}

/**
 * 固定Root以下を二度読み、途中で変化したSnapshotを拒否する。
 *
 * @responsibility 通常Fileの内容とRoot・Directory・File実体の前後一致を確認する。
 * @trace ARCH-000004
 * @input root: 内部で固定したSource Root。
 * @returns 一致した不変観測値。観測不能・不一致はnull。
 * @precondition 呼出し元が観測対象Rootを固定している。
 * @postcondition 部分結果を成功値として返さない。
 * @effect Filesystemの読取りだけを行う。
 * @failure link、欠落、非通常File、読取り差を拒否する。
 * @invariant 外部へ実行許可を発行せず、内容Hashと実体Hashを分ける。
 * @boundary Node Filesystemから読取り可能な固定Sourceだけを観測する。
 * @security linkを辿らず、外部Rootを返さず、書込みを行わない。
 * @concurrency 二読取りの差を拒否するが、ロード済みModuleとの原子的同一性は保証しない。
 */
function captureDevelopmentSource<Scope extends string>(
  root: string,
  scope: Scope,
  packages: readonly string[],
): SourceObservation<Scope> | null {
  try {
    const passes: string[] = [];
    let result: SourceObservation<Scope> | null = null;
    for (let pass = 0; pass < 2; pass += 1) {
      const content: unknown[] = [scope, packages, DIRECTORIES];
      const identities: unknown[] = [];
      let fileCount = 0;
      let totalBytes = 0;
      const packagesWithSource = new Set<string>();
      const pending: Array<{
        absolute: string;
        relative: string;
      }> = [];
      // Root parents are checked independently; root mtime is intentionally not
      // included because excluded .crdd/document updates do not change Source.
      for (const absolute of [root, path.join(root, "40_Develop")]) {
        const stat = lstatSync(absolute, { bigint: true });
        if (!stat.isDirectory() || stat.isSymbolicLink()) return null;
        if (path.resolve(realpathSync(absolute)) !== path.resolve(absolute))
          return null;
        identities.push([
          absolute === root ? "." : "40_Develop",
          String(stat.dev),
          String(stat.ino),
          String(stat.birthtimeNs),
        ]);
      }
      for (const packageName of packages) {
        const relative = `40_Develop/${packageName}`;
        const absolute = path.join(root, "40_Develop", packageName);
        const stat = lstatSync(absolute, { bigint: true });
        if (!stat.isDirectory() || stat.isSymbolicLink()) return null;
        identities.push([
          relative,
          String(stat.dev),
          String(stat.ino),
          String(stat.birthtimeNs),
        ]);
        pending.push({
          absolute: path.join(absolute, "package.json"),
          relative: `${relative}/package.json`,
        });
        for (const directory of DIRECTORIES) {
          const child = path.join(absolute, directory);
          let childStat: BigIntStats;
          try {
            let parent = absolute;
            let relativeParent = relative;
            for (const segment of directory.split("/").slice(0, -1)) {
              parent = path.join(parent, segment);
              relativeParent = `${relativeParent}/${segment}`;
              const parentStat = lstatSync(parent, { bigint: true });
              if (!parentStat.isDirectory() || parentStat.isSymbolicLink())
                return null;
              identities.push([
                relativeParent,
                String(parentStat.dev),
                String(parentStat.ino),
                String(parentStat.birthtimeNs),
              ]);
            }
            childStat = lstatSync(child, { bigint: true });
          } catch (error) {
            if (
              (error as NodeJS.ErrnoException).code !== "ENOENT" ||
              directory === "src"
            )
              throw error;
            content.push([`${relative}/${directory}`, "absent"]);
            continue;
          }
          if (!childStat.isDirectory() || childStat.isSymbolicLink())
            return null;
          pending.push({
            absolute: child,
            relative: `${relative}/${directory}`,
          });
        }
      }
      while (pending.length > 0) {
        const entry = pending.pop();
        if (!entry) return null;
        const before = lstatSync(entry.absolute, { bigint: true });
        if (before.isSymbolicLink()) return null;
        if (entry.relative.endsWith("/package.json") && !before.isFile())
          return null;
        if (before.isDirectory()) {
          const names = readDirectoryNames(entry.absolute);
          content.push([entry.relative, "directory", names]);
          identities.push([
            entry.relative,
            String(before.dev),
            String(before.ino),
            String(before.birthtimeNs),
          ]);
          for (const name of names) {
            pending.push({
              absolute: path.join(entry.absolute, name),
              relative: `${entry.relative}/${name}`,
            });
          }
          continue;
        }
        if (!before.isFile() || before.nlink !== 1n) return null;
        fileCount += 1;
        const sourcePackage = entry.relative.match(
          /^40_Develop\/([^/]+)\/src\//u,
        )?.[1];
        if (sourcePackage) packagesWithSource.add(sourcePackage);
        const descriptor = openSync(
          entry.absolute,
          constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0),
        );
        let bytes: Buffer;
        let identity: string;
        try {
          const opened = fstatSync(descriptor, { bigint: true });
          identity = JSON.stringify(
            [
              before.dev,
              before.ino,
              before.size,
              before.mtimeNs,
              before.ctimeNs,
              before.birthtimeNs,
              before.nlink,
            ].map(String),
          );
          const openedIdentity = JSON.stringify(
            [
              opened.dev,
              opened.ino,
              opened.size,
              opened.mtimeNs,
              opened.ctimeNs,
              opened.birthtimeNs,
              opened.nlink,
            ].map(String),
          );
          if (
            !opened.isFile() ||
            opened.nlink !== 1n ||
            openedIdentity !== identity
          )
            return null;
          const buffer = Buffer.alloc(Number(opened.size) + 1);
          let offset = 0;
          while (offset < buffer.length) {
            const count = readSync(
              descriptor,
              buffer,
              offset,
              buffer.length - offset,
              offset,
            );
            if (count === 0) break;
            offset += count;
          }
          if (offset !== Number(opened.size)) return null;
          bytes = buffer.subarray(0, offset);
          const after = fstatSync(descriptor, { bigint: true });
          if (
            JSON.stringify(
              [
                after.dev,
                after.ino,
                after.size,
                after.mtimeNs,
                after.ctimeNs,
                after.birthtimeNs,
                after.nlink,
              ].map(String),
            ) !== identity
          )
            return null;
        } finally {
          closeSync(descriptor);
        }
        const after = lstatSync(entry.absolute, { bigint: true });
        if (
          !after.isFile() ||
          after.nlink !== 1n ||
          after.isSymbolicLink() ||
          JSON.stringify(
            [
              after.dev,
              after.ino,
              after.size,
              after.mtimeNs,
              after.ctimeNs,
              after.birthtimeNs,
              after.nlink,
            ].map(String),
          ) !== identity
        )
          return null;
        totalBytes += bytes.length;
        content.push([
          entry.relative,
          bytes.length,
          createHash("sha256").update(bytes).digest("hex"),
        ]);
        identities.push([entry.relative, identity]);
      }
      if (packagesWithSource.size !== packages.length) return null;
      content.splice(
        3,
        content.length - 3,
        ...content
          .slice(3)
          .sort((a, b) =>
            JSON.stringify(a) < JSON.stringify(b)
              ? -1
              : JSON.stringify(a) > JSON.stringify(b)
                ? 1
                : 0,
          ),
      );
      identities.sort((a, b) =>
        JSON.stringify(a) < JSON.stringify(b)
          ? -1
          : JSON.stringify(a) > JSON.stringify(b)
            ? 1
            : 0,
      );
      const sourceSha256 = createHash("sha256")
        .update(JSON.stringify(content))
        .digest("hex");
      const sourceIdentitySha256 = createHash("sha256")
        .update(JSON.stringify([sourceSha256, identities]))
        .digest("hex");
      passes.push(sourceIdentitySha256);
      result = Object.freeze({
        scope,
        sourceSha256,
        sourceIdentitySha256,
        fileCount,
        totalBytes,
      });
    }
    return passes[0] === passes[1] ? result : null;
  } catch {
    return null;
  }
}

/**
 * このModule自身が属するRepositoryの開発Sourceを観測する。
 *
 * @responsibility 計測と入力生成Toolの固定Source観測入口を共有する。
 * @trace ARCH-000004
 * @input N/A: RootとScopeはModuleから固定し、呼出し元に選ばせない。
 * @returns 固定Scope全体のSnapshot観測値。不完全な観測はnull。
 * @precondition 固定Scopeの全Packageと必要Sourceが読取り可能である。
 * @postcondition 成功値は二読取りで内容・実体が一致する。
 * @effect Sourceを同期読取りする。永続状態を作らない。
 * @failure 欠落、不正実体、途中変更はnull。
 * @invariant この値は実行Authorityでも配布署名でもない。
 * @boundary 固定RepositoryのSourceのみを読み取る。
 * @security 任意Root、期待値自動補完、Source本文の公開を許さない。
 * @concurrency Snapshot観測中の差を拒否する。将来の変更不能は保証しない。
 */
export function observeDevelopmentSource(): SourceObservation<
  typeof SOURCE_SCOPE
> | null {
  return captureDevelopmentSource(sourceRoot, SOURCE_SCOPE, PACKAGES);
}

/**
 * 上位Packageの検証が必要なSourceだけを固定Rootで追加観測する。
 * @responsibility 上位の照合範囲をCoordinator単体の版と混同しない。
 * @trace ARCH-000004
 * @input 上位Ownerが固定する範囲識別子と単一階層のPackage名。
 * @returns 内容・実体の二読取りが一致したときだけ観測値。
 * @effect このModuleと同じRepositoryだけを読取り、書込みは行わない。
 * @failure 未登録実体、不正な名前、範囲衝突、観測不能はnull。
 * @boundary 開発時のSource観測。製品API・実行許可ではない。
 */
export function observeAdditionalDevelopmentSource<Scope extends string>(
  scope: Scope,
  additionalPackages: readonly string[],
): SourceObservation<Scope> | null {
  const packages: readonly string[] = [...PACKAGES, ...additionalPackages];
  if (
    String(scope) === SOURCE_SCOPE ||
    !/^[a-z][a-z0-9-]*\/development-source-snapshot\/v[1-9][0-9]*$/u.test(
      scope,
    ) ||
    additionalPackages.length === 0 ||
    additionalPackages.some((name) => !/^[a-z][a-z0-9-]*$/u.test(name)) ||
    new Set(packages).size !== packages.length
  )
    return null;
  return captureDevelopmentSource(sourceRoot, scope, packages);
}

/**
 * benchmarkのCommand処理を開始する。
 *
 * @responsibility benchmarkの引数受付、終了Code、診断出力境界を所有する。
 * @trace ARCH-000004
 * @input --describe-sourceのみを受け付け、固定Sourceを読み取る。
 * @returns N/A: mainは戻り値を返さない。
 * @precondition Source照会は追加引数を許さない。
 * @postcondition mainの責務を完了して呼出し元へ制御を戻す。
 * @effect mainはFilesystemを読み取り、観測結果を標準出力へ返す。
 * @failure mainは入力不正または下位処理の失敗を呼出し側へ返す。
 * @invariant mainは宣言した境界以外へEffectを拡張しない。
 * @boundary FilesystemとProcess内Domain処理の境界。
 * @security N/A: mainはAuthority、秘密値または信頼判断を扱わない。
 * @concurrency 同期のSource観測だけを行う。
 */
function main() {
  assertSupportedCoordinatorNodeRuntime(process.versions.node);
  if (process.argv.length === 3 && process.argv[2] === "--describe-source") {
    const observation = observeDevelopmentSource();
    process.stdout.write(
      `${JSON.stringify(
        observation
          ? {
              status: "observed",
              scope: observation.scope,
              expectedSourceSha256: observation.sourceSha256,
              fileCount: observation.fileCount,
              totalBytes: observation.totalBytes,
              releaseAuthorityConferred: false,
              providerEffectIssued: false,
            }
          : {
              status: "blocked",
              reason: "measurement_source_observation_unavailable",
              releaseAuthorityConferred: false,
              providerEffectIssued: false,
            },
      )}\n`,
    );
    process.exitCode = observation ? 0 : 2;
    return;
  }
  throw new Error("measurement_arguments_invalid");
}

if (path.resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch {
    process.stdout.write(
      `${JSON.stringify({ status: "blocked", reason: "measurement_arguments_invalid" })}\n`,
    );
    process.exitCode = 2;
  }
}
