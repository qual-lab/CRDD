/**
 * 定義の JSON の読み方。
 *
 * @responsibility 同じ階層に同じキーを二度書いた JSON を受けない（JSON.parse は後の値だけを残し、書き間違いに気づけない）。
 * @trace ARCH-000003
 */
export function parse(text: string, file: string): unknown {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (e) {
    throw Error(`JSON を読めない ${file}：${(e as Error).message}`, {
      cause: e,
    });
  }
  const stack: (Set<string> | null)[] = [],
    path: string[] = [];
  let last = "";
  for (const [m] of text.matchAll(/"(?:[^"\\]|\\.)*"(?:\s*:)?|[{}[\]]/g)) {
    if (m === "{" || m === "[") {
      stack.push(m === "{" ? new Set() : null);
      path.push(last);
    } else if (m === "}" || m === "]") {
      stack.pop();
      path.pop();
    } else if (m.endsWith(":")) {
      last = JSON.parse(m.slice(0, -1).trimEnd()) as string;
      const keys = stack.at(-1);
      if (keys?.has(last))
        throw Error(`定義の重複 ${file} ${[...path.slice(1), last].join(".")}`);
      keys?.add(last);
    }
  }
  return value;
}
