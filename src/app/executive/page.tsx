"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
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
import { useAuth } from "@/context/auth-context";
import { supabase } from "@/lib/supabase/client";
import {
  calculateAttendanceSummary,
  calculateSubjectGrade,
  calculateWeightedGPA,
} from "@/lib/grading";
import {
  AttendanceLog,
  Classroom,
  formatShortClassroom,
  Indicator,
  Student,
  StudentScore,
  Subject,
  SubjectEnrollment,
} from "@/types/database";
import { formatThaiOfficialName } from "@/lib/utils";
import {
  AlertCircle,
  AlertTriangle,
  Building2,
  Download,
  GraduationCap,
  Loader2,
  RefreshCw,
  TrendingUp,
  Users,
} from "lucide-react";

interface ClassroomMetricRow {
  classroom: Classroom;
  roomLabel: string;
  activeStudents: number;
  maleCount: number;
  femaleCount: number;
  subjectCount: number;
  avgGpa: number | null;
  avgAttendancePercent: number | null;
  gradingProgressPercent: number;
  atRiskGradeStudents: number;
  atRiskAttendanceStudents: number;
}

interface SchoolRiskStudent {
  student: Student;
  classroomId: string;
  roomLabel: string;
  gpa: number | null;
  attendancePercent: number | null;
  failedSubjects: string[];
  isMsRisk: boolean;
}

export default function ExecutiveDashboardPage() {
  const {
    activeYear,
    allClassrooms,
    isConfigured,
    isSchemaReady,
    setSelectedClassroomId,
  } = useAuth();

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [roomMetrics, setRoomMetrics] = useState<ClassroomMetricRow[]>([]);
  const [riskStudents, setRiskStudents] = useState<SchoolRiskStudent[]>([]);

  const loadSchoolData = useCallback(async () => {
    if (!isConfigured || !isSchemaReady || allClassrooms.length === 0) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const classroomIds = allClassrooms.map((c) => c.id);

      const [stuRes, subRes] = await Promise.all([
        supabase
          .from("students")
          .select("*")
          .in("classroom_id", classroomIds)
          .order("seat_no", { ascending: true }),
        supabase
          .from("subjects")
          .select("*")
          .in("classroom_id", classroomIds)
          .order("sort_order", { ascending: true }),
      ]);

      if (stuRes.error) throw stuRes.error;
      if (subRes.error) throw subRes.error;

      const allStudents = (stuRes.data || []) as Student[];
      const allSubjects = (subRes.data || []) as Subject[];

      const studentIds = allStudents.map((s) => s.id);
      const subjectIds = allSubjects.map((s) => s.id);

      const [indRes, enrRes, attRes] = await Promise.all([
        subjectIds.length > 0
          ? supabase.from("indicators").select("*").in("subject_id", subjectIds)
          : Promise.resolve({ data: [], error: null }),
        subjectIds.length > 0
          ? supabase
              .from("subject_enrollments")
              .select("*")
              .in("subject_id", subjectIds)
          : Promise.resolve({ data: [], error: null }),
        studentIds.length > 0
          ? supabase
              .from("attendance_logs")
              .select("*")
              .in("student_id", studentIds)
          : Promise.resolve({ data: [], error: null }),
      ]);

      if (indRes.error) throw indRes.error;
      if (enrRes.error) throw enrRes.error;
      if (attRes.error) throw attRes.error;

      const allIndicators = (indRes.data || []) as Indicator[];
      const allEnrollments = (enrRes.data || []) as SubjectEnrollment[];
      const allAttendance = (attRes.data || []) as AttendanceLog[];

      const indicatorIds = allIndicators.map((i) => i.id);
      let allScores: StudentScore[] = [];
      if (indicatorIds.length > 0 && studentIds.length > 0) {
        const scRes = await supabase
          .from("student_scores")
          .select("*")
          .in("indicator_id", indicatorIds);
        if (scRes.error) throw scRes.error;
        allScores = (scRes.data || []) as StudentScore[];
      }

      // Index maps
      const indicatorsBySub = new Map<string, Indicator[]>();
      allIndicators.forEach((ind) => {
        const list = indicatorsBySub.get(ind.subject_id) || [];
        list.push(ind);
        indicatorsBySub.set(ind.subject_id, list);
      });

      const scoresByStudent = new Map<string, StudentScore[]>();
      allScores.forEach((sc) => {
        const list = scoresByStudent.get(sc.student_id) || [];
        list.push(sc);
        scoresByStudent.set(sc.student_id, list);
      });

      const enrollByKey = new Map<string, SubjectEnrollment>();
      allEnrollments.forEach((en) => {
        enrollByKey.set(`${en.student_id}:${en.subject_id}`, en);
      });

      const attByStudent = new Map<string, AttendanceLog[]>();
      allAttendance.forEach((a) => {
        const list = attByStudent.get(a.student_id) || [];
        list.push(a);
        attByStudent.set(a.student_id, list);
      });

      const computedMetrics: ClassroomMetricRow[] = [];
      const computedRisks: SchoolRiskStudent[] = [];

      for (const room of allClassrooms) {
        const roomLabel = formatShortClassroom(room);
        const roomStudents = allStudents.filter(
          (s) => s.classroom_id === room.id && s.status === "active"
        );
        const roomSubjects = allSubjects.filter(
          (s) => s.classroom_id === room.id
        );

        let gpaSum = 0;
        let gpaCount = 0;
        let attSum = 0;
        let attCount = 0;
        let gradedPairs = 0;
        const totalPairs = roomStudents.length * roomSubjects.length;
        let atRiskGradeStudents = 0;
        let atRiskAttendanceStudents = 0;

        for (const stu of roomStudents) {
          const stuScores = scoresByStudent.get(stu.id) || [];
          const stuAtt = attByStudent.get(stu.id) || [];
          const sickCount = stuAtt.filter((a) => a.status === "ป").length;
          const leaveCount = stuAtt.filter((a) => a.status === "ล").length;
          const absentCount = stuAtt.filter((a) => a.status === "ข").length;
          const attSummary = calculateAttendanceSummary({
            term1Days: activeYear.term1_days || 100,
            term2Days: activeYear.term2_days || 100,
            sickCount,
            leaveCount,
            absentCount,
          });

          attSum += attSummary.percentage;
          attCount++;
          if (attSummary.isRiskMs) {
            atRiskAttendanceStudents++;
          }

          const gpaItems: Array<{ hours_per_year: number; grade: string }> = [];
          const failedSubjects: string[] = [];

          for (const sub of roomSubjects) {
            const subInds = indicatorsBySub.get(sub.id) || [];
            const subIndIdSet = new Set(subInds.map((i) => i.id));
            const subScores = stuScores.filter((sc) =>
              subIndIdSet.has(sc.indicator_id)
            );
            const enr = enrollByKey.get(`${stu.id}:${sub.id}`);

            const calc = calculateSubjectGrade({
              studentStatus: stu.status,
              subject: {
                subject_type: sub.subject_type,
                hours_per_year: sub.hours_per_year,
                ratio_formative: sub.ratio_formative,
              },
              indicators: subInds.map((i) => ({
                id: i.id,
                term: i.term,
                max_score: Number(i.max_score),
              })),
              scores: subScores.map((sc) => ({
                indicator_id: sc.indicator_id,
                score: sc.score !== null ? Number(sc.score) : null,
                is_missing: sc.is_missing,
              })),
              enrollment: enr
                ? {
                    term1_final_score:
                      enr.term1_final_score !== null
                        ? Number(enr.term1_final_score)
                        : null,
                    term2_final_score:
                      enr.term2_final_score !== null
                        ? Number(enr.term2_final_score)
                        : null,
                    term1_final_missing: enr.term1_final_missing,
                    term2_final_missing: enr.term2_final_missing,
                    override_grade: enr.override_grade,
                  }
                : null,
            });

            if (calc.yearTotal > 0 || Boolean(enr?.override_grade)) {
              gradedPairs++;
            }

            gpaItems.push({
              hours_per_year: sub.hours_per_year,
              grade: calc.grade,
            });

            if (
              calc.grade === "0" ||
              calc.grade === "ร" ||
              calc.grade === "มส" ||
              calc.grade === "มผ"
            ) {
              failedSubjects.push(`${sub.subject_code} (${calc.grade})`);
            }
          }

          const gpa = calculateWeightedGPA(
            gpaItems as Array<{
              hours_per_year: number;
              grade: Parameters<typeof calculateWeightedGPA>[0][number]["grade"];
            }>
          );
          if (gpa !== null) {
            gpaSum += gpa;
            gpaCount++;
          }

          if (failedSubjects.length > 0) {
            atRiskGradeStudents++;
          }

          if (failedSubjects.length > 0 || attSummary.isRiskMs) {
            computedRisks.push({
              student: stu,
              classroomId: room.id,
              roomLabel,
              gpa,
              attendancePercent: attSummary.percentage,
              failedSubjects,
              isMsRisk: attSummary.isRiskMs,
            });
          }
        }

        computedMetrics.push({
          classroom: room,
          roomLabel,
          activeStudents: roomStudents.length,
          maleCount: roomStudents.filter((s) => s.gender === "ชาย").length,
          femaleCount: roomStudents.filter((s) => s.gender === "หญิง").length,
          subjectCount: roomSubjects.length,
          avgGpa: gpaCount > 0 ? Number((gpaSum / gpaCount).toFixed(2)) : null,
          avgAttendancePercent:
            attCount > 0 ? Number((attSum / attCount).toFixed(1)) : null,
          gradingProgressPercent:
            totalPairs > 0 ? Math.round((gradedPairs / totalPairs) * 100) : 0,
          atRiskGradeStudents,
          atRiskAttendanceStudents,
        });
      }

      setRoomMetrics(computedMetrics);
      setRiskStudents(computedRisks);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "ไม่สามารถโหลดข้อมูลภาพรวมทั้งโรงเรียนได้"
      );
    } finally {
      setLoading(false);
    }
  }, [activeYear, allClassrooms, isConfigured, isSchemaReady]);

  useEffect(() => {
    loadSchoolData();
  }, [loadSchoolData]);

  const schoolTotals = useMemo(() => {
    const totalStudents = roomMetrics.reduce(
      (s, r) => s + r.activeStudents,
      0
    );
    const totalMale = roomMetrics.reduce((s, r) => s + r.maleCount, 0);
    const totalFemale = roomMetrics.reduce((s, r) => s + r.femaleCount, 0);
    const gpaRooms = roomMetrics.filter((r) => r.avgGpa !== null);
    const schoolAvgGpa =
      gpaRooms.length > 0
        ? Number(
            (
              gpaRooms.reduce((s, r) => s + (r.avgGpa || 0), 0) /
              gpaRooms.length
            ).toFixed(2)
          )
        : null;
    const attRooms = roomMetrics.filter((r) => r.avgAttendancePercent !== null);
    const schoolAvgAtt =
      attRooms.length > 0
        ? Number(
            (
              attRooms.reduce((s, r) => s + (r.avgAttendancePercent || 0), 0) /
              attRooms.length
            ).toFixed(1)
          )
        : null;
    return {
      totalStudents,
      totalMale,
      totalFemale,
      schoolAvgGpa,
      schoolAvgAtt,
      riskCount: riskStudents.length,
    };
  }, [roomMetrics, riskStudents]);

  const chartData = useMemo(
    () =>
      roomMetrics.map((r) => ({
        name: r.roomLabel,
        GPA: r.avgGpa ?? 0,
        ความคืบหน้าคะแนน: r.gradingProgressPercent,
        มาเรียน: r.avgAttendancePercent ?? 0,
      })),
    [roomMetrics]
  );

  const handleExportSchoolExcel = () => {
    const wb = XLSX.utils.book_new();
    const roomSheet = XLSX.utils.aoa_to_sheet([
      [
        `รายงานสรุปภาพรวมผลการเรียนทั้งโรงเรียน — ${activeYear.school_name} ปีการศึกษา ${activeYear.year_be}`,
      ],
      [],
      [
        "ห้องเรียน",
        "นักเรียนทั้งหมด",
        "ชาย",
        "หญิง",
        "จำนวนวิชา",
        "ความคืบหน้ากรอกคะแนน (%)",
        "GPA เฉลี่ย",
        "มาเรียนเฉลี่ย (%)",
        "ติด 0/ร/มส (คน)",
        "เสี่ยง มส <80% (คน)",
      ],
      ...roomMetrics.map((r) => [
        r.roomLabel,
        r.activeStudents,
        r.maleCount,
        r.femaleCount,
        r.subjectCount,
        r.gradingProgressPercent,
        r.avgGpa ?? "-",
        r.avgAttendancePercent ?? "-",
        r.atRiskGradeStudents,
        r.atRiskAttendanceStudents,
      ]),
    ]);
    XLSX.utils.book_append_sheet(wb, roomSheet, "สรุปรายห้อง");

    const riskSheet = XLSX.utils.aoa_to_sheet([
      [
        "ห้องเรียน",
        "เลขที่",
        "รหัสนักเรียน",
        "ชื่อ-นามสกุล",
        "GPA",
        "เวลาเรียน (%)",
        "เสี่ยง มส (<80%)",
        "รายวิชาที่ติด 0/ร/มส/มผ",
      ],
      ...riskStudents.map((r) => [
        r.roomLabel,
        r.student.seat_no,
        r.student.student_code,
        `${r.student.prefix}${r.student.first_name} ${r.student.last_name}`,
        r.gpa !== null ? r.gpa.toFixed(2) : "-",
        r.attendancePercent !== null ? r.attendancePercent.toFixed(1) : "-",
        r.isMsRisk ? "ใช่" : "ไม่",
        r.failedSubjects.join(", ") || "-",
      ]),
    ]);
    XLSX.utils.book_append_sheet(wb, riskSheet, "นักเรียนกลุ่มเสี่ยง");

    XLSX.writeFile(wb, `สรุปภาพรวมทั้งโรงเรียน-${activeYear.year_be}.xlsx`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="glass-panel rounded-3xl p-6 border border-white/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-xs font-bold mb-1.5">
            <Building2 className="w-3.5 h-3.5" />
            <span>Executive School-Wide Dashboard · ป.1–ป.6</span>
          </div>
          <h1 className="font-display font-bold text-xl sm:text-2xl text-slate-800">
            แดชบอร์ดภาพรวมผลการเรียนทั้งโรงเรียน
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            {activeYear.school_name} · ปีการศึกษา {activeYear.year_be} ·
            เปรียบเทียบทุกห้องเรียนและติดตามนักเรียนกลุ่มเสี่ยงในหน้าเดียว
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadSchoolData}
            disabled={loading}
            className="px-4 py-2.5 rounded-2xl bg-white/80 hover:bg-white border border-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            <span>รีเฟรชข้อมูล</span>
          </button>
          <button
            type="button"
            onClick={handleExportSchoolExcel}
            disabled={loading || roomMetrics.length === 0}
            className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 disabled:opacity-50 text-white text-xs font-bold shadow-md hover:shadow-lg flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            <span>ส่งออกสรุปทั้งโรงเรียน (.xlsx)</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-2xl border bg-red-50 border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="glass-card rounded-3xl p-16 text-center space-y-2">
          <Loader2 className="w-8 h-8 animate-spin text-teal-600 mx-auto" />
          <div className="text-xs text-slate-500">
            กำลังรวบรวมสถิติทุกห้องเรียน ป.1–ป.6...
          </div>
        </div>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="glass-card rounded-3xl p-5 border border-white/80">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                <span>นักเรียนกำลังเรียนทั้งหมด</span>
                <Users className="w-4 h-4 text-teal-600" />
              </div>
              <div className="font-display font-bold text-2xl sm:text-3xl text-slate-800 mt-1">
                {schoolTotals.totalStudents} <span className="text-sm font-normal text-slate-500">คน</span>
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                ชาย {schoolTotals.totalMale} · หญิง {schoolTotals.totalFemale} ({roomMetrics.length} ห้อง)
              </div>
            </div>

            <div className="glass-card rounded-3xl p-5 border border-white/80">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                <span>GPA เฉลี่ยทั้งโรงเรียน</span>
                <GraduationCap className="w-4 h-4 text-indigo-600" />
              </div>
              <div className="font-display font-bold text-2xl sm:text-3xl text-indigo-700 mt-1">
                {schoolTotals.schoolAvgGpa !== null
                  ? schoolTotals.schoolAvgGpa.toFixed(2)
                  : "-"}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                คำนวณถ่วงน้ำหนักตามชั่วโมงเรียน
              </div>
            </div>

            <div className="glass-card rounded-3xl p-5 border border-white/80">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                <span>อัตราการมาเรียนเฉลี่ย</span>
                <TrendingUp className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="font-display font-bold text-2xl sm:text-3xl text-emerald-700 mt-1">
                {schoolTotals.schoolAvgAtt !== null
                  ? `${schoolTotals.schoolAvgAtt}%`
                  : "-"}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                เกณฑ์ขั้นต่ำ สพฐ. ≥ 80%
              </div>
            </div>

            <div className="glass-card rounded-3xl p-5 border border-white/80">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                <span>นักเรียนกลุ่มเสี่ยง</span>
                <AlertTriangle className="w-4 h-4 text-amber-600" />
              </div>
              <div className="font-display font-bold text-2xl sm:text-3xl text-amber-700 mt-1">
                {schoolTotals.riskCount} <span className="text-sm font-normal text-slate-500">คน</span>
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                ติด 0/ร/มส หรือเวลาเรียนต่ำกว่า 80%
              </div>
            </div>
          </div>

          {/* Charts */}
          {chartData.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="glass-card rounded-3xl p-5 border border-white/80">
                <h2 className="font-display font-bold text-sm text-slate-800 mb-3">
                  เปรียบเทียบความคืบหน้าการกรอกคะแนน & การมาเรียนรายห้อง (%)
                </h2>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar
                        dataKey="ความคืบหน้าคะแนน"
                        fill="#0d9488"
                        radius={[6, 6, 0, 0]}
                      />
                      <Bar
                        dataKey="มาเรียน"
                        fill="#0284c7"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="glass-card rounded-3xl p-5 border border-white/80">
                <h2 className="font-display font-bold text-sm text-slate-800 mb-3">
                  เปรียบเทียบ GPA เฉลี่ยรายห้อง (เต็ม 4.00)
                </h2>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 4]} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="GPA" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {/* Classroom Comparison Table */}
          <div className="glass-card rounded-3xl p-5 border border-white/80 space-y-3">
            <h2 className="font-display font-bold text-base text-slate-800">
              ตารางเปรียบเทียบสถานะทุกห้องเรียน (ป.1–ป.6)
            </h2>
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white/80">
              <table className="w-full text-xs text-slate-700 border-collapse">
                <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3 text-left">ห้องเรียน</th>
                    <th className="py-2.5 px-3 text-left">ครูประจำชั้น</th>
                    <th className="py-2.5 px-3 text-center">นักเรียน (ช/ญ)</th>
                    <th className="py-2.5 px-3 text-center">รายวิชา</th>
                    <th className="py-2.5 px-3 text-center">ความคืบหน้าคะแนน</th>
                    <th className="py-2.5 px-3 text-center">GPA เฉลี่ย</th>
                    <th className="py-2.5 px-3 text-center">มาเรียนเฉลี่ย</th>
                    <th className="py-2.5 px-3 text-center">กลุ่มเสี่ยง</th>
                    <th className="py-2.5 px-3 text-center">ดูรายละเอียด</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {roomMetrics.map((r) => (
                    <tr key={r.classroom.id} className="hover:bg-teal-50/40">
                      <td className="py-2.5 px-3 font-bold text-slate-800">
                        ชั้น {r.roomLabel}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {formatThaiOfficialName(r.classroom.homeroom_teacher_1_name, "-")}
                      </td>
                      <td className="py-2.5 px-3 text-center font-semibold">
                        {r.activeStudents}{" "}
                        <span className="text-[10px] text-slate-400">
                          ({r.maleCount}/{r.femaleCount})
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center">{r.subjectCount}</td>
                      <td className="py-2.5 px-3 text-center">
                        <div className="inline-flex items-center gap-2">
                          <div className="w-16 h-2 rounded-full bg-slate-200 overflow-hidden">
                            <div
                              className="h-full bg-teal-600 rounded-full"
                              style={{ width: `${r.gradingProgressPercent}%` }}
                            />
                          </div>
                          <span className="font-bold">
                            {r.gradingProgressPercent}%
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center font-bold text-indigo-700">
                        {r.avgGpa !== null ? r.avgGpa.toFixed(2) : "-"}
                      </td>
                      <td className="py-2.5 px-3 text-center font-bold text-emerald-700">
                        {r.avgAttendancePercent !== null
                          ? `${r.avgAttendancePercent}%`
                          : "-"}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        {r.atRiskGradeStudents + r.atRiskAttendanceStudents > 0 ? (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[11px]">
                            เกรด {r.atRiskGradeStudents} · เวลา{" "}
                            {r.atRiskAttendanceStudents}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-bold text-[11px]">
                            ปกติ
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <Link
                          href="/summary"
                          onClick={() => setSelectedClassroomId(r.classroom.id)}
                          className="text-teal-700 hover:text-teal-900 font-bold underline"
                        >
                          เปิดห้องนี้
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* School-wide Early Warning Students */}
          <div className="glass-card rounded-3xl p-5 border border-white/80 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <h2 className="font-display font-bold text-base text-slate-800">
                  รายชื่อนักเรียนกลุ่มเสี่ยงทั้งโรงเรียน ({riskStudents.length} คน)
                </h2>
              </div>
              <Link
                href="/remedial"
                className="text-xs font-bold text-teal-700 hover:underline"
              >
                ไปหน้าบันทึกการซ่อมเสริม →
              </Link>
            </div>

            {riskStudents.length === 0 ? (
              <div className="p-6 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-center text-xs font-semibold text-emerald-800">
                ไม่พบนักเรียนที่ติด 0 / ร / มส หรือมีเวลาเรียนต่ำกว่า 80% ในขณะนี้
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white/80">
                <table className="w-full text-xs text-slate-700 border-collapse">
                  <thead className="bg-amber-50/80 text-slate-700 font-bold border-b border-amber-200">
                    <tr>
                      <th className="py-2 px-3 text-left">ห้อง</th>
                      <th className="py-2 px-3 text-left">ชื่อ - นามสกุล</th>
                      <th className="py-2 px-3 text-center">GPA</th>
                      <th className="py-2 px-3 text-center">เวลาเรียน</th>
                      <th className="py-2 px-3 text-left">ประเด็นที่ต้องติดตาม</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {riskStudents.map((r) => (
                      <tr key={r.student.id} className="hover:bg-amber-50/40">
                        <td className="py-2 px-3 font-bold">{r.roomLabel}</td>
                        <td className="py-2 px-3 font-semibold text-slate-800">
                          {r.student.prefix}
                          {r.student.first_name} {r.student.last_name}
                        </td>
                        <td className="py-2 px-3 text-center font-bold">
                          {r.gpa !== null ? r.gpa.toFixed(2) : "-"}
                        </td>
                        <td className="py-2 px-3 text-center font-bold">
                          <span
                            className={
                              r.isMsRisk ? "text-red-600" : "text-slate-700"
                            }
                          >
                            {r.attendancePercent !== null
                              ? `${r.attendancePercent.toFixed(1)}%`
                              : "-"}
                          </span>
                        </td>
                        <td className="py-2 px-3">
                          <div className="flex flex-wrap gap-1">
                            {r.isMsRisk && (
                              <span className="px-2 py-0.5 rounded bg-red-100 text-red-700 font-bold text-[10px]">
                                เวลาเรียน &lt; 80% (เสี่ยง มส)
                              </span>
                            )}
                            {r.failedSubjects.map((fs, i) => (
                              <span
                                key={i}
                                className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold text-[10px]"
                              >
                                {fs}
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
