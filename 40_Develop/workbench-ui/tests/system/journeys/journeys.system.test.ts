/**
 * @packageDocumentation
 * @responsibility 画面をまたぐ仕事の経路を、入口から主要な操作・結果・復帰まで実際に操作し、選んだ対象と版・戻り先・焦点・入力が保たれ、結果の分からない操作を繰り返さないことを確かめる。
 * @trace ERB-ST-052
 * @level ST
 * @scope 生成済みの UI-000021 に組み込んだ画面の見本
 * @boundary 実際のブラウザー。file: だけを開き、通信はすべて遮断する。応答は見本の例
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
} from "../../../../design-system-builder/tests/support/browser.ts";
import { operating, operations } from "../../ui/support/operate.ts";
import { connectMessage } from "../../../../design-system-builder/src/viewer/common/channel.ts";

describe("画面をまたぐ経路", {
  concurrency: 3,
  skip: browserPath() ? false : "ブラウザーがない（CRDD_BROWSER で指定できる）",
}, () => {
  const browser = shareBrowser("journeys-profile"),
    start = operating(browser, join(repository, "04_UI/Design_System"));
  after(async () => {
    await browser.close();
    clean();
  });
  const opened = async (width = 1440, entry = "summary") => {
    const t = await start(
      "Screens/SCR-000024/index.html",
      `?mode=preview&brand=crdd&theme=default&scope=ui&entry=${entry}`,
      undefined,
      width,
    );
    return Object.assign(t, {
      /** 押す・答える・書く・行を選ぶを、書いた順に行う。 */
      steps: async (...list: readonly (readonly string[])[]) => {
        for (const [kind = "", ...args] of list) await t.act(kind, ...args);
      },
      /** 左の機能の入口。狭い幅では「機能」から選ぶ。 */
      enter: async (name: string) => {
        if (width > 880) return t.act("press", name);
        await t.act("press", "機能");
        await t.act("press", name);
      },
      title: () =>
        t.run<string>(
          "[...document.querySelectorAll('h1,h2')].filter(e=>e.checkVisibility()&&!e.closest('dialog')).map(e=>e.textContent).join('/')",
        ),
      text: () => t.run<string>("h.text()"),
      focus: () => t.run<string>("h.focus()"),
      clean: () => assert.deepEqual([t.errors, t.requests], [[], []]),
    });
  };
  /** 記録のないリポジトリで、前のリポジトリの記録が一つも残っていないこと。 */
  const empty = async (
    t: Awaited<ReturnType<typeof opened>>,
    purpose = /通知の配信/,
    head = /6be0d74/,
    settings?: RegExp,
  ) => {
    for (const [name, own] of [
      ["サマリー", purpose],
      ["サマリー", /宿題 0 .*対象の宿題はありません/],
      ["計画と作業", /0 \/ 0 件/],
      ["トピック", /トピックはまだありません/],
      ["会議", /会議はまだありません/],
      ["ファイル", /README\.md/],
      ["ソース管理", head],
    ] as const) {
      await t.enter(name);
      const text = await t.text();
      assert.match(text, own, name);
      assert.doesNotMatch(
        text,
        /差分の初期描画を短縮|TOPIC-000038|MTG-000014|render-report|feature\/ui-perf|v1\.7|example\.atlas/,
        name,
      );
    }
    if (settings) {
      await t.enter("設定");
      await t.steps(["press", "一般"]);
      assert.match(await t.text(), settings);
      assert.doesNotMatch(await t.text(), /example\.atlas/);
    }
  };
  test("ログインして入ったリポジトリには、別のリポジトリの記録を出さない", async () => {
    const t = await opened(1440, "signInOnly");
    await t.steps(["press", "Google でログイン"]);
    // この利用者は設定の資格を持たない。
    await empty(t);
    t.clean();
  });
  test("リポジトリを切り替えると、作業の7画面と設定・案件比較の中身が替わり、戻すと元の記録に戻る", async () => {
    const t = await opened();
    await t.steps(["press", "リポジトリ：Atlas"], ["press", "Beacon"]);
    await empty(t, undefined, undefined, /example\.beacon/);
    await t.enter("サマリー");
    await t.steps(["press", "案件を比較"]);
    assert.match(await t.text(), /基準の案件 Beacon/);
    await t.enter("サマリー");
    await t.steps(["press", "リポジトリ：Beacon"], ["press", "Atlas"]);
    await t.enter("計画と作業");
    assert.match(await t.text(), /差分の初期描画を短縮/);
    t.clean();
  });
  test("登録したばかりのリポジトリでは、そのリポジトリの版と履歴だけを示す", async () => {
    const t = await opened();
    await t.steps(
      ["press", "リポジトリ：Atlas"],
      ["press", "リポジトリを管理"],
      ["press", "既存リポジトリを登録"],
      ["type", "サーバー上の場所", "/srv/git/dune"],
      ["press", "場所を確かめる"],
      ["type", "登録ID", "dune"],
      ["type", "表示名", "Dune"],
      ["answer", "登録する"],
      ["press", "権限を確かめる"],
      ["press", "このリポジトリを使う"],
    );
    await empty(t, /登録したばかり/, /37aa9b0/, /example\.dune/);
    t.clean();
  });
  test("使用中のリポジトリの登録を解除すると、その設定を示さず、作業先を選ぶ案内を出す", async () => {
    const t = await opened();
    await t.steps(
      ["press", "リポジトリ：Atlas"],
      ["press", "Beacon"],
      ["press", "リポジトリ：Beacon"],
      ["press", "リポジトリを管理"],
      ["type", "確認のため、登録ID「beacon」を入力", "beacon"],
      ["press", "登録を解除"],
      ["press", "設定"],
    );
    assert.match(await t.text(), /設定は、作業先を選ぶと使えます/);
    assert.doesNotMatch(await t.text(), /example\.beacon/);
    t.clean();
  });
  test("別のリポジトリにいる間は、外部送信の元の仕事を開かず、どのリポジトリの仕事かを示す", async () => {
    const t = await opened();
    await t.steps(
      ["press", "リポジトリ：Atlas"],
      ["press", "Beacon"],
      ["press", "プロフィール"],
      ["press", "自分のデータと依頼"],
      ["press", "外部へ送った結果を見る"],
    );
    assert.match(
      await t.text(),
      /元のリポジトリ Atlas.*Atlas を使用先にすると、元の仕事を開けます/,
    );
    await assert.rejects(t.act("press", "元の仕事を開く"));
    t.clean();
  });
  for (const width of [1440, 390]) {
    test(`幅${width}pxで、判断待ちから試行の証拠を読んで同じ仕事へ戻り、回答は保存しただけでは判断待ちに残り、適用して始めて外れる`, async () => {
      const t = await opened(width);
      await t.steps(["row", "初期描画の改善を続けるか"]);
      assert.match(await t.title(), /差分の初期描画を短縮/);
      await t.steps(["press", "外部送信：性能の見方"]);
      assert.match(await t.title(), /外部送信の確認と結果/);
      await t.steps(["press", "計画と作業へ戻る"]);
      assert.match(await t.title(), /差分の初期描画を短縮/);
      await t.steps(["row", "docs/render-report.md"]);
      assert.match(await t.title(), /初期描画の計測結果/);
      await t.steps(["press", "計画と作業へ戻る"]);
      assert.match(await t.title(), /差分の初期描画を短縮/);
      assert.match(await t.focus(), /docs\/render-report\.md/);
      await t.steps(["mark", "続ける"], ["press", "回答を保存"]);
      assert.match(await t.text(), /保存済み/);
      await t.enter("サマリー");
      assert.match(await t.text(), /判断待ち 3/);
      assert.match(await t.text(), /保存済み・未適用/);
      await t.steps(["row", "初期描画の改善を続けるか"]);
      await t.steps(["press", "回答を適用"]);
      assert.match(await t.text(), /ATM-000003 を始めました/);
      await t.enter("サマリー");
      assert.match(await t.text(), /判断待ち 2/);
      t.clean();
    });
    test(`幅${width}pxで、外部への送信の結果が分からないときは、もう一度送らずに照会し、元の仕事と行き来できる`, async () => {
      const t = await opened(width);
      await t.steps(["row", "初期描画の改善を続けるか"]);
      await t.steps(["press", "外部送信：性能の見方"]);
      await t.steps(["press", "外部へ送る"]);
      assert.match(await t.asked(), /社外レビューの窓口 へ送りますか/);
      await t.steps(["answer", "キャンセル"]);
      assert.match(await t.text(), /結果 送る前/);
      await t.steps(["press", "外部へ送る"], ["answer", "外部へ送る"]);
      assert.match(await t.text(), /もう一度送らないでください/);
      await assert.rejects(t.act("press", "外部へ送る"));
      await t.steps(["press", "結果を照会"]);
      assert.match(await t.text(), /相手の受付番号 EXT-88410/);
      t.clean();
    });
  }
  test("自分の管理の役割を外すと、管理の内容だけを閉じ、焦点と戻り先を保って仕事を続けられる", async () => {
    const t = await opened();
    await t.enter("ユーザー管理");
    await t.steps(
      ["press", "管理者を交代する"],
      ["press", "確認の結果を調べる"],
      ["press", "管理者の役割を外す"],
      ["answer", "管理者の役割を外す"],
      ["press", "結果を照会"],
      ["press", "反映を調べる"],
    );
    assert.match(await t.text(), /今の権限では開けません/);
    assert.match(await t.focus(), /今の権限では開けません/);
    await t.steps(["press", "サマリーへ戻る"]);
    assert.match(await t.title(), /^サマリー/);
    await assert.rejects(t.act("press", "ユーザー管理"));
    t.clean();
  });
  test("自分を緊急に失効すると、反映の後に入口へ移り、理由を分けて示さず、前の内容を残さない", async () => {
    const t = await opened();
    await t.enter("ユーザー管理");
    await t.steps(
      ["press", "緊急に失効する"],
      ["type", "失効を決めた根拠（必須）", "端末の紛失"],
      ["press", "いま失効する"],
      ["answer", "いま失効する"],
    );
    assert.match(await t.text(), /失効は完了していません/);
    await t.steps(["press", "反映を調べる"]);
    assert.match(await t.title(), /^ログイン/);
    assert.match(await t.text(), /いまのログインは使えなくなりました/);
    assert.doesNotMatch(await t.text(), /端末の紛失|失効/);
    t.clean();
  });
  test("管理担当は、利用者を見られても、交代・緊急失効・利用終了へは進めず、理由を読める", async () => {
    const t = await opened(1440, "manager");
    await t.enter("ユーザー管理");
    await t.steps(["row", "Kai"]);
    assert.match(await t.text(), /利用終了は、管理者だけが行えます/);
    for (const name of ["管理者を交代する", "緊急に失効する", "利用を終了する"])
      await assert.rejects(t.act("press", name), name);
    t.clean();
  });
  test("手続きを続けて開いても、前の人の内容・根拠・結果を次の人へ持ち込まない", async () => {
    const t = await opened();
    await t.enter("ユーザー管理");
    await t.steps(
      ["row", "Ren"],
      ["press", "緊急に失効する"],
      ["type", "失効を決めた根拠（必須）", "端末の紛失"],
      ["press", "いま失効する"],
      ["answer", "いま失効する"],
    );
    assert.match(await t.text(), /失効は完了していません/);
    await t.steps(
      ["press", "ユーザー管理へ戻る"],
      ["row", "Kai"],
      ["press", "緊急に失効する"],
    );
    assert.match(await t.text(), /Kai.*まだ失効を求めていません/);
    assert.doesNotMatch(await t.text(), /端末の紛失|Ren/);
    t.clean();
  });
  test("後任に決めた人を緊急に失効すると、その交代は選び直しに戻り、失効した人を後任にできない", async () => {
    const t = await opened();
    await t.enter("ユーザー管理");
    await t.steps(
      ["row", "Ren"],
      ["press", "緊急に失効する"],
      ["type", "失効を決めた根拠（必須）", "端末の紛失"],
      ["press", "いま失効する"],
      ["answer", "いま失効する"],
      ["press", "ユーザー管理へ戻る"],
      ["row", "山田 香織"],
      ["press", "管理者を交代する"],
    );
    assert.match(await t.text(), /緊急失効か利用終了を求めています/);
    assert.doesNotMatch(await t.text(), /Ren が管理できることを確かめました/);
    t.clean();
  });
  test("後任の役割を変えると交代は止まり、前任を失効したときは、止めた理由を後任のせいにしない", async () => {
    const t = await opened();
    await t.enter("ユーザー管理");
    await t.steps(["row", "Ren"], ["press", "役割と表示名を変える"]);
    await t.steps(
      ["press", "役割"],
      ["row", "開発者"],
      ["press", "保存"],
      ["answer", "役割を変える"],
    );
    await t.steps(["row", "山田 香織"], ["press", "管理者を交代する"]);
    assert.match(await t.text(), /管理者として登録されていません/);
    assert.doesNotMatch(
      await t.text(),
      /Ren に確認を頼む|管理できることを確かめました/,
    );
    t.clean();
    const u = await opened();
    await u.enter("ユーザー管理");
    await u.steps(
      ["row", "山田 香織"],
      ["press", "緊急に失効する"],
      ["type", "失効を決めた根拠（必須）", "端末の紛失"],
      ["press", "いま失効する"],
      ["answer", "いま失効する"],
      ["press", "ユーザー管理へ戻る"],
      ["row", "山田 香織"],
      ["press", "管理者を交代する"],
    );
    assert.match(await u.text(), /山田 香織 の緊急失効で止めました/);
    assert.doesNotMatch(await u.text(), /緊急失効か利用終了を求めています/);
    u.clean();
  });
  test("利用終了の根拠を書きかけたまま、残った仕事を調べても、根拠を失わない", async () => {
    const t = await opened(),
      basis = () =>
        t.run<string>(
          "[...document.querySelectorAll('textarea')].find(e=>e.checkVisibility())?.value??'（なし）'",
        );
    await t.enter("ユーザー管理");
    await t.steps(
      ["row", "Kai"],
      ["press", "利用を終了する"],
      ["type", "利用終了を決めた根拠（必須）", "契約の終了"],
      ["press", "いまの状態を調べる"],
    );
    assert.match(await t.text(), /共有リンクが使えないことを確かめました/);
    assert.equal(await basis(), "契約の終了");
    t.clean();
  });
  test("本人の依頼は、書きかけを残して離れる前に確かめ、受け付けた控えを残す。入力の欄を開閉しても焦点を失わない", async () => {
    const t = await opened();
    await t.steps(
      ["press", "プロフィール"],
      ["press", "自分のデータと依頼"],
      ["press", "訂正か削除を頼む"],
    );
    assert.notEqual(await t.focus(), "（なし）");
    await t.steps(["press", "キャンセル"]);
    assert.notEqual(await t.focus(), "（なし）");
    await t.steps(
      ["press", "訂正か削除を頼む"],
      ["type", "対象と内容（必須）", "件名を直す"],
      ["press", "サマリー"],
    );
    assert.match(await t.asked(), /書きかけの依頼は残りません/);
    await t.steps(["answer", "キャンセル"], ["press", "依頼する"]);
    assert.match(await t.text(), /DR-0005/);
    t.clean();
  });
  test("設定の書き間違いは下書きに入れず、反映していない入力は離れる前に確かめる", async () => {
    const t = await opened();
    await t.enter("設定");
    await t.steps(
      ["press", "JSON"],
      ["type", "AI選択のJSON", "{ 壊れた"],
      ["press", "下書きに反映"],
    );
    assert.match(await t.text(), /JSONの書き方を確かめてください/);
    await t.steps(["press", "サマリー"]);
    assert.match(await t.asked(), /保存していない入力があります/);
    await t.steps(["answer", "破棄して移る"]);
    assert.match(await t.title(), /^サマリー/);
    t.clean();
  });
  test("議事録から宿題を開き、報告ごとに確認して、元の会議へ戻る。確認は宿題の完了にしない", async () => {
    const t = await opened();
    await t.enter("会議");
    await t.steps(
      ["row", "第12回"],
      ["press", "宿題 #48"],
      ["press", "報告 #02 を確認"],
    );
    assert.match(await t.text(), /確認は、この報告だけに付きます/);
    await t.steps(["press", "確認する"]);
    assert.match(
      await t.text(),
      /報告 #02 を確認しました。ほかの報告の確認は変わりません/,
    );
    // 宿題の完了は、別の操作として残る。
    assert.match(await t.text(), /宿題を完了/);
    await t.steps(["press", "会議へ戻る"]);
    assert.match(await t.title(), /第12回/);
    t.clean();
  });
  test("マージの競合は取り込み先で直し、すべてステージするまで完了させない", async () => {
    const t = await opened();
    await t.enter("ソース管理");
    await t.steps(["press", "マージ"]);
    await t.steps(["press", "双方の版を照合"], ["press", "取り込む"]);
    assert.match(await t.asked(), /取り込みは、まだ終わっていません/);
    await assert.rejects(t.act("press", "取り込む"));
    await t.steps(["press", "取り込み先の変更を開く"]);
    assert.match(await t.text(), /メイン Direct.*競合 2件（未修正 2件）/);
    await t.steps(["press", "更新"], ["press", "＋ ステージ"]);
    assert.match(await t.text(), /競合 1件（未修正 0件）/);
    await t.steps(["press", "マージを完了"]);
    assert.match(await t.text(), /取り込みが終わっていません/);
    await t.steps(["row", "theme.css"], ["press", "＋ ステージ"]);
    await t.steps(["press", "マージを完了"]);
    assert.doesNotMatch(await t.text(), /取り込みが終わっていません/);
    t.clean();
  });
  test("登録したリポジトリに作業領域を加えて切り替えられ、作る画面の対象は、使用中のものに戻らない", async () => {
    const t = await opened();
    await t.steps(
      ["press", "リポジトリ"],
      ["press", "リポジトリを管理"],
      ["press", "既存リポジトリを登録"],
      ["type", "サーバー上の場所（必須）", "/srv/git/dune"],
      ["press", "場所を確かめる"],
      ["type", "登録ID（必須）", "dune"],
      ["type", "表示名（必須）", "Dune"],
      ["answer", "登録する"],
    );
    assert.match(await t.text(), /登録と、内容を読む権限は別です/);
    await t.steps(
      ["press", "権限を確かめる"],
      ["press", "作業領域を管理"],
      ["press", "Isolation を追加"],
    );
    assert.match(await t.asked(), /リポジトリ Dune/);
    await t.steps(["type", "表示名（必須）", "試し"], ["answer", "作成する"]);
    // 作っただけでは、使用先は替わらない。
    assert.match(await t.text(), /^Atlas ui-perf/);
    await t.steps(["press", "この作業領域を使う"]);
    assert.match(await t.text(), /^Dune 試し/);
    t.clean();
  });
  test("設定の保存は、これから始める実行だけに使い、継承する分類への影響を示す", async () => {
    const t = await opened();
    await t.enter("設定");
    await t.steps(["press", "推論の強さ"], ["row", "中"]);
    assert.match(await t.text(), /継承している分類にも及びます/);
    await t.steps(["press", "保存"]);
    assert.match(
      await t.text(),
      /進行中の実行は、始めたときの選択のまま変わりません/,
    );
    assert.equal(
      await t.tells("保存しました。これから始める実行で使います。"),
      true,
    );
    t.clean();
  });
  test("仕事の途中でプロフィールを開いて閉じても、ファイルを読んで戻っても、選んだ仕事と文書が残る", async () => {
    const t = await opened();
    await t.enter("計画と作業");
    await t.steps(["row", "差分の初期描画"], ["press", "プロフィール"]);
    await t.steps(["answer", "閉じる"]);
    assert.match(await t.title(), /差分の初期描画を短縮/);
    assert.equal(await t.focus(), "プロフィール");
    await t.enter("ファイル");
    await t.steps(["row", "docs"], ["row", "roadmap.md"]);
    assert.match(await t.title(), /ロードマップ/);
    await t.enter("計画と作業");
    assert.match(await t.title(), /差分の初期描画を短縮/);
    await t.enter("ファイル");
    assert.match(await t.title(), /ロードマップ/);
    t.clean();
  });
  test("管理権限の再確立は、申請者・承認者・引受本人が同じ申請を追い、業務の内容を見せない", async () => {
    const page = await browser.tab(1440, 1000);
    after(() => page.close());
    await page.open(
      join(repository, "04_UI/Design_System/Screens/SCR-000046/index.html"),
      "?scope=ui&entry=recoverRequest&brand=crdd&theme=default",
    );
    // 主体の切替は、閲覧の枠の「見本」の選択肢で行う。画面の状態は、切り替えても残る。
    const inner = "mode=preview";
    await page.until("document.querySelector('.system button')", inner);
    await page.run(operations, inner);
    await page.run(
      `new Promise(r=>{const c=new MessageChannel();c.port1.onmessage=()=>r(1);window.port=c.port1;document.querySelector('iframe').contentWindow.postMessage(${JSON.stringify(connectMessage)},'*',[c.port2])})`,
    );
    const beat = () =>
        page.run(
          "new Promise(r=>requestAnimationFrame(()=>setTimeout(()=>requestAnimationFrame(()=>r(1)),60)))",
          inner,
        ),
      act = async (...list: readonly (readonly string[])[]) => {
        for (const [kind, ...args] of list) {
          await page.run(
            `(h.${kind}(${args.map((a) => JSON.stringify(a))}),1)`,
            inner,
          );
          await beat();
        }
      },
      as = async (entry: string) => {
        await page.run(
          `new Promise(r=>{port.onmessage=()=>r(1);port.postMessage({values:{entry:${JSON.stringify(entry)}}})})`,
        );
        await beat();
      },
      text = () => page.run<string>("h.text()", inner);
    const hidden = async () =>
      assert.doesNotMatch(await text(), /サマリー|計画と作業|Atlas|TSK-/);
    await hidden();
    await act(
      ["type", "引き継ぎが必要な理由", "登録の対応を続けるため"],
      ["press", "申請する"],
      ["press", "結果を照会"],
    );
    assert.match(await text(), /RC-0003/);
    await as("recoverApprove");
    assert.match(await text(), /RC-0003.*登録の対応を続けるため/);
    await hidden();
    await act(
      ["type", "判断の理由", "本人と決定を確かめました"],
      ["press", "承認する"],
      ["answer", "承認する"],
    );
    await as("recoverRequest");
    await act(
      ["press", "引き受けへ進む"],
      ["press", "条件を確かめ直す"],
      ["press", "管理者を引き受ける"],
      ["answer", "管理者を引き受ける"],
      ["press", "結果を照会"],
      ["press", "反映を調べる"],
      ["press", "管理できるかを調べる"],
    );
    await hidden();
    await act(["press", "利用開始へ進む"]);
    assert.match(await text(), /利用開始/);
    assert.deepEqual([page.errors, page.requests], [[], []]);
  });
  for (const [id, width, height] of [
    ["SCR-000021", 320, 256],
    ["SCR-000021", 320, 420],
    ["SCR-000021", 320, 640],
    ["SCR-000021", 960, 400],
    ["SCR-000021", 1440, 256],
    ["SCR-000025", 1440, 256],
    ["SCR-000032", 320, 256],
    ["SCR-000033", 320, 256],
    ["SCR-000043", 320, 256],
    ["SCR-000051", 320, 256],
  ] as const)
    test(`${id} は幅${width}・高さ${height}pxで開いたとき、どの操作も送って見せれば中央を押せ、隣の操作が代わりに動かない`, async () => {
      const t = await start(
        `Screens/${id}/index.html`,
        "?mode=preview&brand=crdd&theme=default&scope=ui",
        undefined,
        width,
        height,
      );
      const missed = await t.run<string[]>(`(()=>{
        const top=document.querySelector('.system'),name=e=>(e.getAttribute('aria-label')??e.innerText).replace(/\\s+/g,' ').trim();
        return [...top.querySelectorAll('button,a[href],textarea,select')].filter(e=>e.checkVisibility()&&!e.disabled&&e.getBoundingClientRect().width>1)
         .filter(e=>!['nearest','center','start','end'].some(block=>{
          e.scrollIntoView({block,inline:'nearest'});const b=e.getBoundingClientRect(),hit=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);return hit&&(hit===e||e.contains(hit))}))
         .map(name)})()`);
      assert.deepEqual(missed, []);
      assert.deepEqual([t.errors, t.requests], [[], []]);
    });
});
