"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/context/auth-context";
import { supabase } from "@/lib/supabase/client";
import {
  calculateAttendanceSummary,
  calculateCharacteristicsAssessment,
  calculateCompetenciesAssessment,
  calculateCompetitionRanks,
  calculateReadingWritingAssessment,
  calculateSubjectGrade,
  calculateWeightedGPA,
  type SubjectGradeCalculationResult,
} from "@/lib/grading";
import type {
  AttendanceLog,
  Indicator,
  Student,
  StudentAssessment,
  StudentScore,
  Subject,
  SubjectEnrollment,
} from "@/types/database";

export const REPORT_GRADE_BUCKETS = [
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

export type ReportGradeBucket = (typeof REPORT_GRADE_BUCKETS)[number];

export interface StudentAttendanceReport {
  totalDays: number;
  attendedDays: number;
  sickCount: number;
  leaveCount: number;
  absentCount: number;
  percentage: number;
  isRiskMs: boolean;
}

export interface StudentReportRecord {
  student: Student;
  bySubject: Record<string, SubjectGradeCalculationResult>;
  term1AcademicTotal: number | null;
  term1AcademicMax: number;
  term1AveragePercent: number | null;
  yearAcademicTotal: number | null;
  gpa: number | null;
  rankTerm1: number | null;
  rankYear: number | null;
  rankGpa: number | null;
  attendance: StudentAttendanceReport;
  rawAssessment: StudentAssessment | null;
  characteristics: ReturnType<typeof calculateCharacteristicsAssessment>;
  readingWriting: ReturnType<typeof calculateReadingWritingAssessment>;
  competencies: ReturnType<typeof calculateCompetenciesAssessment>;
}

export interface SubjectGradeStatRow {
  subject: Subject;
  counts: Record<ReportGradeBucket, number>;
  totalStudents: number;
}

export function useClassroomReportData() {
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
  const [attendanceLogs, setAttendanceLogs] = useState<AttendanceLog[]>([]);
  const [assessments, setAssessments] = useState<StudentAssessment[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const reload = useCallback(async () => {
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
      let attList: AttendanceLog[] = [];
      let assList: StudentAssessment[] = [];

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
      const tasks: Array<PromiseLike<void>> = [];

      if (stuIds.length > 0 && indIds.length > 0) {
        tasks.push(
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
        tasks.push(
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
        tasks.push(
          supabase
            .from("attendance_logs")
            .select("*")
            .in("student_id", stuIds)
            .then((res) => {
              if (res.error) throw res.error;
              attList = (res.data || []) as AttendanceLog[];
            }),
          supabase
            .from("student_assessments")
            .select("*")
            .in("student_id", stuIds)
            .then((res) => {
              if (res.error) throw res.error;
              assList = (res.data || []) as StudentAssessment[];
            })
        );
      }

      await Promise.all(tasks);

      setIndicators(indList);
      setScores(scoreList);
      setEnrollments(enrollList);
      setAttendanceLogs(attList);
      setAssessments(assList);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "โหลดข้อมูลรายงานไม่สำเร็จ"
      );
    } finally {
      setLoading(false);
    }
  }, [selectedClassroomId, isConfigured, isSchemaReady]);

  useEffect(() => {
    reload();
  }, [reload]);

  const records = useMemo<StudentReportRecord[]>(() => {
    const indBySub = new Map<string, Indicator[]>();
    indicators.forEach((ind) => {
      const list = indBySub.get(ind.subject_id) || [];
      list.push(ind);
      indBySub.set(ind.subject_id, list);
    });

    const scoresByStu = new Map<string, StudentScore[]>();
    scores.forEach((sc) => {
      const list = scoresByStu.get(sc.student_id) || [];
      list.push(sc);
      scoresByStu.set(sc.student_id, list);
    });

    const enrollByKey = new Map<string, SubjectEnrollment>();
    enrollments.forEach((en) => {
      enrollByKey.set(`${en.student_id}:${en.subject_id}`, en);
    });

    const attByStu = new Map<string, AttendanceLog[]>();
    attendanceLogs.forEach((log) => {
      const list = attByStu.get(log.student_id) || [];
      list.push(log);
      attByStu.set(log.student_id, list);
    });

    const assByStu = new Map<string, StudentAssessment>();
    assessments.forEach((a) => {
      assByStu.set(a.student_id, a);
    });

    const academicSubjects = subjects.filter(
      (s) => s.subject_type !== "กิจกรรม"
    );
    const academicIds = new Set(academicSubjects.map((s) => s.id));
    const term1AcademicMax = academicSubjects.length * 50;

    const prelim = students.map((stu) => {
      const stuScores = scoresByStu.get(stu.id) || [];
      const bySubject: Record<string, SubjectGradeCalculationResult> = {};
      const gpaEntries: Array<{ grade: string; hours_per_year: number }> = [];

      let sumT1 = 0;
      let sumYear = 0;

      subjects.forEach((sub) => {
        const calc = calculateSubjectGrade({
          studentStatus: stu.status,
          subject: sub,
          indicators: indBySub.get(sub.id) || [],
          scores: stuScores,
          enrollment: enrollByKey.get(`${stu.id}:${sub.id}`) || null,
        });
        bySubject[sub.id] = calc;

        if (stu.status === "active") {
          gpaEntries.push({
            grade: calc.grade,
            hours_per_year: sub.hours_per_year,
          });
          if (academicIds.has(sub.id)) {
            sumT1 += calc.term1.termTotal;
            sumYear += calc.yearTotal;
          }
        }
      });

      const stuLogs = attByStu.get(stu.id) || [];
      const sickCount = stuLogs.filter((l) => l.status === "ป").length;
      const leaveCount = stuLogs.filter((l) => l.status === "ล").length;
      const absentCount = stuLogs.filter((l) => l.status === "ข").length;
      const attSummary = calculateAttendanceSummary({
        term1Days: activeYear.term1_days,
        term2Days: activeYear.term2_days,
        sickCount,
        leaveCount,
        absentCount,
      });

      const rawAssessment = assByStu.get(stu.id) || null;
      const isActive = stu.status === "active";
      const term1AcademicTotal = isActive
        ? Math.round(sumT1 * 100) / 100
        : null;
      const term1AveragePercent =
        isActive && term1AcademicMax > 0
          ? Number(((sumT1 * 100) / term1AcademicMax).toFixed(2))
          : null;

      return {
        student: stu,
        bySubject,
        term1AcademicTotal,
        term1AcademicMax,
        term1AveragePercent,
        yearAcademicTotal: isActive ? sumYear : null,
        gpa: isActive ? calculateWeightedGPA(gpaEntries) : null,
        attendance: {
          ...attSummary,
          sickCount,
          leaveCount,
          absentCount,
        },
        rawAssessment,
        characteristics: calculateCharacteristicsAssessment(
          rawAssessment?.characteristics,
          stu.status
        ),
        readingWriting: calculateReadingWritingAssessment(
          rawAssessment?.reading_writing,
          stu.status
        ),
        competencies: calculateCompetenciesAssessment(
          rawAssessment?.competencies,
          stu.status
        ),
      };
    });

    const rankTerm1Map = calculateCompetitionRanks(
      prelim.map((r) => ({ id: r.student.id, value: r.term1AcademicTotal }))
    );
    const rankYearMap = calculateCompetitionRanks(
      prelim.map((r) => ({ id: r.student.id, value: r.yearAcademicTotal }))
    );
    const rankGpaMap = calculateCompetitionRanks(
      prelim.map((r) => ({ id: r.student.id, value: r.gpa }))
    );

    return prelim.map((r) => ({
      ...r,
      rankTerm1: rankTerm1Map[r.student.id] ?? null,
      rankYear: rankYearMap[r.student.id] ?? null,
      rankGpa: rankGpaMap[r.student.id] ?? null,
    }));
  }, [
    students,
    subjects,
    indicators,
    scores,
    enrollments,
    attendanceLogs,
    assessments,
    activeYear.term1_days,
    activeYear.term2_days,
  ]);

  const subjectGradeStats = useMemo<SubjectGradeStatRow[]>(() => {
    return subjects.map((subject) => {
      const counts: Record<ReportGradeBucket, number> = {
        "4": 0,
        "3.5": 0,
        "3": 0,
        "2.5": 0,
        "2": 0,
        "1.5": 0,
        "1": 0,
        "0": 0,
        "ร": 0,
        "มส": 0,
        "ผ": 0,
        "มผ": 0,
      };
      let totalStudents = 0;

      records.forEach((rec) => {
        if (rec.student.status !== "active") return;
        const g = rec.bySubject[subject.id]?.grade;
        if (g && g in counts) {
          counts[g as ReportGradeBucket]++;
          totalStudents++;
        }
      });

      return { subject, counts, totalStudents };
    });
  }, [subjects, records]);

  return {
    activeYear,
    classrooms,
    selectedClassroom,
    selectedClassroomId,
    setSelectedClassroomId,
    students,
    subjects,
    records,
    subjectGradeStats,
    loading,
    errorMsg,
    reload,
  };
}
