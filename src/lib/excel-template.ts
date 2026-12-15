import * as XLSX from "xlsx";
import { SUBJECT_SHEET_NAMES } from "./excel-parser.ts";
import type {
  AcademicYear,
  Classroom,
  StudentPrefix,
  StudentStatus,
  SubjectType,
} from "@/types/database";

export interface TemplateStudentInput {
  seat_no: number;
  student_code: string;
  prefix: StudentPrefix;
  first_name: string;
  last_name: string;
  status?: StudentStatus;
}

export interface TemplateIndicatorInput {
  term: 1 | 2;
  sort_order: number;
  title: string;
  max_score: number;
}

export interface TemplateScoreInput {
  student_code: string;
  term: 1 | 2;
  sort_order: number;
  score: number | null;
  is_missing: boolean;
}

export interface TemplateEnrollmentInput {
  student_code: string;
  term1_final_score: number | null;
  term2_final_score: number | null;
  term1_final_missing?: boolean;
  term2_final_missing?: boolean;
  override_grade?: string | null;
}

export interface TemplateAssessmentInput {
  student_code: string;
  characteristics?: Record<string, number>;
  reading_writing?: Record<string, number>;
  competencies?: Record<string, { term1?: number; term2?: number }>;
}

export interface TemplateSubjectInput {
  subject_code: string;
  subject_name: string;
  subject_type: SubjectType;
  hours_per_year: number;
  ratio_formative: number;
  ratio_summative: number;
  indicators?: TemplateIndicatorInput[];
  scores?: TemplateScoreInput[];
  enrollments?: TemplateEnrollmentInput[];
}

export interface PP5TemplateOptions {
  mode: "sample" | "classroom" | "backup";
  academicYear?: Partial<AcademicYear> | null;
  classroom?: Partial<Classroom> | null;
  students?: TemplateStudentInput[];
  subjects?: TemplateSubjectInput[];
  assessments?: TemplateAssessmentInput[];
}

interface DefaultSubjectSeed {
  codePrefix: string;
  codeSuffix: string;
  nameBase: string;
  subject_type: SubjectType;
  hours_per_year: number;
  ratio_formative: number;
  ratio_summative: number;
}

const DEFAULT_16_SUBJECTS: DefaultSubjectSeed[] = [
  { codePrefix: "ท1", codeSuffix: "101", nameBase: "ภาษาไทย", subject_type: "พื้นฐาน", hours_per_year: 160, ratio_formative: 70, ratio_summative: 30 },
  { codePrefix: "ค1", codeSuffix: "101", nameBase: "คณิตศาสตร์", subject_type: "พื้นฐาน", hours_per_year: 160, ratio_formative: 70, ratio_summative: 30 },
  { codePrefix: "ว1", codeSuffix: "101", nameBase: "วิทยาศาสตร์และเทคโนโลยี", subject_type: "พื้นฐาน", hours_per_year: 120, ratio_formative: 70, ratio_summative: 30 },
  { codePrefix: "ส1", codeSuffix: "101", nameBase: "สังคมศึกษา ศาสนาและวัฒนธรรม", subject_type: "พื้นฐาน", hours_per_year: 80, ratio_formative: 70, ratio_summative: 30 },
  { codePrefix: "ส1", codeSuffix: "102", nameBase: "ประวัติศาสตร์", subject_type: "พื้นฐาน", hours_per_year: 40, ratio_formative: 70, ratio_summative: 30 },
  { codePrefix: "พ1", codeSuffix: "101", nameBase: "สุขศึกษาและพลศึกษา", subject_type: "พื้นฐาน", hours_per_year: 80, ratio_formative: 80, ratio_summative: 20 },
  { codePrefix: "ศ1", codeSuffix: "101", nameBase: "ศิลปะ", subject_type: "พื้นฐาน", hours_per_year: 40, ratio_formative: 80, ratio_summative: 20 },
  { codePrefix: "ง1", codeSuffix: "101", nameBase: "การงานอาชีพ", subject_type: "พื้นฐาน", hours_per_year: 80, ratio_formative: 80, ratio_summative: 20 },
  { codePrefix: "อ1", codeSuffix: "101", nameBase: "ภาษาอังกฤษ", subject_type: "พื้นฐาน", hours_per_year: 80, ratio_formative: 70, ratio_summative: 30 },
  { codePrefix: "ส1", codeSuffix: "201", nameBase: "การป้องกันการทุจริต", subject_type: "เพิ่มเติม", hours_per_year: 40, ratio_formative: 80, ratio_summative: 20 },
  { codePrefix: "ท1", codeSuffix: "201", nameBase: "ภาษาไทยสร้างสรรค์", subject_type: "เพิ่มเติม", hours_per_year: 40, ratio_formative: 80, ratio_summative: 20 },
  { codePrefix: "ค1", codeSuffix: "201", nameBase: "คำนวณชวนคิด", subject_type: "เพิ่มเติม", hours_per_year: 40, ratio_formative: 80, ratio_summative: 20 },
  { codePrefix: "ก1", codeSuffix: "901", nameBase: "แนะแนว", subject_type: "กิจกรรม", hours_per_year: 40, ratio_formative: 80, ratio_summative: 20 },
  { codePrefix: "ก1", codeSuffix: "902", nameBase: "ลูกเสือ - เนตรนารี", subject_type: "กิจกรรม", hours_per_year: 40, ratio_formative: 90, ratio_summative: 10 },
  { codePrefix: "ก1", codeSuffix: "903", nameBase: "ชุมนุม", subject_type: "กิจกรรม", hours_per_year: 30, ratio_formative: 90, ratio_summative: 10 },
  { codePrefix: "ก1", codeSuffix: "904", nameBase: "เพื่อสังคมและสาธารณประโยชน์", subject_type: "กิจกรรม", hours_per_year: 10, ratio_formative: 90, ratio_summative: 10 },
];

const SAMPLE_STUDENTS: TemplateStudentInput[] = [
  {
    seat_no: 1,
    student_code: "3001",
    prefix: "เด็กชาย",
    first_name: "สมชาย",
    last_name: "ตัวอย่าง",
    status: "active",
  },
  {
    seat_no: 2,
    student_code: "3002",
    prefix: "เด็กหญิง",
    first_name: "สมหญิง",
    last_name: "ตัวอย่าง",
    status: "active",
  },
];

function extractGradeNumber(gradeLevel: string | undefined): string {
  const m = (gradeLevel || "").match(/([1-6])/);
  return m ? m[1] : "6";
}

function buildDefaultSubjectsForGrade(gradeNum: string): TemplateSubjectInput[] {
  return DEFAULT_16_SUBJECTS.map((s) => ({
    subject_code: `${s.codePrefix}${gradeNum}${s.codeSuffix}`,
    subject_name: `${s.nameBase}${gradeNum}`,
    subject_type: s.subject_type,
    hours_per_year: s.hours_per_year,
    ratio_formative: s.ratio_formative,
    ratio_summative: s.ratio_summative,
  }));
}

function setCell(
  ws: XLSX.WorkSheet,
  addr: string,
  value: string | number,
  formula?: string
) {
  if (formula) {
    ws[addr] = { t: typeof value === "number" ? "n" : "s", v: value, f: formula };
  } else {
    ws[addr] = { t: typeof value === "number" ? "n" : "s", v: value };
  }
}

function setCellByRC(
  ws: XLSX.WorkSheet,
  row1Based: number,
  col0Based: number,
  value: string | number,
  formula?: string
) {
  const addr = XLSX.utils.encode_cell({ r: row1Based - 1, c: col0Based });
  setCell(ws, addr, value, formula);
}

function finalizeSheetRange(ws: XLSX.WorkSheet, maxRow1Based: number, maxCol0Based: number) {
  ws["!ref"] = XLSX.utils.encode_range({
    s: { r: 0, c: 0 },
    e: { r: maxRow1Based - 1, c: maxCol0Based },
  });
}

function statusToThaiLabel(status: StudentStatus | undefined): string {
  if (status === "transferred") return "ย้าย";
  if (status === "dropped") return "ออก";
  return "";
}

function addLinkedStudentColumns(
  ws: XLSX.WorkSheet,
  students: TemplateStudentInput[]
) {
  setCell(ws, "B7", "เลขที่");
  setCell(ws, "C7", "รหัสนักเรียน");
  setCell(ws, "D7", "คำนำหน้า");
  setCell(ws, "E7", "ชื่อ");
  setCell(ws, "F7", "นามสกุล");

  for (let i = 0; i < 45; i++) {
    const row = 8 + i;
    const stu = students[i];
    setCell(
      ws,
      `B${row}`,
      stu ? stu.seat_no : "",
      `IF('ข้อมูลนักเรียน'!C${row}="","",'ข้อมูลนักเรียน'!B${row})`
    );
    setCell(
      ws,
      `C${row}`,
      stu ? stu.student_code : "",
      `IF('ข้อมูลนักเรียน'!C${row}="","",'ข้อมูลนักเรียน'!C${row})`
    );
    setCell(
      ws,
      `D${row}`,
      stu ? stu.prefix : "",
      `IF('ข้อมูลนักเรียน'!C${row}="","",'ข้อมูลนักเรียน'!D${row})`
    );
    setCell(
      ws,
      `E${row}`,
      stu ? stu.first_name : "",
      `IF('ข้อมูลนักเรียน'!C${row}="","",'ข้อมูลนักเรียน'!E${row})`
    );
    setCell(
      ws,
      `F${row}`,
      stu ? stu.last_name : "",
      `IF('ข้อมูลนักเรียน'!C${row}="","",'ข้อมูลนักเรียน'!F${row})`
    );
  }
}

/**
 * สร้าง WorkBook แม่แบบ Excel ปพ.5 (.xlsx) ที่ตรงพิกัดกับ parsePP5Workbook 100%
 */
export function buildPP5TemplateWorkbook(
  options: PP5TemplateOptions
): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();

  const schoolName =
    options.academicYear?.school_name || "โรงเรียนวัดโป่งแรด(ปคุณวิทยาคาร)";
  const districtName =
    options.academicYear?.district_name ||
    "สำนักงานเขตพื้นที่การศึกษาประถมศึกษาจันทบุรี เขต 1";
  const address =
    options.academicYear?.address ||
    "6 หมู่ 2 ตำบลพลับพลา อำเภอเมือง จังหวัดจันทบุรี";
  const academicHead =
    options.academicYear?.academic_head_name || "นางสาวชมพูนุท บุญอากาศ";
  const directorName =
    options.academicYear?.director_name || "นางสาวอำพร คงเจริญ";
  const yearBe = options.academicYear?.year_be || 2569;

  const gradeLevel = options.classroom?.grade_level || "ประถมศึกษาปีที่ 6";
  const roomNumber = options.classroom?.room_number || "1";
  const teacher1 = options.classroom?.homeroom_teacher_1_name || "";
  const teacher2 = options.classroom?.homeroom_teacher_2_name || "";

  const gradeNum = extractGradeNumber(gradeLevel);

  const students: TemplateStudentInput[] =
    options.students && options.students.length > 0
      ? options.students.slice(0, 45)
      : SAMPLE_STUDENTS;

  const subjects: TemplateSubjectInput[] =
    options.subjects && options.subjects.length > 0
      ? options.subjects.slice(0, 18)
      : buildDefaultSubjectsForGrade(gradeNum);

  const includeSampleScores = options.mode === "sample";

  // ---------------------------------------------------------------------------
  // 1. ชีต "คู่มือการกรอก" (ให้ครูอ่านก่อนกรอก — parser จะข้ามชีตนี้อัตโนมัติ)
  // ---------------------------------------------------------------------------
  const guideAoA: Array<Array<string>> = [
    ["คู่มือการกรอกไฟล์แม่แบบ ปพ.5 ออนไลน์ (โรงเรียนวัดโป่งแรดฯ)"],
    ["ไฟล์นี้ออกแบบให้ตรงตำแหน่งเซลล์กับระบบนำเข้า Excel ปพ.5 ออนไลน์ 100% กรุณาอย่าเปลี่ยนชื่อชีต และอย่าแทรก/ลบแถวหรือคอลัมน์หลัก"],
    [],
    ["ลำดับ", "ชื่อชีต", "สิ่งที่ต้องกรอก", "ข้อควรระวังสำคัญ"],
    [
      "1",
      "หน้าหลัก",
      "ข้อมูลโรงเรียน (E5:E10), ระดับชั้น (E12), ห้อง (I12), ปีการศึกษา พ.ศ. (K12), ครูประจำชั้น (E13, J13) และตารางรายวิชา 18 แถว (แถว 18–35)",
      "แถวที่ 18–35 จับคู่กับชีตคะแนน 18 ชีตตามลำดับ (ดูคอลัมน์ G) หากไม่มีวิชานั้นให้ปล่อยรหัสวิชา (คอลัมน์ D) ว่างไว้",
    ],
    [
      "2",
      "ข้อมูลนักเรียน",
      "เลขที่ (B), รหัสนักเรียน (C), คำนำหน้า (D), ชื่อ (E), นามสกุล (F), สถานะ (H) ตั้งแต่แถว 8 ถึงแถว 52 (สูงสุด 45 คน)",
      "ต้องกรอกรหัสนักเรียน (คอลัมน์ C) เสมอ ชื่อ-นามสกุลจะเชื่อมต่อไปยังทุกชีตคะแนนและประเมินอัตโนมัติ / คอลัมน์ H ปล่อยว่าง=กำลังเรียน, พิมพ์ 'ย้าย' หรือ 'ออก' ตามสถานะจริง",
    ],
    [
      "3",
      "ชีตคะแนน 18 วิชา (ไทย, คณิต, ...)",
      "แถว 5 = ชื่อตัวชี้วัด/หน่วย, แถว 7 = คะแนนเต็ม (ต้อง > 0 ระบบจึงจะนำเข้าช่องนั้น), แถว 8–52 = คะแนนนักเรียน",
      "เทอม 1: คอลัมน์ I–AU (เก็บ), AX (ปลายภาค ท.1) | เทอม 2: คอลัมน์ AZ–CL (เก็บ), CO (ปลายภาค ท.2) | คอลัมน์ CZ = เกรดพิเศษ (ร, มส, ผ, มผ) | หากขาดส่งงานให้พิมพ์ ร หรือ -1",
    ],
    [
      "4",
      "คุณลักษณะ",
      "กรอกคะแนนคุณลักษณะอันพึงประสงค์ 8 ข้อ ในคอลัมน์ H–O (แถว 8–52)",
      "กรอกตัวเลข 0–3 เท่านั้น (3=ดีเยี่ยม, 2=ดี, 1=ผ่าน, 0=ไม่ผ่าน)",
    ],
    [
      "5",
      "อ่านคิด",
      "กรอกคะแนนการอ่าน คิดวิเคราะห์ และเขียน 5 ข้อ ในคอลัมน์ H–L (แถว 8–52)",
      "กรอกตัวเลข 0–3 เท่านั้น (3=ดีเยี่ยม, 2=ดี, 1=ผ่าน, 0=ไม่ผ่าน)",
    ],
    [
      "6",
      "สมรรถนะ",
      "กรอกคะแนนสมรรถนะสำคัญ 5 ด้าน แยก ท.1 / ท.2 ในคอลัมน์ H-I, L-M, P-Q, T-U, X-Y (แถว 8–52)",
      "กรอกตัวเลข 0–50 ต่อภาคเรียน และอย่าลบคอลัมน์คั่น (J, K, N, O, R, S, V, W)",
    ],
    [],
    ["เคล็ดลับการใช้งาน"],
    ["• หากต้องการนำเข้าเฉพาะบางส่วน (เช่น นำเข้าเฉพาะรายชื่อนักเรียนก่อน หรือนำเข้าเฉพาะคะแนน) สามารถติ๊กเลือกได้ในหน้า 'นำเข้าข้อมูลจากไฟล์ Excel ปพ.5 เดิม'"],
    ["• หลังจากบันทึกไฟล์ (.xlsx) แล้ว ให้นำไปอัปโหลดในเมนู 'นำเข้า Excel' และตรวจสอบตัวอย่างข้อมูลในขั้นตอนที่ 2 ก่อนกดยืนยันนำเข้า"],
  ];
  const wsGuide = XLSX.utils.aoa_to_sheet(guideAoA);
  wsGuide["!cols"] = [{ wch: 8 }, { wch: 26 }, { wch: 52 }, { wch: 62 }];
  XLSX.utils.book_append_sheet(wb, wsGuide, "คู่มือการกรอก");

  // ---------------------------------------------------------------------------
  // 2. ชีต "หน้าหลัก"
  // ---------------------------------------------------------------------------
  const wsMain: XLSX.WorkSheet = {};
  setCell(wsMain, "B2", "แบบบันทึกข้อมูลหลัก ปพ.5 ออนไลน์ (ห้ามลบหรือเลื่อนแถว/คอลัมน์)");
  setCell(wsMain, "C5", "ชื่อโรงเรียน");
  setCell(wsMain, "E5", schoolName);
  setCell(wsMain, "C6", "สังกัด / เขตพื้นที่");
  setCell(wsMain, "E6", districtName);
  setCell(wsMain, "C7", "ที่อยู่โรงเรียน");
  setCell(wsMain, "E7", address);
  setCell(wsMain, "C9", "หัวหน้างานวัดผล / วิชาการ");
  setCell(wsMain, "E9", academicHead);
  setCell(wsMain, "C10", "ผู้อำนวยการสถานศึกษา");
  setCell(wsMain, "E10", directorName);

  setCell(wsMain, "C12", "ระดับชั้น");
  setCell(wsMain, "E12", gradeLevel);
  setCell(wsMain, "H12", "ห้อง");
  setCell(wsMain, "I12", roomNumber);
  setCell(wsMain, "J12", "ปีการศึกษา (พ.ศ.)");
  setCell(wsMain, "K12", yearBe);

  setCell(wsMain, "C13", "ครูประจำชั้นคนที่ 1");
  setCell(wsMain, "E13", teacher1);
  setCell(wsMain, "I13", "ครูประจำชั้นคนที่ 2");
  setCell(wsMain, "J13", teacher2);

  // ตารางรายวิชา (แถว 17 header, แถว 18..35 data)
  setCell(wsMain, "B16", "โครงสร้างรายวิชา (แถว 18–35 จับคู่กับชีตคะแนน 18 ชีตตามลำดับ — ช่องที่ไม่ได้ใช้ให้เว้นรหัสวิชาว่างไว้)");
  setCell(wsMain, "C17", "ลำดับ");
  setCell(wsMain, "D17", "รหัสวิชา");
  setCell(wsMain, "E17", "ชื่อรายวิชา");
  setCell(wsMain, "F17", "ประเภทวิชา");
  setCell(wsMain, "G17", "ชื่อชีตคะแนน (อ้างอิง)");
  setCell(wsMain, "H17", "ชั่วโมง/ปี");
  setCell(wsMain, "I17", "สัดส่วนเก็บ");
  setCell(wsMain, "J17", "สัดส่วนปลายภาค");

  for (let slot = 0; slot < 18; slot++) {
    const row = 18 + slot;
    const sub = subjects[slot];
    setCell(wsMain, `C${row}`, slot + 1);
    setCell(wsMain, `G${row}`, SUBJECT_SHEET_NAMES[slot]);
    if (sub) {
      setCell(wsMain, `D${row}`, sub.subject_code);
      setCell(wsMain, `E${row}`, sub.subject_name);
      setCell(wsMain, `F${row}`, sub.subject_type);
      setCell(wsMain, `H${row}`, sub.hours_per_year);
      setCell(wsMain, `I${row}`, sub.ratio_formative);
      setCell(wsMain, `J${row}`, sub.ratio_summative);
    }
  }

  finalizeSheetRange(wsMain, 38, 12);
  wsMain["!cols"] = [
    { wch: 4 },
    { wch: 4 },
    { wch: 24 },
    { wch: 14 },
    { wch: 36 },
    { wch: 14 },
    { wch: 20 },
    { wch: 12 },
    { wch: 14 },
    { wch: 18 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, wsMain, "หน้าหลัก");

  // ---------------------------------------------------------------------------
  // 3. ชีต "ข้อมูลนักเรียน" (แถว 8..52)
  // ---------------------------------------------------------------------------
  const wsStudents: XLSX.WorkSheet = {};
  setCell(wsStudents, "B2", "รายชื่อนักเรียน (กรอกตั้งแต่แถว 8 ถึงแถว 52 สูงสุด 45 คน — ระบบจะส่งต่อไปยังทุกชีตคะแนนอัตโนมัติ)");
  setCell(wsStudents, "B4", "คำนำหน้าที่รองรับ: เด็กชาย, เด็กหญิง, นาย, นางสาว | สถานะ (คอลัมน์ H): เว้นว่าง=กำลังเรียน, ย้าย=ย้ายออก, ออก=ออกกลางคัน");
  setCell(wsStudents, "B7", "เลขที่");
  setCell(wsStudents, "C7", "รหัสนักเรียน");
  setCell(wsStudents, "D7", "คำนำหน้า");
  setCell(wsStudents, "E7", "ชื่อ");
  setCell(wsStudents, "F7", "นามสกุล");
  setCell(wsStudents, "G7", "หมายเหตุ (ไม่บังคับ)");
  setCell(wsStudents, "H7", "สถานะ");

  for (let i = 0; i < 45; i++) {
    const row = 8 + i;
    const stu = students[i];
    if (stu) {
      setCell(wsStudents, `B${row}`, stu.seat_no);
      setCell(wsStudents, `C${row}`, stu.student_code);
      setCell(wsStudents, `D${row}`, stu.prefix);
      setCell(wsStudents, `E${row}`, stu.first_name);
      setCell(wsStudents, `F${row}`, stu.last_name);
      const stLabel = statusToThaiLabel(stu.status);
      if (stLabel) setCell(wsStudents, `H${row}`, stLabel);
    } else {
      setCell(wsStudents, `B${row}`, i + 1);
    }
  }

  finalizeSheetRange(wsStudents, 52, 8);
  wsStudents["!cols"] = [
    { wch: 4 },
    { wch: 8 },
    { wch: 15 },
    { wch: 12 },
    { wch: 20 },
    { wch: 22 },
    { wch: 20 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(wb, wsStudents, "ข้อมูลนักเรียน");

  // ---------------------------------------------------------------------------
  // 4. ชีตคะแนนรายวิชาทั้ง 18 ชีต
  // ---------------------------------------------------------------------------
  const T1_START_COL = XLSX.utils.decode_col("I"); // 8
  const T1_FINAL_COL = XLSX.utils.decode_col("AX"); // 49
  const T2_START_COL = XLSX.utils.decode_col("AZ"); // 51
  const T2_FINAL_COL = XLSX.utils.decode_col("CO"); // 92
  const OVERRIDE_COL = XLSX.utils.decode_col("CZ"); // 103

  for (let slot = 0; slot < 18; slot++) {
    const sheetName = SUBJECT_SHEET_NAMES[slot];
    const sub = subjects[slot];
    const wsSub: XLSX.WorkSheet = {};

    setCell(
      wsSub,
      "B2",
      sub
        ? `บันทึกคะแนนวิชา ${sub.subject_code} ${sub.subject_name} (${sub.subject_type} · สัดส่วน ${sub.ratio_formative}:${sub.ratio_summative})`
        : `ชีตคะแนนสำรอง (${sheetName}) — ยังไม่ได้กำหนดรายวิชาในชีต "หน้าหลัก"`
    );
    setCell(
      wsSub,
      "B3",
      "วิธีกรอก: แถว 5 = ชื่อตัวชี้วัด/หน่วย | แถว 7 = คะแนนเต็ม (ต้อง > 0 ระบบจึงจะดึงช่องนั้น) | แถว 8–52 = คะแนนนักเรียน (พิมพ์ 'ร' หรือ -1 หากขาดส่ง)"
    );

    // Zone labels (Row 4)
    setCellByRC(wsSub, 4, T1_START_COL, "ภาคเรียนที่ 1 (คอลัมน์ I–AU)");
    setCellByRC(wsSub, 4, T1_FINAL_COL, "ปลายภาค ท.1 (AX)");
    setCellByRC(wsSub, 4, T2_START_COL, "ภาคเรียนที่ 2 (คอลัมน์ AZ–CL)");
    setCellByRC(wsSub, 4, T2_FINAL_COL, "ปลายภาค ท.2 (CO)");
    setCellByRC(wsSub, 4, OVERRIDE_COL, "เกรดพิเศษ (CZ)");

    setCell(wsSub, "G5", "ชื่อตัวชี้วัด / หน่วย");
    setCell(wsSub, "G7", "คะแนนเต็ม →");

    // Final exam & override headers
    setCellByRC(wsSub, 5, T1_FINAL_COL, "สอบปลายภาค ท.1");
    setCellByRC(wsSub, 5, T2_FINAL_COL, "สอบปลายภาค ท.2");
    setCellByRC(wsSub, 5, OVERRIDE_COL, "เกรดพิเศษ");
    setCellByRC(wsSub, 7, OVERRIDE_COL, "ร/มส/ผ/มผ");

    if (sub) {
      const halfFormative = Math.max(10, Math.round(sub.ratio_formative / 2));
      const halfSummative = Math.max(0, Math.round(sub.ratio_summative / 2));
      setCellByRC(wsSub, 7, T1_FINAL_COL, halfSummative);
      setCellByRC(wsSub, 7, T2_FINAL_COL, halfSummative);

      const t1Indicators = (sub.indicators || [])
        .filter((i) => i.term === 1)
        .sort((a, b) => a.sort_order - b.sort_order);
      const t2Indicators = (sub.indicators || [])
        .filter((i) => i.term === 2)
        .sort((a, b) => a.sort_order - b.sort_order);

      // Default 3 starter indicators per term if subject has no indicators yet
      const defaultIndMax = Math.max(5, Math.round(halfFormative / 3));
      const effectiveT1: Array<{ title: string; max_score: number }> =
        t1Indicators.length > 0
          ? t1Indicators
          : [
              { title: "หน่วยที่ 1", max_score: defaultIndMax },
              { title: "หน่วยที่ 2", max_score: defaultIndMax },
              { title: "หน่วยที่ 3", max_score: Math.max(5, halfFormative - defaultIndMax * 2) },
            ];
      const effectiveT2: Array<{ title: string; max_score: number }> =
        t2Indicators.length > 0
          ? t2Indicators
          : [
              { title: "หน่วยที่ 4", max_score: defaultIndMax },
              { title: "หน่วยที่ 5", max_score: defaultIndMax },
              { title: "หน่วยที่ 6", max_score: Math.max(5, halfFormative - defaultIndMax * 2) },
            ];

      effectiveT1.slice(0, 39).forEach((ind, idx) => {
        setCellByRC(wsSub, 5, T1_START_COL + idx, ind.title);
        setCellByRC(wsSub, 7, T1_START_COL + idx, ind.max_score);
      });

      effectiveT2.slice(0, 39).forEach((ind, idx) => {
        setCellByRC(wsSub, 5, T2_START_COL + idx, ind.title);
        setCellByRC(wsSub, 7, T2_START_COL + idx, ind.max_score);
      });

      // Write real backup scores & enrollments when provided
      if (
        (sub.scores && sub.scores.length > 0) ||
        (sub.enrollments && sub.enrollments.length > 0)
      ) {
        const studentRowByCode = new Map<string, number>();
        students.forEach((stu, sIdx) => {
          studentRowByCode.set(stu.student_code, 8 + sIdx);
        });

        const colByTermOrder = new Map<string, number>();
        t1Indicators.slice(0, 39).forEach((ind, idx) => {
          colByTermOrder.set(`1:${ind.sort_order}`, T1_START_COL + idx);
        });
        t2Indicators.slice(0, 39).forEach((ind, idx) => {
          colByTermOrder.set(`2:${ind.sort_order}`, T2_START_COL + idx);
        });

        (sub.scores || []).forEach((sc) => {
          const r = studentRowByCode.get(sc.student_code);
          const c = colByTermOrder.get(`${sc.term}:${sc.sort_order}`);
          if (r === undefined || c === undefined) return;
          if (sc.is_missing) {
            setCellByRC(wsSub, r, c, "ร");
          } else if (sc.score !== null) {
            setCellByRC(wsSub, r, c, sc.score);
          }
        });

        (sub.enrollments || []).forEach((en) => {
          const r = studentRowByCode.get(en.student_code);
          if (r === undefined) return;
          if (en.term1_final_missing) {
            setCellByRC(wsSub, r, T1_FINAL_COL, "ร");
          } else if (en.term1_final_score !== null) {
            setCellByRC(wsSub, r, T1_FINAL_COL, en.term1_final_score);
          }
          if (en.term2_final_missing) {
            setCellByRC(wsSub, r, T2_FINAL_COL, "ร");
          } else if (en.term2_final_score !== null) {
            setCellByRC(wsSub, r, T2_FINAL_COL, en.term2_final_score);
          }
          if (en.override_grade) {
            setCellByRC(wsSub, r, OVERRIDE_COL, en.override_grade);
          }
        });
      } else if (includeSampleScores && slot === 0) {
        // Sample scores only in "sample" mode for the first subject (ไทย) so teachers see an example
        students.forEach((_stu, sIdx) => {
          const r = 8 + sIdx;
          effectiveT1.forEach((ind, idx) => {
            setCellByRC(
              wsSub,
              r,
              T1_START_COL + idx,
              Math.max(0, ind.max_score - (sIdx === 0 ? 1 : 2))
            );
          });
          setCellByRC(wsSub, r, T1_FINAL_COL, Math.max(0, halfSummative - 2));
          effectiveT2.forEach((ind, idx) => {
            setCellByRC(
              wsSub,
              r,
              T2_START_COL + idx,
              Math.max(0, ind.max_score - (sIdx === 0 ? 1 : 0))
            );
          });
          setCellByRC(wsSub, r, T2_FINAL_COL, Math.max(0, halfSummative - 1));
        });
      }
    }

    addLinkedStudentColumns(wsSub, students);
    finalizeSheetRange(wsSub, 52, OVERRIDE_COL + 1);

    // Column widths (keep unused slots compact so AX/CO/CZ are easy to scroll to)
    const cols: XLSX.ColInfo[] = [
      { wch: 3 }, // A
      { wch: 7 }, // B เลขที่
      { wch: 13 }, // C รหัส
      { wch: 10 }, // D คำนำหน้า
      { wch: 16 }, // E ชื่อ
      { wch: 18 }, // F นามสกุล
      { wch: 15 }, // G label
      { wch: 3 }, // H spacer
    ];
    for (let c = T1_START_COL; c <= OVERRIDE_COL; c++) {
      if (c === T1_FINAL_COL || c === T2_FINAL_COL || c === OVERRIDE_COL) {
        cols[c] = { wch: 14 };
      } else if (c < T1_START_COL + 6 || (c >= T2_START_COL && c < T2_START_COL + 6)) {
        cols[c] = { wch: 11 };
      } else {
        cols[c] = { wch: 5 };
      }
    }
    wsSub["!cols"] = cols;
    XLSX.utils.book_append_sheet(wb, wsSub, sheetName);
  }

  // ---------------------------------------------------------------------------
  // 5. ชีต "คุณลักษณะ" (H..O, แถว 8..52, คะแนน 0..3)
  // ---------------------------------------------------------------------------
  const wsChar: XLSX.WorkSheet = {};
  setCell(wsChar, "B2", "ประเมินคุณลักษณะอันพึงประสงค์ 8 ข้อ (กรอกตัวเลข 0–3 ในคอลัมน์ H–O แถว 8–52)");
  setCell(wsChar, "H5", "เกณฑ์คะแนน: 3 = ดีเยี่ยม | 2 = ดี | 1 = ผ่าน | 0 = ไม่ผ่าน");
  const charLabels = [
    ["H7", "1. รักชาติฯ"],
    ["I7", "2. ซื่อสัตย์"],
    ["J7", "3. มีวินัย"],
    ["K7", "4. ใฝ่เรียนรู้"],
    ["L7", "5. พอเพียง"],
    ["M7", "6. มุ่งมั่น"],
    ["N7", "7. รักความเป็นไทย"],
    ["O7", "8. จิตสาธารณะ"],
  ] as const;
  charLabels.forEach(([addr, label]) => setCell(wsChar, addr, label));
  addLinkedStudentColumns(wsChar, students);

  const assessmentByCode = new Map<string, TemplateAssessmentInput>();
  (options.assessments || []).forEach((a) => {
    assessmentByCode.set(a.student_code, a);
  });

  if (assessmentByCode.size > 0) {
    const charCols = ["H", "I", "J", "K", "L", "M", "N", "O"] as const;
    students.forEach((stu, idx) => {
      const a = assessmentByCode.get(stu.student_code);
      if (!a?.characteristics) return;
      const r = 8 + idx;
      charCols.forEach((col, cIdx) => {
        const val = a.characteristics?.[String(cIdx + 1)];
        if (typeof val === "number" && Number.isFinite(val)) {
          setCell(wsChar, `${col}${r}`, val);
        }
      });
    });
  } else if (includeSampleScores) {
    students.forEach((_stu, idx) => {
      const r = 8 + idx;
      ["H", "I", "J", "K", "L", "M", "N", "O"].forEach((col) => {
        setCell(wsChar, `${col}${r}`, idx === 0 ? 3 : 2);
      });
    });
  }
  finalizeSheetRange(wsChar, 52, 16);
  wsChar["!cols"] = [
    { wch: 3 },
    { wch: 7 },
    { wch: 13 },
    { wch: 10 },
    { wch: 16 },
    { wch: 18 },
    { wch: 3 },
    ...Array.from({ length: 8 }, () => ({ wch: 15 })),
  ];
  XLSX.utils.book_append_sheet(wb, wsChar, "คุณลักษณะ");

  // ---------------------------------------------------------------------------
  // 6. ชีต "อ่านคิด" (H..L, แถว 8..52, คะแนน 0..3)
  // ---------------------------------------------------------------------------
  const wsRW: XLSX.WorkSheet = {};
  setCell(wsRW, "B2", "ประเมินการอ่าน คิดวิเคราะห์ และเขียน 5 ข้อ (กรอกตัวเลข 0–3 ในคอลัมน์ H–L แถว 8–52)");
  setCell(wsRW, "H5", "เกณฑ์คะแนน: 3 = ดีเยี่ยม | 2 = ดี | 1 = ผ่าน | 0 = ไม่ผ่าน");
  const rwLabels = [
    ["H7", "ข้อ 1"],
    ["I7", "ข้อ 2"],
    ["J7", "ข้อ 3"],
    ["K7", "ข้อ 4"],
    ["L7", "ข้อ 5"],
  ] as const;
  rwLabels.forEach(([addr, label]) => setCell(wsRW, addr, label));
  addLinkedStudentColumns(wsRW, students);

  if (assessmentByCode.size > 0) {
    const rwCols = ["H", "I", "J", "K", "L"] as const;
    students.forEach((stu, idx) => {
      const a = assessmentByCode.get(stu.student_code);
      if (!a?.reading_writing) return;
      const r = 8 + idx;
      rwCols.forEach((col, cIdx) => {
        const val = a.reading_writing?.[String(cIdx + 1)];
        if (typeof val === "number" && Number.isFinite(val)) {
          setCell(wsRW, `${col}${r}`, val);
        }
      });
    });
  } else if (includeSampleScores) {
    students.forEach((_stu, idx) => {
      const r = 8 + idx;
      ["H", "I", "J", "K", "L"].forEach((col) => {
        setCell(wsRW, `${col}${r}`, 3);
      });
    });
  }
  finalizeSheetRange(wsRW, 52, 13);
  wsRW["!cols"] = [
    { wch: 3 },
    { wch: 7 },
    { wch: 13 },
    { wch: 10 },
    { wch: 16 },
    { wch: 18 },
    { wch: 3 },
    ...Array.from({ length: 5 }, () => ({ wch: 12 })),
  ];
  XLSX.utils.book_append_sheet(wb, wsRW, "อ่านคิด");

  // ---------------------------------------------------------------------------
  // 7. ชีต "สมรรถนะ" (H-I, L-M, P-Q, T-U, X-Y, แถว 8..52, คะแนน 0..50)
  // ---------------------------------------------------------------------------
  const wsComp: XLSX.WorkSheet = {};
  setCell(wsComp, "B2", "ประเมินสมรรถนะสำคัญของผู้เรียน 5 ด้าน (กรอกคะแนน 0–50 แยก ท.1 / ท.2 แถว 8–52 — ห้ามลบคอลัมน์คั่น)");
  const compGroups = [
    { title: "1. การสื่อสาร", t1: "H", t2: "I" },
    { title: "2. การคิด", t1: "L", t2: "M" },
    { title: "3. การแก้ปัญหา", t1: "P", t2: "Q" },
    { title: "4. ทักษะชีวิต", t1: "T", t2: "U" },
    { title: "5. การใช้เทคโนโลยี", t1: "X", t2: "Y" },
  ] as const;

  compGroups.forEach((g) => {
    setCell(wsComp, `${g.t1}6`, g.title);
    setCell(wsComp, `${g.t1}7`, "ท.1 (เต็ม 50)");
    setCell(wsComp, `${g.t2}7`, "ท.2 (เต็ม 50)");
  });
  addLinkedStudentColumns(wsComp, students);

  if (assessmentByCode.size > 0) {
    students.forEach((stu, idx) => {
      const a = assessmentByCode.get(stu.student_code);
      if (!a?.competencies) return;
      const r = 8 + idx;
      compGroups.forEach((g, gIdx) => {
        const item = a.competencies?.[`comp${gIdx + 1}`];
        if (typeof item?.term1 === "number" && Number.isFinite(item.term1)) {
          setCell(wsComp, `${g.t1}${r}`, item.term1);
        }
        if (typeof item?.term2 === "number" && Number.isFinite(item.term2)) {
          setCell(wsComp, `${g.t2}${r}`, item.term2);
        }
      });
    });
  } else if (includeSampleScores) {
    students.forEach((_stu, idx) => {
      const r = 8 + idx;
      compGroups.forEach((g) => {
        setCell(wsComp, `${g.t1}${r}`, 42);
        setCell(wsComp, `${g.t2}${r}`, 45);
      });
    });
  }
  finalizeSheetRange(wsComp, 52, 26);
  wsComp["!cols"] = [
    { wch: 3 }, // A
    { wch: 7 }, // B
    { wch: 13 }, // C
    { wch: 10 }, // D
    { wch: 16 }, // E
    { wch: 18 }, // F
    { wch: 3 }, // G
    { wch: 12 }, // H
    { wch: 12 }, // I
    { wch: 3 }, // J
    { wch: 3 }, // K
    { wch: 12 }, // L
    { wch: 12 }, // M
    { wch: 3 }, // N
    { wch: 3 }, // O
    { wch: 12 }, // P
    { wch: 12 }, // Q
    { wch: 3 }, // R
    { wch: 3 }, // S
    { wch: 12 }, // T
    { wch: 12 }, // U
    { wch: 3 }, // V
    { wch: 3 }, // W
    { wch: 12 }, // X
    { wch: 12 }, // Y
  ];
  XLSX.utils.book_append_sheet(wb, wsComp, "สมรรถนะ");

  return wb;
}

/**
 * ดาวน์โหลดไฟล์แม่แบบ Excel ปพ.5 (.xlsx) ไปยังเครื่องผู้ใช้
 */
export function downloadPP5TemplateExcel(options: PP5TemplateOptions): void {
  const wb = buildPP5TemplateWorkbook(options);
  const gradeNum = extractGradeNumber(options.classroom?.grade_level);
  const roomNum = options.classroom?.room_number || "1";
  const yearBe = options.academicYear?.year_be || 2569;
  const suffix =
    options.mode === "backup"
      ? `สำรองข้อมูลเต็ม-ป.${gradeNum}-${roomNum}-${yearBe}`
      : options.mode === "classroom"
        ? `ป.${gradeNum}-${roomNum}-${yearBe}`
        : `แม่แบบตัวอย่าง-${yearBe}`;
  const fileName =
    options.mode === "backup"
      ? `PP5-${suffix}.xlsx`
      : `แบบฟอร์มนำเข้า-ปพ5-${suffix}.xlsx`;
  XLSX.writeFile(wb, fileName);
}
