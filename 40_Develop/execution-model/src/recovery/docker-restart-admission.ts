/**
 * Docker再起動の未確定中だけ、新規受付を止める印を管理する。
 * @responsibility 共通の短期排他内で、元要求に結び付く印を観測・保存・解放する。
 * @trace ARCH-000008
 * @boundary 実行モデル内部。印は再起動の結果・発行権限ではない。
 */
import path from "node:path";
import { absent, readWorkRecord } from "../store/codec.ts";
import { isSha256Hex, snapshotStateRecord } from "../store/value.ts";
import {
  createDockerRestartRequestId,
  parseDockerTaskRecoveryId,
} from "./validation.ts";

const fileName = "docker-restart-admission.json";
const fields = new Set([
  "binding",
  "recoveryId",
  "identitySha256",
  "requestId",
  "scopeSha256",
  "before",
]);
const versionFields = new Set(["revision", "payloadSha256"]);
const open = { status: "open" } as const;

/** 未確定の印やその途中版を、受付可能な不存在として扱わない。 */
export function readDockerRestartAdmission(directory: string, binding: string) {
  const file = path.join(directory, fileName);
  const pendingFile = `${file}.pending`;
  const pending = !absent(pendingFile);
  const committed = !absent(file);
  if (pending && committed) throw Error("docker_restart_admission_unconfirmed");
  if (!pending && !committed) return open;
  const { bytes, value } = readWorkRecord(pending ? pendingFile : file);
  const slot = snapshotStateRecord(value, fields);
  const recovery = parseDockerTaskRecoveryId(slot?.recoveryId);
  const before = snapshotStateRecord(slot?.before, versionFields);
  if (
    !slot ||
    slot.binding !== binding ||
    !recovery ||
    !isSha256Hex(slot.identitySha256) ||
    !isSha256Hex(slot.requestId) ||
    !isSha256Hex(slot.scopeSha256) ||
    typeof before?.revision !== "number" ||
    !Number.isSafeInteger(before.revision) ||
    before.revision < 1 ||
    !isSha256Hex(before.payloadSha256) ||
    slot.requestId !==
      createDockerRestartRequestId(
        binding,
        slot.identitySha256,
        recovery.token,
        slot.scopeSha256,
      )
  )
    throw Error("docker_restart_admission_invalid");
  return {
    status: pending ? "pending" : "marked",
    file,
    bytes,
    recoveryId: recovery.token,
    identitySha256: slot.identitySha256,
    requestId: slot.requestId,
    scopeSha256: slot.scopeSha256,
    before: { revision: before.revision, payloadSha256: before.payloadSha256 },
  } as const;
}

export function dockerRestartAdmissionPath(directory: string) {
  return path.join(directory, fileName);
}
