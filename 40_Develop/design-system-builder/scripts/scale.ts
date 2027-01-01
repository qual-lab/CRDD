/**
 * 画面の数を変えた、架空の製品の生成の測定。
 *
 * @responsibility 画面の数ごとに、生成と遷移の抽出の時間・規則と移動の数・出力の容量・プロセスの記憶量を表で示す。時間は機器で変わるため、合否には使わない。
 * @trace ARCH-000003
 */
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { openArea, workBase } from "../src/build/work-area.ts";
import { quay } from "../tests/support/flow.ts";
import { writeDefinitions } from "../tests/support/minimal.ts";
import { withScreens } from "../tests/support/scale.ts";

const mib = (n: number) => (n / 2 ** 20).toFixed(1),
  sizes = (at: string) =>
    readdirSync(at, { recursive: true, withFileTypes: true })
      .filter((x) => x.isFile())
      .map((x) => ({
        name: x.name,
        size: statSync(join(x.parentPath, x.name)).size,
      })),
  sum = (all: readonly number[]) => all.reduce((a, b) => a + b, 0);
function run(script: string, args: readonly string[], env: object = {}) {
  const from = performance.now(),
    r = spawnSync(
      process.execPath,
      [join(import.meta.dirname, script), ...args],
      {
        encoding: "utf8",
        env: { ...process.env, ...env },
        maxBuffer: 2 ** 28,
      },
    );
  if (r.status !== 0) throw Error(`${script} ${r.stderr.slice(-2000)}`);
  return { seconds: (performance.now() - from) / 1000, out: r.stdout };
}
const counts = process.argv.slice(2).map(Number);
if (!counts.length || counts.some((n) => !Number.isInteger(n) || n < 1)) {
  console.error("使い方: npm run scale -- <画面の数> [<画面の数> …]");
  process.exitCode = 2;
} else {
  console.log(
    "| 画面 | 抽出（秒） | 抽出の最大の記憶量（MiB） | 規則 | 移動 | 読めなかった画面 | 生成（秒） | 出力（MiB） | うち画面遷移図（MiB） | ファイル | 生成のプロセスごとの最大の記憶量（MiB） |\n|" +
      "---|".repeat(11),
  );
  const area = openArea(
    workBase(join(import.meta.dirname, "../../..")),
    "scale",
  );
  try {
    for (const count of counts) {
      const root = join(area.dir, String(count)),
        used = join(root, "used"),
        out = join(root, "out");
      writeDefinitions(root, withScreens(count));
      mkdirSync(used);
      // 終わるときの最大の記憶量を、プロセスごとに書く。
      const probe = join(root, "probe.mjs");
      writeFileSync(
        probe,
        `import {isMainThread} from 'node:worker_threads';import {writeFileSync} from 'node:fs';if(isMainThread)process.on('exit',()=>writeFileSync(${JSON.stringify(`${used}/`)}+process.pid,String(process.resourceUsage().maxRSS)))`,
      );
      const built = run(
          "../bin/design-system-builder.ts",
          ["build", "--root", root, "--out", out],
          { NODE_OPTIONS: `--import=${pathToFileURL(probe).href}` },
        ),
        flow = run("flow.ts", [quay, "--root", root]),
        rows = flow.out
          .split("\n")
          .filter((x) => /^\| (?:UI|SCR)-/.test(x))
          .map((x) => x.split("|").map((y) => y.trim())),
        [, seconds, memory] =
          /合計 ([\d.]+) 秒、最大メモリ (\d+) MiB/.exec(flow.out) ?? [],
        files = sizes(out),
        total = (at: number) => sum(rows.map((x) => Number(x[at])));
      console.log(
        `| ${[
          count,
          seconds,
          memory,
          total(4),
          total(5),
          rows.filter((x) => x.at(-2) !== "なし").length,
          built.seconds.toFixed(1),
          mib(sum(files.map((x) => x.size))),
          mib(sum(files.filter((x) => /flow/.test(x.name)).map((x) => x.size))),
          files.length,
          readdirSync(used)
            .map((x) => Number(readFileSync(join(used, x), "utf8")) / 1024)
            .sort((a, b) => b - a)
            .map((x) => x.toFixed(0))
            .join("・"),
        ].join(" | ")} |`,
      );
    }
  } finally {
    area.close();
  }
}
