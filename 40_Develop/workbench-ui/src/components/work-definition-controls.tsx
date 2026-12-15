/**
 * 選択した作業定義の改名・本文編集・削除を、サーバーが案内した場合だけ表示する。
 * @responsibility 選んだ操作の項目だけを一回送り、応答後は現在の定義を読み直す。
 * @trace ARCH-000012
 * @boundary 可否はサーバーが判断し、画面は調停や試行の状態から推測しない。
 */
import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { readWorkbenchConnectionGeneration } from "../api/connection.ts";
import {
  requestWorkDefinitionChange,
  type WorkDefinitionChange,
} from "../api/mutations.ts";
import type { WorkDefinitionDetail } from "../api/response.ts";
import { readWorkDefinitionDetail } from "../api/view.ts";

export const workDefinitionChangeMessages = {
  saved: "変更を保存しました。",
  deleted: "定義を削除しました。",
  rejected:
    "操作は受け付けられませんでした。権限と最新の状態を確認してください。",
  busy: "混雑のため操作は始まりませんでした。少し待ってから再試行できます。",
  unknown:
    "操作結果を確認できません。再送する前に最新の状態を確認してください。",
};

export type WorkDefinitionChangeResult =
  keyof typeof workDefinitionChangeMessages;

type DefinitionScope = Readonly<{
  repositoryId: string;
  browserSession: boolean;
  generation: number;
  kind: WorkDefinitionDetail["kind"];
  id: string;
  revision: string | number;
}>;

export function useWorkDefinitionDetail(
  {
    repositoryId,
    browserSession,
    generation,
    kind,
    id,
    revision,
  }: DefinitionScope,
  enabled: boolean,
) {
  const scope = JSON.stringify([
    repositoryId,
    browserSession,
    generation,
    kind,
    id,
    revision,
    enabled,
  ]);
  const [observed, setObserved] = useState<{
    scope: string;
    detail: WorkDefinitionDetail | null;
  }>();
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const publish = (detail: WorkDefinitionDetail | null) => {
      if (
        !controller.signal.aborted &&
        generation === readWorkbenchConnectionGeneration()
      )
        setObserved({ scope, detail });
    };
    void readWorkDefinitionDetail(
      repositoryId,
      kind,
      id,
      controller.signal,
      browserSession,
    ).then(publish, () => publish(null));
    return () => controller.abort();
  }, [repositoryId, browserSession, enabled, generation, kind, id, scope]);
  return observed?.scope === scope ? observed.detail : undefined;
}

function WorkDefinitionListField({
  label,
  name,
  values,
}: Readonly<{ label: string; name: string; values: readonly string[] }>) {
  // JSON配列で編集すると、改行を含む受入条件も一項目のまま保てる。
  return (
    <label>
      {label}
      <textarea name={name} defaultValue={JSON.stringify(values, null, 2)} />
    </label>
  );
}

function readTextList(form: FormData, key: string): string[] {
  const value: unknown = JSON.parse(String(form.get(key) ?? ""));
  if (!Array.isArray(value) || !value.every((item) => typeof item === "string"))
    throw new Error("work_definition_list_invalid");
  return value;
}

/** 表示時の値と比較し、利用者が変更した項目だけを既存の部分更新へ渡す。 */
function captureWorkDefinitionChanges(
  form: FormData,
  detail: WorkDefinitionDetail,
) {
  const text = (name: string) => String(form.get(name) ?? "");
  const lineEndings = (value: string) => value.replace(/\r\n?/gu, "\n");
  const listDiffers = (left: readonly string[], right: readonly string[]) =>
    left.length !== right.length ||
    left.some((item, index) => item !== right[index]);
  const acceptanceCriteria = readTextList(form, "acceptanceCriteria");
  const criteria = listDiffers(
    acceptanceCriteria,
    detail.definition.acceptanceCriteria,
  )
    ? { acceptanceCriteria }
    : {};
  if (detail.kind === "task") {
    const instruction = text("instruction");
    const allowedPaths = readTextList(form, "allowedPaths");
    const readPaths = readTextList(form, "readPaths");
    return {
      ...criteria,
      ...(lineEndings(instruction) !==
        lineEndings(detail.definition.instruction) && { instruction }),
      ...(listDiffers(allowedPaths, detail.definition.allowedPaths) && {
        allowedPaths,
      }),
      ...(listDiffers(readPaths, detail.definition.readPaths) && { readPaths }),
    };
  }
  const purpose = text("purpose");
  const milestoneId = text("milestoneId") || null;
  return {
    ...criteria,
    ...(lineEndings(purpose) !== lineEndings(detail.definition.purpose) && {
      purpose,
    }),
    ...(milestoneId !== (detail.definition.milestoneId ?? null) && {
      milestoneId,
    }),
  };
}

function WorkDefinitionBodyFields({
  detail,
}: {
  detail: WorkDefinitionDetail;
}) {
  const fields: ReactNode =
    detail.kind === "task" ? (
      <>
        <label>
          作業指示
          <textarea
            name="instruction"
            required
            defaultValue={detail.definition.instruction}
          />
        </label>
        <WorkDefinitionListField
          label="編集パス（JSON配列）"
          name="allowedPaths"
          values={detail.definition.allowedPaths}
        />
        <WorkDefinitionListField
          label="追加読取りパス（JSON配列）"
          name="readPaths"
          values={detail.definition.readPaths}
        />
      </>
    ) : (
      <>
        <label>
          目的
          <textarea
            name="purpose"
            required
            defaultValue={detail.definition.purpose}
          />
        </label>
        <label>
          マイルストーン
          <input
            name="milestoneId"
            defaultValue={detail.definition.milestoneId ?? ""}
          />
        </label>
      </>
    );
  return (
    <>
      {fields}
      <WorkDefinitionListField
        label="受入条件（JSON配列）"
        name="acceptanceCriteria"
        values={detail.definition.acceptanceCriteria}
      />
    </>
  );
}

export function WorkDefinitionControls({
  repositoryId,
  actionToken,
  browserSession,
  generation,
  detail,
  busy = false,
  onResult,
  onDelete,
}: Readonly<{
  repositoryId: string;
  actionToken: string;
  browserSession: boolean;
  generation: number;
  detail: WorkDefinitionDetail | null | undefined;
  busy?: boolean;
  onResult: (result: WorkDefinitionChangeResult) => void;
  onDelete?: () => void;
}>) {
  const [pending, setPending] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const [editing, setEditing] = useState<{
    action: "rename" | "update";
    original: WorkDefinitionDetail;
  }>();
  const active = useRef<AbortController | null>(null);
  useLayoutEffect(
    () => () => {
      active.current?.abort();
      active.current = null;
    },
    [],
  );
  const send = async (change: WorkDefinitionChange) => {
    if (
      !detail?.availableActions.some((action) => action === change.action) ||
      busy ||
      active.current ||
      generation !== readWorkbenchConnectionGeneration()
    )
      return;
    const controller = new AbortController();
    active.current = controller;
    setPending(true);
    const result = await requestWorkDefinitionChange(
      repositoryId,
      detail.kind,
      detail.id,
      change,
      actionToken,
      controller.signal,
      browserSession,
    ).catch(() => "unknown" as const);
    if (active.current !== controller) return;
    active.current = null;
    setPending(false);
    if (
      controller.signal.aborted ||
      generation !== readWorkbenchConnectionGeneration()
    )
      return;
    setEditing(undefined);
    onResult(result);
  };
  const disabled = busy || pending;
  const action = (name: WorkDefinitionChange["action"]) =>
    detail?.availableActions.some((item) => item === name);
  return (
    <>
      {detail && (
        <div>
          {action("rename") && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                setInvalid(false);
                setEditing({ action: "rename", original: detail });
              }}
            >
              表示名を変更
            </button>
          )}
          {action("update") && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                setInvalid(false);
                setEditing({ action: "update", original: detail });
              }}
            >
              本文を編集
            </button>
          )}
          {action("delete") && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                const subject = `「${detail.title}」（${detail.id}）`;
                const target =
                  detail.kind === "objective"
                    ? `Objective${subject}と、所属するすべてのTask`
                    : `Task${subject}`;
                if (
                  window.confirm(
                    `${target}と試行記録を削除します。元に戻せません。削除してよいですか？`,
                  )
                )
                  if (onDelete) onDelete();
                  else void send({ action: "delete" });
              }}
            >
              {detail.kind === "objective"
                ? "Objectiveと所属Taskを削除"
                : "Taskを削除"}
            </button>
          )}
          {editing && action(editing.action) && (
            <form
              key={editing.action}
              onSubmit={(event) => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                if (editing.action === "rename") {
                  void send({
                    action: "rename",
                    title: String(form.get("title") ?? ""),
                  });
                  return;
                }
                try {
                  const definition = captureWorkDefinitionChanges(
                    form,
                    editing.original,
                  );
                  setInvalid(false);
                  if (Object.keys(definition).length)
                    void send({ action: "update", definition });
                  else setEditing(undefined);
                } catch {
                  setInvalid(true);
                }
              }}
            >
              <fieldset disabled={disabled}>
                {editing.action === "rename" ? (
                  <label>
                    表示名
                    <input
                      name="title"
                      defaultValue={editing.original.title}
                      required
                    />
                  </label>
                ) : (
                  <WorkDefinitionBodyFields detail={editing.original} />
                )}
                {invalid && (
                  <p role="status">
                    受入条件とパスは文字列のJSON配列で入力してください。
                  </p>
                )}
                <button type="submit">保存</button>
                <button type="button" onClick={() => setEditing(undefined)}>
                  閉じる
                </button>
              </fieldset>
            </form>
          )}
        </div>
      )}
    </>
  );
}
