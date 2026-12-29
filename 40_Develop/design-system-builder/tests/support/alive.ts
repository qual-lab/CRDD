/**
 * @packageDocumentation
 * @responsibility 試験の実行の入口（scripts/test.ts）が終わったら、残っている試験のプロセスも終わらせる。入口が強制終了されて、終わりを伝えられない場合も含む。
 * @trace ERB-ST-049
 * @level ST
 * @scope 試験の後始末
 * @boundary 同じ機器の中の名前付きの待受けにつなぐだけで、試験の内容には触れない
 */
import { connect } from "node:net";
import { place } from "./slots.ts";
const c = connect(place("suite", 0));
c.unref();
c.on("error", () => {});
// 終わりの処理（ブラウザーと子プロセスの終了、作業領域の削除）は、それぞれの補助が exit で行う。
c.once("close", () => process.exit(1));
