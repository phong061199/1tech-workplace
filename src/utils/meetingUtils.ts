import type { MeetingActionItem, MeetingRecord, WorkTask } from '../types';

export interface MeetingQualityStats {
  totalMeetings: number;
  completedMeetings: number;
  avgDurationMinutes: number;
  totalDecisions: number;
  totalActionItems: number;
  syncedActionItems: number;
  completedActionItems: number;
  completionRatePct: number;
}

/**
 * Lọc danh sách Action Item đủ điều kiện giao mới sang 1Work (chưa có linkedTaskId và đang được chọn).
 */
export function selectActionItemsToSync(actionItems: MeetingActionItem[], selectedIds?: string[]): MeetingActionItem[] {
  const idSet = selectedIds ? new Set(selectedIds) : null;
  return actionItems.filter((item) => {
    if (item.linkedTaskId) return false;
    if (idSet) return idSet.has(item.id);
    return item.selected !== false;
  });
}

/**
 * Kiểm tra trạng thái hoàn thành thực tế của Action Item dựa trên bảng tasks trong 1Work.
 */
export function isMeetingActionItemDone(item: MeetingActionItem, tasksById: Map<string, WorkTask>): boolean {
  if (item.linkedTaskId) {
    const linked = tasksById.get(item.linkedTaskId);
    if (linked) return linked.status === 'done';
  }
  return Boolean(item.completed);
}

/**
 * Tính toán các chỉ số Phân tích Chất lượng Cuộc họp từ dữ liệu thực tế và tiến độ 1Work.
 */
export function computeMeetingQualityStats(meetings: MeetingRecord[], tasks: WorkTask[]): MeetingQualityStats {
  const tasksById = new Map(tasks.map((t) => [t.id, t]));
  const totalMeetings = meetings.length;
  const completedMeetings = meetings.filter((m) => m.status === 'completed').length;
  const totalDuration = meetings.reduce((sum, m) => sum + (Number(m.durationMinutes) || 0), 0);
  const avgDurationMinutes = totalMeetings > 0 ? Math.round(totalDuration / totalMeetings) : 0;
  const totalDecisions = meetings.reduce((sum, m) => sum + (m.decisions?.length || 0), 0);

  let totalActionItems = 0;
  let syncedActionItems = 0;
  let completedActionItems = 0;

  for (const m of meetings) {
    for (const item of m.actionItems || []) {
      totalActionItems += 1;
      if (item.linkedTaskId) syncedActionItems += 1;
      if (isMeetingActionItemDone(item, tasksById)) completedActionItems += 1;
    }
  }

  const completionRatePct = totalActionItems > 0 ? Math.round((completedActionItems / totalActionItems) * 100) : 0;

  return {
    totalMeetings,
    completedMeetings,
    avgDurationMinutes,
    totalDecisions,
    totalActionItems,
    syncedActionItems,
    completedActionItems,
    completionRatePct,
  };
}
