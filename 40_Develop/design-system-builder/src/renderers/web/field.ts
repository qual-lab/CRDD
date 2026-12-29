/**
 * Form Field と、その中の入力の読み上げの結び付け。
 *
 * @responsibility 名前・説明の要素の ID を、Form Field から中の入力へ渡す。必須・無効・エラーの有無は公開入力が渡し、ここでは扱わない。
 * @trace ARCH-000003
 */
import { createContext, useContext } from "react";
export type FieldLink = {
  /** 入力の要素に付ける ID。Form Field の名前（label）が指す。 */
  id: string;
  /** 名前の要素の ID。名前を自分で組み立てる入力が読む。 */
  labelId: string;
  /** 補足・エラーの要素の ID。 */
  describedBy: string | undefined;
};
/** 一つだけを選ぶ範囲が、中の選択（Radio）へ渡す共通の名前。 */
const Name = createContext<string | undefined>(undefined);
export const ChoiceName = Name.Provider;
export const useChoiceName = (): string | undefined => useContext(Name);
/** 中の、名前のない送る領域の名前を持つ要素の ID。 */
export const NameScope = createContext<string | undefined>(undefined);
const Link = createContext<FieldLink | undefined>(undefined);
/** 中の入力へ、結び付けを渡す範囲。 */
export const FieldScope = Link.Provider;
/** Form Field の中なら、その結び付け。外なら undefined で、入力が自分で名前を示す。 */
export const useField = (): FieldLink | undefined => useContext(Link);
