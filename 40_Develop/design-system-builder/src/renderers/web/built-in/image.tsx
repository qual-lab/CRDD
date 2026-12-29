/**
 * 組み込みの画像（@Image）。
 *
 * @responsibility 画像と、登録された図柄を描き、読み込みの結果を知らせる。代わりに何を見せるかは定義が決める。
 * @trace ARCH-000003
 */

import { type IconKey, symbols } from "@crdd/design/icons";
import type { Ref } from "react";
import { useBrandIcons } from "../environment.tsx";
import { attributesOf, type Common, useElement } from "./shared.ts";

/** 図柄を一つも持たない製品でも、同じ形で引く。 */
const paths: Readonly<Record<string, { path: string } | undefined>> = symbols;

export type ImageProps = Common & {
  ref?: Ref<never> | undefined;
  source?: string | undefined;
  symbol?: IconKey | undefined;
  alt?: string | undefined;
  onLoad?: ((width: number, height: number) => void) | undefined;
  onFail?: (() => void) | undefined;
};
export function Image(p: ImageProps) {
  const { attach } = useElement<HTMLImageElement | SVGSVGElement>(p.ref, p),
    own = useBrandIcons(),
    look = attributesOf(p, "Image", "ui-image"),
    named = p.alt ?? p.label;
  if (p.symbol)
    return (
      <svg
        {...look}
        ref={attach}
        data-icon={p.symbol}
        role={named ? "img" : undefined}
        aria-label={named}
        aria-hidden={named ? undefined : true}
        viewBox="0 0 24 24"
        preserveAspectRatio="xMidYMid meet"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={own[p.symbol] ?? paths[p.symbol]?.path} />
      </svg>
    );
  return (
    <img
      {...look}
      ref={attach}
      src={p.source}
      alt={p.alt ?? ""}
      onLoad={
        p.onLoad &&
        ((e) =>
          p.onLoad?.(
            e.currentTarget.naturalWidth,
            e.currentTarget.naturalHeight,
          ))
      }
      onError={p.onFail && (() => p.onFail?.())}
    />
  );
}
