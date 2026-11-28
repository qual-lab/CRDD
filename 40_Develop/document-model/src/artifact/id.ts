/**
 * 文書モデルが所有する記録IDの共通文法。
 * @responsibility 完全一致のID検査と、本文・パス照合用の部分文法を一か所に置く。
 * @trace ARCH-000006
 * @boundary 文書の解析・保存・公開入力スキーマの共通文法。対象や認可は決めない。
 */

export const recordIdNumberSource = "\\d{6}";

export const recordIdSources = Object.freeze({
  topic: `TOPIC-${recordIdNumberSource}`,
  meeting: `MTG-${recordIdNumberSource}`,
  change: `CHG-${recordIdNumberSource}`,
});

/** Topic・Meeting・変更記録の、保存済みIDに対する完全一致の検査。 */
export const recordIdPatterns = Object.freeze({
  topic: new RegExp(`^${recordIdSources.topic}$`, "u"),
  meeting: new RegExp(`^${recordIdSources.meeting}$`, "u"),
  change: new RegExp(`^${recordIdSources.change}$`, "u"),
});
