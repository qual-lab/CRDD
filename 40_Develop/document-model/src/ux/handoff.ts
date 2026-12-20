/**
 * UXの引渡し表を内容と出典のモデルへ構築する。
 * @responsibility 二種類の実在表の境界・列・順序を保持し、観測や診断表示を所有しない。
 * @trace ARCH-000008
 */
import {
  captureDocumentTableRows,
  omitMarkdownCommentsAndFencedCode,
  omitMarkdownCommentsOutsideFencedCode,
  parseMarkdownFences,
  parseMarkdownTableRow,
} from "../artifact/markdown.ts";
import { parseMarkdownArtifact } from "../artifact/parse-markdown.ts";
import type {
  ArtifactModel,
  ArtifactSource,
  DocumentTableRow,
  DocumentText,
} from "../artifact/types.ts";

/**
 * 引渡しの記載・比較対象列と局所的な構造成立を保持する。
 * @responsibility 非対象のlabelも原文・出典とともに保持する。
 * @trace ARCH-000008
 * @invariant validは旧表構造だけの結果であり、品質Pass・引渡し済み・認可ではない。
 */
export type UxHandoffModel = Readonly<{
  artifact: ArtifactModel;
  source: ArtifactSource;
  kind: "contract" | "root";
  heading: string;
  section: DocumentText | null;
  tableRows: readonly DocumentTableRow[];
  entries: readonly Readonly<{ label: string; source: DocumentText }>[];
  comparisonLabels: readonly string[];
  expectedLabels: readonly string[];
  valid: boolean;
}>;

/**
 * 定義の四接続を同じ表の可視行から確かめる。
 * @responsibility 線と連続する二列の実行を照合し、散文やインデントコードを義務行に数えない。
 * @trace ARCH-000008
 */
function hasContractTable(
  text: string,
  expectedLabels: readonly string[],
): boolean {
  const rows = text
    .split(/\r?\n/u)
    .flatMap((line, index) =>
      line.startsWith("|")
        ? [{ index, cells: parseMarkdownTableRow(line) }]
        : [],
    );
  const [header, separator, ...entries] = rows;
  const first = header?.cells?.[0];
  return (
    (first === "接続先" || first === "引き渡し先") &&
    header?.cells?.length === 2 &&
    !!header.cells[1] &&
    separator?.cells?.length === 2 &&
    separator.cells.every((cell) => /^:?-+:?$/u.test(cell)) &&
    rows.every((row, offset) => row.index === header.index + offset) &&
    entries.length === expectedLabels.length &&
    entries.every(
      ({ cells }, index) =>
        cells?.length === 2 && cells[0] === expectedLabels[index] && !!cells[1],
    )
  );
}

/**
 * 取得済みUX引渡し表の内容と構造条件を一回の捕捉から返す。
 * @responsibility contractのH2/H3境界とrootのH2境界・関連label選択を区別する。
 * @trace ARCH-000008
 * @input source: 原文と相対Path。heading: 見出し。kind: 定義契約または台帳の表。
 * @returns 原文・出典・全label出現・比較対象と局所的なvalid。
 * @effect N/A: 取得済み値だけを扱う。
 * @failure 未知のkindと解析例外は拒否し、不足を補完しない。
 * @security validを工程の完成・品質・認可の証明にしない。
 */
export function parseUxHandoff(
  source: ArtifactSource,
  heading: string,
  kind: "contract" | "root",
): UxHandoffModel {
  if (kind !== "contract" && kind !== "root")
    throw new Error("unknown_ux_handoff_kind");
  const captured = { path: source.path, content: source.content };
  const visible = omitMarkdownCommentsAndFencedCode(captured.content);
  const visibleHeading =
    kind === "contract"
      ? new RegExp(
          `^ {0,3}###[ \\t]+${heading.slice(4).replace(/[.*+?^$()|[\]{}\\]/gu, "\\$&")}[ \\t]*$`,
          "mu",
        ).exec(visible)
      : null;
  const start =
    kind === "contract"
      ? (visibleHeading?.index ?? -1)
      : visible.indexOf(heading);
  const bodyStart = start + (visibleHeading?.[0].length ?? heading.length);
  const tail = start < 0 ? "" : visible.slice(bodyStart);
  const boundary = tail.search(
    kind === "contract" ? /^ {0,3}#{1,3}(?:[ \t]|$)/mu : /^## /mu,
  );
  const text = boundary < 0 ? tail : tail.slice(0, boundary);
  const line = visible.slice(0, bodyStart).split("\n").length;
  const section =
    start < 0 ? null : { text, location: { path: captured.path, line } };
  const entries = text.split(/\r?\n/u).flatMap((text, index) => {
    const label = text.match(/^\| (?<label>[^|]+) \|/u)?.groups?.label?.trim();
    return label
      ? [
          {
            label,
            source: {
              text,
              location: { path: captured.path, line: line + index },
            },
          },
        ]
      : [];
  });
  const labels = entries
    .map((entry) => entry.label)
    .filter(
      (label) =>
        !/^-+$/u.test(label) &&
        (kind === "contract"
          ? label !== "接続先" && label !== "引き渡し先"
          : label !== "項目"),
    );
  const comparisonLabels =
    kind === "contract"
      ? labels
      : labels.filter((label) =>
          /(引き渡し|伴走入力|UX Contract|Handoff|直接接続|後続Relation)/u.test(
            label,
          ),
        );
  const expectedLabels =
    kind === "contract"
      ? [
          "IA（直後工程への正式な引き渡し）",
          "Quality Analysis / UX（伴走）",
          "UI（後続Contract Relation）",
          "SPEC（後続Contract Relation）",
        ]
      : [
          "IAへの正式な引き渡し",
          "Quality Analysis / UXへの伴走入力",
          "UI／SPECが後続で保持するUX Contract",
        ];
  return {
    artifact: parseMarkdownArtifact(captured),
    source: captured,
    kind,
    heading,
    section,
    tableRows: captureDocumentTableRows({
      path: captured.path,
      content: visible,
    }),
    entries,
    comparisonLabels,
    expectedLabels,
    valid:
      start >= 0 &&
      comparisonLabels.length === expectedLabels.length &&
      comparisonLabels.every(
        (label, index) => label === expectedLabels[index],
      ) &&
      (kind === "root" || hasContractTable(text, expectedLabels)),
  };
}

/**
 * UX入口の工程図にある引き渡しを捕捉する。
 * @responsibility 冒頭の図と三つの引き渡し先を照合し、個別の承認は判定しない。
 * @trace ARCH-000008
 */
export function parseUxHandoffDiagram(source: ArtifactSource): UxHandoffModel {
  const { entries: lines, fences } = parseMarkdownFences(
    omitMarkdownCommentsOutsideFencedCode(source.content).split(/\r?\n/u),
  );
  const boundary =
    lines.find((line) => line.outside && line.text.startsWith("## "))?.index ??
    lines.length;
  const diagrams = fences.filter(({ start }) => start < boundary);
  const diagram =
    diagrams.length === 1 &&
    diagrams[0]?.closed &&
    diagrams[0].language === "text"
      ? diagrams[0]
      : undefined;
  const expectedLabels = ["IA", "Quality Analysis / UX", "UI / SPEC"];
  const line = (diagram?.start ?? 0) + 2;
  const text = diagram?.contents.map(({ text }) => text).join("\n") ?? "";
  const entries = text.split(/\r?\n/u).flatMap((text, index) => {
    const match =
      /^\s*[├└]─→\s*(IA|Quality Analysis \/ UX|UI \/ SPEC)(?=\s|$)/u.exec(text);
    return match?.[1] === undefined
      ? []
      : [
          {
            label: match[1],
            source: {
              text,
              location: { path: source.path, line: line + index },
            },
          },
        ];
  });
  const comparisonLabels = entries.map(({ label }) => label);
  const expectedBranches = [
    /^\s*├─→ IA\s+承認された体験条件と利用の流れを渡す$/u,
    /^\s*├─→ Quality Analysis \/ UX\s+UX工程に伴走する検証義務分析$/u,
    /^\s*└─→ UI \/ SPEC\s+IA完了後、UC定義とIA定義を入力とし、UX定義で流れを参照する$/u,
  ];
  const expectedFlow = [
    /^要求定義（REQ-\*）$/u,
    /^↓ 解く範囲と、どの案でも守る条件を受け取る$/u,
    /^利用者像 ⇄ 要求別UX分析 ← Discoveryのドメイン理解を参照$/u,
    /^↓ 提供する体験と成立条件を定める$/u,
    /^UC定義（UC-\*） ⇄ UX定義（UX-\*） ⇄ 体験マップ$/u,
    ...expectedBranches,
  ];
  const flow =
    diagram?.contents.map(({ text }) => text.trim()).filter(Boolean) ?? [];
  return {
    artifact: parseMarkdownArtifact(source),
    source: { ...source },
    kind: "root",
    heading: "工程図",
    section: diagram ? { text, location: { path: source.path, line } } : null,
    tableRows: [],
    entries,
    comparisonLabels,
    expectedLabels,
    valid:
      flow.length === expectedFlow.length &&
      flow.every((text, index) => expectedFlow[index]?.test(text)),
  };
}
