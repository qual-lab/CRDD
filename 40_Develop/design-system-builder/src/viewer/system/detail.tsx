/**
 * 部品の詳細（Preview・Variations・Tokens・Relationships）。
 *
 * @responsibility どの部品も、登録された見本を同じ手順で描く。
 * @trace ARCH-000003
 */

import { samples } from "@product/samples";
import { type ReactNode, useEffect, useLayoutEffect, useState } from "react";
import { must } from "../../contracts/must.ts";
import { type RelationKind, relationKinds } from "../../contracts/relations.ts";
import { type ContractGroup, contractGroups } from "../common/contract.ts";
import {
  connectionTexts,
  kindNames,
  placementText,
  placesText,
} from "../common/structure.ts";
import { customLimit, frameWidth, viewports } from "../common/viewport.ts";
import { useAxes } from "./axes.tsx";
import type { catalog } from "./catalog.ts";
import { defaults, options, Variations } from "./comparison.tsx";
import { MaterialNote } from "./material-note.tsx";
import { pages, rootPath } from "./product.tsx";
import { Mount, type Settings, Tools } from "./sample.tsx";
import { OwnerBook } from "./semantic-book.tsx";
import { BrandScope, type Mode } from "./system.ts";
export type Entry = (typeof catalog)[number];
function Relationships({ owner }: { owner: string }) {
  const own = pages.find((p) => p.id === owner),
    users = pages.filter((p) => p.relations?.some((r) => r.id === owner)),
    linked = (kind: RelationKind) =>
      (own?.relations ?? [])
        .filter((r) => r.kind === kind)
        .flatMap((r) => {
          const page = pages.find((p) => p.id === r.id);
          return page ? [{ page, note: placesText(r.places) }] : [];
        }),
    used = (custom: boolean) =>
      users
        .filter((p) => !!p.custom === custom)
        .map((page) => ({
          page,
          note: (page.relations ?? [])
            .filter((r) => r.id === owner && r.kind !== "compose")
            .map(() => "継承")
            .join("・"),
        }));
  const groups = (
    [
      ...relationKinds.map(
        (k) => [kindNames[k], linked(k), k === "compose"] as const,
      ),
      ["使用している部品", used(false), true] as const,
      ["使用している Custom 部品", used(true), false] as const,
    ] as const
  ).filter(([, links, always]) => always || links.length > 0);
  return (
    <section className="doc-section" id="relationships" tabIndex={-1}>
      <h2>Relationships</h2>
      <dl className="relation-list">
        {groups.map(([label, links]) => (
          <div key={label}>
            <dt>
              {label}（{links.length}）
            </dt>
            <dd>
              {links.length ? (
                links.map(({ page, note }) => (
                  <a key={page.id} href={rootPath + page.path}>
                    {page.name}
                    {note && <small>{note}</small>}
                  </a>
                ))
              ) : (
                <span>記載なし</span>
              )}
            </dd>
          </div>
        ))}
        <div>
          <dt>構成</dt>
          <dd>
            {own?.structure?.length ? (
              <ol className="structure">
                {own.structure.map((p, i) => (
                  <li
                    // biome-ignore lint/suspicious/noArrayIndexKey: 並びそのものが内容で、入れ替わらない
                    key={i}
                    style={{ marginInlineStart: p.depth * 16 }}
                  >
                    {placementText(p)}
                    {connectionTexts(p).map((x) => (
                      <small key={x}>{x}</small>
                    ))}
                  </li>
                ))}
              </ol>
            ) : (
              <span>記載なし</span>
            )}
          </dd>
        </div>
      </dl>
    </section>
  );
}
function Contract({ groups }: { groups: readonly ContractGroup[] }) {
  return groups.map((g) => (
    <div key={g.title} className="contract-group">
      <strong>{g.title}</strong>
      <ul className="contract">
        {g.rows.map((r) => (
          <li key={r.name}>
            <code>{r.name}</code> <span>{r.text}</span>
            {r.note && <small>{r.note}</small>}
            {r.asks && <Contract groups={r.asks} />}
          </li>
        ))}
      </ul>
    </div>
  ));
}
/** 外へ約束するものと、差し込み先が中身に求めるもの。 */
function Interfaces({ owner }: { owner: string }) {
  const contract = pages.find((p) => p.id === owner)?.contract;
  return (
    <section className="doc-section" id="interface" tabIndex={-1}>
      <h2>公開Interface</h2>
      {contract && <Contract groups={contractGroups(contract)} />}
    </section>
  );
}
/** 生成はできるが確かめたい点。ないときは章を作らない。 */
function Notices({ owner }: { owner: string }) {
  const list = pages.find((p) => p.id === owner)?.notices;
  if (!list?.length) return null;
  return (
    <section className="doc-section">
      <h2>確かめたい点</h2>
      <ul>
        {list.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
    </section>
  );
}
/** 章へ移る。固定の操作帯に隠れない位置へ送る。 */
function jump(id: string) {
  const target = document.getElementById(id);
  target?.focus({ preventScroll: true });
  if (target)
    window.scrollBy(
      0,
      target.getBoundingClientRect().top -
        (document.getElementById("page-tools")?.getBoundingClientRect()
          .bottom || 0) -
        12,
    );
}
export function Detail({ item }: { item: Entry }) {
  const sample = must(samples[item.key]);
  const { b, t, bar } = useAxes();
  const key = item.key;
  const store =
    "specimen:" +
    location.pathname +
    ":" +
    (window === parent ? "direct" : "embedded");
  const [cfg, configure] = useState<Settings>(() => {
    try {
      return (
        JSON.parse(sessionStorage.getItem(store) ?? "null") ?? defaults(sample)
      );
    } catch {
      return defaults(sample);
    }
  });
  const [revision, reset] = useState(0);
  const { viewpoint: tip, format } = item;
  const width = frameWidth(cfg.width, cfg.customWidth);
  function set(c: Settings) {
    configure(c);
    try {
      sessionStorage.setItem(store, JSON.stringify(c));
    } catch {}
  }
  function choose(k: string, v: string) {
    set({ ...cfg, [k]: v, ...sample.resets?.[k] });
    if (!sample.live && k !== "width" && k !== "customWidth")
      reset((r) => r + 1);
  }
  const layout = options(sample, cfg);
  const [chapter, chapterSet] = useState("preview");
  useLayoutEffect(() => {
    function track() {
      const y =
        (document.getElementById("page-tools")?.getBoundingClientRect()
          .bottom || 0) + 36;
      const end =
        scrollY > 0 &&
        Math.ceil(scrollY + innerHeight) >=
          document.documentElement.scrollHeight - 1;
      const focused =
        document.activeElement?.closest<HTMLElement>(".doc-section");
      const active =
        end && focused && focused.getBoundingClientRect().bottom > y
          ? focused.id
          : undefined;
      chapterSet(
        active ||
          (end
            ? "relationships"
            : [
                "relationships",
                "interface",
                "tokens",
                "variants",
                "preview",
              ].find(
                (k) =>
                  (document.getElementById(k)?.getBoundingClientRect().top ??
                    Infinity) <= y,
              ) || "preview"),
      );
    }
    track();
    window.addEventListener("scroll", track, { passive: true });
    document.addEventListener("focusin", track);
    return () => {
      window.removeEventListener("scroll", track);
      document.removeEventListener("focusin", track);
    };
  }, []);
  // 見出しは描画の後に現れるため、ブラウザーの移動に任せず、書体と寸法が決まってから移る。
  useEffect(() => {
    const id = location.hash.slice(1);
    if (!id) return;
    let live = true;
    void document.fonts.ready.then(() =>
      requestAnimationFrame(() => live && jump(id)),
    );
    return () => {
      live = false;
    };
  }, []);
  const preview = (content: (mode: Mode) => ReactNode) => (
    <div className="doc-samples">
      <BrandScope key={b + t} id={b} theme={t}>
        <div>{content(t)}</div>
      </BrandScope>
    </div>
  );
  const Preview = sample.Preview;
  // 見本の描画は Preview と Variations で共通。比較側は操作を返さない。
  const specimen = (c: Settings, update: (v: Settings) => void, k?: number) => (
    <Preview key={k} c={c} update={update} />
  );
  function example(mode: Mode) {
    // 入力欄の幅は置き場所が決める。Preview では実際のフォームに近い幅の枠に置き、表示幅の切替でそれより狭い幅も確かめる。
    const frame = sample.width;
    return (
      <Mount id={mode} flow={!sample.inline?.includes("preview")}>
        {frame ? (
          <div className="form-frame" style={{ maxInlineSize: frame }}>
            {specimen(cfg, set, revision)}
          </div>
        ) : (
          specimen(cfg, set, revision)
        )}
      </Mount>
    );
  }
  return (
    <>
      <Tools>
        <nav className="review-nav" aria-label="このページの章">
          {[
            ["preview", "Preview"],
            ["variants", "Variations"],
            ["tokens", "Tokens"],
            ["interface", "Interface"],
            ["relationships", "Relationships"],
          ].map(([id, name]) => (
            <button
              type="button"
              key={id}
              aria-current={id === chapter ? "location" : undefined}
              onClick={() => jump(must(id))}
            >
              {name}
            </button>
          ))}
        </nav>
      </Tools>
      {bar}
      <section className="doc-section showcase" id="preview" tabIndex={-1}>
        <h2>Preview</h2>
        <div className="picker review-controls">
          {layout.map(([label, values]) => (
            <label key={label}>
              {label}
              <select
                aria-label={label}
                value={cfg[label]}
                onChange={(e) => choose(label, e.target.value)}
              >
                {values.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          ))}
          <label>
            表示幅
            <select
              value={
                cfg.width === "custom" ||
                Object.hasOwn(viewports, cfg.width ?? "")
                  ? cfg.width
                  : "0"
              }
              onChange={(e) => choose("width", e.target.value)}
            >
              <option value="0">自動</option>
              {Object.entries(viewports).map(([key, v]) => (
                <option key={key} value={key}>
                  {`${v.name} · ${v.w}`}
                </option>
              ))}
              <option value="custom">Custom（数値で指定）</option>
            </select>
          </label>
          {cfg.width === "custom" && (
            <label>
              幅（px）
              <input
                type="number"
                min={customLimit.w[0]}
                max={customLimit.w[1]}
                value={cfg.customWidth ?? "1024"}
                onChange={(e) => choose("customWidth", e.target.value)}
              />
            </label>
          )}
          <button
            type="button"
            onClick={() => {
              // 閲覧条件（表示幅）は保ち、見本だけを始めの状態へ戻す。
              set({
                ...defaults(sample),
                width: cfg.width ?? "",
                customWidth: cfg.customWidth ?? "",
              });
              reset(revision + 1);
            }}
          >
            見本を初期化
          </button>
        </div>
        <div
          className="stage-live"
          style={{ maxWidth: width || "100%" }}
          key={revision}
        >
          <MaterialNote>{preview((mode) => example(mode))}</MaterialNote>
        </div>
        {width > 0 && (
          <p className="stage-note">
            見本を置く枠の幅だけを {width}px
            にしています。画面の幅による切替（メディアクエリ）と高さは変わりません。
          </p>
        )}
        {sample.hint && <p>{sample.hint(cfg)}</p>}
        {!layout.length && <p>{tip}</p>}
      </section>
      <section
        className="doc-section"
        id="variants"
        tabIndex={-1}
        data-format={format}
      >
        <h2>Variations</h2>
        {layout.length > 0 && <p>{tip}</p>}
        {preview((mode) => (
          <Variations
            owner={key}
            sample={sample}
            pick={(kind) => {
              set({ ...cfg, Variant: kind, ...sample.resets?.Variant });
              if (!sample.live) reset((r) => r + 1);
              requestAnimationFrame(() => jump("preview"));
            }}
            stage={(x) => (
              <Mount id={mode} flow>
                {x}
              </Mount>
            )}
            render={(c) => specimen(c, () => {})}
          />
        ))}
      </section>
      <section className="doc-section" id="tokens" tabIndex={-1}>
        <h2>Tokens</h2>
        <OwnerBook owner={key} b={b} t={t} />
      </section>
      <Interfaces owner={key} />
      <Relationships owner={key} />
      <Notices owner={key} />
    </>
  );
}
