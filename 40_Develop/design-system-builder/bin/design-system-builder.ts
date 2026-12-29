#!/usr/bin/env node

/**
 * Design System Builder の実行入口。
 *
 * @responsibility 引数をそのまま CLI へ渡し、終了値だけを決める。
 * @trace ARCH-000003
 */
import { main } from "../src/cli.ts";

process.exitCode = await main(process.argv.slice(2));
