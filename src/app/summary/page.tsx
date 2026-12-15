"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/context/auth-context";
import { supabase } from "@/lib/supabase/client";
import {
  AssessmentLevelCode,
  calculateCharacteristicsAssessment,
  calculateCompetenciesAssessment,
  calculateCompetitionRanks,
  calculateReadingWritingAssessment,
  calculateSubjectGrade,
  calculateWeightedGPA,
  type SubjectGradeCalculationResult,
} from "@/lib/grading";
import {
  formatFullClassroom, formatShortClassroom,
  Indicator,
  Student,
  StudentAssessment,
  StudentScore,
  Subject,
  SubjectEnrollment,
} from "@/types/database";
import { exportClassroomSummaryToExcel } from "@/lib/excel-exporter";
import { downloadPP5TemplateExcel } from "@/lib/excel-template";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertCircle,
  BarChart3,
  Download,
  HardDriveDownload,
  Loader2,
  RefreshCw,
  Table2,
  Trophy,
  Users,
} from "lucide-react";

const GRADE_BUCKETS = [
  "4",
  "3.5",
  "3",
  "2.5",
  "2",
  "1.5",
  "1",
  "0",
  "ร",
  "มส",
  "ผ",
  "มผ",
] as const;

type GradeBucket = (typeof GRADE_BUCKETS)[number];

interface StudentSummaryRow {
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

function gradeBadgeClass(grade: string): string {
  if (grade === "ร" || grade === "มส" || grade === "มผ" || grade === "0") {
    return "bg-red-100 text-red-700 border-red-200";
  }
  if (grade === "-") {
    return "bg-slate-100 text-slate-400 border-slate-200";
  }
  if (grade === "4" || grade === "ผ") {
    return "bg-emerald-100 text-emerald-800 border-emerald-200";
  }
  if (grade === "3.5" || grade === "3") {
    return "bg-teal-100 text-teal-800 border-teal-200";
  }
  if (grade === "2.5" || grade === "2") {
    return "bg-sky-100 text-sky-800 border-sky-200";
  }
  return "bg-amber-100 text-amber-800 border-amber-200";
}

function assessmentBadgeClass(code: AssessmentLevelCode): string {
  switch (code) {
    case "3":
      return "bg-emerald-100 text-emerald-800 border-emerald-200";
    case "2":
      return "bg-sky-100 text-sky-800 border-sky-200";
    case "1":
      return "bg-amber-100 text-amber-800 border-amber-200";
    case "0":
      return "bg-red-100 text-red-700 border-red-200";
    default:
      return "bg-slate-100 text-slate-400 border-slate-200";
  }
}

export default function ClassroomSummaryPage() {
  const {
    activeYear,
    classrooms,
    selectedClassroom,
    selectedClassroomId,
    setSelectedClassroomId,
    isConfigured,
    isSchemaReady,
  } = useAuth();

  const [students, setStudents] = useState<Student[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [indicators, setIndicators] = useState<Indicator[]>([]);
  const [scores, setScores] = useState<StudentScore[]>([]);
  const [enrollments, setEnrollments] = useState<SubjectEnrollment[]>([]);
  const [assessments, setAssessments] = useState<StudentAssessment[]>([]);

  const [chartSubjectId, setChartSubjectId] = useState<string>("all");
  const [compactMode, setCompactMode] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadSummaryData = useCallback(async () => {
    if (!selectedClassroomId || !isConfigured || !isSchemaReady) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [stuRes, subRes] = await Promise.all([
        supabase
          .from("students")
          .select("*")
          .eq("classroom_id", selectedClassroomId)
          .order("seat_no", { ascending: true }),
        supabase
          .from("subjects")
          .select("*")
          .eq("classroom_id", selectedClassroomId)
          .order("sort_order", { ascending: true }),
      ]);

      if (stuRes.error) throw stuRes.error;
      if (subRes.error) throw subRes.error;

      const stuList = (stuRes.data || []) as Student[];
      const subList = (subRes.data || []) as Subject[];
      setStudents(stuList);
      setSubjects(subList);

      const stuIds = stuList.map((s) => s.id);
      const subIds = subList.map((s) => s.id);

      let indList: Indicator[] = [];
      let scoreList: StudentScore[] = [];
      let enrollList: SubjectEnrollment[] = [];
      let assessList: StudentAssessment[] = [];

      if (subIds.length > 0) {
        const indRes = await supabase
          .from("indicators")
          .select("*")
          .in("subject_id", subIds)
          .order("sort_order", { ascending: true });
        if (indRes.error) throw indRes.error;
        indList = (indRes.data || []) as Indicator[];
      }

      const indIds = indList.map((i) => i.id);

      const detailPromises: Array<PromiseLike<void>> = [];

      if (stuIds.length > 0 && indIds.length > 0) {
        detailPromises.push(
          supabase
            .from("student_scores")
            .select("*")
            .in("student_id", stuIds)
            .in("indicator_id", indIds)
            .then((res) => {
              if (res.error) throw res.error;
              scoreList = (res.data || []) as StudentScore[];
            })
        );
      }

      if (stuIds.length > 0 && subIds.length > 0) {
        detailPromises.push(
          supabase
            .from("subject_enrollments")
            .select("*")
            .in("student_id", stuIds)
            .in("subject_id", subIds)
            .then((res) => {
              if (res.error) throw res.error;
              enrollList = (res.data || []) as SubjectEnrollment[];
            })
        );
      }

      if (stuIds.length > 0) {
        detailPromises.push(
          supabase
            .from("student_assessments")
            .select("*")
            .in("student_id", stuIds)
            .then((res) => {
              if (res.error) throw res.error;
              assessList = (res.data || []) as StudentAssessment[];
            })
        );
      }

      await Promise.all(detailPromises);

      setIndicators(indList);
      setScores(scoreList);
      setEnrollments(enrollList);
      setAssessments(assessList);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "โหลดข้อมูลสรุปผลการเรียนไม่สำเร็จ"
      );
    } finally {
      setLoading(false);
    }
  }, [selectedClassroomId, isConfigured, isSchemaReady]);

  useEffect(() => {
    setChartSubjectId("all");
    loadSummaryData();
  }, [loadSummaryData]);

  // Compute complete rows with totals, GPA, 3 assessments, and 4 competition ranks
  const summaryRows = useMemo<StudentSummaryRow[]>(() => {
    const indicatorsBySubject = new Map<string, Indicator[]>();
    indicators.forEach((ind) => {
      const list = indicatorsBySubject.get(ind.subject_id) || [];
      list.push(ind);
      indicatorsBySubject.set(ind.subject_id, list);
    });

    const scoresByStudent = new Map<string, StudentScore[]>();
    scores.forEach((sc) => {
      const list = scoresByStudent.get(sc.student_id) || [];
      list.push(sc);
      scoresByStudent.set(sc.student_id, list);
    });

    const enrollmentByKey = new Map<string, SubjectEnrollment>();
    enrollments.forEach((en) => {
      enrollmentByKey.set(`${en.student_id}:${en.subject_id}`, en);
    });

    const assessmentByStudent = new Map<string, StudentAssessment>();
    assessments.forEach((a) => {
      assessmentByStudent.set(a.student_id, a);
    });

    const academicSubjects = subjects.filter(
      (s) => s.subject_type !== "กิจกรรม"
    );
    const subjectsForTotals =
      academicSubjects.length > 0 ? academicSubjects : subjects;
    const totalSubjectIds = new Set(subjectsForTotals.map((s) => s.id));

    const prelim = students.map((stu) => {
      const stuScores = scoresByStudent.get(stu.id) || [];
      const bySubject: Record<string, SubjectGradeCalculationResult> = {};
      const gpaEntries: Array<{ grade: string; hours_per_year: number }> = [];

      let sumT1 = 0;
      let sumT2 = 0;
      let sumYear = 0;

      subjects.forEach((sub) => {
        const subInds = indicatorsBySubject.get(sub.id) || [];
        const en = enrollmentByKey.get(`${stu.id}:${sub.id}`) || null;
        const calc = calculateSubjectGrade({
          studentStatus: stu.status,
          subject: sub,
          indicators: subInds,
          scores: stuScores,
          enrollment: en,
        });
        bySubject[sub.id] = calc;

        if (stu.status === "active") {
          gpaEntries.push({
            grade: calc.grade,
            hours_per_year: sub.hours_per_year,
          });
          if (totalSubjectIds.has(sub.id)) {
            sumT1 += calc.term1.termTotal;
            sumT2 += calc.term2.termTotal;
            sumYear += calc.yearTotal;
          }
        }
      });

      const isActive = stu.status === "active";
      const ass = assessmentByStudent.get(stu.id);
      const charRes = calculateCharacteristicsAssessment(
        ass?.characteristics,
        stu.status
      );
      const rwRes = calculateReadingWritingAssessment(
        ass?.reading_writing,
        stu.status
      );
      const compRes = calculateCompetenciesAssessment(
        ass?.competencies,
        stu.status
      );

      return {
        student: stu,
        bySubject,
        totalTerm1: isActive ? Math.round(sumT1 * 100) / 100 : null,
        totalTerm2: isActive ? Math.round(sumT2 * 100) / 100 : null,
        totalYear: isActive ? sumYear : null,
        gpa: isActive ? calculateWeightedGPA(gpaEntries) : null,
        charLevel: { code: charRes.code, label: charRes.label },
        rwLevel: { code: rwRes.overall.code, label: rwRes.overall.label },
        compLevel: { code: compRes.overall.code, label: compRes.overall.label },
      };
    });

    const rankTerm1Map = calculateCompetitionRanks(
      prelim.map((r) => ({ id: r.student.id, value: r.totalTerm1 }))
    );
    const rankTerm2Map = calculateCompetitionRanks(
      prelim.map((r) => ({ id: r.student.id, value: r.totalTerm2 }))
    );
    const rankYearMap = calculateCompetitionRanks(
      prelim.map((r) => ({ id: r.student.id, value: r.totalYear }))
    );
    const rankGpaMap = calculateCompetitionRanks(
      prelim.map((r) => ({ id: r.student.id, value: r.gpa }))
    );

    return prelim.map((r) => ({
      ...r,
      rankTerm1: rankTerm1Map[r.student.id] ?? null,
      rankTerm2: rankTerm2Map[r.student.id] ?? null,
      rankYear: rankYearMap[r.student.id] ?? null,
      rankGpa: rankGpaMap[r.student.id] ?? null,
    }));
  }, [students, subjects, indicators, scores, enrollments, assessments]);

  // Grade distribution chart data grouped by Male / Female
  const chartData = useMemo(() => {
    const counts: Record<GradeBucket, { ชาย: number; หญิง: number }> = {
      "4": { ชาย: 0, หญิง: 0 },
      "3.5": { ชาย: 0, หญิง: 0 },
      "3": { ชาย: 0, หญิง: 0 },
      "2.5": { ชาย: 0, หญิง: 0 },
      "2": { ชาย: 0, หญิง: 0 },
      "1.5": { ชาย: 0, หญิง: 0 },
      "1": { ชาย: 0, หญิง: 0 },
      "0": { ชาย: 0, หญิง: 0 },
      "ร": { ชาย: 0, หญิง: 0 },
      "มส": { ชาย: 0, หญิง: 0 },
      "ผ": { ชาย: 0, หญิง: 0 },
      "มผ": { ชาย: 0, หญิง: 0 },
    };

    const targetSubjects =
      chartSubjectId === "all"
        ? subjects
        : subjects.filter((s) => s.id === chartSubjectId);

    summaryRows.forEach((row) => {
      if (row.student.status !== "active") return;
      const genderKey = row.student.gender === "หญิง" ? "หญิง" : "ชาย";
      targetSubjects.forEach((sub) => {
        const g = row.bySubject[sub.id]?.grade;
        if (g && g in counts) {
          counts[g as GradeBucket][genderKey]++;
        }
      });
    });

    return GRADE_BUCKETS.map((grade) => ({
      grade,
      ชาย: counts[grade].ชาย,
      หญิง: counts[grade].หญิง,
      รวม: counts[grade].ชาย + counts[grade].หญิง,
    }));
  }, [summaryRows, subjects, chartSubjectId]);

  // Classroom KPI stats
  const kpi = useMemo(() => {
    const activeRows = summaryRows.filter((r) => r.student.status === "active");
    const maleCount = activeRows.filter((r) => r.student.gender === "ชาย").length;
    const femaleCount = activeRows.filter((r) => r.student.gender === "หญิง").length;
    const avgGpa =
      activeRows.length > 0
        ? (
            activeRows.reduce((acc, r) => acc + (r.gpa ?? 0), 0) /
            activeRows.length
          ).toFixed(2)
        : "0.00";
    const topStudent = activeRows.find((r) => r.rankGpa === 1) || null;
    return {
      activeCount: activeRows.length,
      maleCount,
      femaleCount,
      avgGpa,
      topStudent,
    };
  }, [summaryRows]);

  const selectedChartSubject = subjects.find((s) => s.id === chartSubjectId);

  const handleFullPP5Backup = () => {
    const codeByStudentId = new Map<string, string>();
    students.forEach((s) => codeByStudentId.set(s.id, s.student_code));

    const indById = new Map<string, Indicator>();
    indicators.forEach((ind) => indById.set(ind.id, ind));

    const backupSubjects = subjects.map((sub) => {
      const subInds = indicators
        .filter((i) => i.subject_id === sub.id)
        .sort((a, b) => a.term - b.term || a.sort_order - b.sort_order);

      const subIndIds = new Set(subInds.map((i) => i.id));
      const subScores = scores
        .filter((sc) => subIndIds.has(sc.indicator_id))
        .map((sc) => {
          const ind = indById.get(sc.indicator_id);
          const studentCode = codeByStudentId.get(sc.student_id);
          if (!ind || !studentCode) return null;
          return {
            student_code: studentCode,
            term: (ind.term === 2 ? 2 : 1) as 1 | 2,
            sort_order: ind.sort_order,
            score: sc.score !== null ? Number(sc.score) : null,
            is_missing: Boolean(sc.is_missing),
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      const subEnrollments = enrollments
        .filter((en) => en.subject_id === sub.id)
        .map((en) => {
          const studentCode = codeByStudentId.get(en.student_id);
          if (!studentCode) return null;
          return {
            student_code: studentCode,
            term1_final_score:
              en.term1_final_score !== null ? Number(en.term1_final_score) : null,
            term2_final_score:
              en.term2_final_score !== null ? Number(en.term2_final_score) : null,
            term1_final_missing: Boolean(en.term1_final_missing),
            term2_final_missing: Boolean(en.term2_final_missing),
            override_grade: en.override_grade,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      return {
        subject_code: sub.subject_code,
        subject_name: sub.subject_name,
        subject_type: sub.subject_type,
        hours_per_year: sub.hours_per_year,
        ratio_formative: sub.ratio_formative,
        ratio_summative: sub.ratio_summative,
        indicators: subInds.map((i) => ({
          term: (i.term === 2 ? 2 : 1) as 1 | 2,
          sort_order: i.sort_order,
          title: i.title,
          max_score: Number(i.max_score),
        })),
        scores: subScores,
        enrollments: subEnrollments,
      };
    });

    const backupAssessments = assessments
      .map((a) => {
        const studentCode = codeByStudentId.get(a.student_id);
        if (!studentCode) return null;
        return {
          student_code: studentCode,
          characteristics: a.characteristics || {},
          reading_writing: a.reading_writing || {},
          competencies: a.competencies || {},
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    downloadPP5TemplateExcel({
      mode: "backup",
      academicYear: activeYear,
      classroom: selectedClassroom,
      students: students.map((s) => ({
        seat_no: s.seat_no,
        student_code: s.student_code,
        prefix: s.prefix,
        first_name: s.first_name,
        last_name: s.last_name,
        status: s.status,
      })),
      subjects: backupSubjects,
      assessments: backupAssessments,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="glass-panel rounded-3xl p-6 border border-white/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-0.5 rounded-full bg-teal-100 text-teal-800 text-xs font-bold mb-1.5">
            <BarChart3 className="w-3.5 h-3.5" />
            <span>ชั้น {formatShortClassroom(selectedClassroom)} · สรุปการประเมินปี</span>
          </div>
          <h1 className="font-display font-bold text-xl sm:text-2xl text-slate-800">
            สรุปผลการเรียนทั้งห้อง (ปพ.5)
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            รวมคะแนนเทอม 1 · เทอม 2 · รวม 100 · เกรดทุกรายวิชา · GPA ถ่วงน้ำหนักตามชั่วโมงเรียน · ลำดับที่ และผลประเมิน 3 ด้าน
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedClassroomId}
            onChange={(e) => setSelectedClassroomId(e.target.value)}
            className="px-3 py-2.5 rounded-xl text-xs font-bold text-teal-900 glass-input"
          >
            {classrooms.map((c) => (
              <option key={c.id} value={c.id}>
                {formatFullClassroom(c)}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={loadSummaryData}
            disabled={loading}
            className="px-4 py-2.5 rounded-2xl bg-white/80 hover:bg-white border border-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            <span>รีเฟรชข้อมูล</span>
          </button>

          <button
            type="button"
            onClick={() =>
              exportClassroomSummaryToExcel({
                activeYear,
                classroom: selectedClassroom,
                subjects,
                rows: summaryRows,
              })
            }
            disabled={loading || summaryRows.length === 0}
            className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white text-xs font-bold shadow-sm hover:shadow-md flex items-center gap-1.5 transition-all disabled:opacity-40"
          >
            <Download className="w-4 h-4" />
            <span>ส่งออกสรุป Excel</span>
          </button>

          <button
            type="button"
            onClick={handleFullPP5Backup}
            disabled={loading || students.length === 0}
            title="ส่งออกไฟล์ ปพ.5 ครบทุกชีต (นักเรียน + คะแนนทุกตัวชี้วัด + ประเมิน 3 ด้าน) ที่สามารถนำกลับเข้าระบบได้ 100%"
            className="px-4 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm hover:shadow-md flex items-center gap-1.5 transition-all disabled:opacity-40"
          >
            <HardDriveDownload className="w-4 h-4" />
            <span>สำรอง ปพ.5 เต็มรูปแบบ</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-2xl border bg-red-50 border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card rounded-2xl p-4 border border-white/80 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] text-slate-500 font-semibold">
              นักเรียนที่กำลังเรียน
            </div>
            <div className="font-display font-bold text-lg text-slate-800">
              {kpi.activeCount} คน{" "}
              <span className="text-xs font-semibold text-slate-500">
                (ช {kpi.maleCount} · ญ {kpi.femaleCount})
              </span>
            </div>
          </div>
        </div>

        <div className="glass-card rounded-2xl p-4 border border-white/80 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
            <Table2 className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] text-slate-500 font-semibold">
              รายวิชาทั้งหมดในห้อง
            </div>
            <div className="font-display font-bold text-lg text-slate-800">
              {subjects.length} วิชา
            </div>
          </div>
        </div>

        <div className="glass-card rounded-2xl p-4 border border-white/80 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] text-slate-500 font-semibold">
              เกรดเฉลี่ยสะสมทั้งห้อง (GPA)
            </div>
            <div className="font-display font-bold text-lg text-indigo-700">
              {kpi.avgGpa}
            </div>
          </div>
        </div>

        <div className="glass-card rounded-2xl p-4 border border-white/80 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
            <Trophy className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-slate-500 font-semibold">
              อันดับ 1 (GPA สูงสุด)
            </div>
            <div className="font-display font-bold text-sm text-slate-800 truncate">
              {kpi.topStudent
                ? `${kpi.topStudent.student.prefix}${kpi.topStudent.student.first_name} (${kpi.topStudent.gpa?.toFixed(2)})`
                : "-"}
            </div>
          </div>
        </div>
      </div>

      {/* Bar Chart Section */}
      <div className="glass-card rounded-3xl p-5 border border-white/80 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-base text-slate-800">
              กราฟสรุปจำนวนนักเรียนตามระดับผลการเรียน (แยกตามเพศ ชาย / หญิง)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {selectedChartSubject
                ? `กำลังแสดงผลรายวิชา: ${selectedChartSubject.subject_code} ${selectedChartSubject.subject_name}`
                : "กำลังแสดงผลรวมทุกรายวิชาของห้องเรียน (นับเฉพาะนักเรียนสถานะกำลังเรียน)"}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-bold text-slate-600 shrink-0">
              กรองรายวิชา:
            </label>
            <select
              value={chartSubjectId}
              onChange={(e) => setChartSubjectId(e.target.value)}
              className="px-3 py-2 rounded-xl text-xs font-bold text-teal-900 glass-input min-w-[210px]"
            >
              <option value="all">ทุกวิชารวมกัน ({subjects.length} วิชา)</option>
              {subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.subject_code} {sub.subject_name} ({sub.subject_type})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="w-full h-72 bg-white/75 rounded-2xl border border-slate-200/70 p-3">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 10, right: 16, left: 0, bottom: 5 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis
                dataKey="grade"
                tick={{ fontSize: 12, fontWeight: 700, fill: "#334155" }}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: "#64748b" }}
              />
              <Tooltip
                contentStyle={{
                  borderRadius: "12px",
                  border: "1px solid #e2e8f0",
                  fontSize: "12px",
                }}
              />
              <Legend wrapperStyle={{ fontSize: "12px", fontWeight: 700 }} />
              <Bar
                dataKey="ชาย"
                name="ชาย"
                fill="#0284c7"
                radius={[6, 6, 0, 0]}
              />
              <Bar
                dataKey="หญิง"
                name="หญิง"
                fill="#ec4899"
                radius={[6, 6, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Compact Grade Distribution Breakdown Table */}
        <div className="overflow-x-auto rounded-2xl border border-slate-200/70 bg-white/70">
          <table className="w-full text-center text-xs">
            <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
              <tr>
                <th className="py-2 px-3 text-left min-w-[90px]">ระดับเกรด</th>
                {chartData.map((d) => (
                  <th key={d.grade} className="py-2 px-2 min-w-[46px]">
                    {d.grade}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="py-1.5 px-3 text-left font-bold text-sky-700">
                  ชาย
                </td>
                {chartData.map((d) => (
                  <td key={`m-${d.grade}`} className="py-1.5 px-2 text-slate-700">
                    {d.ชาย}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-1.5 px-3 text-left font-bold text-pink-600">
                  หญิง
                </td>
                {chartData.map((d) => (
                  <td key={`f-${d.grade}`} className="py-1.5 px-2 text-slate-700">
                    {d.หญิง}
                  </td>
                ))}
              </tr>
              <tr className="bg-teal-50/40 font-bold">
                <td className="py-1.5 px-3 text-left text-teal-900">รวม</td>
                {chartData.map((d) => (
                  <td key={`t-${d.grade}`} className="py-1.5 px-2 text-teal-900">
                    {d.รวม}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Master Summary Table (สรุปการประเมินปี) */}
      <div className="glass-card rounded-3xl p-5 border border-white/80 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-base text-slate-800">
              ตารางสรุปผลการประเมินประจำปี (รายบุคคล)
            </h2>
            <p className="text-xs text-slate-500">
              คะแนนรวมเทอม 1 / เทอม 2 / รวมทั้งปี คำนวณจากวิชาพื้นฐานและเพิ่มเติม · GPA ถ่วงน้ำหนักตามชั่วโมงเรียน (เฉพาะเกรด 0–4)
            </p>
          </div>

          <div className="flex p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setCompactMode(false)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                !compactMode
                  ? "bg-white text-teal-800 shadow-xs"
                  : "text-slate-500"
              }`}
            >
              แสดงครบ (ท.1 / ท.2 / รวม / เกรด)
            </button>
            <button
              type="button"
              onClick={() => setCompactMode(true)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                compactMode
                  ? "bg-white text-teal-800 shadow-xs"
                  : "text-slate-500"
              }`}
            >
              แบบกระชับ (รวม / เกรด)
            </button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white/80">
          <table className="w-full text-left text-xs text-slate-700 border-collapse">
            <thead className="bg-slate-50 font-bold text-slate-600 border-b border-slate-200">
              <tr className="border-b border-slate-200">
                <th
                  rowSpan={2}
                  className="py-3 px-2.5 text-center w-12 sticky left-0 bg-slate-50 z-20"
                >
                  เลขที่
                </th>
                <th
                  rowSpan={2}
                  className="py-3 px-3 min-w-[175px] sticky left-12 bg-slate-50 z-20 border-r border-slate-200"
                >
                  ชื่อ - นามสกุล
                </th>

                {subjects.map((sub) => (
                  <th
                    key={sub.id}
                    colSpan={compactMode ? 2 : 4}
                    className="py-2 px-2 text-center border-r border-slate-200 bg-sky-50/50 text-sky-950"
                  >
                    <div className="truncate max-w-[170px] mx-auto">
                      {sub.subject_code} {sub.subject_name}
                    </div>
                    <div className="text-[10px] font-normal text-slate-500">
                      {sub.subject_type} · {sub.hours_per_year} ชม.
                    </div>
                  </th>
                ))}

                <th
                  colSpan={8}
                  className="py-2 px-2 text-center border-r border-slate-200 bg-indigo-50/70 text-indigo-950"
                >
                  สรุปคะแนนรวม · GPA · ลำดับที่ (Rank)
                </th>

                <th
                  colSpan={3}
                  className="py-2 px-2 text-center bg-emerald-50/70 text-emerald-950"
                >
                  ผลประเมิน 3 ด้าน (0–3)
                </th>
              </tr>

              <tr>
                {subjects.map((sub) => (
                  <React.Fragment key={`${sub.id}-cols`}>
                    {!compactMode && (
                      <>
                        <th className="py-1.5 px-1.5 text-center text-[10px] min-w-[42px] text-slate-500">
                          ท.1
                        </th>
                        <th className="py-1.5 px-1.5 text-center text-[10px] min-w-[42px] text-slate-500">
                          ท.2
                        </th>
                      </>
                    )}
                    <th className="py-1.5 px-1.5 text-center text-[10px] min-w-[44px] text-slate-700 bg-slate-50/80">
                      รวม
                    </th>
                    <th className="py-1.5 px-1.5 text-center text-[10px] min-w-[44px] text-teal-800 bg-teal-50/40 border-r border-slate-200">
                      เกรด
                    </th>
                  </React.Fragment>
                ))}

                <th className="py-1.5 px-2 text-center text-[10px] min-w-[60px] bg-indigo-50/40">
                  รวม ท.1
                </th>
                <th className="py-1.5 px-1.5 text-center text-[10px] min-w-[48px] bg-indigo-50/20">
                  ที่ ท.1
                </th>
                <th className="py-1.5 px-2 text-center text-[10px] min-w-[60px] bg-indigo-50/40">
                  รวม ท.2
                </th>
                <th className="py-1.5 px-1.5 text-center text-[10px] min-w-[48px] bg-indigo-50/20">
                  ที่ ท.2
                </th>
                <th className="py-1.5 px-2 text-center text-[10px] min-w-[64px] bg-indigo-50/60">
                  รวมทั้งปี
                </th>
                <th className="py-1.5 px-1.5 text-center text-[10px] min-w-[50px] bg-indigo-50/30">
                  ที่ รวม
                </th>
                <th className="py-1.5 px-2 text-center text-[10px] min-w-[56px] bg-teal-50/70 text-teal-900">
                  GPA
                </th>
                <th className="py-1.5 px-1.5 text-center text-[10px] min-w-[52px] bg-teal-50/50 text-teal-900 border-r border-slate-200">
                  ที่ GPA
                </th>

                <th className="py-1.5 px-2 text-center text-[10px] min-w-[78px] bg-emerald-50/40">
                  คุณลักษณะ
                </th>
                <th className="py-1.5 px-2 text-center text-[10px] min-w-[78px] bg-emerald-50/40">
                  อ่านคิดเขียน
                </th>
                <th className="py-1.5 px-2 text-center text-[10px] min-w-[78px] bg-emerald-50/40">
                  สมรรถนะ
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td
                    colSpan={2 + subjects.length * (compactMode ? 2 : 4) + 11}
                    className="py-12 text-center"
                  >
                    <Loader2 className="w-6 h-6 animate-spin text-teal-600 mx-auto" />
                  </td>
                </tr>
              ) : summaryRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={2 + subjects.length * (compactMode ? 2 : 4) + 11}
                    className="py-12 text-center text-slate-400"
                  >
                    ยังไม่มีรายชื่อนักเรียนในห้องนี้
                  </td>
                </tr>
              ) : (
                summaryRows.map((row) => {
                  const isInactive = row.student.status !== "active";
                  return (
                    <tr
                      key={row.student.id}
                      className={
                        isInactive
                          ? "bg-slate-50/70 text-slate-400"
                          : "hover:bg-teal-50/20"
                      }
                    >
                      <td className="py-2 px-2.5 text-center font-bold sticky left-0 bg-white/95 z-10">
                        {row.student.seat_no}
                      </td>
                      <td className="py-2 px-3 font-bold text-slate-900 sticky left-12 bg-white/95 z-10 border-r border-slate-100 whitespace-nowrap">
                        <span className={isInactive ? "line-through text-slate-400" : ""}>
                          {row.student.prefix}
                          {row.student.first_name} {row.student.last_name}
                        </span>
                        {isInactive && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-slate-200 text-slate-600 text-[10px]">
                            {row.student.status === "transferred"
                              ? "ย้ายออก"
                              : "ออกกลางคัน"}
                          </span>
                        )}
                      </td>

                      {subjects.map((sub) => {
                        const res = row.bySubject[sub.id];
                        return (
                          <React.Fragment key={`${row.student.id}-${sub.id}`}>
                            {!compactMode && (
                              <>
                                <td className="py-2 px-1.5 text-center text-slate-600">
                                  {isInactive ? "-" : res?.term1.termTotal ?? 0}
                                </td>
                                <td className="py-2 px-1.5 text-center text-slate-600">
                                  {isInactive ? "-" : res?.term2.termTotal ?? 0}
                                </td>
                              </>
                            )}
                            <td className="py-2 px-1.5 text-center font-semibold text-slate-800 bg-slate-50/40">
                              {isInactive ? "-" : res?.yearTotal ?? 0}
                            </td>
                            <td className="py-2 px-1.5 text-center border-r border-slate-200">
                              <span
                                className={`inline-block min-w-[28px] px-1.5 py-0.5 rounded-md border text-[11px] font-bold ${gradeBadgeClass(
                                  res?.grade ?? "-"
                                )}`}
                              >
                                {res?.grade ?? "-"}
                              </span>
                            </td>
                          </React.Fragment>
                        );
                      })}

                      {/* Totals + GPA + 4 Ranks */}
                      <td className="py-2 px-2 text-center font-semibold bg-indigo-50/20">
                        {row.totalTerm1 === null ? "-" : row.totalTerm1}
                      </td>
                      <td className="py-2 px-1.5 text-center text-indigo-700 font-bold">
                        {row.rankTerm1 === null ? "-" : row.rankTerm1}
                      </td>
                      <td className="py-2 px-2 text-center font-semibold bg-indigo-50/20">
                        {row.totalTerm2 === null ? "-" : row.totalTerm2}
                      </td>
                      <td className="py-2 px-1.5 text-center text-indigo-700 font-bold">
                        {row.rankTerm2 === null ? "-" : row.rankTerm2}
                      </td>
                      <td className="py-2 px-2 text-center font-bold text-slate-900 bg-indigo-50/35">
                        {row.totalYear === null ? "-" : row.totalYear}
                      </td>
                      <td className="py-2 px-1.5 text-center text-indigo-800 font-bold bg-indigo-50/15">
                        {row.rankYear === null ? "-" : row.rankYear}
                      </td>
                      <td className="py-2 px-2 text-center font-extrabold text-teal-800 bg-teal-50/40">
                        {row.gpa === null ? "-" : row.gpa.toFixed(2)}
                      </td>
                      <td className="py-2 px-1.5 text-center font-extrabold text-teal-900 bg-teal-50/25 border-r border-slate-200">
                        {row.rankGpa === null ? "-" : row.rankGpa}
                      </td>

                      {/* 3 Assessments */}
                      <td className="py-2 px-1.5 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full border text-[10px] font-bold ${assessmentBadgeClass(
                            row.charLevel.code
                          )}`}
                        >
                          {row.charLevel.code === "-"
                            ? "-"
                            : `${row.charLevel.code} (${row.charLevel.label})`}
                        </span>
                      </td>
                      <td className="py-2 px-1.5 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full border text-[10px] font-bold ${assessmentBadgeClass(
                            row.rwLevel.code
                          )}`}
                        >
                          {row.rwLevel.code === "-"
                            ? "-"
                            : `${row.rwLevel.code} (${row.rwLevel.label})`}
                        </span>
                      </td>
                      <td className="py-2 px-1.5 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full border text-[10px] font-bold ${assessmentBadgeClass(
                            row.compLevel.code
                          )}`}
                        >
                          {row.compLevel.code === "-"
                            ? "-"
                            : `${row.compLevel.code} (${row.compLevel.label})`}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
