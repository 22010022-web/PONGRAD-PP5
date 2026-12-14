import type {
  CompetencyTermScore,
  StudentStatus,
  SubjectType,
  OverrideGrade,
} from "../types/database";

export interface GradingSubjectInput {
  subject_type: SubjectType;
  hours_per_year: number;
  ratio_formative: number; // e.g. 70, 80, 90
  ratio_summative?: number; // e.g. 30, 20, 10
}

export interface GradingIndicatorInput {
  id: string;
  term: 1 | 2;
  max_score: number;
}

export interface GradingScoreCellInput {
  indicator_id: string;
  score: number | null;
  is_missing: boolean;
}

export interface GradingEnrollmentInput {
  term1_final_score: number | null;
  term2_final_score: number | null;
  term1_final_missing: boolean;
  term2_final_missing: boolean;
  override_grade: OverrideGrade | string | null;
}

export interface TermCalculationResult {
  term: 1 | 2;
  formativeMax: number;
  summativeMax: number;
  sumIndicatorScores: number;
  sumIndicatorMax: number;
  formativeScore: number;
  finalScore: number;
  finalMissing: boolean;
  missingIndicatorIds: string[];
  hasMissing: boolean;
  termTotal: number;
}

export type ResolvedGrade =
  | "4"
  | "3.5"
  | "3"
  | "2.5"
  | "2"
  | "1.5"
  | "1"
  | "0"
  | "ผ"
  | "มผ"
  | "ร"
  | "มส"
  | "-";

export interface SubjectGradeCalculationResult {
  formativeMaxPerTerm: number;
  summativeMaxPerTerm: number;
  term1: TermCalculationResult;
  term2: TermCalculationResult;
  rawYearTotal: number;
  yearTotal: number; // Math.round(term1Total + term2Total), max 100
  hasAnyMissing: boolean;
  grade: ResolvedGrade;
  numericGrade: number | null;
}

export interface GpaSubjectEntry {
  grade: ResolvedGrade | string | number;
  hours_per_year: number;
}

const VALID_OVERRIDE_GRADES = new Set<string>(["ร", "มส", "ผ", "มผ"]);
const NUMERIC_GRADE_STRINGS = new Set<string>([
  "0",
  "1",
  "1.5",
  "2",
  "2.5",
  "3",
  "3.5",
  "4",
]);

/**
 * คำนวณเพดานคะแนนเก็บและคะแนนปลายภาคต่อภาคเรียน (บีบเป็นภาคเรียนละ 50 คะแนน)
 * เช่น 70:30 -> formativeMax = 35, summativeMax = 15
 */
export function calculateTermMaxScores(ratioFormative: number): {
  formativeMax: number;
  summativeMax: number;
} {
  const clampedRatio = Math.max(0, Math.min(100, Number(ratioFormative) || 0));
  const formativeMax = (clampedRatio * 50) / 100;
  const summativeMax = 50 - formativeMax;
  return { formativeMax, summativeMax };
}

/**
 * คำนวณคะแนนเก็บที่ปรับสัดส่วนแล้วของภาคเรียน
 * formativeScore = sumIndicatorMax === 0 ? 0 : Math.round((sumIndicatorScores / sumIndicatorMax) * formativeMax)
 */
export function calculateScaledFormativeScore(
  sumIndicatorScores: number,
  sumIndicatorMax: number,
  formativeMax: number
): number {
  if (sumIndicatorMax <= 0) return 0;
  return Math.round((sumIndicatorScores / sumIndicatorMax) * formativeMax);
}

/**
 * คำนวณคะแนนรายภาคเรียน (เต็ม 50 คะแนน)
 * - ข้ามคะแนนที่ is_missing = true (หรือติดลบ เช่น -1) โดยไม่นำมาบวกหรือลบ
 */
export function calculateTermResult(params: {
  term: 1 | 2;
  ratioFormative: number;
  indicators: GradingIndicatorInput[];
  scores: GradingScoreCellInput[];
  finalScore: number | null;
  finalMissing: boolean;
}): TermCalculationResult {
  const {
    term,
    ratioFormative,
    indicators,
    scores,
    finalScore: rawFinalScore,
    finalMissing: rawFinalMissing,
  } = params;

  const { formativeMax, summativeMax } = calculateTermMaxScores(ratioFormative);

  const termIndicators = indicators.filter((ind) => ind.term === term);
  const scoreByIndicator = new Map<string, GradingScoreCellInput>();
  for (const sc of scores) {
    scoreByIndicator.set(sc.indicator_id, sc);
  }

  let sumIndicatorMax = 0;
  let sumIndicatorScores = 0;
  const missingIndicatorIds: string[] = [];

  for (const ind of termIndicators) {
    const maxScore = Math.max(0, Number(ind.max_score) || 0);
    sumIndicatorMax += maxScore;

    const cell = scoreByIndicator.get(ind.id);
    if (!cell) continue;

    if (cell.is_missing || (cell.score !== null && Number(cell.score) < 0)) {
      missingIndicatorIds.push(ind.id);
      // ข้ามคะแนนที่ is_missing = true ไม่นำมาบวกหรือลบ
      continue;
    }

    if (cell.score !== null && !Number.isNaN(Number(cell.score))) {
      const safeScore = Math.max(0, Math.min(maxScore, Number(cell.score)));
      sumIndicatorScores += safeScore;
    }
  }

  const formativeScore = calculateScaledFormativeScore(
    sumIndicatorScores,
    sumIndicatorMax,
    formativeMax
  );

  const isFinalMissing =
    Boolean(rawFinalMissing) ||
    (rawFinalScore !== null && Number(rawFinalScore) < 0);

  const finalScore =
    isFinalMissing ||
    rawFinalScore === null ||
    Number.isNaN(Number(rawFinalScore))
      ? 0
      : Math.max(0, Math.min(summativeMax, Number(rawFinalScore)));

  const termTotal = formativeScore + finalScore;
  const hasMissing = missingIndicatorIds.length > 0 || isFinalMissing;

  return {
    term,
    formativeMax,
    summativeMax,
    sumIndicatorScores,
    sumIndicatorMax,
    formativeScore,
    finalScore,
    finalMissing: isFinalMissing,
    missingIndicatorIds,
    hasMissing,
    termTotal,
  };
}

/**
 * เทียบเกณฑ์คะแนนเป็นเกรด 8 ระดับ (สำหรับวิชาพื้นฐานและเพิ่มเติม)
 * - 0 - 49.49   = 0
 * - 49.5 - 54.49 = 1
 * - 54.5 - 59.49 = 1.5
 * - 59.5 - 64.49 = 2
 * - 64.5 - 69.49 = 2.5
 * - 69.5 - 74.49 = 3
 * - 74.5 - 79.49 = 3.5
 * - 79.5 - 100   = 4
 */
export function mapScoreToEightLevelGrade(
  score: number
): "0" | "1" | "1.5" | "2" | "2.5" | "3" | "3.5" | "4" {
  const s = Number(score) || 0;
  if (s >= 79.5) return "4";
  if (s >= 74.5) return "3.5";
  if (s >= 69.5) return "3";
  if (s >= 64.5) return "2.5";
  if (s >= 59.5) return "2";
  if (s >= 54.5) return "1.5";
  if (s >= 49.5) return "1";
  return "0";
}

/**
 * ตัดสินผลการเรียนตามลำดับความสำคัญ (Precedence Order 1 - 5)
 */
export function resolveSubjectGrade(params: {
  studentStatus: StudentStatus;
  overrideGrade?: OverrideGrade | string | null;
  hasAnyMissing: boolean;
  subjectType: SubjectType;
  score: number;
}): ResolvedGrade {
  const {
    studentStatus,
    overrideGrade,
    hasAnyMissing,
    subjectType,
    score,
  } = params;

  // 1. ถ้า student.status !== 'active' -> คืนค่า "-"
  if (studentStatus !== "active") {
    return "-";
  }

  // 2. ถ้า override_grade ไม่ว่าง ('ร', 'มส', 'ผ', 'มผ') -> คืนค่า override_grade
  const cleanOverride = (overrideGrade || "").trim();
  if (VALID_OVERRIDE_GRADES.has(cleanOverride)) {
    return cleanOverride as ResolvedGrade;
  }

  // 3. ถ้ามี is_missing === true ในตัวชี้วัดใด หรือปลายภาค 1/2 -> คืนค่า "ร"
  if (hasAnyMissing) {
    return "ร";
  }

  // 4. ถ้า subject_type === 'กิจกรรม' -> คะแนนรวม >= 50 คืนค่า "ผ", น้อยกว่า 50 คืนค่า "มผ"
  if (subjectType === "กิจกรรม") {
    return score >= 50 ? "ผ" : "มผ";
  }

  // 5. ถ้า subject_type เป็น 'พื้นฐาน' หรือ 'เพิ่มเติม' เทียบเกณฑ์ 8 ระดับ
  return mapScoreToEightLevelGrade(score);
}

/**
 * คำนวณคะแนนและเกรดรายวิชาตลอดปีการศึกษาของนักเรียน 1 คน
 */
export function calculateSubjectGrade(params: {
  studentStatus: StudentStatus;
  subject: GradingSubjectInput;
  indicators: GradingIndicatorInput[];
  scores: GradingScoreCellInput[];
  enrollment?: Partial<GradingEnrollmentInput> | null;
}): SubjectGradeCalculationResult {
  const { studentStatus, subject, indicators, scores, enrollment } = params;

  const { formativeMax, summativeMax } = calculateTermMaxScores(
    subject.ratio_formative
  );

  const term1 = calculateTermResult({
    term: 1,
    ratioFormative: subject.ratio_formative,
    indicators,
    scores,
    finalScore: enrollment?.term1_final_score ?? null,
    finalMissing: Boolean(enrollment?.term1_final_missing),
  });

  const term2 = calculateTermResult({
    term: 2,
    ratioFormative: subject.ratio_formative,
    indicators,
    scores,
    finalScore: enrollment?.term2_final_score ?? null,
    finalMissing: Boolean(enrollment?.term2_final_missing),
  });

  const rawYearTotal = term1.termTotal + term2.termTotal;
  const yearTotal = Math.round(rawYearTotal);
  const hasAnyMissing = term1.hasMissing || term2.hasMissing;

  const grade = resolveSubjectGrade({
    studentStatus,
    overrideGrade: enrollment?.override_grade ?? null,
    hasAnyMissing,
    subjectType: subject.subject_type,
    // ตรงกับ Excel: CW = ROUND(CV/CV$7*CW$7,0) แล้วนำ CW ไป VLOOKUP เกณฑ์
    score: yearTotal,
  });

  const numericGrade = NUMERIC_GRADE_STRINGS.has(grade) ? Number(grade) : null;

  return {
    formativeMaxPerTerm: formativeMax,
    summativeMaxPerTerm: summativeMax,
    term1,
    term2,
    rawYearTotal,
    yearTotal,
    hasAnyMissing,
    grade,
    numericGrade,
  };
}

/**
 * คำนวณ GPA ถ่วงน้ำหนักด้วยชั่วโมงเรียนต่อปี
 * - กรองเฉพาะวิชาที่เกรดเป็นตัวเลข (0 ถึง 4) ตัดวิชากิจกรรม (ผ/มผ) และ ร/มส/- ออก
 * - GPA = Number((sum(grade * hours_per_year) / sum(hours_per_year)).toFixed(2))
 */
export function calculateWeightedGPA(entries: GpaSubjectEntry[]): number {
  let weightedSum = 0;
  let totalHours = 0;

  for (const item of entries) {
    const hours = Number(item.hours_per_year) || 0;
    if (hours <= 0) continue;

    const gradeStr = String(item.grade).trim();
    if (!NUMERIC_GRADE_STRINGS.has(gradeStr)) continue;

    const numericGrade = Number(gradeStr);
    weightedSum += numericGrade * hours;
    totalHours += hours;
  }

  if (totalHours === 0) return 0;
  return Number((weightedSum / totalHours).toFixed(2));
}

/**
 * คำนวณสรุปเวลาเรียนตลอดปี
 * - วันมาเรียน = (term1_days + term2_days) - ป่วย - ลา - ขาด
 * - ร้อยละการมาเรียน = (วันมาเรียน * 100) / วันเรียนเต็ม
 */
export function calculateAttendanceSummary(params: {
  term1Days: number;
  term2Days: number;
  sickCount: number;
  leaveCount: number;
  absentCount: number;
}): {
  totalDays: number;
  attendedDays: number;
  percentage: number;
  isRiskMs: boolean;
} {
  const totalDays = Math.max(
    0,
    (Number(params.term1Days) || 0) + (Number(params.term2Days) || 0)
  );
  const totalMissed =
    (Number(params.sickCount) || 0) +
    (Number(params.leaveCount) || 0) +
    (Number(params.absentCount) || 0);
  const attendedDays = Math.max(0, totalDays - totalMissed);
  const percentage =
    totalDays > 0
      ? Number(((attendedDays * 100) / totalDays).toFixed(2))
      : 100;

  return {
    totalDays,
    attendedDays,
    percentage,
    isRiskMs: percentage < 80,
  };
}

// ============================================================================
// Phase 3: 4-Level Assessment Engine & Ranking Helpers
// ============================================================================

export type AssessmentLevelCode = "0" | "1" | "2" | "3" | "-";

export interface AssessmentLevelResult {
  code: AssessmentLevelCode;
  label: string;
  percent: number | null;
}

const CHARACTERISTIC_KEYS = ["c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8"] as const;
const READING_KEYS = ["r1", "r2"] as const;
const THINKING_KEYS = ["r3", "r4"] as const;
const WRITING_KEYS = ["r5"] as const;
const COMPETENCY_KEYS = ["comp1", "comp2", "comp3", "comp4", "comp5"] as const;

/**
 * แปลงร้อยละเป็นระดับคุณภาพ 4 ระดับ (ใช้ Math.round ตามเกณฑ์ ปพ.5):
 * - 0 - 49.49   (round 0-49)  = 0 (ไม่ผ่าน)
 * - 49.5 - 64.49 (round 50-64) = 1 (ผ่าน)
 * - 64.5 - 79.49 (round 65-79) = 2 (ดี)
 * - 79.5 - 100   (round 80-100) = 3 (ดีเยี่ยม)
 * หากนักเรียนสถานะ transferred / dropped คืนค่า "-"
 */
export function mapPercentToAssessmentLevel(
  rawPercent: number,
  studentStatus: StudentStatus = "active"
): AssessmentLevelResult {
  if (studentStatus !== "active") {
    return { code: "-", label: "-", percent: null };
  }
  const safeRaw = Number.isFinite(rawPercent) ? rawPercent : 0;
  const clamped = Math.max(0, Math.min(100, safeRaw));
  const percent = Math.round(clamped);

  if (percent >= 80) return { code: "3", label: "ดีเยี่ยม", percent };
  if (percent >= 65) return { code: "2", label: "ดี", percent };
  if (percent >= 50) return { code: "1", label: "ผ่าน", percent };
  return { code: "0", label: "ไม่ผ่าน", percent };
}

function readNumericMapValue(
  map: Record<string, number>,
  primaryKey: string,
  fallbackKey: string
): number {
  const raw = map[primaryKey] ?? map[fallbackKey] ?? 0;
  const val = Number(raw);
  return Number.isFinite(val) ? val : 0;
}

/**
 * คุณลักษณะอันพึงประสงค์ 8 ข้อ (ข้อละ 0-3 คะแนน, รวมเต็ม 24)
 * รองรับทั้ง key รูปแบบ c1..c8 และ "1".."8" (จากการนำเข้า Excel)
 */
export function calculateCharacteristicsAssessment(
  characteristics: Record<string, number> | null | undefined,
  studentStatus: StudentStatus = "active"
): AssessmentLevelResult & { totalScore: number; maxScore: number } {
  const map = characteristics || {};
  let totalScore = 0;
  CHARACTERISTIC_KEYS.forEach((key, idx) => {
    const val = readNumericMapValue(map, key, String(idx + 1));
    totalScore += Math.max(0, Math.min(3, val));
  });
  const maxScore = 24;
  const result = mapPercentToAssessmentLevel((totalScore / maxScore) * 100, studentStatus);
  return { ...result, totalScore, maxScore };
}

/**
 * การอ่าน คิดวิเคราะห์ และเขียน 5 ข้อ (ข้อละ 0-3 คะแนน, รวมเต็ม 15)
 * - การอ่าน: ข้อ 1-2 (เต็ม 6)
 * - การคิดวิเคราะห์: ข้อ 3-4 (เต็ม 6)
 * - การเขียน: ข้อ 5 (เต็ม 3)
 * รองรับทั้ง key รูปแบบ r1..r5 และ "1".."5" (จากการนำเข้า Excel)
 */
export function calculateReadingWritingAssessment(
  readingWriting: Record<string, number> | null | undefined,
  studentStatus: StudentStatus = "active"
): {
  totalScore: number;
  maxScore: number;
  overall: AssessmentLevelResult;
  reading: AssessmentLevelResult & { score: number; maxScore: number };
  thinking: AssessmentLevelResult & { score: number; maxScore: number };
  writing: AssessmentLevelResult & { score: number; maxScore: number };
} {
  const map = readingWriting || {};
  const sumKeys = (keys: readonly string[]) =>
    keys.reduce((acc, k) => {
      const numericFallback = k.replace(/^r/, "");
      const val = readNumericMapValue(map, k, numericFallback);
      return acc + Math.max(0, Math.min(3, val));
    }, 0);

  const readingScore = sumKeys(READING_KEYS);
  const thinkingScore = sumKeys(THINKING_KEYS);
  const writingScore = sumKeys(WRITING_KEYS);
  const totalScore = readingScore + thinkingScore + writingScore;

  return {
    totalScore,
    maxScore: 15,
    overall: mapPercentToAssessmentLevel((totalScore / 15) * 100, studentStatus),
    reading: {
      score: readingScore,
      maxScore: 6,
      ...mapPercentToAssessmentLevel((readingScore / 6) * 100, studentStatus),
    },
    thinking: {
      score: thinkingScore,
      maxScore: 6,
      ...mapPercentToAssessmentLevel((thinkingScore / 6) * 100, studentStatus),
    },
    writing: {
      score: writingScore,
      maxScore: 3,
      ...mapPercentToAssessmentLevel((writingScore / 3) * 100, studentStatus),
    },
  };
}

/**
 * สมรรถนะสำคัญของผู้เรียน 5 ด้าน
 * - เทอม 1 เต็ม 50 + เทอม 2 เต็ม 50 = รวมเต็ม 100 ต่อด้าน
 * - หาค่าเฉลี่ย 5 ด้าน (Math.round) -> แปลงเป็นระดับ 0-3
 */
export function calculateCompetenciesAssessment(
  competencies: Record<string, CompetencyTermScore> | null | undefined,
  studentStatus: StudentStatus = "active"
): {
  aspectTotals: Record<string, number>;
  overall: AssessmentLevelResult;
} {
  const map = competencies || {};
  const aspectTotals: Record<string, number> = {};
  let sumAll = 0;

  for (const key of COMPETENCY_KEYS) {
    const t1Raw = Number(map[key]?.term1 ?? 0);
    const t2Raw = Number(map[key]?.term2 ?? 0);
    const t1 = Number.isFinite(t1Raw) ? Math.max(0, Math.min(50, t1Raw)) : 0;
    const t2 = Number.isFinite(t2Raw) ? Math.max(0, Math.min(50, t2Raw)) : 0;
    const total = Math.round((t1 + t2) * 100) / 100;
    aspectTotals[key] = total;
    sumAll += total;
  }

  const avgRaw = sumAll / COMPETENCY_KEYS.length;
  const overall = mapPercentToAssessmentLevel(avgRaw, studentStatus);

  return { aspectTotals, overall };
}

/**
 * คำนวณลำดับที่แบบ Competition Ranking (คะแนนมากที่สุดได้อันดับ 1, คะแนนเท่ากันได้อันดับเท่ากัน)
 */
export function calculateCompetitionRanks(
  entries: Array<{ id: string; value: number | null }>
): Record<string, number | null> {
  const result: Record<string, number | null> = {};
  const valid = entries
    .filter((e): e is { id: string; value: number } => e.value !== null && Number.isFinite(e.value))
    .sort((a, b) => b.value - a.value);

  for (const e of entries) {
    if (e.value === null || !Number.isFinite(e.value)) {
      result[e.id] = null;
    }
  }

  let prevValue: number | null = null;
  let prevRank = 0;
  valid.forEach((item, idx) => {
    if (prevValue !== null && item.value === prevValue) {
      result[item.id] = prevRank;
    } else {
      const rank = idx + 1;
      result[item.id] = rank;
      prevRank = rank;
      prevValue = item.value;
    }
  });

  return result;
}
