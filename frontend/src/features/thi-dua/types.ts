export interface CriteriaDto {
  code: string;
  label: string;
  category: 'BONUS' | 'PENALTY' | string;
  categoryLabel: string;
  defaultPoints: number;
}

export interface EmulationEntryDto {
  id: number;
  yearId: number;
  weekNumber: number;
  entryDate: string;
  classId: number;
  className: string;
  criteriaCode: string;
  criteriaLabel: string;
  points: number;
  note: string | null;
  recordedBy: number;
  recordedByName: string;
  version: number;
  createdAt: string;
}

export interface EmulationSummaryDto {
  totalEntries: number;
  bonusPoints: number;
  penaltyPoints: number;
  classesRecorded: number;
}

export interface EmulationListData {
  items: EmulationEntryDto[];
  summary: EmulationSummaryDto;
}

export interface CreateEmulationEntryRequest {
  yearId?: number;
  weekNumber?: number;
  entryDate: string;
  classId: number;
  criteriaCode: string;
  points?: number;
  note?: string;
}

export interface ClassWeeklyRankingDto {
  rank: number;
  classId: number;
  className: string;
  gradeLevel: number;
  basePoints: number;
  manualBonus: number;
  manualPenalty: number;
  lessonLogPoints: number;
  lessonLogGradeA: number;
  lessonLogGradeB: number;
  lessonLogGradeC: number;
  lessonLogGradeD: number;
  totalPoints: number;
  ratingLabel: string;
}

export interface WeeklyRankingSummaryDto {
  yearId: number;
  weekNumber: number;
  classCount: number;
  topClassName: string | null;
  averagePoints: number;
  regulationNote: string;
}

export interface WeeklyRankingData {
  items: ClassWeeklyRankingDto[];
  summary: WeeklyRankingSummaryDto;
}
