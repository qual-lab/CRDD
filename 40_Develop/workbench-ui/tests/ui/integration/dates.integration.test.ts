/**
 * @packageDocumentation
 * @responsibility 日付と時刻を選ぶ部品が、境界の日時を補正も取り違えもせず、選べる値だけを一度ずつ知らせることを確かめる。
 * @trace ERB-IT-051
 * @level IT
 * @scope CMP-000027・000101・000102 の算出値と処理
 * @boundary リポジトリ内の一時領域。ブラウザー・Provider・通信は使わない
 */
import assert from "node:assert/strict";
import { join } from "node:path";
import { mock, test } from "node:test";
import { pathToFileURL } from "node:url";
import {
  folder,
  type Free,
} from "../../../../design-system-builder/tests/support/official.ts";
import { behave } from "../../../../design-system-builder/src/renderers/web/behave.ts";

/** 部品の処理を、画面なしで動かす。算出値は読むたびに求め、状態は書いた値を持つ。 */
async function part(key: string, given: Free) {
  const { default: d } = await import(
      pathToFileURL(join(folder(key), "definition.ts")).href
    ),
    sent: string[] = [],
    focused: string[] = [],
    later: (() => void)[] = [],
    state: Free = {
      locale: "ja-JP",
      onChange: (v: string) => {
        sent.push(v);
        state.value = v;
        for (const [k, p] of Object.entries<Free>(d.properties))
          if (p.resets?.includes("value")) state[k] = p.initial?.(state);
      },
      afterUpdate: (act: () => void) => later.push(act),
      children: new Proxy(
        {},
        {
          get: (_, name: string) =>
            Object.assign(
              (...ids: string[]) => ({
                focus: () => focused.push([name, ...ids].join(" ")),
              }),
              {
                focus: () => focused.push(name),
                showPicked: () => {},
                enter: () => true,
              },
            ),
        },
      ),
    },
    scope: Free = {};
  for (const [name, p] of Object.entries<Free>(d.properties)) {
    if (p.default !== undefined) state[name] = p.default;
    if (p.state)
      state[`set${name[0]?.toUpperCase()}${name.slice(1)}`] = (v: Free) => {
        state[name] = v;
      };
  }
  Object.assign(state, given);
  for (const [name, p] of Object.entries<Free>(d.properties))
    if (p.initial) state[name] = p.initial(state);
  const names = new Set([...Object.keys(d.properties), ...Object.keys(state)]);
  for (const name of names) {
    const get = d.properties[name]?.get;
    Object.defineProperty(scope, name, {
      get: () => (typeof get === "function" ? get(scope) : state[name]),
    });
  }
  for (const [name, m] of Object.entries<Free>(d.methods))
    scope[name] = (...args: Free[]) => {
      const answer = m.run(scope, ...args);
      for (const act of later.splice(0)) act();
      return answer;
    };
  return { scope, state, sent, focused };
}
const calendar = (given: Free) =>
    part("Calendar", { label: "l", value: "", today: "2026-04-10", ...given }),
  clock = (given: Free) =>
    part("TimePicker", { label: "l", value: "", now: "09:07", ...given }),
  field = (variant: string, given: Free = {}) =>
    part("DateField", { variant, label: "l", value: "", ...given }),
  daysOf = (scope: Free): Free[] => scope.weeks.flatMap((w: Free) => w.days);

test("カレンダーは6週を並べ、閏年・月末・年末を暦どおりに示す", async () => {
  for (const [value, days, first, last] of [
    ["2024-02-29", 29, "2024-01-28", "2024-03-09"],
    ["2026-02-10", 28, "2026-02-01", "2026-03-14"],
    ["1900-02-01", 28, "1900-01-28", "1900-03-10"],
    ["2000-02-01", 29, "2000-01-30", "2000-03-11"],
    ["2026-12-31", 31, "2026-11-29", "2027-01-09"],
  ] as const) {
    const { scope } = await calendar({ value, weekStart: 0 }),
      all = daysOf(scope);
    assert.equal(all.length, 42, value);
    assert.equal(all.filter((d) => !d.outside).length, days, value);
    assert.deepEqual([all[0].text, all.at(-1).text], [first, last], value);
    assert.deepEqual(
      all.filter((d) => d.chosen).map((d) => d.text),
      [value],
    );
  }
  const { scope } = await calendar({ value: "2026-04-15", weekStart: 1 });
  assert.equal(daysOf(scope)[0].text, "2026-03-30");
  assert.equal(scope.weekdays[0].label, "月");
  // 実在しない日付は、近い日へ直さず、未選択とする。
  for (const value of ["2026-02-30", "2026-4-1", "x"])
    assert.equal(
      daysOf((await calendar({ value })).scope).some((d) => d.chosen),
      false,
      value,
    );
});
test("月を送っても、焦点を移しても、選んだ日は変わらず知らせない", async () => {
  const { scope, sent, focused, state } = await calendar({
    value: "2026-03-31",
    weekStart: 0,
  });
  scope.step(-1);
  assert.equal(scope.title, "2026年2月");
  assert.equal(daysOf(scope).filter((d) => d.reached).length, 1);
  scope.step(1);
  for (const [key, shift, to] of [
    ["PageUp", false, "2026-02-28"],
    ["ArrowRight", false, "2026-03-01"],
    ["ArrowUp", false, "2026-02-22"],
    ["End", false, "2026-02-28"],
    ["Home", false, "2026-02-22"],
    ["PageDown", true, "2027-02-22"],
  ] as const) {
    assert.equal(scope.keyed(key, shift, false), true);
    assert.equal(daysOf(scope).find((d) => d.reached).text, to, key);
  }
  assert.equal(focused.length, 6);
  assert.equal(scope.keyed("a", false, false), false);
  assert.equal(scope.keyed("ArrowLeft", false, true), false);
  assert.deepEqual([sent, state.value], [[], "2026-03-31"]);
  scope.choose("2027-02-22");
  scope.choose("2027-02-22");
  assert.deepEqual(sent, ["2027-02-22"]);
});
test("範囲の外は選べず、月の送りと焦点は範囲の端で止まる", async () => {
  const { scope } = await calendar({
      min: "2026-04-06",
      max: "2026-05-20",
      weekStart: 0,
    }),
    able = () =>
      daysOf(scope)
        .filter((d) => !d.disabled)
        .map((d) => d.text);
  assert.equal(able()[0], "2026-04-06");
  assert.deepEqual([scope.before, scope.after], [false, true]);
  scope.step(5);
  assert.equal(able().at(-1), "2026-05-20");
  assert.deepEqual([scope.before, scope.after], [true, false]);
  scope.keyed("PageDown", false, false);
  scope.keyed("PageDown", false, false);
  assert.equal(daysOf(scope).find((d) => d.reached).text, "2026-05-20");
});
test("時刻の一覧は間隔に従い、合わない値も消さずに示す", async () => {
  const { scope, sent } = await clock({ value: "10:07", minuteStep: 15 });
  assert.deepEqual(
    scope.minutes.map((m: Free) => m.id),
    ["00", "07", "15", "30", "45"],
  );
  assert.equal(scope.hours.length, 24);
  assert.equal(scope.minutes.find((m: Free) => m.chosen).id, "07");
  // 直接の入力は、一覧の間隔に縛られない。
  scope.type("10:08");
  assert.deepEqual(sent, ["10:08"]);
  assert.equal((await clock({})).scope.minutes.length, 60);
});
test("時刻は、時と分がそろって範囲に入るまで知らせず、24時を受けない", async () => {
  const { scope, sent } = await clock({ min: "09:30", max: "18:00" });
  scope.pickHour("09");
  assert.deepEqual([sent, scope.shown], [[], "09:mm"]);
  assert.equal(scope.minutes.find((m: Free) => m.id === "29").disabled, true);
  scope.pickMinute("30");
  assert.deepEqual(sent, ["09:30"]);
  // 分を残して時だけを替え、範囲の外になれば、直さずに空を知らせる。
  scope.pickHour("18");
  assert.deepEqual(sent, ["09:30", ""]);
  assert.deepEqual([scope.shown, scope.wrong], ["18:30", true]);
  for (const text of ["24:00", "12:60", "x"]) {
    const t = await clock({ value: "10:00" });
    t.scope.type(text);
    t.scope.settle();
    // 前の時刻のまま決まらないように空を知らせ、書いた文字は直さず誤りとして残す。
    assert.deepEqual(
      [t.sent, t.scope.shown, t.scope.wrong],
      [[""], text, true],
      text,
    );
    t.scope.pickNow();
    assert.deepEqual([t.sent, t.scope.shown], [["", "09:07"], "09:07"]);
  }
  const loose = await clock({});
  loose.scope.type("９：０５");
  loose.scope.settle();
  assert.deepEqual(loose.sent, ["09:05"]);
});
test("直接の入力は、読める形をそろえ、実在しない値と範囲の外を元へ戻して示す", async () => {
  for (const [variant, text, to] of [
    ["Date", "2026/4/1", "2026-04-01"],
    ["Date", "20260401", "2026-04-01"],
    ["Date", "２０２６－０４－０１", "2026-04-01"],
    ["Time", "930", "09:30"],
    ["DateTime", "2026-4-1 9:05", "2026-04-01T09:05"],
    ["DateTime", "2026-04-01T09:05", "2026-04-01T09:05"],
  ] as const) {
    const { scope, sent, state } = await field(variant);
    scope.type(text);
    scope.settle();
    assert.deepEqual([sent, state.refused], [[to], undefined], text);
  }
  for (const [variant, text, value] of [
    ["Date", "2026-02-30", "2026-04-15"],
    ["Date", "2026-04-31", "2026-04-15"],
    ["Date", "2026-07-01", "2026-04-15"],
    ["Date", "2026-04-15 10:00", "2026-04-14"],
    ["Time", "24:00", "10:00"],
    ["Time", "10:3", "10:00"],
    ["DateTime", "2026-04-15", "2026-04-15T10:00"],
  ] as const) {
    const { scope, sent, state } = await field(variant, {
      value,
      ...(variant === "Date" ? { max: "2026-06-30" } : {}),
    });
    scope.type(text);
    assert.deepEqual(sent, [], text);
    scope.settle();
    assert.deepEqual([sent, state.value, state.refused], [[], value, text]);
  }
  const { scope, sent } = await field("Date", { value: "2026-04-15" });
  scope.type("");
  assert.deepEqual(sent, [""]);
});
test("日時は、日付と時刻を合わせて範囲を見て、外になった時刻を直さず、確定させない", async () => {
  const { scope, sent } = await field("DateTime", {
    value: "2026-04-11T08:00",
    min: "2026-04-10T09:00",
    max: "2026-04-12T18:00",
  });
  scope.begin();
  assert.deepEqual([scope.timeMin, scope.timeMax], [undefined, undefined]);
  assert.equal(scope.ready, true);
  scope.pickDay("2026-04-10");
  assert.deepEqual(
    [scope.timeMin, scope.time, scope.ready],
    ["09:00", "08:00", false],
  );
  scope.pickTime("09:00");
  assert.equal(scope.ready, true);
  scope.pickDay("2026-04-12");
  assert.equal(scope.timeMax, "18:00");
  assert.deepEqual(sent, []);
  scope.choose(scope.draft);
  scope.choose(scope.draft);
  assert.deepEqual(sent, ["2026-04-12T09:00"]);
});
test("選べる範囲が替わり、選びかけが選べる時刻になると、一度だけ知らせる", async () => {
  const { scope, sent, state } = await clock({ value: "10:00", min: "09:30" });
  scope.pickHour("09");
  assert.deepEqual([sent, scope.shown], [[""], "09:00"]);
  scope.renew();
  assert.deepEqual(sent, [""]);
  state.min = undefined;
  scope.renew();
  scope.renew();
  assert.deepEqual([sent, scope.wrong], [["", "09:00"], false]);
});
test("選びかけは、開いた姿でも値から始まり、値がほかから替わると始め直す", async () => {
  for (const [variant, value, next] of [
    ["Date", "2026-04-15", "2026-04-20"],
    ["Time", "10:00", "11:30"],
    ["DateTime", "2026-04-15T10:00", "2026-04-20T11:30"],
  ] as const) {
    const { scope, state } = await field(variant, { value });
    assert.deepEqual([scope.draft, scope.ready], [value, true], variant);
    if (variant === "Time") scope.pickTime("08:00");
    else scope.pickDay("2026-04-16");
    assert.notEqual(scope.draft, value);
    state.onChange(next);
    assert.equal(scope.draft, next);
  }
});
test("今日と現在時刻は、表示を続けた後でも、押したときのものを使う", async () => {
  mock.timers.enable({ apis: ["Date"], now: new Date(2026, 3, 10, 23, 50) });
  try {
    for (const [key, act, want] of [
      ["TimePicker", "pickNow", "00:10"],
      ["Calendar", "showToday", "2026-04-11"],
    ] as const) {
      const { default: d } = await import(
          pathToFileURL(join(folder(key), "definition.ts")).href
        ),
        got: Free[] = [],
        rules = {
          getters: Object.fromEntries(
            Object.entries<Free>(d.properties).flatMap(([k, p]) =>
              typeof p.get === "function" ? [[k, p.get]] : [],
            ),
          ),
          methods: Object.fromEntries(
            Object.entries<Free>(d.methods).map(([k, m]) => [k, m.run]),
          ),
        },
        memory = new Map(),
        // 描き直しても、入力が同じなら算出値は前のままになる。
        drawn = () =>
          behave(
            rules,
            { value: "", locale: "ja-JP" },
            {
              onChange: (v: string) => got.push(v),
              setPicked: () => {},
              setMoved: () => {},
              setAt: (v: number | undefined) => {
                if (v !== undefined)
                  got.push(new Date(v * 864e5).toISOString().slice(0, 10));
              },
            },
            { current: null },
            memory,
          ) as Free;
      mock.timers.setTime(new Date(2026, 3, 10, 23, 50).getTime());
      const before = drawn()[key === "Calendar" ? "now" : "current"];
      mock.timers.setTime(new Date(2026, 3, 11, 0, 10).getTime());
      const again = drawn();
      assert.equal(again[key === "Calendar" ? "now" : "current"], before);
      again[act]();
      assert.deepEqual(got, [want], key);
    }
  } finally {
    mock.timers.reset();
  }
});
test("選んでいる日をもう一度押すと、値は知らせず、選んだことだけを知らせる", async () => {
  let picks = 0;
  const { scope, sent, focused } = await calendar({
    value: "2026-04-15",
    weekStart: 0,
    onPick: () => picks++,
  });
  scope.choose("2026-04-15");
  assert.deepEqual([sent, picks, focused], [[], 1, []]);
  // 月の外の日を選ぶと、表の中の位置が替わるため、焦点も選んだ日へ移す。
  scope.choose("2026-05-03");
  assert.deepEqual([sent, picks], [["2026-05-03"], 2]);
  assert.equal(
    focused.at(-1),
    `Day ${scope.weeks.find((w: Free) => w.days.some((d: Free) => d.chosen)).id} 0`,
  );
  // 月を送った後に、月の外に見えている選んだ日を押しても、その月と、その日へ戻る。
  const away = await calendar({ value: "2026-04-30", weekStart: 0 });
  away.scope.step(1);
  away.scope.choose("2026-04-30");
  assert.deepEqual([away.scope.title, away.sent], ["2026年4月", []]);
  assert.deepEqual(
    away.scope.weeks
      .flatMap((w: Free) => w.days)
      .filter((d: Free) => d.reached)
      .map((d: Free) => d.text),
    ["2026-04-30"],
  );
  assert.equal(away.focused.length, 1);
  const off = await calendar({ value: "2026-04-15", disabled: true });
  assert.equal(off.scope.keyed("PageDown", false, false), false);
});
