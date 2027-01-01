/**
 * キャンバスの自動配置と、線の通り道。
 *
 * @responsibility まとまりごとに格子へ置き、線を格子の溝だけに通す。同じ入力からは同じ配置を返す。何を表す図かは知らない。
 * @trace ARCH-000003
 */
import { must } from "../../contracts/must.ts";
import { around, type Point, type Rect, type Size } from "./view.ts";

export type Cell = Size & { id: string };
export type Group = {
  id: string;
  cells: readonly Cell[];
};
/** 項目かまとまりの間の線。 */
export type Wire = { id: string; from: string; to: string };
export type Arranged = {
  cells: ReadonlyMap<string, Rect>;
  /** まとまりの範囲。見出しの帯を含む。 */
  groups: ReadonlyMap<string, Rect>;
  wires: ReadonlyMap<string, readonly Point[]>;
  all: Rect;
};
export const spacing = {
  /** 列と行の間。線の数に応じて広げる。 */
  column: 112,
  row: 72,
  lane: 12,
  /** まとまりの縁と、中の項目の間。 */
  edge: 28,
  head: 56,
} as const;
/** 格子の上の場所。まとまりは、列の幅を持つ。 */
type Spot = { first: number; last: number; row: number; group: boolean };
type Piece = { wire: number; of: string; from: number; to: number };

/** まとまりの列の数。横長の画面に収まる形へ寄せる。 */
const columnsOf = (n: number, rows: number | undefined): number =>
  rows ? Math.ceil(n / rows) : n <= 3 ? n : Math.ceil(Math.sqrt(n * 1.5));
/** 重なる区間を、別の車線へ分ける。同じ起点の線は、一つの車線を分け合う。 */
function lanesOf(pieces: readonly Piece[]): {
  lane: ReadonlyMap<number, number>;
  count: number;
} {
  const spans = new Map<string, { from: number; to: number }>();
  for (const { of, from, to } of pieces) {
    const was = spans.get(of);
    spans.set(of, {
      from: Math.min(from, to, was?.from ?? from),
      to: Math.max(from, to, was?.to ?? to),
    });
  }
  const ends: number[] = [],
    by = new Map<string, number>();
  for (const [of, s] of [...spans].sort(
    ([a, x], [b, y]) => x.from - y.from || x.to - y.to || (a < b ? -1 : 1),
  )) {
    let i = ends.findIndex((end) => end < s.from);
    if (i < 0) i = ends.length;
    ends[i] = s.to;
    by.set(of, i);
  }
  return {
    lane: new Map(pieces.map((p) => [p.wire, must(by.get(p.of))])),
    count: ends.length,
  };
}
export function arrange(
  groups: readonly Group[],
  wires: readonly Wire[],
  /** rows は、一つのまとまりの行の上限。指定すると、まとまりを左から一列に並べる。 */
  { rows }: { rows?: number } = {},
): Arranged {
  const some = groups.filter((g) => g.cells.length),
    wide = some.map((g) => columnsOf(g.cells.length, rows)),
    total = some.reduce((n, g) => n + g.cells.length, 0),
    most = rows
      ? Number.POSITIVE_INFINITY
      : Math.max(...wide, Math.ceil(Math.sqrt(total * 1.7)), 1);
  // まとまりを、空きのある最初の棚へ置く。
  const shelves: { used: number; rows: number }[] = [],
    placed = some.map((g, i) => {
      const columns = must(wide[i]);
      let at = shelves.findIndex((s) => s.used + columns <= most);
      if (at < 0) at = shelves.push({ used: 0, rows: 0 }) - 1;
      const shelf = must(shelves[at]),
        first = shelf.used;
      shelf.used += columns;
      shelf.rows = Math.max(shelf.rows, Math.ceil(g.cells.length / columns));
      return { group: g, columns, first, shelf: at };
    });
  const before = (shelf: number) =>
      shelves.slice(0, shelf).reduce((n, s) => n + s.rows, 0),
    spots = new Map<string, Spot>(),
    /** 列ごとの幅と、行ごとの高さ。 */
    widths: number[] = [],
    heights: number[] = [],
    sizes = new Map<string, Size>();
  for (const { group, columns, first, shelf } of placed) {
    const row = before(shelf);
    spots.set(group.id, { first, last: first + columns - 1, row, group: true });
    group.cells.forEach((c, i) => {
      const column = first + (i % columns),
        r = row + Math.floor(i / columns);
      spots.set(c.id, { first: column, last: column, row: r, group: false });
      sizes.set(c.id, c);
      widths[column] = Math.max(widths[column] ?? 0, c.width);
      heights[r] = Math.max(heights[r] ?? 0, c.height);
    });
  }
  // 通り道を、格子の番号で決める。座標は、溝の幅が決まってから求める。
  const tall = new Map<number, Piece[]>(),
    flat = new Map<number, Piece[]>(),
    put = (to: Map<number, Piece[]>, gutter: number, piece: Piece) =>
      to.set(gutter, [...(to.get(gutter) ?? []), piece]);
  const routes = wires.flatMap((w, wire) => {
    const a = spots.get(w.from),
      b = spots.get(w.to);
    if (!a || !b || w.from === w.to) return [];
    const right = a.last < b.first || !(b.last < a.first),
      enterLeft = a.last < b.first,
      out = right ? a.last + 1 : a.first,
      into = enterLeft ? b.first : b.last + 1,
      // 項目の高さの途中を 2r+1、行の間の溝を 2r で表す。
      from = a.row * 2 + 1,
      to = b.row * 2 + 1,
      across = a.row < b.row ? b.row : b.row + 1,
      of = `${w.from}\n${right}`;
    if (out === into) put(tall, out, { wire, of, from, to });
    else {
      put(tall, out, { wire, of, from, to: across * 2 });
      put(flat, across, { wire, of, from: out, to: into });
      put(tall, into, { wire, of: `${of}\n${into}`, from: across * 2, to });
    }
    return [{ w, wire, a, b, right, enterLeft, out, into, across }];
  });
  const tallLanes = new Map([...tall].map(([g, p]) => [g, lanesOf(p)])),
    flatLanes = new Map([...flat].map(([g, p]) => [g, lanesOf(p)]));
  const { column, row, lane, edge, head } = spacing,
    lefts: number[] = [],
    tops: number[] = [],
    starts = new Set(shelves.map((_, i) => before(i)));
  let x = 0;
  for (let i = 0; i <= widths.length; i++) {
    // まとまりの縁と車線が、項目に触れない幅を取る。
    x += Math.max(column, edge * 2 + (tallLanes.get(i)?.count ?? 0) * lane);
    lefts[i] = x;
    x += widths[i] ?? 0;
  }
  let y = 0;
  for (let i = 0; i <= heights.length; i++) {
    y += Math.max(row, 32 + (flatLanes.get(i)?.count ?? 0) * lane);
    // 棚が替わる所は、前のまとまりの縁と、次のまとまりの見出しの帯を空ける。
    if (starts.has(i)) y += head + edge;
    tops[i] = y;
    y += heights[i] ?? 0;
  }
  const cells = new Map<string, Rect>(),
    boxes = new Map<string, Rect>();
  for (const [id, size] of sizes) {
    const { first, row: r } = must(spots.get(id));
    cells.set(id, {
      x: must(lefts[first]),
      y: must(tops[r]),
      width: size.width,
      height: size.height,
    });
  }
  for (const { group } of placed) {
    const r = around(group.cells.map((c) => must(cells.get(c.id))));
    boxes.set(group.id, {
      x: r.x - edge,
      y: r.y - head,
      width: r.width + edge * 2,
      height: r.height + head + edge,
    });
  }
  /** 縦の溝の車線。左の列のすぐ右から数える。 */
  const tallAt = (gutter: number, wire: number): number => {
      const room = must(lefts[gutter]),
        { lane: by, count } = must(tallLanes.get(gutter));
      return (
        room -
        Math.max(column, edge * 2 + count * lane) / 2 +
        (must(by.get(wire)) - (count - 1) / 2) * lane
      );
    },
    flatAt = (gutter: number, wire: number): number => {
      const { lane: by } = must(flatLanes.get(gutter)),
        // 行の高さは列で違うので、線はいちばん高い項目の下に通す。
        above = gutter ? must(tops[gutter - 1]) + must(heights[gutter - 1]) : 0;
      return (
        above +
        (gutter && starts.has(gutter) ? edge : 0) +
        16 +
        must(by.get(wire)) * lane
      );
    },
    end = (id: string, s: Spot, right: boolean, out: boolean): Point => {
      const r = must(s.group ? boxes.get(id) : cells.get(id));
      return {
        x: right ? r.x + r.width : r.x,
        y: r.y + (s.group ? head / 2 : r.height * (out ? 0.42 : 0.58)),
      };
    };
  const paths = new Map<string, readonly Point[]>(
    routes.map(({ w, wire, a, b, right, enterLeft, out, into, across }) => {
      const from = end(w.from, a, right, true),
        to = end(w.to, b, !enterLeft, false),
        x1 = tallAt(out, wire);
      if (out === into)
        return [
          w.id,
          [from, { x: x1, y: from.y }, { x: x1, y: to.y }, to],
        ] as const;
      const x2 = tallAt(into, wire),
        y1 = flatAt(across, wire);
      return [
        w.id,
        [
          from,
          { x: x1, y: from.y },
          { x: x1, y: y1 },
          { x: x2, y: y1 },
          { x: x2, y: to.y },
          to,
        ],
      ] as const;
    }),
  );
  return {
    cells,
    groups: boxes,
    wires: paths,
    all: around([...boxes.values(), ...cells.values()]),
  };
}
