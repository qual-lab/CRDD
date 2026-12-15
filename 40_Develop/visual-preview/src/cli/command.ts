/**
 * Visual PreviewのCLI入口。
 *
 * @responsibility 起動Directory相対の配信先とPortを受け付け、開始・停止結果を構造化表示する。
 * @trace ARCH-000003
 */
import fs from "node:fs";
import path from "node:path";
import { startVisualPreview, verifyBrowserZoom } from "../index.ts";

/** CLIの公開範囲は起動Directory配下から明示的に選ぶ。 @trace ARCH-000003 */
function resolveCommandRoot(relativeRoot: string): string {
  const cwd = process.cwd();
  const root = path.resolve(cwd, relativeRoot);
  const relative = path.relative(cwd, root);
  if (
    !relativeRoot ||
    path.isAbsolute(relativeRoot) ||
    /[\u0000-\u001f\u007f]/u.test(relativeRoot) ||
    !relative ||
    relative === ".." ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  )
    throw new Error("visual_preview_root_invalid");
  return root;
}

/**
 * 起動Directoryから最寄りのVersion Control worktree Rootを検証して確定する。
 *
 * @responsibility CLIが書込む一時領域の基準を、Current Working DirectoryではなくRepository Rootへ固定する。
 * @trace ARCH-000003
 * @input N/A: process.cwdを起点にする。
 * @returns Linkを経由しない実Directoryである最寄りworktree RootのAbsolute Pathを返す。
 * @precondition 起動DirectoryがRepository内にある。
 * @postcondition Filesystemを変更せず、検証済みRootだけを返す。
 * @effect Filesystem Metadataを読取る。
 * @failure Rootが見つからない、`.git`がLinkまたは想定外の種別、起動DirectoryがLinkを経由する場合はErrorを投げる。
 * @invariant 親Directory、兄弟Repositoryまたは任意の絶対Pathを書込み基準にしない。
 * @boundary 起動DirectoryとRepository Filesystemの境界。
 * @security 途中のRepository境界が不正・曖昧な場合は一時領域を作らず停止する。
 * @concurrency N/A: 起動時の同期処理である。
 */
function resolveRepositoryRoot(): string {
  let current: string;
  try {
    const cwd = path.resolve(process.cwd());
    current = fs.realpathSync.native(cwd);
    if (path.relative(current, cwd) !== "")
      throw new Error("visual_repository_root_invalid");
  } catch {
    throw new Error("visual_repository_root_invalid");
  }
  for (;;) {
    let marker: fs.Stats | undefined;
    try {
      marker = fs.lstatSync(path.join(current, ".git"));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT")
        throw new Error("visual_repository_root_invalid");
    }
    if (marker !== undefined) {
      if (marker.isSymbolicLink() || !(marker.isDirectory() || marker.isFile()))
        throw new Error("visual_repository_root_invalid");
      return current;
    }
    const parent = path.dirname(current);
    if (parent === current) throw new Error("visual_repository_root_invalid");
    current = parent;
  }
}

/**
 * Zoom検証の一時領域をRepository Root内へ限定して解決する。
 *
 * @responsibility 省略時はRoot直下の`.crdd-tmp/tmp`、明示時はRoot相対PathだけをRoot内で受け付ける。
 * @trace ARCH-000003
 * @input relativeDirectoryに`--temporary-directory`の値（任意）を受け取る。
 * @returns Repository Root内の一時領域のAbsolute Pathを返す。
 * @precondition resolveRepositoryRootでRootを確定できる。
 * @postcondition Filesystemを変更しない。Directoryの実在・非Linkは作業物作成時に検証する。
 * @effect Filesystem Metadataを読取る。
 * @failure 絶対Path、制御文字、Root外またはRoot自身を指す値はErrorを投げる。
 * @invariant Current Working Directory基準の解決とRepository外への書込みを許可しない。
 * @boundary CLI ArgumentとRepository書込み範囲の境界。
 * @security Repository外の一時Directoryを作業物の親にしない。
 * @concurrency N/A: 起動時の同期処理である。
 */
function resolveTemporaryDirectory(
  relativeDirectory: string | undefined,
): string {
  const root = resolveRepositoryRoot();
  if (relativeDirectory === undefined)
    return path.join(root, ".crdd-tmp", "tmp");
  const candidate = path.resolve(root, relativeDirectory);
  const relative = path.relative(root, candidate);
  if (
    !relativeDirectory ||
    path.isAbsolute(relativeDirectory) ||
    /^[a-zA-Z]:/u.test(relativeDirectory) ||
    /[\u0000-\u001f\u007f]/u.test(relativeDirectory) ||
    !relative ||
    relative === ".." ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  )
    throw new Error("visual_temporary_directory_invalid");
  return candidate;
}

/**
 * CLI引数から指定Optionの値を取得する。
 *
 * @responsibility `--name value`形式の単一値Optionを重複なく解決する。
 * @trace ARCH-000003
 * @input argumentValuesにCLI引数、nameにOption名を受け取る。
 * @returns 未指定ならundefined、指定済みなら値を返す。
 * @precondition nameは`--`で始まる固定Option名である。
 * @postcondition 引数配列を変更せず値だけを返す。
 * @effect N/A: Process内の引数を読むだけである。
 * @failure 値欠落または重複時はErrorを投げる。
 * @invariant 最初の値だけを暗黙採用しない。
 * @boundary CLI Argument境界。
 * @security 未知Optionを値として解釈しない。
 * @concurrency N/A: 起動時の同期処理である。
 */
function readOption(
  argumentValues: readonly string[],
  name: string,
): string | undefined {
  const indexes = argumentValues.flatMap((value, index) =>
    value === name ? [index] : [],
  );
  if (indexes.length > 1) throw new Error("visual_preview_option_duplicated");
  const index = indexes[0];
  if (index === undefined) return undefined;
  const value = argumentValues[index + 1];
  if (value === undefined || value.startsWith("--"))
    throw new Error("visual_preview_option_value_required");
  return value;
}

/**
 * Comma区切りOptionを空要素のない値一覧へ変換する。
 *
 * @responsibility CLIのDocument一覧とZoom倍率一覧を共通形式で解析する。
 * @trace ARCH-000003
 * @input valueにComma区切り文字列、reasonに不正時の理由を受け取る。
 * @returns Trim済みの一件以上の値を返す。
 * @precondition valueはreadOptionで単一値として解決済みである。
 * @postcondition 入力文字列を変更せず新しい配列を返す。
 * @effect N/A: Process内文字列だけを解析する。
 * @failure 空文字列または空要素があれば指定reasonのErrorを投げる。
 * @invariant 空要素を暗黙に除外しない。
 * @boundary CLI文字列表現と検証要求配列の境界。
 * @security 制御文字を含む値は後続のPath・数値検証へ渡さない。
 * @concurrency N/A: 共有状態を持たない同期処理である。
 */
function parseList(value: string, reason: string): readonly string[] {
  const items = value.split(",").map((item) => item.trim());
  if (
    items.length === 0 ||
    items.some(
      (item) => item.length === 0 || /[\u0000-\u001f\u007f]/u.test(item),
    )
  )
    throw new Error(reason);
  return items;
}

/**
 * 実Browser Zoom検証Commandを実行する。
 *
 * @responsibility CLI Optionを全数検証し、構造化された実Browser測定結果を出力する。
 * @trace ARCH-000003
 * @input argumentValuesに`verify-zoom`後のCLI引数を受け取る。
 * @returns 検証とcleanup完了時に解決するPromiseを返す。
 * @precondition `--root`、`--documents`、`--zooms`は単一値Optionとして指定する。`--temporary-directory`は最寄りworktree Root相対で、省略時はRoot直下の`.crdd-tmp/tmp`とする。
 * @postcondition 成功・不適合をJSONで一回出力し、不適合時は終了値2を設定する。
 * @effect localhost Preview、専用Browser ProfileおよびHeadless Chromeを一時的に使用する。
 * @failure 入力・起動・観測失敗は呼出し側へErrorを返す。
 * @invariant 狭幅Viewportを実Browser Zoomの代替結果として出力しない。
 * @boundary CLI、Repository、localhost HTTP、Chromiumおよび標準出力の統合境界。
 * @security Absolute Path、DevTools EndpointまたはProfile Pathを出力しない。
 * @concurrency 対象条件を逐次実行し、Profileを共有しない。
 */
async function runZoomVerification(
  argumentValues: readonly string[],
): Promise<void> {
  const known = new Set([
    "--root",
    "--documents",
    "--zooms",
    "--width",
    "--height",
    "--browser",
    "--temporary-directory",
  ]);
  for (let index = 0; index < argumentValues.length; index += 2) {
    const name = argumentValues[index];
    if (name === undefined || !known.has(name))
      throw new Error("visual_zoom_option_unknown");
  }
  const rootRelativePath = readOption(argumentValues, "--root");
  const documentValue = readOption(argumentValues, "--documents");
  if (rootRelativePath === undefined || documentValue === undefined)
    throw new Error("visual_zoom_required_option_missing");
  const zoomValues = parseList(
    readOption(argumentValues, "--zooms") ?? "1,2,4",
    "visual_zoom_factors_invalid",
  ).map(Number);
  const browserExecutablePath = readOption(argumentValues, "--browser");
  const result = await verifyBrowserZoom({
    rootDirectory: resolveCommandRoot(rootRelativePath),
    temporaryDirectory: resolveTemporaryDirectory(
      readOption(argumentValues, "--temporary-directory"),
    ),
    documentPaths: parseList(documentValue, "visual_zoom_documents_invalid"),
    zoomFactors: zoomValues,
    windowSize: {
      width: Number(readOption(argumentValues, "--width") ?? "1280"),
      height: Number(readOption(argumentValues, "--height") ?? "960"),
    },
    ...(browserExecutablePath === undefined ? {} : { browserExecutablePath }),
  });
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  if (result.status !== "passed") process.exitCode = 2;
}

/**
 * Visual Preview CLIを実行する。
 *
 * @responsibility 公開Rootを検証してListenerを開始し、signal時に同じHandleを終了する。
 * @trace ARCH-000003
 * @input N/A: process.argvとprocess.cwdを使用する。
 * @returns CLI Lifecycle完了を表すPromiseを返す。
 * @precondition `--root`は起動Directory配下の相対Path、`--port`は0から65535である。
 * @postcondition 正常終了時はListenerと所有Connectionが残らない。
 * @effect localhost Listenerを開始し、UI成果物を読取る。
 * @failure 入力不正または起動失敗を構造化Errorと終了値1で返す。
 * @invariant Absolute Pathを標準出力または標準Errorへ表示しない。
 * @boundary CLI、Repository Filesystemおよびlocalhost HTTP境界。
 * @security 外部Bind、書込み、Credential受付およびDirectory一覧を提供しない。
 * @concurrency SIGINTとSIGTERMの競合を一回のcloseへ畳む。
 */
export async function runVisualPreviewCommand(): Promise<void> {
  const allArguments = process.argv.slice(2);
  if (allArguments[0] === "verify-zoom") {
    await runZoomVerification(allArguments.slice(1));
    return;
  }
  const argumentValues =
    allArguments[0] === "serve" ? allArguments.slice(1) : allArguments;
  const known = new Set(["--root", "--port"]);
  for (let index = 0; index < argumentValues.length; index += 2) {
    const name = argumentValues[index];
    if (name === undefined || !known.has(name))
      throw new Error("visual_preview_option_unknown");
  }
  const rootRelativePath =
    readOption(argumentValues, "--root") ?? "04_UI/Details/Visual";
  const portValue = readOption(argumentValues, "--port");
  const port = portValue === undefined ? 0 : Number(portValue);
  const handle = await startVisualPreview({
    rootDirectory: resolveCommandRoot(rootRelativePath),
    port,
  });
  process.stdout.write(
    `${JSON.stringify({
      contract: handle.contract,
      status: "ready",
      baseUrl: handle.baseUrl,
      healthUrl: handle.healthUrl,
      readOnly: true,
    })}\n`,
  );
  await new Promise<void>((resolve) => {
    let isStopping = false;
    const stop = () => {
      if (isStopping) return;
      isStopping = true;
      void handle.close().finally(resolve);
    };
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
  });
  process.stdout.write(
    `${JSON.stringify({
      contract: handle.contract,
      status: "closed",
      listenerRemaining: false,
    })}\n`,
  );
}
