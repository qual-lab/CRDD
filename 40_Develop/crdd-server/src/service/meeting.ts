/**
 * Meetingの種別固有の入力と書込みを所有する。
 * @responsibility 成果処置の入力を確定し、作成・更新・削除・成果処置をMeetingの操作だけへ渡す。
 * @trace ARCH-000006
 * @trace ARCH-000012
 * @boundary 認可済みの記録操作をDocument Modelへ委譲する。
 */

import type { TopicMeetingAccess } from "@qual-lab/crdd-document-model";
import { recordIdPatterns } from "@qual-lab/crdd-document-model/record-identity";
import { hasExactRequestFields } from "../transport/parse-json.ts";
import type { RecordWriteCommand } from "../session/access.ts";

export type MeetingTreatment = Readonly<{
  operation: "treat-outcome";
  input: Parameters<TopicMeetingAccess["meeting"]["treatMeetingOutcome"]>[0];
}>;
/** 成果処置の本文と参照先をMeetingの操作へ結び付ける。 @trace ARCH-000006 */
export function readMeetingTreatment(
  input: Record<string, unknown>,
): MeetingTreatment | null {
  const textFields = [
    "meetingId",
    "outcomeId",
    "disposition",
    "owner",
    "reviewTrigger",
    "targetKind",
    "targetReference",
    "treatment",
    "completionCondition",
    "result",
  ];
  if (
    !hasExactRequestFields(input, ...textFields, "closeMeeting") ||
    !textFields.every((key) => typeof input[key] === "string") ||
    !recordIdPatterns.meeting.test(input.meetingId as string) ||
    !/^OUT-\d{3,}$/u.test(input.outcomeId as string) ||
    typeof input.closeMeeting !== "boolean" ||
    !["completed", "transferred", "promoted", "rejected"].includes(
      input.disposition as string,
    ) ||
    !["topic", "change", "owner", "none"].includes(
      input.targetKind as string,
    ) ||
    (input.targetKind === "topic" &&
      !recordIdPatterns.topic.test(input.targetReference as string)) ||
    (input.targetKind === "change" &&
      !recordIdPatterns.change.test(input.targetReference as string))
  )
    return null;
  return {
    operation: "treat-outcome",
    input: {
      meetingId: input.meetingId as string,
      outcomeId: input.outcomeId as string,
      disposition:
        input.disposition as MeetingTreatment["input"]["disposition"],
      owner: input.owner as string,
      reviewTrigger: input.reviewTrigger as string,
      target: {
        kind: input.targetKind as MeetingTreatment["input"]["target"]["kind"],
        reference: input.targetReference as string,
      },
      treatment: input.treatment as string,
      completionCondition: input.completionCondition as string,
      result: input.result as string,
      closeMeeting: input.closeMeeting,
    },
  };
}

/** 作成・更新・削除・成果処置を既存のMeeting操作で行う。 @trace ARCH-000006 */
export function executeMeetingAction(
  meeting: TopicMeetingAccess["meeting"],
  command: RecordWriteCommand,
): ReturnType<TopicMeetingAccess["meeting"]["create"]>;
export function executeMeetingAction(
  meeting: TopicMeetingAccess["meeting"],
  command: MeetingTreatment,
): ReturnType<TopicMeetingAccess["meeting"]["treatMeetingOutcome"]>;
export function executeMeetingAction(
  meeting: TopicMeetingAccess["meeting"],
  command: RecordWriteCommand | MeetingTreatment,
) {
  switch (command.operation) {
    case "create":
      return meeting.create(command.input);
    case "update":
      return meeting.update(command.input);
    case "delete":
      return meeting.delete(command.input);
    case "treat-outcome":
      return meeting.treatMeetingOutcome(command.input);
  }
}
