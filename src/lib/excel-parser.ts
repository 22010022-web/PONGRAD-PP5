import * as XLSX from "xlsx";
import type {
  CompetencyTermScore,
  OverrideGrade,
  StudentPrefix,
  StudentStatus,
  SubjectType,
} from "@/types/database";

export const SUBJECT_SHEET_NAMES = [
  "ไทย",
  "คณิต",
  "วิทย์",
  "สังคม",
  "ประวัติ",
  "สุขศึกษา",
  "ศิลปะ",
  "การงาน",
  "อังกฤษ",
  "การป้องกันการทุจริต",
  "ไทยสร้างสรรค์",
  "คำนวณชวนคิด",
  "แนะแนว",
  "ลูกเสือ",
  "ชุมนุม",
  "เพื่อสังคม",
  "คะแนน17",
  "คะแนน18",
] as const;

export interface ParsedSchoolMeta {
  school_name: string;
  district_name: string;
  address: string;
  academic_head_name: string;
  director_name: string;
  grade_level: string;
  room_number: string;
  year_be: number;
  homeroom_teacher_1_name: string | null;
  homeroom_teacher_2_name: string | null;
}

export interface ParsedStudentRow {
  excelRow: number; // 8..52
  seat_no: number;
  student_code: string;
  prefix: StudentPrefix;
  first_name: string;
  last_name: string;
  status: StudentStatus;
}

export interface ParsedIndicatorDef {
  colIndex: number;
  term: 1 | 2;
  sort_order: number;
  title: string;
  indicator_type: "ระหว่างทาง" | "ปลายทาง";
  max_score: number;
}

export interface ParsedScoreCell {
  student_code: string;
  term: 1 | 2;
  sort_order: number;
  score: number | null;
  is_missing: boolean;
}

export interface ParsedEnrollmentRow {
  student_code: string;
  term1_final_score: number | null;
  term2_final_score: number | null;
  term1_final_missing: boolean;
  term2_final_missing: boolean;
  override_grade: OverrideGrade | null;
}

export interface ParsedSubjectBundle {
  slotIndex: number; // 0..17 (rows 18..35)
  sheetName: string;
  sheetFound: boolean;
  subject_code: string;
  subject_name: string;
  subject_type: SubjectType;
  hours_per_year: number;
  ratio_formative: number;
  ratio_summative: number;
  sort_order: number;
  indicators: ParsedIndicatorDef[];
  scores: ParsedScoreCell[];
  enrollments: ParsedEnrollmentRow[];
}

export interface ParsedAssessmentRow {
  student_code: string;
  characteristics: Record<string, number>; // {"1": val, ..., "8": val}
  reading_writing: Record<string, number>; // {"1": val, ..., "5": val}
  competencies: Record<string, CompetencyTermScore>; // comp1..comp5 ({ term1, term2 })
}

export interface ParsedPP5Workbook {
  fileName: string;
  sheetNames: string[];
  meta: ParsedSchoolMeta;
  students: ParsedStudentRow[];
  subjects: ParsedSubjectBundle[];
  assessments: ParsedAssessmentRow[];
  stats: {
    studentCount: number;
    subjectCount: number;
    indicatorCount: number;
    scoreCellCount: number;
    enrollmentCount: number;
    assessmentCount: number;
  };
  warnings: string[];
}

const VALID_OVERRIDES = new Set<string>(["ร", "มส", "ผ", "มผ"]);

function getCellValue(
  sheet: XLSX.WorkSheet | undefined,
  address: string
): unknown {
  if (!sheet) return undefined;
  const cell = sheet[address] as XLSX.CellObject | undefined;
  return cell ? cell.v : undefined;
}

function getCellByRC(
  sheet: XLSX.WorkSheet | undefined,
  row1Based: number,
  col0Based: number
): unknown {
  if (!sheet) return undefined;
  const addr = XLSX.utils.encode_cell({ r: row1Based - 1, c: col0Based });
  const cell = sheet[addr] as XLSX.CellObject | undefined;
  return cell ? cell.v : undefined;
}

function asTrimmedString(val: unknown): string {
  if (val === null || val === undefined) return "";
  return String(val).trim();
}

function asNumberOrNull(val: unknown): number | null {
  if (val === null || val === undefined || val === "") return null;
  if (typeof val === "number") return Number.isFinite(val) ? val : null;
  const cleaned = String(val).trim().replace(/,/g, "");
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function normalizePrefix(raw: string): StudentPrefix {
  const s = raw.replace(/\s+/g, "").trim();
  if (s === "เด็กชาย" || s === "ด.ช." || s === "ดช." || s === "ดช") {
    return "เด็กชาย";
  }
  if (s === "เด็กหญิง" || s === "ด.ญ." || s === "ดญ." || s === "ดญ") {
    return "เด็กหญิง";
  }
  if (s === "นาย") return "นาย";
  if (s === "นางสาว" || s === "น.ส." || s === "นส." || s === "นส") {
    return "นางสาว";
  }
  if (s.includes("หญิง") || s.includes("ญ")) return "เด็กหญิง";
  return "เด็กชาย";
}

function normalizeStatus(raw: string): StudentStatus {
  const s = raw.trim();
  if (!s) return "active";
  if (s.includes("ย้าย")) return "transferred";
  if (s.includes("ออก")) return "dropped";
  return "active";
}

function normalizeSubjectType(raw: string): SubjectType {
  const s = raw.trim();
  if (s.includes("เพิ่มเติม")) return "เพิ่มเติม";
  if (s.includes("กิจกรรม")) return "กิจกรรม";
  return "พื้นฐาน";
}

function normalizeGradeLevel(raw: string): string {
  const s = raw.trim();
  if (!s) return "ประถมศึกษาปีที่ 1";
  const match = s.match(/([1-6])/);
  if (match && !s.startsWith("ประถมศึกษาปีที่")) {
    return `ประถมศึกษาปีที่ ${match[1]}`;
  }
  return s;
}

function findSheet(
  wb: XLSX.WorkBook,
  targetName: string
): { name: string; sheet: XLSX.WorkSheet } | null {
  if (wb.Sheets[targetName]) {
    return { name: targetName, sheet: wb.Sheets[targetName] };
  }
  const normalizedTarget = targetName.trim();
  for (const name of wb.SheetNames) {
    if (name.trim() === normalizedTarget) {
      return { name, sheet: wb.Sheets[name] };
    }
  }
  return null;
}

/**
 * อ่านไฟล์ Excel ปพ.5 (.xlsx) จาก ArrayBuffer
 */
export function parsePP5Workbook(
  buffer: ArrayBuffer,
  fileName: string
): ParsedPP5Workbook {
  const wb = XLSX.read(buffer, { type: "array", cellFormula: false });
  const warnings: string[] = [];

  // -------------------------------------------------------------------------
  // 1. ชีต "หน้าหลัก"
  // -------------------------------------------------------------------------
  const mainSheetMatch = findSheet(wb, "หน้าหลัก");
  const mainSheet = mainSheetMatch?.sheet;
  if (!mainSheet) {
    warnings.push('ไม่พบชีต "หน้าหลัก" ในไฟล์ Excel');
  }

  const rawYear = asNumberOrNull(getCellValue(mainSheet, "K12"));
  const meta: ParsedSchoolMeta = {
    school_name:
      asTrimmedString(getCellValue(mainSheet, "E5")) ||
      "โรงเรียนวัดโป่งแรด(ปคุณวิทยาคาร)",
    district_name:
      asTrimmedString(getCellValue(mainSheet, "E6")) ||
      "สำนักงานเขตพื้นที่การศึกษาประถมศึกษาจันทบุรี เขต 1",
    address:
      asTrimmedString(getCellValue(mainSheet, "E7")) ||
      "6 หมู่ 2 ตำบลพลับพลา อำเภอเมือง จังหวัดจันทบุรี",
    academic_head_name:
      asTrimmedString(getCellValue(mainSheet, "E9")) ||
      "นางสาวชมพูนุท บุญอากาศ",
    director_name:
      asTrimmedString(getCellValue(mainSheet, "E10")) || "นางสาวอำพร คงเจริญ",
    grade_level: normalizeGradeLevel(
      asTrimmedString(getCellValue(mainSheet, "E12"))
    ),
    room_number: asTrimmedString(getCellValue(mainSheet, "I12")) || "1",
    year_be: rawYear && rawYear > 2500 ? Math.round(rawYear) : 2569,
    homeroom_teacher_1_name:
      asTrimmedString(getCellValue(mainSheet, "E13")) || null,
    homeroom_teacher_2_name:
      asTrimmedString(getCellValue(mainSheet, "J13")) || null,
  };

  // -------------------------------------------------------------------------
  // 2. ชีต "ข้อมูลนักเรียน" (แถว 8..52)
  // -------------------------------------------------------------------------
  const studentSheetMatch = findSheet(wb, "ข้อมูลนักเรียน");
  const studentSheet = studentSheetMatch?.sheet;
  if (!studentSheet) {
    warnings.push('ไม่พบชีต "ข้อมูลนักเรียน" ในไฟล์ Excel');
  }

  const students: ParsedStudentRow[] = [];
  for (let row = 8; row <= 52; row++) {
    const code = asTrimmedString(getCellValue(studentSheet, `C${row}`));
    if (!code) continue;

    const rawSeat = asNumberOrNull(getCellValue(studentSheet, `B${row}`));
    const prefix = normalizePrefix(
      asTrimmedString(getCellValue(studentSheet, `D${row}`))
    );
    const first_name = asTrimmedString(getCellValue(studentSheet, `E${row}`));
    const last_name = asTrimmedString(getCellValue(studentSheet, `F${row}`));
    const status = normalizeStatus(
      asTrimmedString(getCellValue(studentSheet, `H${row}`))
    );

    students.push({
      excelRow: row,
      seat_no: rawSeat ? Math.round(rawSeat) : students.length + 1,
      student_code: code,
      prefix,
      first_name: first_name || "-",
      last_name: last_name || "-",
      status,
    });
  }

  // -------------------------------------------------------------------------
  // 3. รายวิชา (หน้าหลัก แถว 18..35) + 18 ชีตคะแนนรายวิชา
  // -------------------------------------------------------------------------
  const T1_START_COL = XLSX.utils.decode_col("I"); // 8
  const T1_END_COL = XLSX.utils.decode_col("AU"); // 46
  const T1_FINAL_COL = XLSX.utils.decode_col("AX"); // 49

  const T2_START_COL = XLSX.utils.decode_col("AZ"); // 51
  const T2_END_COL = XLSX.utils.decode_col("CL"); // 89
  const T2_FINAL_COL = XLSX.utils.decode_col("CO"); // 92

  const OVERRIDE_COL = XLSX.utils.decode_col("CZ"); // 103

  const subjects: ParsedSubjectBundle[] = [];
  let totalIndicators = 0;
  let totalScoreCells = 0;
  let totalEnrollments = 0;

  for (let row = 18; row <= 35; row++) {
    const slotIndex = row - 18;
    const subject_code = asTrimmedString(getCellValue(mainSheet, `D${row}`));
    if (!subject_code) continue;

    const subject_name =
      asTrimmedString(getCellValue(mainSheet, `E${row}`)) || subject_code;
    const subject_type = normalizeSubjectType(
      asTrimmedString(getCellValue(mainSheet, `F${row}`))
    );
    const hoursRaw = asNumberOrNull(getCellValue(mainSheet, `H${row}`));
    const formRaw = asNumberOrNull(getCellValue(mainSheet, `I${row}`));
    const sumRaw = asNumberOrNull(getCellValue(mainSheet, `J${row}`));

    const ratio_formative =
      formRaw !== null
        ? Math.max(0, Math.min(100, Math.round(formRaw)))
        : subject_type === "กิจกรรม"
          ? 100
          : 70;
    const ratio_summative =
      sumRaw !== null
        ? Math.max(0, Math.min(100, Math.round(sumRaw)))
        : 100 - ratio_formative;

    const targetSheetName =
      SUBJECT_SHEET_NAMES[slotIndex] || `คะแนน${slotIndex + 1}`;
    const subSheetMatch = findSheet(wb, targetSheetName);
    const subSheet = subSheetMatch?.sheet;

    const indicators: ParsedIndicatorDef[] = [];
    const scores: ParsedScoreCell[] = [];
    const enrollments: ParsedEnrollmentRow[] = [];

    if (!subSheet) {
      warnings.push(
        `ไม่พบชีตคะแนน "${targetSheetName}" สำหรับวิชา ${subject_code} ${subject_name}`
      );
    } else {
      // Scan Term 1 indicators (I..AU)
      let t1Order = 0;
      for (let c = T1_START_COL; c <= T1_END_COL; c++) {
        const maxVal = asNumberOrNull(getCellByRC(subSheet, 7, c));
        if (maxVal !== null && maxVal > 0) {
          t1Order++;
          const titleRaw = asTrimmedString(getCellByRC(subSheet, 5, c));
          indicators.push({
            colIndex: c,
            term: 1,
            sort_order: t1Order,
            title: titleRaw || `หน่วยที่ ${t1Order}`,
            indicator_type: "ระหว่างทาง",
            max_score: maxVal,
          });
        }
      }

      // Scan Term 2 indicators (AZ..CL)
      let t2Order = 0;
      for (let c = T2_START_COL; c <= T2_END_COL; c++) {
        const maxVal = asNumberOrNull(getCellByRC(subSheet, 7, c));
        if (maxVal !== null && maxVal > 0) {
          t2Order++;
          const titleRaw = asTrimmedString(getCellByRC(subSheet, 5, c));
          indicators.push({
            colIndex: c,
            term: 2,
            sort_order: t2Order,
            title: titleRaw || `หน่วยที่ ${t2Order}`,
            indicator_type: "ระหว่างทาง",
            max_score: maxVal,
          });
        }
      }

      // Scan student scores & enrollments aligned by excelRow (8..52)
      for (const stu of students) {
        const r = stu.excelRow;

        for (const ind of indicators) {
          const rawCell = getCellByRC(subSheet, r, ind.colIndex);
          const num = asNumberOrNull(rawCell);
          const strVal = asTrimmedString(rawCell);
          if (num === -1 || strVal === "ร") {
            scores.push({
              student_code: stu.student_code,
              term: ind.term,
              sort_order: ind.sort_order,
              score: null,
              is_missing: true,
            });
          } else if (num !== null) {
            scores.push({
              student_code: stu.student_code,
              term: ind.term,
              sort_order: ind.sort_order,
              score: num,
              is_missing: false,
            });
          }
        }

        const rawF1 = getCellByRC(subSheet, r, T1_FINAL_COL);
        const f1Num = asNumberOrNull(rawF1);
        const f1Str = asTrimmedString(rawF1);
        const term1_final_missing = f1Num === -1 || f1Str === "ร";
        const term1_final_score =
          !term1_final_missing && f1Num !== null ? f1Num : null;

        const rawF2 = getCellByRC(subSheet, r, T2_FINAL_COL);
        const f2Num = asNumberOrNull(rawF2);
        const f2Str = asTrimmedString(rawF2);
        const term2_final_missing = f2Num === -1 || f2Str === "ร";
        const term2_final_score =
          !term2_final_missing && f2Num !== null ? f2Num : null;

        const rawOverride = asTrimmedString(
          getCellByRC(subSheet, r, OVERRIDE_COL)
        );
        const override_grade = VALID_OVERRIDES.has(rawOverride)
          ? (rawOverride as OverrideGrade)
          : null;

        if (
          term1_final_score !== null ||
          term2_final_score !== null ||
          term1_final_missing ||
          term2_final_missing ||
          override_grade !== null
        ) {
          enrollments.push({
            student_code: stu.student_code,
            term1_final_score,
            term2_final_score,
            term1_final_missing,
            term2_final_missing,
            override_grade,
          });
        }
      }
    }

    totalIndicators += indicators.length;
    totalScoreCells += scores.length;
    totalEnrollments += enrollments.length;

    subjects.push({
      slotIndex,
      sheetName: targetSheetName,
      sheetFound: Boolean(subSheet),
      subject_code,
      subject_name,
      subject_type,
      hours_per_year:
        hoursRaw !== null ? Math.max(0, Math.round(hoursRaw)) : 40,
      ratio_formative,
      ratio_summative,
      sort_order: subjects.length + 1,
      indicators,
      scores,
      enrollments,
    });
  }

  // -------------------------------------------------------------------------
  // 4. ชีตประเมิน 3 ด้าน (แถว 8..52)
  // -------------------------------------------------------------------------
  const charSheet = findSheet(wb, "คุณลักษณะ")?.sheet;
  const rwSheet = findSheet(wb, "อ่านคิด")?.sheet;
  const compSheet = findSheet(wb, "สมรรถนะ")?.sheet;

  const CHAR_COLS = ["H", "I", "J", "K", "L", "M", "N", "O"] as const;
  const RW_COLS = ["H", "I", "J", "K", "L"] as const;
  const COMP_PAIRS: ReadonlyArray<{
    key: string;
    t1Col: string;
    t2Col: string;
  }> = [
    { key: "comp1", t1Col: "H", t2Col: "I" },
    { key: "comp2", t1Col: "L", t2Col: "M" },
    { key: "comp3", t1Col: "P", t2Col: "Q" },
    { key: "comp4", t1Col: "T", t2Col: "U" },
    { key: "comp5", t1Col: "X", t2Col: "Y" },
  ];

  const assessments: ParsedAssessmentRow[] = [];
  for (const stu of students) {
    const r = stu.excelRow;
    const characteristics: Record<string, number> = {};
    const reading_writing: Record<string, number> = {};
    const competencies: Record<string, CompetencyTermScore> = {};

    let hasAnyData = false;

    if (charSheet) {
      CHAR_COLS.forEach((col, idx) => {
        const val = asNumberOrNull(getCellValue(charSheet, `${col}${r}`));
        if (val !== null) {
          characteristics[String(idx + 1)] = Math.max(0, Math.min(3, val));
          hasAnyData = true;
        }
      });
    }

    if (rwSheet) {
      RW_COLS.forEach((col, idx) => {
        const val = asNumberOrNull(getCellValue(rwSheet, `${col}${r}`));
        if (val !== null) {
          reading_writing[String(idx + 1)] = Math.max(0, Math.min(3, val));
          hasAnyData = true;
        }
      });
    }

    if (compSheet) {
      COMP_PAIRS.forEach(({ key, t1Col, t2Col }) => {
        const t1 = asNumberOrNull(getCellValue(compSheet, `${t1Col}${r}`));
        const t2 = asNumberOrNull(getCellValue(compSheet, `${t2Col}${r}`));
        if (t1 !== null || t2 !== null) {
          competencies[key] = {
            ...(t1 !== null ? { term1: Math.max(0, Math.min(50, t1)) } : {}),
            ...(t2 !== null ? { term2: Math.max(0, Math.min(50, t2)) } : {}),
          };
          hasAnyData = true;
        }
      });
    }

    if (hasAnyData) {
      assessments.push({
        student_code: stu.student_code,
        characteristics,
        reading_writing,
        competencies,
      });
    }
  }

  return {
    fileName,
    sheetNames: wb.SheetNames,
    meta,
    students,
    subjects,
    assessments,
    stats: {
      studentCount: students.length,
      subjectCount: subjects.length,
      indicatorCount: totalIndicators,
      scoreCellCount: totalScoreCells,
      enrollmentCount: totalEnrollments,
      assessmentCount: assessments.length,
    },
    warnings,
  };
}
