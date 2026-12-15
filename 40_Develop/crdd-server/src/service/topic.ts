/**
 * Topicの種別固有の入力と書込みを所有する。
 * @responsibility 昇格の入力を確定し、作成・更新・削除・昇格をTopicの操作だけへ渡す。
 * @trace ARCH-000006
 * @trace ARCH-000012
 * @boundary 認可済みの記録操作をDocument Modelへ委譲する。
 */

import type { TopicMeetingAccess } from "@qual-lab/crdd-document-model";
import { recordIdPatterns } from "@qual-lab/crdd-document-model/record-identity";
import { hasExactRequestFields } from "../transport/parse-json.ts";
import type { RecordWriteCommand } from "../session/access.ts";

export type TopicPromotionAction = Readonly<{
  operation: "promote";
  input: Parameters<TopicMeetingAccess["topic"]["promoteTopic"]>[0];
}>;

/** 検査した昇格入力だけをTopicへ渡す。 @trace ARCH-000006 */
export function readTopicPromotion(
  input: Record<string, unknown>,
): TopicPromotionAction | null {
  if (
    !hasExactRequestFields(
      input,
      "topicId",
      "changeId",
      "reason",
      "remainingResponsibility",
    ) ||
    typeof input.topicId !== "string" ||
    !recordIdPatterns.topic.test(input.topicId) ||
    typeof input.changeId !== "string" ||
    !recordIdPatterns.change.test(input.changeId) ||
    typeof input.reason !== "string" ||
    typeof input.remainingResponsibility !== "string"
  )
    return null;
  return {
    operation: "promote",
    input: {
      topicId: input.topicId,
      changeId: input.changeId,
      reason: input.reason,
      remainingResponsibility: input.remainingResponsibility,
    },
  };
}

/** 作成・更新・削除・昇格を既存のTopic操作で行う。 @trace ARCH-000006 */
export function executeTopicAction(
  topic: TopicMeetingAccess["topic"],
  command: RecordWriteCommand,
): ReturnType<TopicMeetingAccess["topic"]["create"]>;
export function executeTopicAction(
  topic: TopicMeetingAccess["topic"],
  command: TopicPromotionAction,
): ReturnType<TopicMeetingAccess["topic"]["promoteTopic"]>;
export function executeTopicAction(
  topic: TopicMeetingAccess["topic"],
  command: RecordWriteCommand | TopicPromotionAction,
) {
  switch (command.operation) {
    case "create":
      return topic.create(command.input);
    case "update":
      return topic.update(command.input);
    case "delete":
      return topic.delete(command.input);
    case "promote":
      return topic.promoteTopic(command.input);
  }
}
