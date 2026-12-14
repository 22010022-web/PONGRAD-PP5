import * as XLSX from "xlsx";
import type {
  AcademicYear,
  Classroom,
  Student,
  Subject,
} from "@/types/database";
import { formatShortClassroom } from "@/types/database";
import type {
  AssessmentLevelCode,
  SubjectGradeCalculationResult,
} from "@/lib/grading";

export interface ExportSummaryRowInput {
  student: Student;
  bySubject: Record<string, SubjectGradeCalculationResult>;
  totalTerm1: number | null;
  totalTerm2: number | null;
  totalYear: number | null;
  gpa: number | null;
  rankTerm1: number | null;
  rankTerm2: number | null;
  rankYear: number | null;
  rankGpa: number | null;
  charLevel: { code: AssessmentLevelCode; label: string };
  rwLevel: { code: AssessmentLevelCode; label: string };
  compLevel: { code: AssessmentLevelCode; label: string };
}

/**
 * ส่งออกข้อมูลสรุปผลการเรียน ปพ.5 ทั้งห้องกลับเป็นไฟล์ Excel (.xlsx)
 * ประกอบด้วย 3 ชีต: สรุปการประเมินปี, คะแนนรายวิชา, และ ประเมิน 3 ด้าน
 */
export function exportClassroomSummaryToExcel(params: {
  activeYear: AcademicYear;
  classroom: Classroom | null;
  subjects: Subject[];
  rows: ExportSummaryRowInput[];
}): void {
  const { activeYear, classroom, subjects, rows } = params;
  const wb = XLSX.utils.book_new();
  const roomShort = formatShortClassroom(classroom);

  // Sheet 1: สรุปการประเมินปี (คะแนนรวม, GPA, ลำดับที่, ประเมิน 3 ด้าน)
  const summaryHeaders = [
    "เลขที่",
    "รหัสนักเรียน",
    "คำนำหน้า",
    "ชื่อ",
    "นามสกุล",
    "เพศ",
    "สถานะ",
    ...subjects.map((s) => `${s.subject_code} (เกรด)`),
    "รวม ท.1",
    "ลำดับ ท.1",
    "รวม ท.2",
    "ลำดับ ท.2",
    "รวมทั้งปี",
    "ลำดับรวม",
    "GPA",
    "ลำดับ GPA",
    "คุณลักษณะ",
    "อ่านคิดเขียน",
    "สมรรถนะ",
  ];

  const summaryAoA: Array<Array<string | number>> = [
    [
      `สรุปผลการเรียน ปพ.5 — ${activeYear.school_name} | ชั้น ${roomShort} | ปีการศึกษา ${activeYear.year_be}`,
    ],
    [],
    summaryHeaders,
    ...rows.map((r) => [
      r.student.seat_no,
      r.student.student_code,
      r.student.prefix,
      r.student.first_name,
      r.student.last_name,
      r.student.gender,
      r.student.status === "active"
        ? "กำลังเรียน"
        : r.student.status === "transferred"
          ? "ย้ายออก"
          : "ออกกลางคัน",
      ...subjects.map((s) => r.bySubject[s.id]?.grade ?? "-"),
      r.totalTerm1 ?? "-",
      r.rankTerm1 ?? "-",
      r.totalTerm2 ?? "-",
      r.rankTerm2 ?? "-",
      r.totalYear ?? "-",
      r.rankYear ?? "-",
      r.gpa !== null ? Number(r.gpa.toFixed(2)) : "-",
      r.rankGpa ?? "-",
      r.charLevel.code === "-" ? "-" : `${r.charLevel.code} (${r.charLevel.label})`,
      r.rwLevel.code === "-" ? "-" : `${r.rwLevel.code} (${r.rwLevel.label})`,
      r.compLevel.code === "-" ? "-" : `${r.compLevel.code} (${r.compLevel.label})`,
    ]),
  ];

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryAoA);
  XLSX.utils.book_append_sheet(wb, wsSummary, "สรุปการประเมินปี");

  // Sheet 2: คะแนนรายวิชาละเอียด (ท.1 / ท.2 / รวม 100 / เกรด)
  const detailHeaders = [
    "เลขที่",
    "รหัสนักเรียน",
    "ชื่อ-นามสกุล",
    ...subjects.flatMap((s) => [
      `${s.subject_code} ท.1`,
      `${s.subject_code} ท.2`,
      `${s.subject_code} รวม`,
      `${s.subject_code} เกรด`,
    ]),
  ];

  const detailAoA: Array<Array<string | number>> = [
    detailHeaders,
    ...rows.map((r) => [
      r.student.seat_no,
      r.student.student_code,
      `${r.student.prefix}${r.student.first_name} ${r.student.last_name}`,
      ...subjects.flatMap<string | number>((s) => {
        const calc = r.bySubject[s.id];
        if (r.student.status !== "active") return ["-", "-", "-", "-"];
        return [
          calc?.term1.termTotal ?? 0,
          calc?.term2.termTotal ?? 0,
          calc?.yearTotal ?? 0,
          calc?.grade ?? "-",
        ];
      }),
    ]),
  ];

  const wsDetail = XLSX.utils.aoa_to_sheet(detailAoA);
  XLSX.utils.book_append_sheet(wb, wsDetail, "คะแนนรายวิชา");

  // Sheet 3: โครงสร้างรายวิชา
  const subjectAoA: Array<Array<string | number>> = [
    [
      "ลำดับ",
      "รหัสวิชา",
      "ชื่อรายวิชา",
      "ประเภท",
      "ชั่วโมง/ปี",
      "สัดส่วนเก็บ",
      "สัดส่วนปลายภาค",
    ],
    ...subjects.map((s, idx) => [
      idx + 1,
      s.subject_code,
      s.subject_name,
      s.subject_type,
      s.hours_per_year,
      s.ratio_formative,
      s.ratio_summative,
    ]),
  ];
  const wsSubjects = XLSX.utils.aoa_to_sheet(subjectAoA);
  XLSX.utils.book_append_sheet(wb, wsSubjects, "รายวิชา");

  const safeRoom = roomShort.replace(/[\\/:*?"<>|]/g, "-");
  XLSX.writeFile(wb, `PP5-${safeRoom}-${activeYear.year_be}.xlsx`);
}
