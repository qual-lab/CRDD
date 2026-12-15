/**
 * 参照先の現在観測と参照mapを所有する。
 *
 * @responsibility 元の参照解決順、未観測と診断を維持する。
 * @trace ARCH-000001
 */

import fs from "node:fs";
import path from "node:path";
import {
  parseArtifact,
  parseMarkdownLinkReference,
} from "@qual-lab/crdd-document-model";
import type { DocumentReferenceMap } from "../report/types.ts";
import { isWithin, pathContainsSymbolicLink, samePath } from "./observe.ts";
import type { LinkRecord, LinkResolution } from "./types.ts";

/**
 * 現在参照を解決する起動内Readerを構築する。
 *
 * @responsibility 読取り順・例外・対象集合の既存条件を維持する。
 * @trace ARCH-000001
 * @input root: 初期確認済みRoot。
 * @returns 現在参照の解決関数。
 * @precondition Rootの初回確認が済んでいる。
 * @postcondition Readerは状態を保持しない。
 * @effect 返却関数が参照先の存在・Link境界を同期観測する。書込みなし。
 * @failure 読取り失敗は元の処置で伝播する。
 * @invariant Root外・Link・基準版例外の受理集合を変更しない。
 * @boundary Checker内部の観測とCLI拒否の境界。
 * @security 観測失敗を安全と見なさない。
 * @concurrency N/A: 起動内の同期処理。
 */
export function createDocumentReferenceReader(root: string): {
  resolveLocalTarget: (source: string, raw: string) => LinkResolution;
} {
  /**
   * Local Targetを一意に解決する。
   *
   * @responsibility Local Targetの候補集合、解決規則、曖昧時の拒否境界を所有する。
   * @trace ARCH-000001
   * @input source: string、raw: string
   * @returns LinkResolutionを返す。
   * @precondition 「source: string、raw: string」がresolveLocalTargetの入力契約を満たす。
   * @postcondition resolveLocalTargetの責務を完了した結果だけを返す。
   * @effect 現在参照先と配布ひな型の正本候補の存在・Link境界を同期観測する。書込みなし。
   * @failure N/A: resolveLocalTargetは独自の失敗分岐を所有しない。
   * @invariant resolveLocalTargetは宣言した境界以外へEffectを拡張しない。
   * @boundary FilesystemとProcess内Domain処理の境界。
   * @security N/A: resolveLocalTargetはAuthority、秘密値または信頼判断を扱わない。
   * @concurrency N/A: resolveLocalTargetは共有非同期状態を持たない同期処理である。
   */
  function resolveLocalTarget(source: string, raw: string): LinkResolution {
    const parsed = parseMarkdownLinkReference(raw);
    const targetText = parsed.target;
    const anchor = parsed.anchor;
    if (/^(?:https?|mailto|tel):/i.test(targetText)) {
      return {
        external: true,
        target: null,
        anchor,
        targetText,
        decodeError: parsed.decodeError,
        outsideRoot: false,
      };
    }
    let target = targetText
      ? path.resolve(path.dirname(source), targetText)
      : source;
    if (!isWithin(root, target)) {
      return {
        external: false,
        target,
        anchor,
        targetText,
        decodeError: parsed.decodeError,
        outsideRoot: true,
        symbolicBoundary: false,
      };
    }
    if (pathContainsSymbolicLink(root, target)) {
      return {
        external: false,
        target,
        anchor,
        targetText,
        decodeError: parsed.decodeError,
        outsideRoot: false,
        symbolicBoundary: true,
      };
    }
    const templateCrdd = path.join(root, "template", "00_CRDD");
    if (
      !fs.existsSync(target) &&
      source.startsWith(path.join(root, "template") + path.sep) &&
      target.startsWith(templateCrdd + path.sep)
    ) {
      const distributedName = path.relative(templateCrdd, target);
      const canonicalTarget = path.join(root, distributedName);
      if (
        !pathContainsSymbolicLink(root, canonicalTarget) &&
        fs.existsSync(canonicalTarget)
      ) {
        target = canonicalTarget;
      }
    }
    return {
      external: false,
      target,
      anchor,
      targetText,
      decodeError: parsed.decodeError,
      outsideRoot: false,
      symbolicBoundary: pathContainsSymbolicLink(root, target),
    };
  }
  return { resolveLocalTarget };
}

/**
 * 指定参照先の内向き・外向き参照を既存の順序で集計する。
 *
 * @responsibility 読取り順・例外・対象集合の既存条件を維持する。
 * @trace ARCH-000001
 * @input input: 同じ起動で観測したRoot・対象・参照・基準版情報。cliError: 既存の受付拒否。
 * @returns 未指定ならnull、指定ありなら従来のDocumentReferenceMap。
 * @precondition Rootの初回確認・File探索が完了している。
 * @postcondition 入力の参照順を保持して対象を返す。
 * @effect Filesystemを同期読取りし、基準版の未検査事項を入力のuncheckedItemsへ追加する。拒否時はcliErrorを呼ぶ。File書込みなし。
 * @failure 観測失敗と拒否callbackの例外を伝播する。
 * @invariant Root外・Link・基準版例外の受理集合を変更しない。
 * @boundary Checker内部の観測とCLI拒否の境界。
 * @security 観測失敗を安全と見なさない。
 * @concurrency N/A: 起動内の同期処理。
 */
export function buildDocumentReferenceMap(
  input: Readonly<{
    root: string;
    referencesValue: string | null;
    linkRecords: readonly LinkRecord[];
    gitlinkRoots: readonly string[];
    isBaselineSubmodule: boolean;
    adoptedBaselineRoot: string | null;
    allFileSet: ReadonlySet<string>;
    uncheckedItems: Set<string>;
  }>,
  cliError: (message: string) => never,
): DocumentReferenceMap | null {
  const {
    root,
    referencesValue,
    linkRecords,
    gitlinkRoots,
    isBaselineSubmodule,
    adoptedBaselineRoot,
    allFileSet,
    uncheckedItems,
  } = input;
  const relative = (file: string) =>
    path.relative(root, file).replaceAll("\\", "/") || ".";
  const gitlinkRootFor = (target: string) =>
    gitlinkRoots.find((item) => isWithin(item, target)) ?? null;
  let referenceMap: DocumentReferenceMap | null = null;
  if (referencesValue) {
    const referenceTarget = path.resolve(root, referencesValue);
    if (!isWithin(root, referenceTarget)) {
      cliError("--references must stay under the target root.");
    }
    if (pathContainsSymbolicLink(root, referenceTarget)) {
      cliError(
        `--references must not traverse a symbolic link: ${relative(referenceTarget)}`,
      );
    }
    const referenceGitlink = gitlinkRootFor(referenceTarget);
    const referenceIsInAdoptedBaseline =
      referenceGitlink &&
      isBaselineSubmodule &&
      adoptedBaselineRoot &&
      samePath(referenceGitlink, adoptedBaselineRoot);
    if (referenceGitlink && !referenceIsInAdoptedBaseline) {
      cliError(
        `--references points into a Gitlink submodule. Run the checker with --root ${relative(referenceGitlink)} after initializing that submodule.`,
      );
    }
    if (!fs.existsSync(referenceTarget)) {
      cliError(`--references does not exist: ${referencesValue}`);
    }
    const referenceStat = fs.statSync(referenceTarget);
    if (!referenceStat.isFile() && !referenceStat.isDirectory()) {
      cliError(`--references is not a file or directory: ${referencesValue}`);
    }
    const referenceIsInBaselineSubmodule =
      isBaselineSubmodule &&
      adoptedBaselineRoot &&
      isWithin(adoptedBaselineRoot, referenceTarget);
    if (referenceStat.isFile() && !allFileSet.has(referenceTarget)) {
      if (!referenceIsInBaselineSubmodule) {
        cliError(
          `--references is outside the project file set: ${referencesValue}`,
        );
      }
    }
    if (referenceIsInBaselineSubmodule) {
      uncheckedItems.add(
        "Outbound references inside the adopted CRDD baseline submodule",
      );
    }
    const isTargetDirectory = referenceStat.isDirectory();
    const inbound = new Map<
      string,
      {
        source: string;
        count: number;
        links: Set<string>;
      }
    >();
    const outbound = new Map<
      string,
      {
        target: string;
        anchor: string | null;
        count: number;
      }
    >();
    for (const record of linkRecords) {
      if (record.external || record.historicalAnnotation === "accepted")
        continue;
      if (
        record.target === referenceTarget ||
        (isTargetDirectory && isWithin(referenceTarget, record.target))
      ) {
        const source = relative(record.source);
        const item = inbound.get(source) ?? {
          source,
          count: 0,
          links: new Set(),
        };
        item.count += 1;
        item.links.add(record.raw);
        inbound.set(source, item);
      }
      if (
        record.source === referenceTarget ||
        (isTargetDirectory && isWithin(referenceTarget, record.source))
      ) {
        const target = relative(record.target);
        const key = `${target}#${record.anchor}`;
        const item = outbound.get(key) ?? {
          target,
          anchor: record.anchor || null,
          count: 0,
        };
        item.count += 1;
        outbound.set(key, item);
      }
    }
    referenceMap = {
      target: relative(referenceTarget),
      inbound: [...inbound.values()].map((item) => ({
        ...item,
        links: [...item.links],
      })),
      outbound: [...outbound.values()],
    };
  }

  return referenceMap;
}

/**
 * 選択済み文書の参照先とAnchorを現在観測する。
 *
 * @responsibility 除外・履歴・入れ子境界と検査件数、既存診断の発行順を所有する。
 * @trace ARCH-000001
 * @input input: 同じ起動の対象・参照・基準版と未検査集合。add: 既存診断収集先。
 * @returns 既存定義によるlocal linkとAnchorの確認件数。
 * @precondition 参照列と検査Scopeを元の順序で構築済みである。
 * @postcondition 観測した診断を追加し、該当する未検査事項を入力Setへ記録する。
 * @effect 対象の存在・metadata・必要なMarkdown本文を同期読取りする。File書込みなし。
 * @failure 元の観測例外とadd例外を伝播し、後続の処理を発行しない。
 * @invariant 旧参照の注記を現在の参照先の実在へ数えない。
 * @boundary 現在Filesystemの観測だけを扱う。
 * @security 未観測・Root外・Link境界を正常な内容検証へ昇格しない。
 * @concurrency N/A: 本起動内の同期検査と短命cache。
 */
export function inspectDocumentLinks(
  input: Readonly<{
    root: string;
    linkRecords: readonly LinkRecord[];
    checkedFiles: ReadonlySet<string>;
    allFileSet: ReadonlySet<string>;
    gitlinkRoots: readonly string[];
    isBaselineSubmodule: boolean;
    adoptedBaselineRoot: string | null;
    uncheckedItems: Set<string>;
  }>,
  add: (severity: string, code: string, file: string, message: string) => void,
): { checkedLocalLinks: number; checkedAnchors: number } {
  const {
    root,
    linkRecords,
    checkedFiles,
    allFileSet,
    gitlinkRoots,
    isBaselineSubmodule,
    adoptedBaselineRoot,
    uncheckedItems,
  } = input;
  const relative = (file: string) =>
    path.relative(root, file).replaceAll("\\", "/") || ".";
  const gitlinkRootFor = (target: string) =>
    gitlinkRoots.find((item) => isWithin(item, target)) ?? null;
  const read = (file: string) => fs.readFileSync(file, "utf8");
  /**
   * 検査対象の本文を読み、DomainのAnchor解析へ渡す。
   *
   * @responsibility 既存の読取り境界と本文解析の接続を所有する。
   * @trace ARCH-000001
   * @input file: string
   * @returns Set<string>を返す。
   * @precondition 「file: string」がanchorsForの入力契約を満たす。
   * @postcondition anchorsForの責務を完了した結果だけを返す。
   * @effect 検査対象のFilesystem本文を既存read経由で読み取る。書込みは行わない。
   * @failure 読取り失敗は既存readの扱いに従い、解析成功へ丸めない。
   * @invariant anchorsForは入力から導いた結果以外の共有状態を変更しない。
   * @boundary 検査対象Fileの読取り結果をDomain公開APIへ渡す。
   * @security N/A: anchorsForはAuthority、秘密値または信頼判断を扱わない。
   * @concurrency N/A: anchorsForは共有非同期状態を持たない同期処理である。
   */
  function anchorsFor(file: string): Set<string> {
    return new Set(
      parseArtifact({ path: relative(file), content: read(file) }).result
        .anchors,
    );
  }
  const anchorCache = new Map<string, Set<string>>();
  let checkedLocalLinks = 0;
  let checkedAnchors = 0;
  for (const record of linkRecords) {
    if (!checkedFiles.has(record.source)) continue;
    if (record.historicalAnnotation === "invalid")
      add(
        "error",
        "historical-reference-not-allowed",
        relative(record.source),
        `[旧参照] is only allowed for local links in editable historical content, not current documents or Related: ${record.raw}`,
      );
    if (record.external) continue;
    const { source, raw, target, anchor } = record;
    if (record.decodeError) {
      add("warning", "malformed-link-encoding", relative(source), raw);
      uncheckedItems.add(
        `Malformed link encoding in ${relative(source)}: ${raw}`,
      );
      continue;
    }
    if (record.outsideRoot) {
      add("warning", "outside-root-link", relative(source), raw);
      uncheckedItems.add(
        `Outside-root local link from ${relative(source)}: ${raw}`,
      );
      continue;
    }
    if (record.symbolicBoundary) {
      add("warning", "symbolic-link-target", relative(source), raw);
      uncheckedItems.add(
        `Symbolic link target from ${relative(source)}: ${raw}`,
      );
      continue;
    }
    if (record.historicalAnnotation === "accepted") {
      uncheckedItems.add(
        `Historical link existence and anchor not inspected in ${relative(source)}`,
      );
      continue;
    }
    const targetGitlink = gitlinkRootFor(target);
    const targetIsInAdoptedBaseline =
      targetGitlink &&
      isBaselineSubmodule &&
      adoptedBaselineRoot &&
      samePath(targetGitlink, adoptedBaselineRoot);
    if (targetGitlink && !targetIsInAdoptedBaseline) {
      add("warning", "gitlink-target-unchecked", relative(source), raw);
      uncheckedItems.add(
        `Gitlink target not inspected from ${relative(source)}: ${raw}`,
      );
      continue;
    }
    if (
      !allFileSet.has(target) &&
      fs.existsSync(target) &&
      !fs.statSync(target).isDirectory() &&
      !(
        isBaselineSubmodule &&
        adoptedBaselineRoot &&
        isWithin(adoptedBaselineRoot, target)
      )
    ) {
      add("warning", "excluded-local-link", relative(source), raw);
      uncheckedItems.add(
        `Excluded local link target from ${relative(source)}: ${raw}`,
      );
      continue;
    }
    if (!fs.existsSync(target)) {
      checkedLocalLinks += 1;
      add("error", "broken-link", relative(source), raw);
      continue;
    }
    checkedLocalLinks += 1;
    if (anchor && target.toLowerCase().endsWith(".md")) {
      checkedAnchors += 1;
      const knownAnchors = anchorCache.get(target) ?? anchorsFor(target);
      anchorCache.set(target, knownAnchors);
      if (!knownAnchors.has(anchor)) {
        add("error", "broken-anchor", relative(source), `${raw} -> #${anchor}`);
      }
    }
  }

  return { checkedLocalLinks, checkedAnchors };
}
