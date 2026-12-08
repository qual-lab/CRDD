/**
 * 回復記録の所有者と操作を、確定版・途中版に共通の名前へ結び付ける。
 * @responsibility 所有者で候補を絞るための名前を構成し、所属を判定できない記録を拒否する。
 * @trace ARCH-000008
 * @boundary 名前は候補の絞り込み専用。本文の所有権、回復の認可、完全なHomeの同一性は証明しない。
 */
import fs from "node:fs";
import path from "node:path";
import { isWorkUuid, WORK_UUID } from "./layout.ts";

const uuid = WORK_UUID.source.slice(1, -1);
const owner = `(?:repository|${uuid})`;
const hostName = new RegExp(
  `^host-operation\\.(${owner})\\.(OP-[0-9]{6,39})\\.json(\\.pending)?$`,
  "u",
);
const dockerName = new RegExp(
  `^docker-task\\.(${uuid})\\.(${uuid})\\.([a-f0-9]{32})\\.json(\\.pending)?$`,
  "u",
);
const writeOwner = `(?:repository|t-${uuid}(?:\\+o-${uuid}(?:\\+member)?)?|o-${uuid})`;
const writeOwnerPrefix = new RegExp(`^work-write\\.(${writeOwner})\\.`, "u");
const writeName = new RegExp(
  `^work-write\\.(${writeOwner})\\.([a-f0-9]{64})\\.json(\\.pending)?$`,
  "u",
);

export function hostRecordName(
  taskId: string | undefined,
  operationId: string,
) {
  const name = `host-operation.${taskId ?? "repository"}.${operationId}.json`;
  if (!hostName.test(name)) throw Error("host_record_name_invalid");
  return name;
}

export function readHostRecordName(name: string) {
  const m = hostName.exec(name);
  if (!m?.[1] || !m[2]) throw Error("host_record_name_invalid");
  return {
    taskId: m[1] === "repository" ? null : m[1],
    operationId: m[2],
    recoveryId: `host-operation.${m[2]}`,
    pending: m[3] !== undefined,
  };
}

export function dockerRecordName(
  taskId: string,
  operationId: string,
  home: string,
) {
  if (!/^[a-f0-9]{64}$/u.test(home)) throw Error("docker_record_name_invalid");
  const name = `docker-task.${taskId}.${operationId}.${home.slice(0, 32)}.json`;
  if (!dockerName.test(name)) throw Error("docker_record_name_invalid");
  return name;
}

export function readDockerRecordName(name: string) {
  const m = dockerName.exec(name);
  if (!m?.[1] || !m[2] || !m[3]) throw Error("docker_record_name_invalid");
  return {
    taskId: m[1],
    operationNonce: m[2],
    homePrefix: m[3],
    pending: m[4] !== undefined,
  };
}

export type WriteRecordOwners = Readonly<{
  taskId?: string;
  objectiveId?: string;
  memberCreation?: true;
}>;

export function writeRecoveryRecordName(id: string, owners: WriteRecordOwners) {
  const task = owners.taskId ? `t-${owners.taskId}` : "";
  const objective = owners.objectiveId ? `o-${owners.objectiveId}` : "";
  const scope =
    [task, objective, owners.memberCreation ? "member" : ""]
      .filter(Boolean)
      .join("+") || "repository";
  const digest = /^work-write\.([a-f0-9]{64})$/u.exec(id)?.[1];
  const name = `work-write.${scope}.${digest}.json`;
  if (!writeName.test(name)) throw Error("work_write_record_name_invalid");
  return name;
}

export function readWriteRecoveryRecordName(name: string) {
  const m = writeName.exec(name);
  if (!m?.[1] || !m[2]) throw Error("work_write_record_name_invalid");
  return {
    ...parseWriteOwner(m[1]),
    recoveryId: `work-write.${m[2]}`,
    pending: m[3] !== undefined,
  };
}

/** 末尾や本文の破損より先に関係先を確かめる。所有者が不明なら除外しない。 */
export function readWriteRecoveryRecordOwner(name: string) {
  const scope = writeOwnerPrefix.exec(name)?.[1];
  if (!scope) throw Error("work_write_record_name_invalid");
  return parseWriteOwner(scope);
}

function parseWriteOwner(scope: string) {
  const owners = scope.split("+");
  const taskId = owners.find((value) => value.startsWith("t-"))?.slice(2);
  const objectiveId = owners.find((value) => value.startsWith("o-"))?.slice(2);
  return {
    taskId,
    objectiveId,
    memberCreation: owners.includes("member"),
  };
}

/** 同じ操作の確定版・途中版は同じ名前に集約し、別の所有者名との重複は拒否する。 */
export function findHostRecordFile(
  directory: string,
  recoveryId: string,
  names = fs.readdirSync(directory),
) {
  return findRecoveryFile(
    directory,
    names,
    "host-operation.",
    (name) => readHostRecordName(name).recoveryId === recoveryId,
  );
}

export function findDockerRecordFile(
  directory: string,
  operationNonce: string,
  names = fs.readdirSync(directory),
) {
  if (!isWorkUuid(operationNonce)) throw Error("docker_record_name_invalid");
  return findRecoveryFile(
    directory,
    names,
    "docker-task.",
    (name) => readDockerRecordName(name).operationNonce === operationNonce,
  );
}

export function findWorkWriteRecordFile(
  directory: string,
  recoveryId: string,
  scope?: WriteRecordOwners,
) {
  const digest = /^work-write\.([a-f0-9]{64})$/u.exec(recoveryId)?.[1];
  if (!digest) throw Error("work_write_record_name_invalid");
  return findRecoveryFile(
    directory,
    fs.readdirSync(directory),
    "work-write.",
    (name) => {
      if (scope && (scope.taskId || scope.objectiveId)) {
        const { taskId, objectiveId } = readWriteRecoveryRecordOwner(name);
        if (
          (taskId || objectiveId) &&
          (!taskId || taskId !== scope.taskId) &&
          (!objectiveId || objectiveId !== scope.objectiveId) &&
          !name.toLowerCase().includes(`.${digest}`)
        )
          return false;
      }
      return readWriteRecoveryRecordName(name).recoveryId === recoveryId;
    },
  );
}

function findRecoveryFile(
  directory: string,
  names: readonly string[],
  prefix: string,
  matches: (name: string) => boolean,
) {
  let file: string | undefined;
  for (const name of names) {
    if (!name.toLowerCase().startsWith(prefix) || !matches(name)) continue;
    const stable = name.endsWith(".pending") ? name.slice(0, -8) : name;
    const next = path.join(directory, stable);
    if (file !== undefined && next !== file)
      throw Error("recovery_record_ambiguous");
    file = next;
  }
  return file;
}
