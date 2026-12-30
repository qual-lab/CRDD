/**
 * 正式な UI と画面の利用の、確かめ済みの一覧。
 *
 * @responsibility 廃止した利用の台帳で人が確かめた部品の名前を、生成した関係と独立した期待値として持つ。
 * @trace ERB-IT-051
 */
const list = (names: string): readonly string[] => names.split(" ");
/** UI-000021 が直接置く部品。 */
export const uiParts = list(
    "Application Avatar Badge Button Dialog Divider ExecutionMonitor Frame Icon IconButton MainContent Menu MenuItem MessageArea Popover Select StateView Text TitleBar Toast",
  ),
  /** SCR-000021 が直接置く部品。 */
  screenParts = list(
    "AccordionItem Button ChangedFileItem CommitHistoryItem Container Count Dialog DiffViewer ExpansionControl FilterBar Frame Icon IconButton Identifier List ListItem MainContent MultiSelectionControl Select SplitView StateView Tabs Text TextArea TextField",
  );
