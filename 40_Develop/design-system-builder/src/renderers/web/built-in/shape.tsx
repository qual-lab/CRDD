/**
 * 組み込みの図形（@Shape）。
 *
 * @responsibility 線と面を座標から描く。いちばん外の図形が座標の範囲を持ち、中の図形は同じ座標に重ねる。座標の計算は定義が持つ。
 * @trace ARCH-000003
 */
import {
  createContext,
  createElement,
  type ReactNode,
  type Ref,
  useContext,
  useId,
} from "react";
import { attributesOf, type Common, useElement } from "./shared.ts";

const Drawing = createContext(false);
export type ShapeProps = Common & {
  ref?: Ref<never> | undefined;
  role?:
    | "Group"
    | "Path"
    | "Line"
    | "Polygon"
    | "Rectangle"
    | "Ellipse"
    | undefined;
  view?: readonly number[] | undefined;
  stretch?: boolean | undefined;
  path?: string | undefined;
  points?: readonly number[] | undefined;
  arrow?: boolean | undefined;
  dash?: readonly number[] | undefined;
  flat?: boolean | undefined;
  x?: number | undefined;
  y?: number | undefined;
  width?: number | undefined;
  height?: number | undefined;
  children?: ReactNode;
};
/** 横・縦の並びを、点の並びにする。 */
const listed = (points: readonly number[] = []) =>
  points
    .flatMap((x, i) => (i % 2 ? [] : [`${x},${points[i + 1] ?? 0}`]))
    .join(" ");
function figure(p: ShapeProps, attributes: object): ReactNode {
  const { x = 0, y = 0, width = 0, height = 0 } = p;
  switch (p.role) {
    case "Path":
      return <path {...attributes} d={p.path} />;
    case "Line":
      return <polyline {...attributes} points={listed(p.points)} />;
    case "Polygon":
      return <polygon {...attributes} points={listed(p.points)} />;
    case "Rectangle":
      return <rect {...attributes} {...{ x, y, width, height }} />;
    case "Ellipse":
      return (
        <ellipse
          {...attributes}
          cx={x + width / 2}
          cy={y + height / 2}
          rx={width / 2}
          ry={height / 2}
        />
      );
    default:
      return createElement("g", attributes, p.children);
  }
}
export function Shape(p: ShapeProps) {
  const inside = useContext(Drawing),
    id = useId(),
    { attach } = useElement<SVGElement>(p.ref, p),
    look = attributesOf(p, "Shape", "ui-shape"),
    open = p.role === "Path" || p.role === "Line",
    line = {
      "data-open": open || undefined,
      vectorEffect: p.stretch ? "non-scaling-stroke" : undefined,
      markerEnd: p.arrow ? `url(#${id})` : undefined,
      strokeDasharray: p.dash?.length ? p.dash.join(" ") : undefined,
      strokeLinecap: p.flat ? "butt" : undefined,
    } as const,
    drawn = { ...look, ...line },
    tip = p.arrow && (
      <marker
        id={id}
        viewBox="0 0 8 8"
        refX="7"
        refY="4"
        markerWidth="7"
        markerHeight="7"
        orient="auto-start-reverse"
      >
        <path d="M0,0 L8,4 L0,8 Z" fill="context-stroke" stroke="none" />
      </marker>
    );
  if (inside)
    return (
      <>
        {tip}
        {figure(p, { ...drawn, ref: attach })}
      </>
    );
  const named = p.label ?? p.labelledBy,
    group = !p.role || p.role === "Group",
    [x = 0, y = 0, width = 0, height = 0] = p.view ?? [];
  return (
    <Drawing.Provider value={true}>
      <svg
        {...look}
        ref={attach}
        role={named ? "img" : undefined}
        aria-label={p.label}
        aria-hidden={named ? undefined : true}
        viewBox={p.view && `${x} ${y} ${width} ${height}`}
        preserveAspectRatio={p.stretch ? "none" : "xMidYMid meet"}
      >
        {tip}
        {group ? p.children : figure(p, line)}
      </svg>
    </Drawing.Provider>
  );
}
