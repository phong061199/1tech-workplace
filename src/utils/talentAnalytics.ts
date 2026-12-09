import type { CandidateProfile, JobPosting } from '../types';

export interface RankedCandidate {
  candidate: CandidateProfile;
  rank: number;
  effectiveScore: number;
}

export interface SourceEfficiencyRow {
  source: string;
  total: number;
  hired: number;
  interviewedOrLater: number;
  avgMatchScore: number | null;
  hireRatePct: number;
}

export interface RecruitmentRiskAlert {
  id: string;
  severity: 'critical' | 'warning';
  kind: 'overdue_job' | 'stuck_candidate' | 'low_pipeline';
  title: string;
  detail: string;
  targetId: string;
}

export interface RecruitmentAnalyticsSummary {
  totalJobs: number;
  openJobs: number;
  totalCandidates: number;
  funnel: {
    applied: number;
    interview: number;
    offer: number;
    onboarded: number;
    rejected: number;
  };
  avgTimeToHireDays: number;
  costPerHire: number;
  totalBudgetOnActiveOrFilled: number;
  sourceEfficiency: SourceEfficiencyRow[];
  risks: RecruitmentRiskAlert[];
}

function diffDays(startYmd: string, endYmd: string): number {
  const s = new Date(`${startYmd}T00:00:00`).getTime();
  const e = new Date(`${endYmd}T00:00:00`).getTime();
  if (!Number.isFinite(s) || !Number.isFinite(e)) return 0;
  return Math.max(0, Math.round((e - s) / 86400000));
}

/**
 * Xếp hạng ứng viên theo % Match AI giảm dần (ứng viên chưa chấm điểm xếp sau theo ngày nộp mới nhất).
 */
export function rankCandidatesForJob(candidates: CandidateProfile[], jobId?: string): RankedCandidate[] {
  const filtered = jobId ? candidates.filter((c) => c.jobId === jobId) : [...candidates];
  filtered.sort((a, b) => {
    const scoreA = typeof a.matchScore === 'number' ? a.matchScore : -1;
    const scoreB = typeof b.matchScore === 'number' ? b.matchScore : -1;
    if (scoreB !== scoreA) return scoreB - scoreA;
    return b.appliedAt.localeCompare(a.appliedAt);
  });
  return filtered.map((candidate, index) => ({
    candidate,
    rank: index + 1,
    effectiveScore: typeof candidate.matchScore === 'number' ? Math.max(0, Math.min(100, candidate.matchScore)) : 0,
  }));
}

/**
 * Tính toán phễu tuyển dụng, Time-to-Hire, Cost-per-Hire, hiệu quả nguồn và cảnh báo rủi ro từ dữ liệu thật.
 */
export function computeRecruitmentAnalytics(
  jobs: JobPosting[],
  candidates: CandidateProfile[],
  todayYmd: string
): RecruitmentAnalyticsSummary {
  const funnel = {
    applied: 0,
    interview: 0,
    offer: 0,
    onboarded: 0,
    rejected: 0,
  };
  for (const c of candidates) {
    funnel[c.stage] = (funnel[c.stage] || 0) + 1;
  }

  const onboardedList = candidates.filter((c) => c.stage === 'onboarded');
  const hireDaysList = onboardedList.map((c) => diffDays(c.appliedAt, c.stageUpdatedAt || todayYmd));
  const avgTimeToHireDays =
    hireDaysList.length > 0 ? Math.round((hireDaysList.reduce((acc, d) => acc + d, 0) / hireDaysList.length) * 10) / 10 : 0;

  const jobsWithHiresOrOpen = jobs.filter((j) => j.status === 'open' || onboardedList.some((c) => c.jobId === j.id));
  const totalBudgetOnActiveOrFilled = jobsWithHiresOrOpen.reduce((sum, j) => sum + (Number(j.budgetCost) || 0), 0);
  const costPerHire = onboardedList.length > 0 ? Math.round(totalBudgetOnActiveOrFilled / onboardedList.length) : 0;

  // Hiệu quả nguồn
  const bySource = new Map<string, CandidateProfile[]>();
  for (const c of candidates) {
    const key = c.source || 'Khác';
    const arr = bySource.get(key) || [];
    arr.push(c);
    bySource.set(key, arr);
  }
  const sourceEfficiency: SourceEfficiencyRow[] = Array.from(bySource.entries())
    .map(([source, items]) => {
      const hired = items.filter((c) => c.stage === 'onboarded').length;
      const interviewedOrLater = items.filter((c) => c.stage === 'interview' || c.stage === 'offer' || c.stage === 'onboarded').length;
      const scored = items.map((c) => c.matchScore).filter((s): s is number => typeof s === 'number');
      const avgMatchScore = scored.length > 0 ? Math.round(scored.reduce((a, b) => a + b, 0) / scored.length) : null;
      return {
        source,
        total: items.length,
        hired,
        interviewedOrLater,
        avgMatchScore,
        hireRatePct: items.length > 0 ? Math.round((hired / items.length) * 100) : 0,
      };
    })
    .sort((a, b) => b.hired - a.hired || b.total - a.total);

  // Cảnh báo rủi ro
  const risks: RecruitmentRiskAlert[] = [];
  for (const job of jobs) {
    if (job.status !== 'open') continue;
    const hiredCount = candidates.filter((c) => c.jobId === job.id && c.stage === 'onboarded').length;
    const activeCount = candidates.filter((c) => c.jobId === job.id && c.stage !== 'rejected').length;
    if (hiredCount < job.headcount && job.deadline < todayYmd) {
      risks.push({
        id: `risk-job-overdue-${job.id}`,
        severity: 'critical',
        kind: 'overdue_job',
        title: `Tin tuyển dụng quá hạn: ${job.title}`,
        detail: `Hạn ${job.deadline} nhưng mới đạt ${hiredCount}/${job.headcount} nhân sự.`,
        targetId: job.id,
      });
    } else if (hiredCount < job.headcount && activeCount === 0) {
      risks.push({
        id: `risk-job-empty-${job.id}`,
        severity: 'warning',
        kind: 'low_pipeline',
        title: `Chưa có ứng viên khả dụng: ${job.title}`,
        detail: `Vị trí cần ${job.headcount} người (hạn ${job.deadline}) hiện đang trống pipeline.`,
        targetId: job.id,
      });
    }
  }

  for (const c of candidates) {
    if (c.stage === 'applied' || c.stage === 'interview' || c.stage === 'offer') {
      const stuckDays = diffDays(c.stageUpdatedAt || c.appliedAt, todayYmd);
      if (stuckDays > 7) {
        risks.push({
          id: `risk-cand-stuck-${c.id}`,
          severity: stuckDays >= 14 ? 'critical' : 'warning',
          kind: 'stuck_candidate',
          title: `Ứng viên kẹt vòng ${stuckDays} ngày: ${c.name}`,
          detail: `Đang ở trạng thái "${c.stage}" từ ${c.stageUpdatedAt || c.appliedAt}. Cần xử lý để tránh rớt ứng viên.`,
          targetId: c.id,
        });
      }
    }
  }

  return {
    totalJobs: jobs.length,
    openJobs: jobs.filter((j) => j.status === 'open').length,
    totalCandidates: candidates.length,
    funnel,
    avgTimeToHireDays,
    costPerHire,
    totalBudgetOnActiveOrFilled,
    sourceEfficiency,
    risks,
  };
}
