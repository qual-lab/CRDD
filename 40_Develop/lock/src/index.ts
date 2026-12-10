/**
 * 単一ホストのローカルファイル排他の公開入口。
 * @packageDocumentation
 * @responsibility 排他の取得、取得世代の観測、および対応する値契約を公開する。
 * @trace ARCH-000008
 * @trace ARCH-000011
 */
export {
  acquireLock,
  observeLockGeneration,
  releaseRetainedLockGeneration,
} from "./operations.ts";
export type { LockRequest, LockReference, Lock, LockResult } from "./types.ts";
