/**
 * 正式な UI と画面の利用の、確かめ済みの一覧。
 *
 * @responsibility 廃止した利用の台帳で人が確かめた部品の名前を、生成した関係と独立した期待値として持つ。
 * @trace ERB-IT-051
 */
const list = (names: string): readonly string[] => names.split(" ");
/** UI-000021 が、機能・管理の行き先に置く画面。置いた順に並べ、行き先の名前を添える。 */
export const placedScreens: readonly (readonly [string, string])[] = [
  ["SCR-000024", "summary"],
  ["SCR-000025", "road"],
  ["SCR-000026", "topics"],
  ["SCR-000027", "homework"],
  ["SCR-000028", "meet"],
  ["SCR-000029", "files"],
  ["SCR-000021", "git"],
  ["SCR-000030", "repositories"],
  ["SCR-000031", "workspaces"],
  ["SCR-000032", "users"],
  ["SCR-000033", "settings"],
  ["SCR-000042", "comparison"],
  ["SCR-000043", "handover"],
  ["SCR-000044", "revocation"],
  ["SCR-000045", "offboarding"],
  ["SCR-000049", "personal"],
  ["SCR-000050", "transfer"],
  ["SCR-000051", "service"],
  ["SCR-000052", "migration"],
  ["SCR-000053", "closure"],
];
/** 管理できる人がいないときだけの入口に、一段ずつ置く画面。 */
export const recoveryScreens: readonly string[] = [
  "SCR-000046",
  "SCR-000047",
  "SCR-000048",
];
/** 入口の操作ではなく、置いた画面の中の操作から移る画面と、その画面・通知。 */
export const innerScreens: Readonly<Record<string, readonly [string, string]>> =
  {
    homework: ["SCR-000026", "switchTo"],
    comparison: ["SCR-000024", "open"],
    handover: ["SCR-000032", "open"],
    revocation: ["SCR-000032", "open"],
    offboarding: ["SCR-000032", "open"],
    transfer: ["SCR-000049", "openTransfers"],
    service: ["SCR-000033", "open"],
    migration: ["SCR-000033", "open"],
    closure: ["SCR-000033", "open"],
  };
/** 置いた画面に重ねて開く画面。置いた順に並べ、開いているときの名前を添える。 */
export const childScreens: readonly (readonly [string, string])[] = [
  ["SCR-000035", "トピックを作る"],
  ["SCR-000036", "会議を登録"],
  ["SCR-000037", "リポジトリを登録"],
  ["SCR-000038", "作業領域を追加"],
  ["SCR-000039", "作業領域をマージ"],
  ["SCR-000040", "サブモジュールを追加"],
  ["SCR-000041", "サブモジュールの版を切り替え"],
];
/** UI-000021 が直接置く部品。 */
export const uiParts = list(
    "Application Avatar Badge Button Dialog Divider ExecutionMonitor Frame Icon IconButton MainContent Menu MenuItem MessageArea Popover Select StateView Text TitleBar Toast",
  ),
  /** SCR-000021 が直接置く部品。 */
  screenParts = list(
    "AccordionItem Button ChangedFileItem CommitHistoryItem Container Count Dialog DiffViewer ExpansionControl FilterBar Frame Icon IconButton Identifier List ListItem MainContent MultiSelectionControl Select SplitSwitcher SplitView StateView Tabs Text TextArea TextField",
  );
