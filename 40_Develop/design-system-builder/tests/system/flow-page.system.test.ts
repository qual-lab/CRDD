/**
 * @packageDocumentation
 * @responsibility 画面遷移の図のページが、四つの見方を替えても、選んだ画面・場面・言葉・幅・分かり方の絞り込みを保ち、規則を開いても選んだ画面を変えず、絞り込みが図と一覧の両方に効くことを、架空の製品を実際のブラウザーで動かして確かめる。
 * @trace ERB-ST-049
 * @level ST
 * @scope 画面遷移の図のページの操作
 * @boundary 子プロセスとリポジトリ内の一時領域、実際のブラウザー。架空の製品だけを使う
 */
import assert from "node:assert/strict";
import { join } from "node:path";
import { after, test } from "node:test";
import { area, built, clean } from "../support/area.ts";
import { browserPath, shareBrowser } from "../support/browser.ts";
import { harbor, quay, withFlow } from "../support/flow.ts";
import { minimal, writeDefinitions } from "../support/minimal.ts";

const browser = shareBrowser("flow-page"),
  root = area("flow-page");
after(async () => {
  await browser.close();
  clean();
});
/** ページの操作と観測。どれも、利用者と同じ要素を使う。 */
const tools = `globalThis.flowTest={
 mode:m=>document.querySelector('[data-flow-modes] [data-mode="'+m+'"]').click(),
 set:(name,to)=>{const x=document.querySelector('[data-flow-tools] [name="'+name+'"]');if(x.type==='checkbox'){if(x.checked!==to)x.click()}else{x.value=to;x.dispatchEvent(new Event(x.localName==='select'?'change':'input',{bubbles:true}))}},
 pick:id=>document.querySelector('[data-pick="'+CSS.escape(id)+'"]').click(),
 query:()=>Object.fromEntries(new URLSearchParams(location.search)),
 words:x=>document.querySelector('[data-flow-'+x+']').textContent
}`;
type Query = Readonly<Record<string, string>>;
const go = `${quay}⇒go`;
test("見方を替えても選択と絞り込みを保ち、規則は選んだ画面と別に開き、分かり方の絞り込みは図と一覧の両方に効く", {
  skip: browserPath() ? false : "ブラウザーがない",
}, async () => {
  const files = withFlow(),
    edit = (path: string, from: string, to: string) => {
      const text = files[path] ?? "";
      assert.ok(text.includes(from), from);
      files[path] = text.replace(from, () => to);
    };
  // 画面の要求は確定し、枠での続きは条件が付く移動を加える。
  edit(
    `${quay}/definition.ts`,
    "when:equals('place','harbor')}",
    "when:equals('place','harbor'),props:{onSail:event('sail',raised(0)),onCut:event('cut',raised(0))}}",
  );
  edit(`${quay}/definition.ts`, "event,type", "event,raised,type");
  edit(`${quay}/definition.ts`, " events:{depart", " types:{},events:{depart");
  edit(
    `${quay}/definition.ts`,
    "default:'harbor'}}",
    "default:'harbor'},tide:{type:'text',state:true,default:'low'},small:{type:'boolean',condition:'Narrow'}}",
  );
  // 外への要求だけを続きに持つ規則。
  edit(
    `${quay}/definition.ts`,
    "event('depart','elsewhere')",
    "event('away','elsewhere')",
  );
  edit(
    `${quay}/definition.ts`,
    "  {part:'Harbor'",
    "  {part:'Leave2',of:'Knob.Primary',props:{onTap:event('away','afar')},children:[{value:'沖へ'}]},\n  {part:'Short',of:'Knob.Primary',props:{onTap:event('cut','options')},children:[{value:'枠の早道'}]},\n  {part:'Short2',of:'Knob.Primary',props:{onTap:event('cut','options')},children:[{value:'枠の早道二'}]},\n  {part:'Harbor'",
  );
  edit(
    `${quay}/definition.ts`,
    " methods:{\n",
    " methods:{\n  rise:{public:true,args:['text'],run({setTide}:Methods,to:string){setTide(to)}},\n  sail:{args:['text'],run({tide,setPlace}:Methods,to:string){if(tide==='high')setPlace(to)}},\n  cut:{args:['text'],run({small,setPlace}:Methods,to:string){if(small)setPlace(to)}},\n  away:{args:['text'],run({depart}:Methods,to:string){depart(to)}},\n",
  );
  edit(
    `${harbor}/definition.ts`,
    " properties:{",
    " events:{onSail:{args:['text']},onCut:{args:['text']}},\n properties:{",
  );
  edit(
    `${harbor}/definition.ts`,
    "  messages('request'",
    "  {part:'Sail',of:'Knob.Primary',props:{onTap:event('onSail','options')},children:[{value:'出港'}]},\n  {part:'Cut',of:'Knob.Primary',props:{onTap:event('onCut','options')},children:[{value:'近道'}]},\n  messages('request'",
  );
  writeDefinitions(root, { ...minimal(), ...files });
  const out = await built(root),
    tab = await browser.tab(),
    run = (x: string) => tab.run(x),
    query = async () => (await run("flowTest.query()")) as Query;
  try {
    await tab.open(join(out, "Screens", quay, "flow.html"), "");
    await tab.until("document.querySelector('[data-flow-board] [data-pick]')");
    await run(tools);
    // 画面を選び、絞り込んでから、四つの見方を一巡する。
    await run(
      `flowTest.pick('${harbor}');flowTest.set('q','地図');flowTest.set('width','narrow');flowTest.set('grade-candidate',false);flowTest.set('over',false)`,
    );
    const { mode: _, ...kept } = await query();
    assert.deepEqual(kept, {
      scene: harbor,
      q: "地図",
      width: "narrow",
      hide: "over,candidate",
    });
    for (const m of ["between", "control", "inside", "whole", "inside"]) {
      await run(`flowTest.mode('${m}')`);
      assert.deepEqual(await query(), { ...kept, mode: m });
      assert.equal(
        await run(
          "document.querySelector('[data-flow-modes] [aria-current]').dataset.mode",
        ),
        m,
      );
      // 行き先を持たない要求は、画面の間と共通の制御には出ない。選べないことで示す。
      assert.equal(
        await run("document.querySelector('[name=outside]').disabled"),
        m === "between" || m === "control",
      );
    }
    // 規則を開いても、選んだ画面と絞り込みは変わらず、焦点は開いた規則に移る。
    await run("flowTest.set('q','');flowTest.set('over',true)");
    await run("flowTest.mode('between')");
    const before = await query();
    await run("document.querySelector('.flowCard.rule').click()");
    const at = await query();
    assert.deepEqual(at, { ...before, mode: "control", rule: go });
    assert.equal(
      await run(
        `!!document.activeElement.closest('[data-scene="${go}"]')&&document.querySelector('[data-scene="${go}"]').open`,
      ),
      true,
    );
    // 見方を替えて戻っても、開いた規則を保つ。
    await run("flowTest.mode('whole');flowTest.mode('control')");
    assert.equal(
      await run(`document.querySelector('[data-scene="${go}"]').open`),
      true,
    );
    // 分かり方を外すと、その区分の行き先は、一覧からも図からも消える。
    await run("flowTest.mode('inside')");
    const listed = "flowTest.words('list')";
    assert.match(String(await run(listed)), /捨てる/);
    await run("flowTest.set('grade-certain',false)");
    assert.equal(
      await run(
        "document.querySelectorAll('[data-flow-list] .flowGrade.certain,[data-flow-board] .flowLine.certain').length",
      ),
      0,
    );
    await run("flowTest.set('grade-certain',true)");
    // 中の場面を選び、その種類を隠すと、選んでいない姿に戻り、どの線も目立たせない。
    const marks = "[data-flow-board] .flowLine:is(.on,.off)",
      over = `[...document.querySelectorAll('[data-flow-board] [data-pick^="${harbor}/"]')].map(x=>x.dataset.pick)`,
      [first] = (await run(over)) as string[];
    assert.ok(first, "中の場面");
    await run(`flowTest.pick(${JSON.stringify(first)})`);
    assert.equal((await query()).scene, first);
    const drop = (
      (await run(
        `[...document.querySelectorAll('[data-flow-board] [data-pick]')].map(x=>x.dataset.pick)`,
      )) as string[]
    ).find((x) => x.includes("Drop"));
    assert.ok(drop, "確認の場面");
    await run(`flowTest.pick(${JSON.stringify(drop)})`);
    assert.equal((await query()).scene, drop);
    assert.ok(
      Number(await run(`document.querySelectorAll('${marks}').length`)),
    );
    await run("flowTest.set('over',false)");
    assert.equal(await run(`document.querySelectorAll('${marks}').length`), 0);
    await run("flowTest.set('over',true)");
    await run(`flowTest.pick('${harbor}')`);
    // 枠での続きは、画面の側の要求とは別に、続きそのものの区分で絞る。
    await run("flowTest.mode('between')");
    const sails = async () => /出港/.test(String(await run(listed)));
    assert.equal(await sails(), true);
    await run("flowTest.set('grade-certain',false)");
    assert.equal(await sails(), true, "続きは条件付き");
    await run("flowTest.set('grade-certain',true)");
    await run("flowTest.set('grade-conditional',false)");
    assert.equal(await sails(), false);
    await run("flowTest.set('grade-conditional',true)");
    // 片方の幅だけで成り立つ続きは、その幅でだけ、一覧にも、規則を通る操作にも数える。
    const cuts = async () => /近道/.test(String(await run(listed))),
      through = async () =>
        await run(
          `document.querySelector('[data-scene="${quay}⇒cut"] summary small')?.textContent`,
        );
    await run("flowTest.set('width','wide');flowTest.mode('between')");
    assert.equal(await cuts(), false, "広い幅の近道");
    await run("flowTest.mode('control')");
    assert.equal(await through(), undefined, "広い幅の規則");
    await run("flowTest.set('width','narrow')");
    assert.match(String(await through()), /^3 件/);
    await run("flowTest.mode('between')");
    assert.equal(await cuts(), true, "狭い幅の近道");
    // 閉じている規則を見出しから開くと、その規則を覚える。
    await run("flowTest.mode('control')");
    await run(
      `new Promise(done=>{const x=document.querySelector('[data-scene="${quay}⇒cut"]');x.addEventListener('toggle',()=>setTimeout(done),{once:true});x.querySelector('summary').click()})`,
    );
    assert.equal((await query()).rule, `${quay}⇒cut`);
    await run("flowTest.mode('between')");
    // 外への要求を外したままでも、選べない見方では、規則と操作を減らさない。
    await run("flowTest.mode('control')");
    const board = "flowTest.words('board')",
      whole = await run(board);
    await run("flowTest.mode('whole');flowTest.set('outside',false)");
    await run("flowTest.mode('control')");
    assert.equal(await run(board), whole);
    await run("flowTest.mode('whole');flowTest.set('outside',true)");
    await run("flowTest.mode('inside')");
    // URL を開き直しても、同じ所を示す。
    const again = await query();
    await tab.open(
      join(out, "Screens", quay, "flow.html"),
      `?${new URLSearchParams(again as Record<string, string>)}`,
    );
    await tab.until("document.querySelector('[data-flow-board] [data-pick]')");
    await run(tools);
    assert.deepEqual(await query(), again);
    assert.deepEqual([tab.errors, tab.requests], [[], []]);
  } finally {
    await tab.close();
  }
});
