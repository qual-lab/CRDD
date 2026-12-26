// ブラウザー向けのビルドでは、同じ結果から閲覧用データだけを埋め込む。
import {compile} from './compiler.ts'
export const input=compile()
