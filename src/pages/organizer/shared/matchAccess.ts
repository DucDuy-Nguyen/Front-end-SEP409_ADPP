/**
 * Who may act on a competition match (BE rules since judges are invited by email):
 * - The assigned judge (assignedJudgeUserId = me) sees, prepares, starts, forfeits, reviews and finalizes it.
 * - The owner assigns judges, prepares or starts matches, forfeits, edits match timing and watches sessions;
 *   the owner never reviews or finalizes. Assigning the owner = unassigning.
 */

type Id = number | string | null | undefined;

const toNum = (v: Id) => (v == null || v === "" ? null : Number(v));

/** The match is assigned to this user. */
export const isAssignedTo = (assignedJudgeUserId: Id, userId: Id): boolean => {
  const judge = toNum(assignedJudgeUserId);
  const me = toNum(userId);
  return judge != null && me != null && judge === me;
};

/** No judge yet: no id, or the owner's id (assigning the owner means unassigning). */
export const hasNoJudge = (assignedJudgeUserId: Id, ownerId: Id): boolean => {
  const judge = toNum(assignedJudgeUserId);
  return judge == null || (toNum(ownerId) != null && judge === toNum(ownerId));
};

export const NO_JUDGE_LABEL = "Chưa có giám khảo – cần phân công trước khi chốt kết quả";

/** The bracket and boards show this under a match that has no judge (not for a finished one). */
export const NO_JUDGE_STATUSES_HIDDEN = ["Completed", "Bye", "Cancelled"];
