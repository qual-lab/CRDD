/**
 * @packageDocumentation
 * @responsibility 実行の途中で合図を出す仕掛けと、終わらせる要求を断る子の仕掛け。
 * @trace ERB-ST-049
 * @level ST
 * @scope 試験の準備
 * @boundary 子プロセスとリポジトリ内の一時領域
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
/** Windows では子へ合図を送れないため、領域の持ち主を書いた直後に、自分へ合図を出させる。領域の名前は、root の at-<用途> に残る。 */
export const interrupting = (root: string): string =>
  `--import=data:text/javascript,${encodeURIComponent(
    `import fs from "node:fs";import {syncBuiltinESMExports as sync} from "node:module";import {basename,dirname} from "node:path";const write=fs.writeFileSync;fs.writeFileSync=(at,x,...r)=>{write(at,x,...r);if(basename(String(at))==="owner.json"){write(${JSON.stringify(`${root.replaceAll("\\", "/")}/at-`)}+JSON.parse(x).use,basename(dirname(at)));queueMicrotask(()=>process.emit("SIGINT"))}};sync();`,
  )}`;
/** 生成の子を待たせ、その番号を記し、止める要求を断る。始めの refuse 回だけ断り、その後は通す。 */
export const stubborn = (root: string, refuse: number) => {
  const file = join(root, "stubborn.mjs"),
    note = join(root, "child");
  writeFileSync(
    file,
    `import {writeFileSync,existsSync} from "node:fs";import cp from "node:child_process";
if(process.argv[1]?.endsWith("child.ts")){writeFileSync(${JSON.stringify(note)},String(process.pid));await new Promise(r=>setTimeout(r,600000))}
else{let n=0;const kill=cp.ChildProcess.prototype.kill;
cp.ChildProcess.prototype.kill=function(...a){if(++n>${refuse})return kill.apply(this,a);this.emit("error",Object.assign(Error("kill EPERM"),{code:"EPERM"}));return false};
const t=setInterval(()=>{if(existsSync(${JSON.stringify(note)})){clearInterval(t);process.emit("SIGINT")}},50);t.unref()}`,
  );
  return {
    note,
    env: { NODE_OPTIONS: `--import=${pathToFileURL(file).href}` },
  };
};
export const pidAt = (note: string) => Number(readFileSync(note, "utf8"));
export const running = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
