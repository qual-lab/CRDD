/**
 * 部品の根の契約。
 *
 * @responsibility 根の部位の名前を決める。どの UI の部品にも共通で、特定の部品の名前ではない。
 * @trace ARCH-000003
 */
/** 部品そのものの大きさ・並び・余白を持つ部位の名前。この部位の寸法だけを、部品の根の大きさとして描く。 */
export const rootPart = "Container";
/** 部品全体を一枚として描く効果（不透明度・影・ぼかし）を持つ部位の名前。 */
export const planePart = "Plane";
/** 部品の根の動き（動かす属性・時間・進み方）を持つ部位の名前。 */
export const motionPart = "Motion";
/** 表示の出入りの姿を持つ部位の名前。値は、表示中の姿との差で書く。 */
export const presencePart = "Presence";
/** 表示の出入りの姿。表示中の姿（Default）は部品のほかの属性が持つため、この組だけで書く。 */
export const phases = ["Enter", "Exit"] as const;
