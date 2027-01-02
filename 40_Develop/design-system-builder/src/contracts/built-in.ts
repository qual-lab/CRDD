/**
 * 組み込みの描画要素の契約。
 *
 * @responsibility 構成の最も外側（描画の技術との境界）に置く5種（領域・文字・画像・入力・図形）が受ける値・通知・公開の処理を、役割ごとに決める。部品の名前・React・DOM・CSS は持たない。要素や属性への置き換えは、出力先（renderers）が持つ。
 * @trace ARCH-000003
 */
import type { Cause, Contract, InputSpec, Inputs } from "./shape.ts";
/** 名前の先頭の印。部品・画面・UI の名前と重ならない。 */
export const builtInMark = "@";
export const isBuiltIn = (of: string | undefined): of is `@${string}` =>
  !!of?.startsWith(builtInMark);
type Parts = {
  inputs?: Inputs;
  methods?: Readonly<Record<string, Contract>>;
};
const event = (...args: string[]): InputSpec => ({
    type: "event?",
    ...(args.length ? { args } : {}),
  }),
  /** 利用者が直に行う操作のほかから起きる通知。 */
  caused = (cause: Cause, ...args: string[]): InputSpec => ({
    ...event(...args),
    cause,
  }),
  answered = (returns: string, ...args: string[]): InputSpec => ({
    ...event(...args),
    returns,
  });
/** どの種類・役割にも共通。labelledBy・describedBy・controls は、同じ構成の中の配置の名前（並びの中は、同じ項目の配置）。 */
const common: Parts = {
  inputs: {
    label: { type: "text?", note: "読み上げの名前" },
    labelledBy: {
      type: "text?",
      note: "名前を持つ配置の名前。意味を持たない領域に書くと、中の、名前のない送る領域の名前になる",
    },
    describedBy: { type: "text?", note: "説明を持つ配置の名前" },
    current: {
      type: "boolean|text?",
      note: "いまの場所か。種類（page・location・step・date など）でも書ける",
    },
    leftToRight: {
      type: "boolean?",
      note: "文字の並びを、置いた場所の言語によらず左から右にする（コード・識別子）",
    },
    decorative: { type: "boolean?", note: "飾り。読み上げない" },
    kind: {
      type: "unknown?",
      note: "種別ごとに値の変わる属性の、いまの種別。複数あるときは、論理部位の名前ごとに書く",
    },
    onMeasure: {
      ...caused("Drawing", "number", "number"),
      note: "実際の大きさ（幅・高さ）。配置したときと、変わるたびに知らせる",
    },
  },
  methods: {
    measure: {
      returns: "number[]",
      note: "表示領域での位置と大きさ（左・上・幅・高さ）",
    },
    reveal: {
      args: ["number?"],
      note: "見える位置まで送る。値を書くと、最も近い縦に送る領域だけを動かし、その高さの、値の割合の位置へ上端を合わせる（0 が上端）",
    },
  },
};
/** 同じ構成の中の配置を、名前で指す入力か。 */
export const isReference = (name: string): boolean =>
  ["labelledBy", "describedBy", "controls", "names", "anchor", "owns"].includes(
    name,
  );
/** Tab と処理で、焦点を移せる。 */
const reachable: Required<Parts> = {
  inputs: {
    tabStop: {
      type: "boolean?",
      note: "Tab で入れるか。省くと、操作を持つ役割と、中身を送る領域だけに入れる",
    },
  },
  methods: {
    focus: { note: "焦点を移す" },
    recover: {
      note: "焦点を持っていた操作が消えて、どこにも焦点がないときだけ、焦点を移す",
    },
  },
};
/** 自身と、中の操作で押したキー。 */
const keys: InputSpec = {
  ...answered("boolean?", "text", "boolean", "boolean"),
  cause: "Key",
  note: "押したキーの名前と、Shift・Ctrl（macOS では Command）を押しているか。true を返すと、標準の働きを止める",
};
/** 焦点を受け、キーを扱う。 */
const focus: Parts = {
  inputs: {
    ...reachable.inputs,
    onFocus: caused("Follow"),
    onBlur: caused("Follow"),
    onKey: keys,
    ownKeys: {
      type: "boolean?",
      note: "自身に焦点があるときだけ onKey を知らせ、中の操作のキーを受けない",
    },
  },
  methods: reachable.methods,
};
/** 押せる。 */
const press: Parts = {
  inputs: {
    disabled: {
      type: "boolean?",
      note: "操作を受けない。tabStop を true にすると、焦点は受ける",
    },
    onPress: {
      ...event("Press"),
      note: "押した。押したときの修飾キー（Shift・Ctrl・Command）を渡す",
    },
    isolated: {
      type: "boolean?",
      note: "押した操作を、外側の押せる領域へ伝えない",
    },
  },
};
/** 押した後の姿を持つ。 */
const chosen: Parts = {
  inputs: {
    pressed: { type: "boolean?", note: "切替の、入っているか" },
    selected: { type: "boolean?", note: "選ばれているか" },
    expanded: {
      type: "boolean?",
      note: "この操作が開閉するものが開いているか",
    },
    controls: { type: "text?", note: "この操作が切り替える配置の名前" },
    popup: { type: "text?", of: ["Menu", "Dialog", "List"] },
  },
};
/** 入力の名前を示す。 */
const naming: Parts = {
  inputs: {
    names: {
      type: "text?",
      note: "名前を示す相手の配置の名前。入力か、入力を含む領域（Field）",
    },
  },
};
/** 一覧の項目と、項目が切り替える本文の対応。別の部品に置いても、同じ画面の中の同じ名前どうしを結ぶ。 */
const paired: Parts = {
  inputs: {
    panel: {
      type: "text?",
      note: "本文の名前。同じ画面の中の、同じ名前の項目（Tab）と本文（TabPanel）を結ぶ",
    },
    item: { type: "text?", note: "この本文を出す項目" },
  },
};
/** 数量を示す。 */
const amount: Parts = {
  inputs: {
    value: "number?",
    min: "number?",
    max: "number?",
    valueLabel: { type: "text?", note: "数量の読み上げ" },
  },
};
/** 中身を送れる。 */
const scroll: Parts = {
  inputs: {
    memory: {
      type: "text?",
      note: "送った位置を覚える名前。同じ名前の間は、置き直しても元の位置へ戻す。覚えた位置のない名前に替えると、先頭へ戻す",
    },
    memoryLocal: {
      type: "boolean?",
      note: "送った位置を、置いている間だけ覚える（ほかに置いた領域とは分ける）",
    },
    onScroll: {
      ...caused("Follow", "number", "number"),
      note: "送った位置（横・縦）",
    },
    onContent: {
      ...caused("Drawing", "number", "number"),
      note: "中身全体の大きさ（幅・高さ）",
    },
  },
  methods: {
    scrollTo: { args: ["number", "number"], note: "送る位置を決める" },
    scrolled: { returns: "number[]", note: "いま送っている位置（横・縦）" },
  },
};
/** 押したまま動かせる。 */
const drag: Parts = {
  inputs: {
    onDrag: {
      ...event("text", "number", "number"),
      note: "押したまま動かした。Start・Move・End・Cancel（Escape など）のどれかと、押した場所からの横・縦の移動量",
    },
  },
};
/** 広い中身を、動かして拡大・縮小して見る。倍率は百分率。 */
const canvas: Parts = {
  inputs: {
    contentWidth: { type: "number?", note: "中身の原寸の幅。決まる前は省く" },
    contentHeight: { type: "number?", note: "中身の原寸の高さ" },
    zoomMin: "number?",
    zoomMax: "number?",
    fitMax: { type: "number?", note: "全体表示で許す最大の倍率" },
    centered: {
      type: "boolean?",
      note: "中身が小さいとき、中央に置くか",
    },
    purpose: { type: "text?", note: "読み上げる、領域の種類の名前" },
    start: {
      type: "number[]?",
      note: "最初の表示（左・上・倍率（1 が原寸）・全体表示なら 1）。省くと全体表示",
    },
    spare: { type: "number?", note: "全体表示で、中身の周りに残す寸法" },
    disabled: "boolean?",
    onView: {
      ...caused("Follow", "number", "number", "number", "boolean"),
      note: "動きが止まった後の表示（左・上・倍率・全体表示か）",
    },
    onZoom: {
      ...caused("Follow", "number", "number", "number", "boolean"),
      note: "倍率と、その下限・上限、全体表示か",
    },
    onEnter: { ...caused("Follow"), note: "焦点かポインターが入った" },
  },
  methods: {
    zoomTo: { args: ["number"] },
    step: { args: ["number"], note: "正の数で拡大、負の数で縮小" },
    fit: {},
    actual: { note: "原寸にする" },
    view: { returns: "number[]", note: "いまの表示。start と同じ並び" },
    restore: { args: ["number[]"] },
    center: {
      args: ["number", "number"],
      note: "中身の原寸での位置を、中央に置く",
    },
  },
};
/** 一覧・木・表の中の位置。 */
const place: Parts = {
  inputs: {
    level: "number?",
    position: "number?",
    count: "number?",
  },
};
/** 線の描き方。 */
const stroke: Inputs = {
  dash: {
    type: "number[]?",
    note: "破線の、線と間の長さの並び。省くか空にすると実線",
  },
  flat: {
    type: "boolean?",
    note: "線の端を点の位置で切る。省くと、太さの半分だけ丸く張り出す",
  },
};
/** 見出しの段。 */
const headings = [
  "Heading1",
  "Heading2",
  "Heading3",
  "Heading4",
  "Heading5",
  "Heading6",
] as const;
/** 起点に合わせて、最前面に浮かせる。 */
const floating: Parts = {
  inputs: {
    open: {
      type: "boolean?",
      note: "出しているか。省くと、置いている間は出す",
    },
    anchor: {
      type: "text?",
      note: "起点の配置の名前。省くと、浮かせずに流れの中へ置く",
    },
    align: {
      type: "text?",
      of: ["Start", "Center", "End"],
      note: "起点の横の、どこにそろえるか。省くと終端",
    },
    onDismiss: {
      ...event("text"),
      note: "閉じる操作が起きた。Escape・Outside（外側の操作）・Moved（起点を離れた、または別の操作）のどれか",
    },
  },
};
/** 差し込まれた中身を、包む要素を足さずに起点として扱う範囲。見た目も、ほかの領域の契約も持たない。 */
const target: Parts = {
  inputs: {
    describedBy: { type: "text?", note: "説明を持つ配置の名前" },
    expanded: {
      type: "boolean?",
      note: "この起点が開閉するものが開いているか",
    },
    controls: { type: "text?", note: "この起点が開閉する配置の名前" },
    onPoint: {
      ...caused("Follow", "boolean"),
      note: "ポインターが触れているか。タッチでは知らせない",
    },
    onReach: {
      ...caused("Follow", "boolean"),
      note: "キーボードで焦点が届いているか",
    },
  },
  methods: { focus: { note: "中身の操作へ焦点を移す" } },
};
/** 置いた領域の、送りの棒の見た目。自身の要素を持たず、配置の名前 Container・Track・Thumb の属性を、ブラウザーの棒へ描く。 */
const bar: Parts = {
  inputs: {
    orientation: { type: "text", of: ["Horizontal", "Vertical"] },
  },
};
/** 中の操作で切り替わる、まとまり全体の姿。 */
const marked: Parts = {
  inputs: {
    selected: {
      type: "boolean?",
      note: "中の操作が、入っているか。見た目だけに示し、読み上げは中の操作が持つ",
    },
  },
};
/** 領域の役割 → 足す契約。None は、意味を持たない領域。 */
const region: Readonly<Record<string, readonly Parts[]>> = {
  None: [marked],
  Group: [focus, marked, { inputs: { disabled: "boolean?" } }],
  Section: [],
  Region: [focus],
  Navigation: [
    {
      methods: {
        visit: {
          args: ["text"],
          note: "移る先を開く。リンクを置けない操作から使う",
        },
      },
    },
  ],
  Header: [],
  Footer: [],
  Main: [],
  Aside: [],
  Article: [],
  Figure: [],
  Status: [],
  Alert: [],
  Paragraph: [],
  ...Object.fromEntries(headings.map((x) => [x, []])),
  Quote: [],
  // 印（行頭の点・番号）の付いた項目を並べる文書の一覧。中に Point を置く。
  Bullets: [],
  Numbers: [
    { inputs: { first: { type: "number?", note: "最初の番号。省くと 1" } } },
  ],
  Point: [],
  Label: [naming],
  // 中に置いた入力の名前（labelledBy）と説明（describedBy）を示す範囲。名前の側は names でこの範囲を指す。
  Field: [],
  // 入力のまとまり。名前は、中に置いた Caption が枠の線の上に示す。
  Fieldset: [],
  Caption: [],
  // 中の Radio のうち一つだけを選ぶ範囲。
  RadioGroup: [],
  Picture: [],
  Button: [
    focus,
    press,
    chosen,
    {
      inputs: {
        fielded: {
          type: "boolean?",
          note: "外側の範囲（Field）の入力として働くか。範囲が示す名前と説明を受け、自身の labelledBy は、その名前に続けて読む",
        },
      },
    },
  ],
  Link: [
    focus,
    press,
    chosen,
    {
      inputs: {
        to: { type: "text?", note: "移る先。省くと、押せない文字になる" },
        external: { type: "boolean?", note: "別の画面で開く" },
        onPress: {
          ...answered("boolean?"),
          note: "押した。true を返すと、移る操作を受け持ったものとして、移る先へは移らない",
        },
      },
    },
  ],
  List: [focus],
  ListItem: [focus, press, chosen, place],
  Option: [focus, press, chosen, place],
  TabList: [focus],
  Tab: [focus, press, chosen, paired],
  TabPanel: [focus, paired],
  Menu: [focus],
  MenuItem: [focus, press, chosen],
  Toolbar: [focus],
  Table: [place],
  RowGroup: [],
  Row: [focus, press, chosen, place],
  ColumnHeader: [place, { inputs: { span: "number?" } }],
  RowHeader: [focus, place, { inputs: { span: "number?" } }],
  Cell: [focus, place, { inputs: { span: "number?" } }],
  // 選べる行（TreeGrid の Row）の中のセル。
  GridCell: [focus, place, { inputs: { span: "number?" } }],
  Tree: [
    focus,
    {
      inputs: {
        owns: {
          type: "text?",
          note: "外に置いた項目（TreeItem）の配置の名前。繰り返した配置は、並びのすべてを指す",
        },
      },
    },
  ],
  TreeGrid: [focus, place],
  TreeItem: [focus, press, chosen, place],
  Separator: [
    focus,
    amount,
    {
      inputs: {
        orientation: { type: "text?", of: ["Horizontal", "Vertical"] },
      },
    },
  ],
  ProgressBar: [amount],
  // 隣り合うまとまりを区切る線。飾りで、読み上げない。
  Rule: [],
  // 近くの操作と同じことを、ポインターでも受ける範囲。Tab と読み上げには出さない。
  Hit: [press],
  Canvas: [focus, canvas],
  Popup: [focus, floating],
  Tooltip: [
    floating,
    {
      inputs: {
        delay: { type: "number?", note: "出すまで待つ時間（ミリ秒）" },
      },
    },
  ],
  Dialog: [
    focus,
    {
      inputs: {
        open: {
          type: "boolean?",
          note: "開いているか。省くと、置いている間は開く",
        },
        backToClose: {
          type: "boolean?",
          note: "表示環境の戻る操作で閉じる。省くと、戻る操作は対話を閉じない",
        },
        onDismiss: {
          ...event(),
          note: "閉じる操作が起きた。閉じる途中で重ねて起きても、一度だけ知らせる",
        },
        onReopen: { ...event(), note: "戻って閉じた後に、進む操作が起きた" },
      },
      methods: {
        dismiss: { note: "閉じる操作を起こす。開いた分だけ戻ってから知らせる" },
      },
    },
  ],
};
/** どの領域も持つ契約。 */
const everyRegion: readonly Parts[] = [
  common,
  reachable,
  scroll,
  drag,
  {
    methods: {
      holds: { returns: "boolean", note: "焦点が中にあるか" },
      enter: {
        args: ["text"],
        returns: "boolean",
        note: "中の使える操作へ焦点を移す。First・Last・Next・Previous（端の次は反対の端）・Current（いまの場所か選ばれている操作。なければ先頭）。移せたら true",
      },
      pick: {
        args: ["number?"],
        returns: "boolean",
        note: "中の選べる領域（pressed か selected を持つもの）のうち、並びの順で指定したものへ焦点を移し、見える位置まで送る。省くと選ばれているもの、なければ先頭。移せたら true",
      },
      showPicked: {
        args: ["text?"],
        note: "中の選ばれているものを、見える位置まで送る。Center は縦の中央、Start は先頭に、この領域の送りだけを動かして置く。省くと最も近い端",
      },
    },
    inputs: {
      onKey: keys,
      inert: {
        type: "boolean?",
        note: "中の操作を受けず、焦点も移さない",
      },
      busy: { type: "boolean?", note: "中身がまだ確かでない間" },
      reserve: {
        type: "number?",
        note: "中身を、見える所へ近づくまで作らずに空けておく高さ（px）。一度作った中身は、離れても残す。値がなければ、すぐに作る。高さの決まった、送る領域の中で、縦に積み、横いっぱいに広がる所に使う",
      },
      reserveLabel: {
        type: "text?",
        note: "空けている間だけ置く、中身をすぐに作る操作の読み上げの名前。見える所へ送らない読み方でも中身へ届く。操作すると、この領域へ焦点を移す",
      },
      invalid: { type: "boolean?", note: "中身に誤りがある" },
      selectable: {
        type: "boolean?",
        note: "中の文字を選んで写せるか。省くと置いた場所に従う",
      },
      onFocused: {
        ...caused("Follow"),
        note: "中の操作ではなく、この領域そのものが焦点を受けた",
      },
      watch: {
        type: "unknown?",
        note: "この値が替わって描き終えるたびに、onSettled を知らせる",
      },
      onSettled: caused("Drawing"),
      returnFocus: {
        type: "boolean?",
        note: "焦点が中にあるまま外れるとき、入る前の操作へ戻す",
      },
      keepClear: {
        type: "boolean?",
        note: "上に重ねる領域（aboveClear）に覆わせない。画面の下に置く操作の行など",
      },
      aboveClear: {
        type: "boolean?",
        note: "下端に重ねた領域を、同じ親の中の覆わせない領域（keepClear）と、焦点のある要素のすぐ上へずらす",
      },
      duration: {
        type: "number?",
        note: "見せておく時間（ミリ秒）。見えていて、触れていない間だけ数える。省くと数えない",
      },
      onElapsed: { ...caused("Time"), note: "見せておく時間が過ぎた" },
      onPaused: {
        ...caused("Follow", "number"),
        note: "時間が過ぎる前に外れたときの、残りの時間（ミリ秒）",
      },
    },
  },
];
/** 文字を書く入力。 */
const written: Parts = {
  inputs: {
    value: "text",
    onEdit: { ...event("text"), note: "書き換えた値" },
    onCommit: {
      ...event("text"),
      note: "確定した値。変換中の Enter では知らせない",
    },
    readOnly: { type: "boolean?", note: "読めるが書き換えられない" },
    placeholder: { type: "text?", note: "値がない間だけ見せる文" },
  },
  methods: { selectAll: { note: "すべてを選んだ状態で焦点を移す" } },
};
const line: Parts = {
  inputs: {
    autoComplete: { type: "text?", note: "ブラウザの補完の種類" },
  },
};
/** 図形の座標での位置と大きさ。 */
const box: Parts = {
  inputs: { x: "number", y: "number", width: "number", height: "number" },
};
/** 印を付ける入力。 */
const ticked: Parts = {
  inputs: {
    checked: "boolean",
    onCheck: event("boolean"),
    mixed: { type: "boolean?", note: "一部だけに印がある" },
  },
};
const table: Readonly<
  Record<
    string,
    {
      /** 役割によらない契約。 */
      every: readonly Parts[];
      /** 役割 → 足す契約。先頭が、省いたときの役割。 */
      roles?: Readonly<Record<string, readonly Parts[]>>;
      /** 要素を持たない役割。役割によらない契約を足さない。 */
      bare?: Readonly<Record<string, readonly Parts[]>>;
      /** 中身を差し込めるか。 */
      children: boolean;
    }
  >
> = {
  Region: {
    every: everyRegion,
    roles: region,
    bare: { Target: [target], ScrollBar: [bar] },
    children: true,
  },
  Text: {
    every: [
      common,
      {
        inputs: {
          lines: {
            type: "text?",
            of: [
              "One",
              "OneEnd",
              "Keep",
              "Anywhere",
              "Natural",
              "Two",
              "Written",
              "Source",
              "SourceWrapped",
            ],
            note: "文字の収め方。省くと置いた場所に従う",
          },
          selectable: "boolean?",
          breaks: {
            type: "boolean?",
            note: "この文字のすぐ後で、行を折り返してよい",
          },
          spoken: {
            type: "boolean?",
            note: "読み上げだけに使い、表示しない",
          },
          onCopied: {
            ...caused("Response", "boolean"),
            note: "写す処理の結果。写せなければ false",
          },
        },
        methods: {
          copy: { args: ["text"], note: "文を、ほかへ貼れるように写す" },
        },
      },
    ],
    roles: {
      ...Object.fromEntries(
        [
          "Inline",
          "Block",
          "Paragraph",
          ...headings,
          "Strong",
          "Emphasis",
          "Mark",
          "Picture",
          "Code",
          "Status",
          "Alert",
        ].map((x) => [x, []]),
      ),
      Label: [naming],
    },
    children: true,
  },
  Image: {
    every: [
      common,
      {
        inputs: {
          source: { type: "text?", note: "画像の所在" },
          symbol: { type: "IconKey?", note: "登録された図柄のキー" },
          alt: { type: "text?", note: "代わりの文" },
          onLoad: {
            ...caused("Response", "number", "number"),
            note: "読み込めた。画像そのものの幅・高さ",
          },
          onFail: { ...caused("Response"), note: "読み込めなかった" },
        },
      },
    ],
    children: false,
  },
  Input: {
    every: [
      common,
      focus,
      {
        inputs: {
          disabled: { type: "boolean?", note: "操作を受けない" },
          required: "boolean?",
          invalid: { type: "boolean?", note: "値に誤りがある" },
        },
      },
    ],
    roles: {
      Text: [written, line],
      Search: [written, line],
      Multiline: [
        written,
        { inputs: { rows: { type: "number?", note: "見える行の数" } } },
      ],
      Checkbox: [ticked],
      Radio: [
        ticked,
        {
          inputs: {
            group: {
              type: "text?",
              note: "一つだけを選ぶ範囲の名前。省くと、置いた範囲（RadioGroup）",
            },
            value: "text?",
          },
        },
      ],
    },
    children: false,
  },
  Shape: {
    every: [
      common,
      {
        inputs: {
          view: {
            type: "number[]?",
            note: "図形の座標の範囲（左・上・幅・高さ）。いちばん外の図形が持つ",
          },
          stretch: {
            type: "boolean?",
            note: "縦横の比を保たず、置いた大きさいっぱいに広げる。線の太さは変えない",
          },
        },
      },
    ],
    roles: {
      Group: [],
      Path: [
        {
          inputs: {
            path: { type: "text", note: "線の経路" },
            arrow: { type: "boolean?", note: "終わりに矢印を付ける" },
            ...stroke,
          },
        },
      ],
      Line: [
        {
          inputs: {
            points: { type: "number[]", note: "折れ線の点（横・縦の並び）" },
            arrow: { type: "boolean?", note: "終わりに矢印を付ける" },
            ...stroke,
          },
        },
      ],
      Polygon: [
        {
          inputs: {
            points: { type: "number[]", note: "頂点（横・縦の並び）" },
          },
        },
      ],
      Rectangle: [box],
      Ellipse: [box],
    },
    children: true,
  },
};
export const builtIns = Object.keys(table);
export type BuiltIn = {
  owner: string;
  inputs: Inputs;
  methods: Readonly<Record<string, Contract>>;
  /** 選べる役割。 */
  roles: readonly string[];
};
const merged = (list: readonly Parts[]): Required<Parts> => ({
  inputs: Object.assign({}, ...list.map((x) => x.inputs)) as Inputs,
  methods: Object.assign({}, ...list.map((x) => x.methods)) as Readonly<
    Record<string, Contract>
  >,
});
/** 候補のどの役割でも使える契約だけを残す。一つに決まるときは、その役割の契約になる。 */
function shared(list: readonly Required<Parts>[]): Required<Parts> {
  const [first, ...rest] = list;
  if (!first) return { inputs: {}, methods: {} };
  const only = <T>(
    of: Readonly<Record<string, T>>,
    key: "inputs" | "methods",
  ): Readonly<Record<string, T>> =>
    Object.fromEntries(
      Object.entries(of).filter(([k, spec]) =>
        // 同じ名前でも、値の意味が違うものは共通ではない。
        rest.every((x) => JSON.stringify(x[key][k]) === JSON.stringify(spec)),
      ),
    );
  return {
    inputs: only(first.inputs, "inputs"),
    methods: only(first.methods, "methods"),
  };
}
const made = new Map<string, BuiltIn>();
/** 役割の候補から決まる契約。roles を省くと標準の役割、空の並びは、候補が決まらないこと（共通の契約だけ）を表す。登録のない名前なら undefined。 */
export function builtIn(
  of: string,
  roles?: readonly (string | undefined)[],
): BuiltIn | undefined {
  const name = of.slice(builtInMark.length),
    own = isBuiltIn(of) && Object.hasOwn(table, name) ? table[name] : undefined;
  if (!own) return;
  const all = [...Object.keys(own.roles ?? {}), ...Object.keys(own.bare ?? {})],
    [normal = ""] = all,
    wanted = roles ? [...new Set(roles.map((x) => x ?? normal))] : [normal],
    key = `${of} ${wanted.sort().join(" ")}`,
    known = made.get(key);
  if (known) return known;
  const { inputs, methods } = shared(
      (wanted.length ? wanted : [normal]).flatMap((r) => {
        const bare = own.bare?.[r],
          x = own.roles?.[r];
        return bare
          ? [merged(bare)]
          : x
            ? [merged([...own.every, ...(wanted.length ? x : [])])]
            : own.roles
              ? []
              : [merged(own.every)];
      }),
    ),
    out: BuiltIn = {
      owner: of,
      inputs: {
        ...inputs,
        ...(own.roles ? { role: { type: "text?", of: all } } : {}),
        ...(own.children ? { children: "slot?" } : {}),
      },
      methods,
      roles: all,
    };
  made.set(key, out);
  return out;
}
/** 根の一枚の面が、まとめて受け持つ論理部位。同じ名前の配置がなければ、根の領域が描く。 */
export const surfaceParts = [
  "Container",
  "Plane",
  "Motion",
  "Presence",
  "Background",
  "Border",
  "FocusRing",
  "Text",
  "Overlay",
  "Anchor",
  "Edge",
  "Scrim",
  "Hint",
] as const;
