/**
 * 見本に出ている、面の質感の状態。
 *
 * @responsibility 見本の中の質感を持つ面を見つけ、質感の名前・値・Shader の登録元・描いた経路・基本面にした理由・描いた回数を示し、背後に模様を敷いて見比べられるようにする。質感の名前ごとの処理を持たない。
 * @trace ARCH-000003
 */
import { type ReactNode, useEffect, useRef, useState } from "react";
import { drawnEvent, materials } from "./system.ts";

const routes: Readonly<Record<string, string>> = {
    None: "質感なし",
    Overlay: "反射層を重ねる",
    Base: "不透明な基本面",
  },
  reasons: Readonly<Record<string, string>> = {
    webgl: "WebGL を使えない",
    lost: "WebGL を失った",
    ability: "必要な描画の機能がない",
    plain: "透けない表示か、環境の配色を選んでいる",
    shape: "四隅の角丸が揃わない",
    limit: "大きさか枚数の上限を超える",
    shader: "Shader を組み立てられない（コンソールに理由）",
  };
/** ページを開いてから、登録の場所ごとに描いた回数。見本より先に数え始める。 */
const counts = new Map<string, number>();
addEventListener(drawnEvent, (e) => {
  const name = String((e as CustomEvent).detail);
  counts.set(name, (counts.get(name) ?? 0) + 1);
});
type Face = {
  kind: string;
  value: string;
  route: string;
  reason: string;
  count: number;
};
/** 同じ状態の面は、一つにまとめて数える。 */
function facesIn(root: Element): Face[] {
  const found = new Map<string, Face>();
  for (const el of root.querySelectorAll<HTMLElement>("[data-material]")) {
    const {
        material: route = "None",
        materialKind: kind = "",
        materialReason: reason = "",
      } = el.dataset,
      value = getComputedStyle(el)
        .getPropertyValue("--material")
        .trim()
        .split(/\s+/)
        .slice(1)
        .join(" "),
      key = JSON.stringify([route, kind, reason, value]),
      was = found.get(key);
    if (was) was.count++;
    else found.set(key, { kind, value, route, reason, count: 1 });
  }
  return [...found.values()];
}
/** 見本を包み、質感を持つ面があるときだけ、その状態を下へ示す。 */
export function MaterialNote({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null),
    [faces, set] = useState<readonly Face[]>([]),
    [behind, lay] = useState(false),
    [, tell] = useState(0);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const look = () => set(facesIn(root)),
      drawn = () => tell((n) => n + 1),
      seen = new MutationObserver(look);
    seen.observe(root, {
      subtree: true,
      childList: true,
      attributeFilter: [
        "data-material",
        "data-material-kind",
        "data-material-reason",
        // 値だけが替わったときは、敷いた層が替わる。
        "style",
      ],
    });
    addEventListener(drawnEvent, drawn);
    look();
    return () => {
      seen.disconnect();
      removeEventListener(drawnEvent, drawn);
    };
  }, []);
  return (
    <>
      <div ref={ref} data-behind={behind || undefined}>
        {children}
      </div>
      {faces.length > 0 && (
        <div className="material-note">
          <strong>面の質感</strong>
          <label>
            <input
              type="checkbox"
              checked={behind}
              onChange={(e) => lay(e.target.checked)}
            />
            背後に模様を敷く
          </label>
          <ul>
            {faces.map((f) => {
              const m = Object.hasOwn(materials, f.kind)
                ? materials[f.kind]
                : undefined;
              return (
                <li key={JSON.stringify(f)}>
                  {[f.kind, f.value].filter(Boolean).join(" ")}
                  {f.kind && "："}
                  {routes[f.route] ?? f.route}
                  {f.reason && `（${reasons[f.reason] ?? f.reason}）`}・
                  {f.count} 面
                  {m &&
                    Object.entries(m.shaders).map(([key, s]) => (
                      <small key={key}>
                        {m.owner} {s.source}・描いた回数{" "}
                        {counts.get(`${m.owner} ${f.kind}.${key}`) ?? 0}
                      </small>
                    ))}
                </li>
              );
            })}
          </ul>
          <small>値を決める役割は、下の Tokens で示します。</small>
        </div>
      )}
    </>
  );
}
