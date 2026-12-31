/**
 * @packageDocumentation
 * @responsibility 確認と通知を実際に操作し、確認の文・取消・Esc・二度押しと、失う内容のない操作の直行、割り込みと残り時間、画面を離れた後の通知を確かめる。
 * @trace ERB-ST-052
 * @level ST
 * @scope 生成済みの MessageArea とソース管理の見本
 * @boundary 実際のブラウザー。file: だけを開き、通信はすべて遮断する
 */
import assert from "node:assert/strict";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import {
  clean,
  repository,
} from "../../../../design-system-builder/tests/support/area.ts";
import {
  browserPath,
  shareBrowser,
  type Tab,
} from "../../../../design-system-builder/tests/support/browser.ts";
import { operating } from "../../ui/support/operate.ts";
const design = join(repository, "04_UI/Design_System"),
  screen = "Screens/SCR-000021/index.html",
  part = "Products/Standard/Components/MessageArea/message_area.html",
  whole = "?mode=preview&brand=crdd&theme=default";
describe("確認と通知の操作", {
  // どの試験も、別のタブで開き直してから操作する。
  concurrency: 3,
  skip: browserPath() ? false : "ブラウザーがない（CRDD_BROWSER で指定できる）",
}, () => {
  const browser = shareBrowser("message-profile");
  after(async () => {
    await browser.close();
    clean();
  });
  const opened = operating(browser, design);
  const quiet = (t: Tab) => assert.deepEqual([t.errors, t.requests], [[], []]),
    wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  type Opened = Awaited<ReturnType<typeof opened>>;
  const message = "コミットメッセージ",
    draft = async (t: Opened) => {
      await t.act("press", "コミット ⌃");
      await t.act("type", message, "書きかけ");
    },
    pattern = async (t: Opened) => {
      await t.act("press", "除外パターン");
      await t.act("press", "＋ パターンを追加");
      await t.act("type", "利用者設定に追加", "tmp/");
    };
  /** 名前・確認までの操作・確認を出す操作・確認の全文・確定した後に残ってはならない確認。 */
  const cases: readonly [
    string,
    (t: Opened) => Promise<void>,
    string,
    string,
    string,
  ][] = [
    [
      "下書き破棄",
      draft,
      "下書きを破棄",
      "下書きを破棄しますか？ コミットメッセージだけを消します。ファイルは残ります。 キャンセル 破棄",
      "破棄",
    ],
    [
      "下書きだけで離れる",
      draft,
      "計画と作業",
      "入力中の内容を破棄しますか？ 移ると、コミットメッセージの下書きは失われます。 キャンセル 破棄して移る",
      "破棄して移る",
    ],
    [
      "除外入力だけで離れる",
      pattern,
      "計画と作業",
      "入力中の内容を破棄しますか？ 移ると、追加中の除外パターンは失われます。 キャンセル 破棄して移る",
      "破棄して移る",
    ],
    [
      "両方で離れる",
      async (t) => {
        await draft(t);
        await pattern(t);
      },
      "計画と作業",
      "入力中の内容を破棄しますか？ 移ると、コミットメッセージの下書きと追加中の除外パターンは失われます。 キャンセル 破棄して移る",
      "破棄して移る",
    ],
    [
      "変更破棄",
      async () => {},
      "変更を破棄",
      "変更を破棄しますか？ 1件：src/diff/render.ts。未ステージの変更と未追跡ファイルを失います。ステージ済みの内容は残ります。 キャンセル 変更を破棄",
      "変更を破棄",
    ],
    [
      "部分ステージの置換",
      async () => {},
      "＋ ステージ",
      "ステージ済みの内容を置き換えますか？ 1件：src/diff/render.ts。src/diff/render.ts のステージだけの編集は失われます。作業中の内容は残ります。 キャンセル 置き換える",
      "置き換える",
    ],
    [
      "除外規則の削除",
      async (t) => {
        await t.act("press", "除外パターン");
        await t.act("press", "**/node_modules/");
      },
      "削除",
      "パターンを削除しますか？ **/node_modules/ のみを利用者設定から削除します。ファイルは残ります。 キャンセル 削除",
      "削除",
    ],
  ];
  for (const [name, prepare, ask, text, confirm] of cases)
    test(`${name}：失う内容を示し、キャンセルと Esc では何も変えず、二度押しても一度だけ進む`, async () => {
      const t = await opened(screen, `${whole}&state=tree`);
      await prepare(t);
      const now = () => t.run<string>("h.text()"),
        kept = await now();
      for (const stop of ["answer", "escape"]) {
        await t.act("press", ask);
        assert.equal(await t.asked(), text);
        await t.act(stop, ...(stop === "answer" ? ["キャンセル"] : []));
        assert.equal(await t.asked(), "", stop);
        assert.equal(await now(), kept, stop);
        assert.match(await t.run<string>("h.focus()"), new RegExp(ask), stop);
      }
      await t.act("press", ask);
      await t.act("twice", confirm);
      assert.equal(await t.asked(), "");
      assert.notEqual(await now(), kept);
      quiet(t);
    });
  /** 狭い幅で、確認を出すところまで進む。 */
  const inward = ["差分・コミットへ", "コミット ⌃"];
  test("狭い幅でも確認は同じ内容で出て、消えた操作の後も焦点が行き場を失わない", async () => {
    const at = async (state: string, width: number) =>
        opened(screen, `${whole}&state=${state}`, design, width),
      [draftAt, ruleAt, wideRule, wideDraft] = await Promise.all([
        at("tree", 390),
        at("ignore", 390),
        at("ignore", 1440),
        at("tree", 1440),
      ]);
    for (const n of inward) await draftAt.act("press", n);
    await draftAt.act("type", message, "書きかけ");
    await draft(wideDraft);
    for (const t of [draftAt, wideDraft]) {
      await t.act("press", "下書きを破棄");
      assert.equal(await t.asked(), cases[0]?.[3]);
      await t.act("answer", "破棄");
      assert.match(await t.run<string>("h.focus()"), /コミット|閉じる/);
    }
    for (const t of [ruleAt, wideRule]) {
      await t.act("press", "**/node_modules/");
      await t.act("press", "削除");
      assert.equal(await t.asked(), cases[6]?.[3]);
      await t.act("answer", "削除");
      assert.notEqual(await t.run<string>("h.focus()"), "（なし）");
    }
    for (const t of [draftAt, ruleAt, wideRule, wideDraft]) quiet(t);
  });
  test("ファイルの操作の確認も両方の幅で同じで、済むと同じ一覧へ焦点が移る", async () => {
    for (const width of [390, 1440])
      for (const at of [4, 5]) {
        const [name, , ask, text, confirm] = cases[at] ?? [],
          t = await opened(screen, `${whole}&state=tree`, design, width);
        assert.ok(ask && text && confirm);
        await t.act("press", ask);
        assert.equal(await t.asked(), text);
        await t.act("answer", confirm);
        assert.match(
          await t.run<string>("h.focus()"),
          /^M変更/,
          `${name} ${width}`,
        );
        quiet(t);
      }
    // 一覧を畳んでいるときは、行ではなく、作業ツリーの領域が受ける。
    const t = await opened(screen, `${whole}&state=tree`);
    await t.act("press", "未ステージの変更");
    await t.act("press", "変更を破棄");
    await t.act("answer", "変更を破棄");
    assert.notEqual(await t.run<string>("h.focus()"), "（なし）");
    // 解除は、ステージ済みの一覧で選んでから行う。狭い幅では、選ぶと詳細へ進むので戻る。
    const n = await opened(screen, `${whole}&state=tree`, design, 390);
    await n.act("press", "M変更変更render.ts");
    await n.act("press", "一覧へ戻る");
    await n.act("press", "− ステージ解除");
    assert.match(await n.asked(), /^ステージを解除しますか？/);
    await n.act("answer", "ステージ解除");
    assert.notEqual(await n.run<string>("h.focus()"), "（なし）");
    quiet(t);
    quiet(n);
  });
  test("狭い幅でも離脱の確認が出て、コミットが済むと差分の側へ焦点が移る", async () => {
    const at = () => opened(screen, `${whole}&state=tree`, design, 390),
      [t, s] = await Promise.all([at(), at()]);
    for (const x of [t, s]) {
      for (const n of inward) await x.act("press", n);
      await x.act("type", message, "見出し");
    }
    await t.act("press", "機能");
    await t.act("pick", "計画と作業");
    assert.equal(await t.asked(), cases[1]?.[3]);
    await t.act("answer", "キャンセル");
    assert.match(await t.run<string>("h.text()"), /下書きを破棄/);
    await s.act("press", "コミットする");
    assert.equal(await s.run<string>("h.focus()"), "差分の内容");
    assert.match(await s.run<string>("h.text()"), /コミットしました/);
    quiet(t);
    quiet(s);
  });
  test("狭い幅の履歴は、変更・差分と一段ずつ進み、戻ると進んだ行へ焦点が戻る", async () => {
    const t = await opened(screen, `${whole}&state=log`, design, 390),
      back =
        "[...document.querySelectorAll('button')].filter(e=>e.checkVisibility()&&/へ戻る$/.test(e.getAttribute('aria-label')??e.innerText.trim()))",
      commit = "差分の先頭200行を先に描画";
    assert.equal(
      await t.run(`${back}.length`),
      0,
      "最初の段には戻る操作がない",
    );
    await t.act("press", commit);
    assert.equal(await t.run(`${back}.length`), 1);
    await t.act("press", "コミットの説明・差分へ");
    assert.match(await t.run<string>("h.text()"), /詳細/);
    await t.run(`(${back}[0].click(),1)`);
    await t.act("text");
    assert.match(await t.run<string>("h.focus()"), /コミットの説明・差分へ/);
    await t.run(`(${back}[0].click(),1)`);
    await t.act("text");
    assert.ok((await t.run<string>("h.focus()")).includes(commit));
    quiet(t);
  });
  test("通知がないとき、共通の位置は下の操作を受け止めない", async () => {
    for (const width of [390, 1440]) {
      const t = await opened(screen, `${whole}&state=tree`, design, width);
      assert.equal(await t.run("h.bottom()"), 0, String(width));
      quiet(t);
    }
  });
  const pushedQuery = `${whole}&state=tree&notice=v1`,
    pushed = "feature/ui-perf をプッシュしました",
    onward = "差分・コミットへ",
    named = (n: string) =>
      `[...document.querySelectorAll('button')].filter(e=>e.checkVisibility()&&(e.getAttribute('aria-label')??e.textContent).trim().startsWith(${JSON.stringify(n)})).at(-1)`,
    /** 操作の全体が画面の中で見え、上に何も重なっていない。 */
    clear = (n: string) =>
      `(()=>{const b=${named(n)},r=b.getBoundingClientRect();return [[r.left+3,r.top+3],[r.right-3,r.top+3],[r.left+3,r.bottom-3],[r.right-3,r.bottom-3]].every(([x,y])=>b.contains(document.elementFromPoint(x,y)))})()`;
  /** 幅・高さと、下の操作の行の操作。near は、その行のすぐ上に空きがあるか。最後の二つは、1280×800 の拡大200%と、1280×1024 の拡大400%の広さ。 */
  for (const [width, height, main, near] of [
    [320, 640, onward, false],
    [390, 844, onward, true],
    [880, 800, onward, true],
    [1440, 900, "コミット ⌃", true],
    [640, 400, onward, false],
    [320, 256, onward, false],
  ] as const)
    test(`通知は下の操作の行より上に出て、主操作・閉じる操作・焦点を隠さない（${width}×${height}）`, async () => {
      const t = await opened(screen, pushedQuery, design, width, height);
      assert.equal(await t.tells(pushed), true);
      // 低い画面では、焦点を移すと、下の操作の行まで送られる。
      await t.run(`(${named(main)}.focus(),1)`);
      await t.until(clear(main));
      assert.equal(await t.run(clear("閉じる")), true, "閉じる操作");
      const gap = await t.run<number>(
        `Math.round(${named(main)}.getBoundingClientRect().top-document.querySelector('.application-common').getBoundingClientRect().bottom)`,
      );
      assert.ok(gap >= 0 && (!near || gap <= 16), `すぐ上 ${gap}`);
      // 通知を出したまま、下の操作を使える。
      await t.act("press", main);
      assert.equal(await t.tells(pushed), true);
      await t.act("press", "閉じる");
      assert.equal(await t.tells(pushed), false);
      assert.notEqual(await t.run<string>("h.focus()"), "（なし）");
      quiet(t);
    });
  test("下の操作の行がない表示では通知は下端に戻り、行が増えるとその分だけ上がる", async () => {
    const t = await opened(screen, pushedQuery, design, 390, 844),
      lift =
        "Math.round(innerHeight-document.querySelector('.application-common').getBoundingClientRect().bottom)";
    assert.ok((await t.run<number>(lift)) > 40);
    await t.act("press", "除外パターン");
    await t.until(`${lift}===0`);
    await t.act("press", "作業ツリー");
    await t.until(`${lift}>40`);
    // 開いたコミットの入力も覆わない。
    await t.act("press", onward);
    await t.act("press", "コミット ⌃");
    await t.until(clear("コミットする"));
    assert.ok((await t.run<number>(lift)) > 100);
    quiet(t);
  });
  for (const [width, height, go, names] of [
    [
      320,
      640,
      [],
      ["複数選択", "選択操作", "変更を破棄", "＋ ステージ", onward],
    ],
    [
      320,
      640,
      [onward, "コミット ⌃"],
      ["次のファイル", "次の変更", "入力を閉じる"],
    ],
  ] as const)
    test(`一覧の途中や差分の上に固定した操作は、知らせに隠れない位置で押せる（${width}×${height}・${go.length ? "差分" : "一覧"}）`, async () => {
      const t = await opened(screen, pushedQuery, design, width, height);
      for (const n of go) await t.act("press", n);
      await t.act("leave");
      assert.equal(await t.tells(pushed), true);
      // 上下に分けた一覧には最小の高さがあり、低い画面では本文の全体が送られる。一覧の操作だけは、送ってから確かめる。
      for (const n of names)
        assert.equal(
          await t.run(
            go.length
              ? clear(n)
              : `['nearest','center','start','end'].some(block=>{${named(n)}.scrollIntoView({block});return ${clear(n)}})`,
          ),
          true,
          n,
        );
      assert.equal(await t.run(clear("閉じる")), true, "閉じる操作");
      quiet(t);
    });
  test("知らせの外側では、下の操作をそのまま押せる", async () => {
    const t = await opened(screen, pushedQuery, design, 880, 800);
    await t.act("leave");
    assert.equal(
      await t.run(
        "(()=>{const c=document.querySelector('.application-common'),r=c.getBoundingClientRect(),e=document.elementFromPoint(innerWidth-20,(r.top+r.bottom)/2);return r.width>0&&!!e&&!c.contains(e)})()",
      ),
      true,
    );
    quiet(t);
  });
  test("一覧の行へ焦点を移すと知らせがよけ、知らせの中へ移しても動かず、閉じられる", async () => {
    const t = await opened(screen, pushedQuery, design, 390, 844),
      top =
        "Math.round(document.querySelector('.application-common').getBoundingClientRect().top)",
      rows = [
        "work-graph",
        "work-desk",
        "work.css",
        "work-views",
        "work.spec",
        "uc_definition",
        "new.ts",
      ],
      row = (n: string) =>
        `[...document.querySelectorAll('.system [aria-selected],.system [role=option],.system button')].filter(e=>e.checkVisibility()&&e.textContent.includes(${JSON.stringify(n)})).at(-1)`,
      places = new Set<number>();
    for (const n of rows) {
      await t.run(`(${row(n)}.focus(),1)`);
      await t.act("text");
      assert.equal(
        await t.run(
          `(()=>{const e=document.activeElement,r=e.getBoundingClientRect(),c=document.querySelector('.application-common').getBoundingClientRect();return e.textContent.includes(${JSON.stringify(n)})&&(r.bottom<=c.top+1||r.top>=c.bottom-1)})()`,
        ),
        true,
        n,
      );
      places.add(await t.run<number>(top));
    }
    assert.ok(places.size > 1, "よけた行と、よけなかった行がある");
    await t.run(`(${row("work-graph")}.focus(),1)`);
    await t.act("text");
    const before = await t.run<number>(top);
    await t.run(`(${named("閉じる")}.focus(),1)`);
    await t.act("text");
    assert.equal(await t.run<number>(top), before, "押す前に動かない");
    await t.act("press", "閉じる");
    assert.equal(await t.tells(pushed), false);
    quiet(t);
  });
  test("失う内容のないステージ解除は、確認を出さずに進む", async () => {
    const t = await opened(screen, `${whole}&state=tree`);
    await t.act("pick", "preview");
    await t.act("press", "− ステージ解除");
    assert.equal(await t.asked(), "");
    quiet(t);
  });
  const sample = `${"?mode=preview&brand=standard&theme=default"}`;
  test("高い順に一件ずつ見せ、応答を待つ確認へは Critical だけが割り込み、済むと戻る", async () => {
    const t = await opened(part, sample);
    await t.act("press", "完了と失敗を続けて");
    assert.deepEqual(
      [await t.tells("保存できませんでした"), await t.tells("送信しました")],
      [true, false],
    );
    await t.act("press", "閉じる");
    assert.deepEqual(
      [await t.tells("保存できませんでした"), await t.tells("送信しました")],
      [false, true],
    );
    await t.act("press", "見本を初期化");
    await t.act("press", "確認中に期限");
    assert.match(await t.asked(), /^作業を続けられません/);
    assert.equal(
      await t.run("document.querySelectorAll('dialog[open]').length"),
      1,
      "確認を重ねない",
    );
    await t.act("answer", "確かめた");
    assert.match(await t.asked(), /^続けますか/);
    await t.act("answer", "確かめた");
    assert.equal(await t.asked(), "");
    quiet(t);
  });
  test("割り込まれた通知は、残りの時間だけ見せ、閉じると元の操作へ焦点を戻す", async () => {
    const t = await opened(part, sample),
      gone = "!h.told().some(x=>x.includes('送信しました'))";
    await t.act("press", "完了を知らせる");
    await t.act("leave");
    await wait(4000);
    await t.act("press", "完了と失敗を続けて");
    assert.equal(await t.tells("送信しました"), false, "高い順に譲る");
    await wait(2500);
    // 閉じる前から測る。初めから数え直せば、必ず見せる時間（6秒）以上かかる。
    const from = Date.now();
    await t.act("press", "閉じる");
    await t.act("leave");
    assert.equal(await t.tells("送信しました"), true, "残りの時間から続ける");
    await t.until(gone);
    assert.ok(Date.now() - from < 6000, "初めから数え直さない");
    // 閉じる操作に焦点があるまま外れたら、入る前の操作へ戻す。
    await t.act("press", "見本を初期化");
    await t.act("press", "完了を知らせる");
    await t.act("press", "閉じる");
    assert.match(await t.run<string>("h.focus()"), /^完了を知らせる/);
    quiet(t);
  });
  test("通知は時間が過ぎると消え、対話が開いている間と触れている間は時間を数えない", async () => {
    const [a, b] = await Promise.all([
      opened(part, sample),
      opened(part, sample),
    ]);
    await a.act("press", "完了を知らせる");
    await a.act("leave");
    await b.act("press", "対話を開いて完了を知らせる");
    assert.equal(await b.tells("送信しました"), false, "対話の間は待つ");
    await a.until("!h.told().some(x=>x.includes('送信しました'))");
    await wait(1500);
    await b.act("answer", "閉じる");
    assert.equal(await b.tells("送信しました"), true, "待った時間を数えない");
    // 焦点が通知の中にある間は残る。
    await b.run(
      "[...document.querySelectorAll('[role=status] button')].at(-1).focus()",
    );
    await wait(6500);
    assert.equal(await b.tells("送信しました"), true, "触れている間");
    await b.act("leave");
    await b.until("!h.told().some(x=>x.includes('送信しました'))");
    quiet(a);
    quiet(b);
  });
  test("プッシュの完了は、操作した画面がなくなった後も共通の位置に残る", async () => {
    const pushed = "feature/ui-perf をプッシュしました",
      t = await opened(screen, `${whole}&state=tree&notice=v1`);
    assert.equal(await t.tells(pushed), true);
    await t.act("press", "計画と作業");
    assert.ok(
      !(await t.run<string>("h.text()")).includes("ステージ済みの変更"),
      "操作した画面は外れた",
    );
    assert.equal(await t.tells(pushed), true, "離れた後も残る");
    // 使用先を替えると外し、同じ使用先へ戻っても、済んだ知らせを見せ直さない。
    await t.act("press", "リポジトリ");
    await t.act("pick", "Beacon");
    assert.equal(await t.tells(pushed), false, "別の使用先");
    await t.act("press", "リポジトリ");
    await t.act("pick", "Atlas");
    assert.equal(await t.tells(pushed), false, "戻った後");
    quiet(t);
  });
});
