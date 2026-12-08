/**
 * 一つのコミットに記録されたサブモジュールの参照と宣言を対応付ける。
 * @responsibility 同じコミットのgitlinkと設定を照合し、固定参照を観測する。
 * @packageDocumentation
 * @trace ARCH-000002
 * @trace ARCH-000009
 * @boundary Version Control内部の読取り。展開・通信・認可を行わない。
 */
import { executeGit } from "../git/execute.ts";
import type { EntitySnapshot } from "./layout.ts";
import { observeVerifiedRepositoryLayout } from "./location.ts";
import type { Repository } from "./types.ts";

type CommittedSubmodule = Readonly<{
  path: string;
  name: string;
  objectId: string;
  declaredUrl: string;
}>;

const unavailable = Object.freeze({ status: "unavailable" as const });
const fullObjectId = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/u;
const treeRow = /^([0-7]{6}) (blob|commit|tree) ([0-9a-f]+)\t([\s\S]+)$/u;
const submoduleField = /^submodule\.(.+)\.(path|url)$/u;
const control = /\p{Cc}/u;
// ホストのパス別名になり得る場合、後続が元の名前と取り違えないようにする。
const reserved = /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/iu;

function exactPath(value: string) {
  return value
    .split("/")
    .every(
      (segment) =>
        segment.length > 0 &&
        segment !== "." &&
        segment !== ".." &&
        !/^\.(?:git|crdd)$/iu.test(segment) &&
        !/["*:<>?\\|~]|[. ]$/u.test(segment) &&
        !control.test(segment) &&
        !reserved.test(segment),
    );
}

function nulRows(bytes: Buffer) {
  if (bytes.length === 0) return [];
  const rows = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true })
    .decode(bytes)
    .split("\0");
  if (rows.pop() !== "" || rows.includes("")) throw Error("git_rows_invalid");
  return rows;
}

function sameEntity(left: EntitySnapshot, right: EntitySnapshot) {
  return (
    left.realPath === right.realPath &&
    left.identity.type === right.identity.type &&
    left.identity.dev === right.identity.dev &&
    left.identity.ino === right.identity.ino &&
    left.identity.birthtimeNs === right.identity.birthtimeNs
  );
}

function readGitlinks(rows: readonly string[], oidLength: number) {
  const gitlinks = new Map<string, string>();
  const names = new Map<
    string,
    Readonly<{ path: string; kind: string }> | null
  >();
  let declaration: string | null = null;
  for (const row of rows) {
    const entry = treeRow.exec(row);
    if (!entry) return null;
    const [, mode, kind, oid, relativePath] = entry;
    if (!oid || oid.length !== oidLength || !relativePath) return null;
    const folded = relativePath.toUpperCase();
    names.set(
      folded,
      names.has(folded) ? null : { path: relativePath, kind: kind ?? "" },
    );
    if (folded === ".GITMODULES") {
      if (
        relativePath !== ".gitmodules" ||
        kind !== "blob" ||
        (mode !== "100644" && mode !== "100755") ||
        declaration !== null
      )
        return null;
      declaration = oid;
    }
    if (mode === "160000") {
      if (kind !== "commit" || !exactPath(relativePath)) return null;
      gitlinks.set(relativePath, oid);
    } else if (kind === "commit") return null;
  }
  for (const target of gitlinks.keys()) {
    // 親を含む同名のTree／通常File／Gitlinkをcase別名で取り違えない。
    if (names.get(target.toUpperCase())?.path !== target) return null;
    let prefix = "";
    for (const segment of target.split("/").slice(0, -1)) {
      prefix = prefix === "" ? segment : `${prefix}/${segment}`;
      const parent = names.get(prefix.toUpperCase());
      if (parent?.path !== prefix || parent.kind !== "tree") return null;
    }
  }
  return { declaration, gitlinks };
}

function correlateDeclarations(
  rows: readonly string[],
  gitlinks: ReadonlyMap<string, string>,
) {
  const declarations = new Map<string, { path?: string; url?: string }>();
  for (const row of rows) {
    const newline = row.indexOf("\n");
    const key = newline < 0 ? row : row.slice(0, newline);
    const field = submoduleField.exec(key);
    if (!field) continue;
    const [, name, property] = field;
    if (!name || control.test(name) || newline < 0) return null;
    const value = row.slice(newline + 1);
    if (value.trim().length === 0 || control.test(value)) return null;
    const declaration = declarations.get(name) ?? {};
    if (property === "path") {
      if (declaration.path !== undefined || !exactPath(value)) return null;
      declaration.path = value;
    } else {
      if (declaration.url !== undefined) return null;
      declaration.url = value;
    }
    declarations.set(name, declaration);
  }
  const result: CommittedSubmodule[] = [];
  const seen = new Set<string>();
  for (const [name, declaration] of declarations) {
    const { path, url } = declaration;
    if (!path || !url || seen.has(path)) return null;
    const objectId = gitlinks.get(path);
    if (!objectId) return null;
    seen.add(path);
    result.push(Object.freeze({ path, name, objectId, declaredUrl: url }));
  }
  return seen.size === gitlinks.size ? Object.freeze(result) : null;
}

/**
 * 検証済みリポジトリから、固定コミットのGitlinkと同版の宣言を観測する。
 * @trace ARCH-000002
 * @trace ARCH-000009
 * @effect 固定Git読取りのみ。作業ツリー、Index、設定、履歴を書き換えない。
 * @failure 不正・欠測・対応不明を空の正常結果にしない。
 * @security 宣言URLは未解決の文字列。通信先、許可または子実体の証明ではない。
 * @invariant 現在HEAD、作業ツリーの.gitmodules、include、子の作業内容を使わない。
 */
export function observeCommittedSubmodules(
  repository: Repository,
  commit: string,
) {
  try {
    if (typeof commit !== "string" || !fullObjectId.test(commit))
      return unavailable;
    const observed = observeVerifiedRepositoryLayout(repository);
    if (!observed) return unavailable;
    const { root, layout } = observed;
    const read = (args: readonly string[]) => {
      const value = executeGit(root, args, {
        gitDirectory: layout.gitDirectory.realPath,
      });
      if (
        value.error ||
        value.signal ||
        value.status !== 0 ||
        value.stderr.length !== 0
      )
        throw Error("git_submodule_observation_failed");
      return value.stdout;
    };
    const resolved = read(["rev-parse", "--verify", `${commit}^{commit}`]);
    if (resolved.toString("ascii").trim() !== commit) return unavailable;
    const tree = readGitlinks(
      nulRows(read(["ls-tree", "--full-tree", "-r", "-t", "-z", commit, "--"])),
      commit.length,
    );
    if (!tree) return unavailable;
    const modules = correlateDeclarations(
      tree.declaration
        ? nulRows(
            read([
              "config",
              "--null",
              "--no-includes",
              `--blob=${tree.declaration}`,
              "--list",
            ]),
          )
        : [],
      tree.gitlinks,
    );
    const current = observeVerifiedRepositoryLayout(repository)?.layout;
    return modules &&
      current &&
      sameEntity(layout.root, current.root) &&
      sameEntity(layout.gitDirectory, current.gitDirectory) &&
      sameEntity(layout.commonDirectory, current.commonDirectory)
      ? Object.freeze({ status: "observed" as const, commit, modules })
      : unavailable;
  } catch {
    return unavailable;
  }
}
