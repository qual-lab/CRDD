/**
 * 試行の詳細とObjective進捗の公開スキーマを定義する。
 * @packageDocumentation
 * @trace ARCH-000012
 * @boundary 個別・最新試行はRESTとMCPで同じ成功形状を使う。集約に所見本文は含めない。
 */
import { RESOURCE_ID, UUID } from "../service/identity.ts";
import { workDefinitionFields } from "./operation-catalog.ts";

const definitionId = { type: "string", pattern: RESOURCE_ID.source };
const integer = { type: "integer", minimum: 0 } as const;
const values = (...options: string[]) => ({ type: "string", enum: options });
const fields = (
  properties: Record<string, object>,
  optional: readonly string[] = [],
) => ({
  type: "object",
  additionalProperties: false,
  required: Object.keys(properties).filter((key) => !optional.includes(key)),
  properties,
});

/** Taskの定義と、作業領域を指定する前の新規試行の案内。 @trace ARCH-000012 */
export const workTaskDetail = fields({
  kind: values("task"),
  ...workDefinitionFields.task,
  availableActions: { type: "array", items: values("start"), maxItems: 1 },
});

export const workAttemptIdentity = {
  taskId: definitionId,
  attemptId: definitionId,
  workspaceId: {
    anyOf: [values("direct"), { type: "string", pattern: UUID.source }],
  },
};

const savedAttemptActions = {
  type: "array",
  items: values("cancel"),
  maxItems: 1,
} as const;
const interruptedWorkObservation = {
  ...values("interrupted"),
  description:
    "元の実行プロセスの消失を観測した。資源の回収や試行の終了は未確認。",
};
const workAttemptReview = {
  description: "独立レビューの最終判定、指摘件数、実行した周回数。",
  oneOf: [
    fields({
      decision: values("approved"),
      findingCount: { ...integer, maximum: 0 },
      roundCount: { ...integer, maximum: Number.MAX_SAFE_INTEGER },
    }),
    fields({
      decision: values("changes_requested"),
      findingCount: { ...integer, maximum: Number.MAX_SAFE_INTEGER },
      roundCount: { ...integer, maximum: Number.MAX_SAFE_INTEGER },
    }),
  ],
};
const reviewText = { type: "string", pattern: "\\S" };
const workAttemptReviewDetails = {
  ...fields({
    summary: reviewText,
    findings: {
      type: "array",
      items: fields({
        severity: values("critical", "high", "medium", "low", "info"),
        path: { type: "string", minLength: 1 },
        category: values(
          "acceptance_criterion_not_met",
          "implementation_defect",
          "verification_defect",
          "security_or_authority_defect",
        ),
        criterionNumber: {
          type: "integer",
          minimum: 1,
          maximum: Number.MAX_SAFE_INTEGER,
        },
        message: reviewText,
      }),
    },
  }),
  description:
    "機密検査を通った最後のレビューの要約と指摘。本文を保存していない場合は項目自体を返さない。",
};

const workAttemptTerminal = (
  identity: Record<string, object>,
  detail: boolean,
) => ({
  ...fields(
    {
      ...identity,
      state: values("terminal"),
      outcome: {
        ...values("completed", "failed", "cancelled", "interrupted"),
        description:
          "interrupted は元の実行プロセスの中断と技術資源の回収を確認して保存した結果。",
      },
      review: workAttemptReview,
      reason: values("independent_review_not_approved"),
      ...(detail && { reviewDetails: workAttemptReviewDetails }),
    },
    ["review", "reason", "reviewDetails"],
  ),
  oneOf: [
    { not: { required: ["reason"] } },
    {
      required: ["reason", "review"],
      properties: {
        outcome: values("failed"),
        review: {
          properties: {
            decision: values("changes_requested"),
            findingCount: { minimum: 1 },
          },
        },
      },
    },
  ],
  not: {
    anyOf: [
      {
        required: ["review"],
        properties: {
          outcome: values("completed"),
          review: { properties: { decision: values("changes_requested") } },
        },
      },
      ...(detail
        ? [
            { required: ["reviewDetails"], not: { required: ["review"] } },
            {
              required: ["reviewDetails", "review"],
              properties: {
                review: { properties: { decision: values("approved") } },
                reviewDetails: {
                  properties: { findings: { minItems: 1 } },
                },
              },
            },
          ]
        : []),
    ],
  },
});

export const workAttemptResult = {
  type: "object",
  oneOf: [
    fields({
      ...workAttemptIdentity,
      availableActions: {
        type: "array",
        items: values("cancel", "start"),
        uniqueItems: true,
        maxItems: 2,
      },
      state: values("accepted"),
    }),
    fields({
      ...workAttemptIdentity,
      availableActions: savedAttemptActions,
      state: values("paused", "dispatching"),
    }),
    workAttemptTerminal(
      {
        ...workAttemptIdentity,
        availableActions: { ...savedAttemptActions, maxItems: 0 },
      },
      true,
    ),
    fields({
      ...workAttemptIdentity,
      availableActions: { ...savedAttemptActions, maxItems: 0 },
      state: values("dispatching"),
      executionObservation: interruptedWorkObservation,
    }),
  ],
};

export const workObjectiveActions = {
  type: "array",
  items: values("pause", "end", "resume"),
  uniqueItems: true,
  maxItems: 3,
} as const;

export const workObjectiveProgress = fields({
  objectiveId: definitionId,
  availableActions: workObjectiveActions,
  coordinationState: values("idle", "waiting", "running", "paused", "ended"),
  workspaceId: { anyOf: [workAttemptIdentity.workspaceId, { type: "null" }] },
  tasks: {
    type: "array",
    items: fields({
      taskId: definitionId,
      attempt: {
        oneOf: [
          { type: "null" },
          fields({
            attemptId: definitionId,
            state: values("accepted", "paused"),
          }),
          fields({
            attemptId: definitionId,
            state: values("paused"),
            availableActions: { ...savedAttemptActions, minItems: 1 },
          }),
          fields(
            {
              attemptId: definitionId,
              state: values("dispatching"),
              availableActions: savedAttemptActions,
            },
            ["availableActions"],
          ),
          workAttemptTerminal({ attemptId: definitionId }, false),
          fields({
            attemptId: definitionId,
            state: values("dispatching"),
            executionObservation: interruptedWorkObservation,
          }),
        ],
      },
    }),
  },
});
