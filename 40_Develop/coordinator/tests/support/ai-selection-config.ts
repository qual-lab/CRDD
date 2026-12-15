/**
 * 試験の合成AI選択設定を、技術カタログの対応だけで検査する。
 * @packageDocumentation
 * @responsibility Coordinatorの選定へ渡す検査済み断面（設定と内容Identity）を、設定モデルを使わずに作る。
 * @trace RCM-UT-001
 * @boundary 試験専用。設定の閉形式検査（Proxy・Accessor・制御文字の拒否など）は再現しない。その保証は設定モデル自身の試験が所有する。
 */
import { createHash } from "node:crypto";
import { getModelCatalog } from "@qual-lab/crdd-ai-adapter";
import type {
  AiSelectionChoice,
  AiSelectionConfig,
  AiSelectionRole,
  AiSelectionSnapshot,
} from "../../src/lifecycle/types.ts";

/** AI選択設定の検査結果。 */
export type TestAiSelectionCheck =
  | Readonly<{ status: "valid"; reason: null; value: AiSelectionSnapshot }>
  | Readonly<{
      status: "blocked";
      reason: "ai_selection_config_invalid";
      value: null;
    }>;

const roles: readonly AiSelectionRole[] = Object.freeze([
  "executor",
  "independent_reviewer",
]);
const efforts = Object.freeze(["low", "medium", "high", "xhigh", "max"]);
const workTypePattern = /^[a-z0-9][a-z0-9._-]*$/u;

/**
 * 合成のAI選択設定を、技術カタログの対応だけで検査し内容Identityへ固定する。
 * @trace ARCH-000004
 * @input candidate: 試験が作った設定値。
 * @returns 検査済みの不変設定、又はblocked。
 */
export function checkTestAiSelectionConfig(
  candidate: unknown,
): TestAiSelectionCheck {
  const blocked = Object.freeze({
    status: "blocked",
    reason: "ai_selection_config_invalid",
    value: null,
  } as const);
  const record = plainRecord(candidate, [
    "roleDefaults",
    "workTypes",
    "overrides",
  ]);
  if (!record) return blocked;
  const defaults = plainRecord(record.roleDefaults, roles);
  const workTypes = plainRecord(record.workTypes);
  const overrides = plainRecord(record.overrides);
  if (
    !defaults ||
    !workTypes ||
    !overrides ||
    Object.keys(overrides).some((role) => !roles.includes(role as never))
  )
    return blocked;
  const checkedDefaults: [AiSelectionRole, AiSelectionChoice][] = [];
  for (const role of roles) {
    const choice = checkChoice(defaults[role]);
    if (!choice) return blocked;
    checkedDefaults.push([role, choice]);
  }
  const checkedWorkTypes: [string, Readonly<{ label: string }>][] = [];
  for (const id of Object.keys(workTypes).sort()) {
    const value = plainRecord(workTypes[id], ["label"]);
    if (
      !workTypePattern.test(id) ||
      typeof value?.label !== "string" ||
      !value.label.trim()
    )
      return blocked;
    checkedWorkTypes.push([id, Object.freeze({ label: value.label })]);
  }
  const checkedOverrides: [
    AiSelectionRole,
    Readonly<Record<string, AiSelectionChoice>>,
  ][] = [];
  for (const role of roles) {
    if (!Object.hasOwn(overrides, role)) continue;
    const values = plainRecord(overrides[role]);
    if (!values) return blocked;
    const choices: [string, AiSelectionChoice][] = [];
    for (const id of Object.keys(values).sort()) {
      const choice = checkChoice(values[id]);
      if (!Object.hasOwn(workTypes, id) || !choice) return blocked;
      choices.push([id, choice]);
    }
    checkedOverrides.push([role, Object.freeze(Object.fromEntries(choices))]);
  }
  const config: AiSelectionConfig = Object.freeze({
    roleDefaults: Object.freeze(
      Object.fromEntries(checkedDefaults),
    ) as AiSelectionConfig["roleDefaults"],
    workTypes: Object.freeze(Object.fromEntries(checkedWorkTypes)),
    overrides: Object.freeze(Object.fromEntries(checkedOverrides)),
  });
  return Object.freeze({
    status: "valid",
    reason: null,
    value: Object.freeze({
      config,
      identity: createHash("sha256")
        .update(JSON.stringify(config), "utf8")
        .digest("hex"),
    }),
  });
}

/** task用途とEffortが技術カタログに対応する選択だけを返す。 */
function checkChoice(candidate: unknown): AiSelectionChoice | null {
  const choice = plainRecord(candidate, ["provider", "model", "effort"]);
  if (!choice) return null;
  const model = getModelCatalog().catalog.models.find(
    (entry) =>
      entry.provider === choice.provider &&
      entry.modelIdentifier === choice.model,
  );
  return model &&
    efforts.includes(choice.effort as string) &&
    model.supportedEfforts.some((effort) => effort === choice.effort) &&
    model.supportedPurposes.includes("task")
    ? Object.freeze({
        provider: model.provider,
        model: model.modelIdentifier,
        effort: choice.effort as AiSelectionChoice["effort"],
      })
    : null;
}

/**
 * 通常のObjectだけを浅く写す。keysを指定した場合は過不足を拒否する。
 * @trace ARCH-000004
 * @input candidate: 未検査の値。keys: 必須かつ許可するキー。
 * @returns 不変の浅い写し、又はnull。
 */
export function plainRecord(
  candidate: unknown,
  keys?: readonly string[],
): Readonly<Record<string, unknown>> | null {
  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate))
    return null;
  const prototype = Object.getPrototypeOf(candidate);
  if (prototype !== Object.prototype && prototype !== null) return null;
  const own = Object.keys(candidate);
  if (
    keys &&
    (own.length !== keys.length || own.some((key) => !keys.includes(key)))
  )
    return null;
  return Object.freeze({ ...(candidate as Record<string, unknown>) });
}
