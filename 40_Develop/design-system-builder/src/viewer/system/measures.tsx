/**
 * 値の台帳に添える採寸の見本。
 *
 * @responsibility 案内の JSON が挙げた共通の役割を、選択中のブランド・テーマで描いて測る。どの役割を並べるかは決めない。
 * @trace ARCH-000003
 */
import {
  type CSSProperties,
  type ReactNode,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { Measures, TypeLine } from "../../contracts/guide.ts";
import { must } from "../../contracts/must.ts";
import { variable } from "../../renderers/web/bindings.ts";
import { guide } from "./guide.ts";
import { Placed } from "./placed.tsx";
import { rootPath } from "./product.tsx";
import {
  brands,
  type Mode,
  narrowWidth,
  semantic,
  useBrand,
} from "./system.ts";
import { Fixed } from "./variants.tsx";

const base = (role: string) => `var(${variable(`Semantic.Base.${role}`)})`;
function Wrap({ id, children }: { id: Mode; children: ReactNode }) {
  return (
    <div className="system sample-live" data-brand={useBrand()} data-mode={id}>
      {children}
    </div>
  );
}
function Radii({ shape }: { shape: NonNullable<Measures["shape"]> }) {
  const b = useBrand(),
    provider = must(brands[b]),
    pair = (theme: string) =>
      [shape.surface, shape.control]
        .map((role) => {
          const v = semantic[b]?.[theme]?.tokens[`Semantic.Base.${role}`]
            ?.$value as { value?: number; unit?: string } | undefined;
          return v?.unit ? v.value : "—";
        })
        .join(" ／ ");
  return (
    <>
      <h2>外周 ／ 操作の半径</h2>
      <div className="tone-grid">
        {Object.entries(provider.themes).map(([id, x]) => (
          <Wrap key={id} id={id as Mode}>
            <strong>{x.name}</strong>
            <div
              className="corner"
              style={{ borderRadius: base(shape.surface) }}
            >
              外周
              <div style={{ borderRadius: base(shape.control) }}>操作</div>
            </div>
            {pair(id)} px
            <small>
              {id === provider.defaultTheme
                ? "基準"
                : pair(id) === pair(provider.defaultTheme)
                  ? "同"
                  : "差"}
            </small>
          </Wrap>
        ))}
      </div>
    </>
  );
}
/** 文字の役割と、読む場面。大きさ・太さ・行高はすべて共通の役割から取る。 */
function TypeBook({
  type,
  focus,
}: {
  type: NonNullable<Measures["type"]>;
  focus: Mode;
}) {
  const brand = useBrand(),
    host = useRef<HTMLDivElement>(null),
    [metrics, set] = useState<readonly string[]>([]),
    styleOf = (x: TypeLine): CSSProperties => ({
      ...(x.family
        ? { fontFamily: base(`Typography.${x.family}.FontFamily`) }
        : {}),
      fontSize: base(`Typography.${x.size}.FontSize`),
      fontWeight: base(`Typography.${x.weight}.FontWeight`),
      lineHeight: base(`Typography.${x.line}.LineHeight`),
      fontVariantNumeric: x.figures ? "var(--type-figures)" : "normal",
    });
  // biome-ignore lint/correctness/useExhaustiveDependencies: ブランドを替えると、書体が変わる
  useLayoutEffect(() => {
    const el = must(host.current),
      measure = () =>
        set(
          Array.from(el.querySelectorAll("p"), (p) => {
            const c = getComputedStyle(p);
            return [
              `${Math.round(p.getBoundingClientRect().height / Number.parseFloat(c.lineHeight))}行`,
              c.fontFamily.split(",")[0],
              c.fontSize,
              c.fontWeight,
              `行 ${c.lineHeight}`,
              `字間 ${c.letterSpacing}`,
              `数字 ${c.fontVariantNumeric}`,
            ].join("　");
          }),
        ),
      ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, [brand]);
  return (
    <>
      <div ref={host}>
        <Wrap id={focus}>
          {type.lines.map((x, i) => (
            <section key={x.name} className="type-line">
              <b>{x.name}</b>
              <p style={styleOf(x)}>{x.text ?? type.text}</p>
              <small>
                Typography.{x.size}.FontSize　{metrics[i]}
              </small>
            </section>
          ))}
        </Wrap>
      </div>
      {type.use && (
        <>
          <h2>一覧で読む</h2>
          <Wrap id={focus}>
            <Placed use={type.use} />
          </Wrap>
        </>
      )}
    </>
  );
}
type Read = (role: string) => string | undefined;
function Spacing({
  spacing,
  read,
}: {
  spacing: NonNullable<Measures["spacing"]>;
  read: Read;
}) {
  return (
    <>
      <div className="measure-grid">
        {spacing.boxes.map((x) => (
          <div key={x.role}>
            <b>{x.name}</b>
            <p>
              ↔ {read(x.inline)}　↕ {read(x.block)}
            </p>
            <div
              className="ruler"
              style={
                {
                  "--ruler-x": base(x.inline),
                  "--ruler-y": base(x.block),
                  padding: "var(--ruler-y) var(--ruler-x)",
                  ...(x.open ? { paddingTop: 0 } : {}),
                } as CSSProperties
              }
            >
              <div>結果一覧</div>
            </div>
            <small>{x.role}</small>
          </div>
        ))}
      </div>
      {spacing.gaps.map((x) => (
        <section key={x.role}>
          <p>
            {x.name} · {x.role}　{read(x.role)}
          </p>
          <div
            className="ruler spread"
            style={{
              gap: base(x.role),
              flexDirection: x.column ? "column" : "row",
            }}
          >
            <div>対象</div>
            <div>操作</div>
          </div>
        </section>
      ))}
      {spacing.note && <p>{spacing.note}</p>}
    </>
  );
}
function Sizes({
  sizes,
  read,
}: {
  sizes: NonNullable<Measures["sizes"]>;
  read: Read;
}) {
  return (
    <>
      <div className="sizing">
        <div>
          <Placed use={sizes.use} />
        </div>
        ↔ ↕ {read(sizes.control)}（{sizes.control}）
      </div>
      <p>
        ↕ 行の下限 {read(sizes.row)}（{sizes.row}
        ）。文字が折り返すと高くなります。
      </p>
      {sizes.list && <Placed use={sizes.list} />}
      {sizes.note && <p>{sizes.note}</p>}
    </>
  );
}
function Shape({
  shape,
  read,
}: {
  shape: NonNullable<Measures["shape"]>;
  read: Read;
}) {
  return (
    <>
      {["実寸", "2倍"].map((v, i) => (
        <section key={v}>
          <p>{v}</p>
          <div
            className="corner"
            style={{ zoom: 1 + i, borderRadius: base(shape.surface) }}
          >
            <Fixed focus>
              <Placed use={shape.use} />
            </Fixed>
          </div>
        </section>
      ))}
      <p>
        {shape.lines
          .map((x) => `${x.name} ${read(x.role)}（${x.role}）`)
          .join(" ／ ")}
      </p>
    </>
  );
}
/** 台帳に添える採寸の見本を持つ種類。 */
export const measuredKinds: readonly string[] = Object.entries({
  Type: "type",
  Spacing: "spacing",
  Dimensions: "sizes",
  Shape: "shape",
} as const).flatMap(([k, at]) => (guide.measures?.[at] ? [k] : []));
export function Values({ kind, focus }: { kind: string; focus: Mode }) {
  const { type, spacing, sizes, shape, note } = guide.measures ?? {},
    brand = useBrand(),
    ref = useRef<HTMLDivElement>(null),
    [values, set] = useState<Readonly<Record<string, string>>>({}),
    read: Read = (role) => values[role];
  // biome-ignore lint/correctness/useExhaustiveDependencies: ブランド・テーマを替えると、役割の値が変わる
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const roles = [
        ...(spacing?.boxes.flatMap((x) => [x.inline, x.block]) ?? []),
        ...(spacing?.gaps.map((x) => x.role) ?? []),
        ...(sizes ? [sizes.control, sizes.row] : []),
        ...(shape?.lines.map((x) => x.role) ?? []),
      ],
      measure = () => {
        const probe = must(el.querySelector<HTMLElement>(".probe"));
        set(
          Object.fromEntries(
            roles.map((role) => {
              probe.style.width = base(role);
              return [role, getComputedStyle(probe).width];
            }),
          ),
        );
      },
      pointer = matchMedia("(pointer:coarse)"),
      ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    addEventListener("resize", measure);
    pointer.addEventListener("change", measure);
    return () => {
      ro.disconnect();
      removeEventListener("resize", measure);
      pointer.removeEventListener("change", measure);
    };
  }, [brand, focus, spacing, sizes, shape]);
  if (kind === "Type") return type && <TypeBook type={type} focus={focus} />;
  return (
    <>
      <div
        ref={ref}
        className="system measure-set"
        data-brand={brand}
        data-mode={focus}
      >
        <i className="probe" />
        {kind === "Spacing" && spacing && (
          <Spacing spacing={spacing} read={read} />
        )}
        {kind === "Dimensions" && sizes && <Sizes sizes={sizes} read={read} />}
        {kind === "Shape" && shape && <Shape shape={shape} read={read} />}
      </div>
      {kind === "Shape" && shape && <Radii shape={shape} />}
      <p>
        現在の適用値を表示。{note && `画面幅${narrowWidth}px以下では${note}`}
        <a href={`${rootPath}Tokens/semantic.html`}>テーマ差分</a>
      </p>
    </>
  );
}
