export type UserRole = "admin" | "director" | "academic_head" | "teacher";

export type StudentPrefix = "เด็กชาย" | "เด็กหญิง" | "นาย" | "นางสาว";
export type StudentStatus = "active" | "transferred" | "dropped";
export type SubjectType = "พื้นฐาน" | "เพิ่มเติม" | "กิจกรรม";
export type IndicatorType = "ระหว่างทาง" | "ปลายทาง";
export type OverrideGrade = "ร" | "มส" | "ผ" | "มผ";
export type AttendanceStatus = "ป" | "ล" | "ข";

export interface TeacherRoster {
  id: string;
  name: string;
  short_name: string;
  default_role: UserRole;
  grade_level: string;
  default_subject: string | null;
  display_order: number;
  is_active: boolean;
  created_at?: string;
}

export interface Profile {
  id: string;
  full_name: string;
  role: UserRole;
  email?: string | null;
  teacher_id?: string | null;
  created_at: string;
}

export interface AcademicYear {
  id: string;
  year_be: number;
  school_name: string;
  district_name: string;
  address: string;
  director_name: string;
  academic_head_name: string;
  term1_days: number;
  term2_days: number;
  is_active: boolean;
  is_grading_locked?: boolean;
  grading_locked_note?: string | null;
  created_at?: string;
}

export interface Classroom {
  id: string;
  academic_year_id: string;
  grade_level: string;
  room_number: string;
  homeroom_teacher_1_name: string | null;
  homeroom_teacher_2_name: string | null;
  created_at?: string;
}

export interface Student {
  id: string;
  classroom_id: string;
  seat_no: number;
  student_code: string;
  prefix: StudentPrefix;
  first_name: string;
  last_name: string;
  gender: "ชาย" | "หญิง";
  status: StudentStatus;
  birth_date?: string | null;
  created_at?: string;
}

export interface Subject {
  id: string;
  classroom_id: string;
  subject_code: string;
  subject_name: string;
  subject_type: SubjectType;
  hours_per_year: number;
  ratio_formative: number;
  ratio_summative: number;
  teacher_id: string | null;
  teacher_name?: string | null;
  sort_order: number;
  created_at?: string;
}

export interface Indicator {
  id: string;
  subject_id: string;
  term: 1 | 2;
  title: string;
  indicator_type: IndicatorType;
  max_score: number;
  sort_order: number;
  created_at?: string;
}

export interface StudentScore {
  id: string;
  student_id: string;
  indicator_id: string;
  score: number | null;
  is_missing: boolean;
}

export interface SubjectEnrollment {
  id: string;
  student_id: string;
  subject_id: string;
  term1_final_score: number | null;
  term2_final_score: number | null;
  term1_final_missing: boolean;
  term2_final_missing: boolean;
  override_grade: OverrideGrade | null;
}

export interface AttendanceLog {
  id: string;
  student_id: string;
  term: 1 | 2;
  log_date: string;
  status: AttendanceStatus;
}

export interface CompetencyTermScore {
  term1?: number;
  term2?: number;
}

export interface StudentAssessment {
  id: string;
  student_id: string;
  characteristics: Record<string, number>; // c1..c8 (0-3)
  reading_writing: Record<string, number>; // r1..r5 (0-3)
  competencies: Record<string, CompetencyTermScore>; // comp1..comp5 ({ term1, term2 } 0-50 each, total 100)
}

export interface ScoreAuditLog {
  id: string;
  classroom_id: string | null;
  student_id: string | null;
  student_name: string;
  subject_id: string | null;
  subject_label: string;
  indicator_id: string | null;
  field_label: string;
  action_type: "INSERT" | "UPDATE" | "DELETE";
  old_value: string | null;
  new_value: string | null;
  actor_id: string | null;
  actor_name: string;
  actor_role: UserRole | string | null;
  created_at: string;
}

export interface RemedialRecord {
  id: string;
  classroom_id: string;
  student_id: string;
  subject_id: string;
  original_grade: string;
  new_grade: string;
  remedial_date: string;
  work_note: string | null;
  recorded_by_name: string;
  created_at: string;
}

export interface ESignature {
  id: string;
  signer_key: string;
  signer_name: string;
  role_label: string;
  image_data_url: string;
  updated_at?: string;
}

export type SchoolCalendarDayType = "holiday" | "makeup" | "activity";

export interface SchoolCalendarDay {
  id: string;
  academic_year_id: string;
  event_date: string; // YYYY-MM-DD
  day_type: SchoolCalendarDayType;
  title: string;
  created_at?: string;
}

export const PRIMARY_GRADE_LEVELS = [
  "ประถมศึกษาปีที่ 1",
  "ประถมศึกษาปีที่ 2",
  "ประถมศึกษาปีที่ 3",
  "ประถมศึกษาปีที่ 4",
  "ประถมศึกษาปีที่ 5",
  "ประถมศึกษาปีที่ 6",
] as const;

export const SHORT_GRADE_MAP: Record<string, string> = {
  "ประถมศึกษาปีที่ 1": "ป.1",
  "ประถมศึกษาปีที่ 2": "ป.2",
  "ประถมศึกษาปีที่ 3": "ป.3",
  "ประถมศึกษาปีที่ 4": "ป.4",
  "ประถมศึกษาปีที่ 5": "ป.5",
  "ประถมศึกษาปีที่ 6": "ป.6",
};

export function formatShortClassroom(c?: Classroom | null): string {
  if (!c) return "ไม่ได้เลือกห้องเรียน";
  const shortGrade = SHORT_GRADE_MAP[c.grade_level] || c.grade_level;
  const room = (c.room_number || "").trim();
  if (!room || room === "1") return shortGrade;
  return `${shortGrade}/${room}`;
}

export function formatFullClassroom(c?: Classroom | null): string {
  if (!c) return "ไม่ได้เลือกห้องเรียน";
  const room = (c.room_number || "").trim();
  if (!room || room === "1") return c.grade_level;
  return `${c.grade_level} ห้อง ${room}`;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "ผู้ดูแลระบบ",
  director: "ผู้อำนวยการสถานศึกษา",
  academic_head: "หัวหน้าฝ่ายวิชาการ / วัดผล",
  teacher: "ครูผู้สอน",
};

export const FALLBACK_TEACHERS_ROSTER: TeacherRoster[] = [
  {
    id: "00000000-0000-0000-0002-000000000000",
    name: "นางสาวอำพร คงเจริญ",
    short_name: "ผอ.อำพร",
    default_role: "director",
    grade_level: "ผู้อำนวยการสถานศึกษา",
    default_subject: "บริหารสถานศึกษา",
    display_order: 0,
    is_active: true,
  },
  {
    id: "00000000-0000-0000-0002-000000000001",
    name: "นางสาวณิชนันทน์ การบุญ",
    short_name: "ครูณิชนันทน์",
    default_role: "teacher",
    grade_level: "ประจำชั้น ป.1",
    default_subject: "ภาษาไทย",
    display_order: 1,
    is_active: true,
  },
  {
    id: "00000000-0000-0000-0002-000000000002",
    name: "นางสาวกชกร อรัญวัชน์",
    short_name: "ครูกชกร",
    default_role: "teacher",
    grade_level: "ประจำชั้น ป.2",
    default_subject: "ภาษาไทย",
    display_order: 2,
    is_active: true,
  },
  {
    id: "00000000-0000-0000-0002-000000000003",
    name: "นางสาวรักชนก โสภักต์",
    short_name: "ครูรักชนก",
    default_role: "teacher",
    grade_level: "ประจำชั้น ป.3",
    default_subject: "คอมพิวเตอร์ (วิทยาการคำนวณ)",
    display_order: 3,
    is_active: true,
  },
  {
    id: "00000000-0000-0000-0002-000000000004",
    name: "นางสาวมณีมัญชุ์ ศาสตร์ทรัพย์",
    short_name: "ครูมณีมัญชุ์",
    default_role: "teacher",
    grade_level: "ประจำชั้น ป.4",
    default_subject: "วิทยาศาสตร์และเทคโนโลยี",
    display_order: 4,
    is_active: true,
  },
  {
    id: "00000000-0000-0000-0002-000000000005",
    name: "นายณัฐวุฒิ คำจันทร์",
    short_name: "ครูณัฐวุฒิ",
    default_role: "teacher",
    grade_level: "ประจำชั้น ป.5",
    default_subject: "สุขศึกษาและพลศึกษา",
    display_order: 5,
    is_active: true,
  },
  {
    id: "00000000-0000-0000-0002-000000000006",
    name: "นางสาวชมพูนุท บุญอากาศ",
    short_name: "ครูชมพูนุท",
    default_role: "academic_head",
    grade_level: "ประจำชั้น ป.6 / หัวหน้างานวัดผล",
    default_subject: "ภาษาอังกฤษพื้นฐาน",
    display_order: 6,
    is_active: true,
  },
  {
    id: "00000000-0000-0000-0002-000000000007",
    name: "นางสาวจันทนิภา เขียวละลิ้ม",
    short_name: "ครูจันทนิภา",
    default_role: "teacher",
    grade_level: "ประจำชั้น ป.6",
    default_subject: "คณิตศาสตร์",
    display_order: 7,
    is_active: true,
  },
];

export const DEFAULT_ACADEMIC_YEAR: AcademicYear = {
  id: "10000000-0000-0000-0000-000000002569",
  year_be: 2569,
  school_name: "โรงเรียนวัดโป่งแรด(ปคุณวิทยาคาร)",
  district_name: "สำนักงานเขตพื้นที่การศึกษาประถมศึกษาจันทบุรี เขต 1",
  address: "6 หมู่ 2 ตำบลพลับพลา อำเภอเมือง จังหวัดจันทบุรี",
  director_name: "นางสาวอำพร คงเจริญ",
  academic_head_name: "นางสาวชมพูนุท บุญอากาศ",
  term1_days: 100,
  term2_days: 100,
  is_active: true,
};

export const CHARACTERISTIC_ITEMS = [
  { key: "c1", label: "1. รักชาติ ศาสน์ กษัตริย์" },
  { key: "c2", label: "2. ซื่อสัตย์สุจริต" },
  { key: "c3", label: "3. มีวินัย" },
  { key: "c4", label: "4. ใฝ่เรียนรู้" },
  { key: "c5", label: "5. อยู่อย่างพอเพียง" },
  { key: "c6", label: "6. มุ่งมั่นในการทำงาน" },
  { key: "c7", label: "7. รักความเป็นไทย" },
  { key: "c8", label: "8. มีจิตสาธารณะ" },
];

export const READING_WRITING_ITEMS = [
  { key: "r1", group: "reading" as const, groupLabel: "การอ่าน", label: "1. อ่านเพื่อหาข้อมูลสารสนเทศ" },
  { key: "r2", group: "reading" as const, groupLabel: "การอ่าน", label: "2. จับประเด็นสำคัญจากการอ่าน" },
  { key: "r3", group: "thinking" as const, groupLabel: "การคิดวิเคราะห์", label: "3. วิเคราะห์ วิจารณ์ และประเมินค่า" },
  { key: "r4", group: "thinking" as const, groupLabel: "การคิดวิเคราะห์", label: "4. สังเคราะห์และสรุปความอย่างมีเหตุผล" },
  { key: "r5", group: "writing" as const, groupLabel: "การเขียน", label: "5. เขียนสื่อสารและแสดงความคิดเห็น" },
];

export const COMPETENCY_ITEMS = [
  { key: "comp1", label: "1. ความสามารถในการสื่อสาร" },
  { key: "comp2", label: "2. ความสามารถในการคิด" },
  { key: "comp3", label: "3. ความสามารถในการแก้ปัญหา" },
  { key: "comp4", label: "4. ความสามารถในการใช้ทักษะชีวิต" },
  { key: "comp5", label: "5. ความสามารถในการใช้เทคโนโลยี" },
];

export function calculateNumericGrade(totalPercent: number): string {
  if (totalPercent >= 80) return "4";
  if (totalPercent >= 75) return "3.5";
  if (totalPercent >= 70) return "3";
  if (totalPercent >= 65) return "2.5";
  if (totalPercent >= 60) return "2";
  if (totalPercent >= 55) return "1.5";
  if (totalPercent >= 50) return "1";
  return "0";
}

export function calculateRubricLevel(avg3: number): string {
  if (avg3 >= 2.5) return "ดีเยี่ยม (3)";
  if (avg3 >= 1.5) return "ดี (2)";
  if (avg3 >= 1.0) return "ผ่าน (1)";
  return "ไม่ผ่าน (0)";
}
