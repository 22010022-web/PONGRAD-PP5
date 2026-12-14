"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { supabase } from "@/lib/supabase/client";
import { useClassroomReportData } from "@/lib/use-classroom-report-data";
import { formatShortClassroom } from "@/types/database";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  Lock,
  Unlock,
  Wrench,
} from "lucide-react";

export default function AcademicMonitorPanel() {
  const {
    activeYear,
    profile,
    isConfigured,
    refreshAcademicContext,
  } = useAuth();
  const {
    selectedClassroom,
    subjects,
    records,
    loading,
  } = useClassroomReportData();

  const [togglingLock, setTogglingLock] = useState(false);
  const [lockNote, setLockNote] = useState(
    activeYear.grading_locked_note || "ปิดระบบส่งเกรดประจำปีการศึกษา"
  );
  const [lockMsg, setLockMsg] = useState<string | null>(null);

  const canManageLock =
    !profile ||
    profile.role === "admin" ||
    profile.role === "director" ||
    profile.role === "academic_head";

  const isLocked = Boolean(activeYear.is_grading_locked);

  const handleToggleLock = async () => {
    if (!isConfigured) return;
    const nextLocked = !isLocked;
    setTogglingLock(true);
    setLockMsg(null);
    try {
      const { error } = await supabase
        .from("academic_years")
        .update({
          is_grading_locked: nextLocked,
          grading_locked_note: nextLocked ? lockNote.trim() || null : null,
        })
        .eq("id", activeYear.id);

      if (error) throw error;
      await refreshAcademicContext();
      setLockMsg(
        nextLocked
          ? "ล็อกช่วงเวลาการแก้ไขคะแนนเรียบร้อยแล้ว"
          : "ปลดล็อกให้ครูแก้ไขคะแนนได้ตามปกติแล้ว"
      );
      setTimeout(() => setLockMsg(null), 4000);
    } catch (err: unknown) {
      setLockMsg(
        err instanceof Error
          ? `${err.message} (กรุณารัน supabase/migrations/add_enterprise_addons.sql หากยังไม่ได้อัปเดตฐานข้อมูล)`
          : "เปลี่ยนสถานะล็อกไม่สำเร็จ"
      );
    } finally {
      setTogglingLock(false);
    }
  };

  // 1. Progress per subject (% of active students with non-zero score or resolved grade)
  const subjectProgress = useMemo(() => {
    const activeStudents = records.filter((r) => r.student.status === "active");
    const totalActive = activeStudents.length;

    return subjects.map((sub) => {
      let gradedCount = 0;
      activeStudents.forEach((rec) => {
        const res = rec.bySubject[sub.id];
        if (!res) return;
        const hasScore =
          res.term1.termTotal > 0 ||
          res.term2.termTotal > 0 ||
          res.grade === "ผ" ||
          res.grade === "มผ" ||
          res.grade === "ร" ||
          res.grade === "มส";
        if (hasScore) gradedCount++;
      });

      const percent =
        totalActive > 0 ? Math.round((gradedCount / totalActive) * 100) : 0;

      return {
        subject: sub,
        gradedCount,
        totalActive,
        percent,
      };
    });
  }, [subjects, records]);

  const overallProgress = useMemo(() => {
    if (subjectProgress.length === 0) return 0;
    const sum = subjectProgress.reduce((acc, s) => acc + s.percent, 0);
    return Math.round(sum / subjectProgress.length);
  }, [subjectProgress]);

  // 2. At-Risk Student Alerts (<80% attendance OR grade 0 / ร / มส / มผ)
  const atRiskAlerts = useMemo(() => {
    const attendanceRisk: Array<{
      studentId: string;
      seatNo: number;
      name: string;
      percentage: number;
    }> = [];
    const gradeRisk: Array<{
      studentId: string;
      seatNo: number;
      name: string;
      issues: Array<{ subjectCode: string; subjectId: string; grade: string }>;
    }> = [];

    records.forEach((rec) => {
      if (rec.student.status !== "active") return;
      const fullName = `${rec.student.prefix}${rec.student.first_name} ${rec.student.last_name}`;

      if (rec.attendance.isRiskMs) {
        attendanceRisk.push({
          studentId: rec.student.id,
          seatNo: rec.student.seat_no,
          name: fullName,
          percentage: rec.attendance.percentage,
        });
      }

      const issues: Array<{
        subjectCode: string;
        subjectId: string;
        grade: string;
      }> = [];
      subjects.forEach((sub) => {
        const g = rec.bySubject[sub.id]?.grade;
        if (g === "0" || g === "ร" || g === "มส" || g === "มผ") {
          issues.push({
            subjectCode: sub.subject_code,
            subjectId: sub.id,
            grade: g,
          });
        }
      });

      if (issues.length > 0) {
        gradeRisk.push({
          studentId: rec.student.id,
          seatNo: rec.student.seat_no,
          name: fullName,
          issues,
        });
      }
    });

    return { attendanceRisk, gradeRisk };
  }, [records, subjects]);

  return (
    <div className="space-y-6">
      {/* Lock Grading Period Bar */}
      <div
        className={`rounded-3xl p-5 border flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
          isLocked
            ? "bg-rose-50/90 border-rose-200"
            : "glass-card border-white/80"
        }`}
      >
        <div className="flex items-start gap-3">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
              isLocked
                ? "bg-rose-600 text-white"
                : "bg-emerald-100 text-emerald-700"
            }`}
          >
            {isLocked ? (
              <Lock className="w-5 h-5" />
            ) : (
              <Unlock className="w-5 h-5" />
            )}
          </div>
          <div>
            <div className="font-display font-bold text-sm sm:text-base text-slate-800">
              สถานะช่วงเวลาการกรอกคะแนน (ปีการศึกษา {activeYear.year_be}):{" "}
              <span className={isLocked ? "text-rose-700" : "text-emerald-700"}>
                {isLocked ? "ล็อกการแก้ไขคะแนนแล้ว" : "เปิดให้ครูกรอก/แก้ไขคะแนนได้"}
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              ฝ่ายวิชาการและผู้อำนวยการสามารถล็อกไม่ให้แก้ไขคะแนนย้อนหลังได้เมื่อพ้นกำหนดส่งเกรด และปลดล็อกเฉพาะกรณีขอแก้คะแนน
            </p>
            {lockMsg && (
              <div className="text-xs font-bold text-teal-800 mt-1">
                {lockMsg}
              </div>
            )}
          </div>
        </div>

        {canManageLock && (
          <div className="flex flex-wrap items-center gap-2">
            {!isLocked && (
              <input
                type="text"
                value={lockNote}
                onChange={(e) => setLockNote(e.target.value)}
                placeholder="หมายเหตุการล็อก..."
                className="px-3 py-2 rounded-xl text-xs glass-input w-52"
              />
            )}
            <button
              type="button"
              disabled={togglingLock}
              onClick={handleToggleLock}
              className={`px-4 py-2.5 rounded-2xl text-xs font-bold shadow-sm flex items-center gap-1.5 transition-all disabled:opacity-50 ${
                isLocked
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                  : "bg-rose-600 hover:bg-rose-700 text-white"
              }`}
            >
              {togglingLock ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isLocked ? (
                <Unlock className="w-4 h-4" />
              ) : (
                <Lock className="w-4 h-4" />
              )}
              <span>{isLocked ? "ปลดล็อกการแก้คะแนน" : "ล็อกช่วงเวลาส่งเกรด"}</span>
            </button>
          </div>
        )}
      </div>

      {/* 2-Column Grid: Progress Dashboard & At-Risk Student Alerts */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Progress Dashboard */}
        <div className="xl:col-span-7 glass-card rounded-3xl p-5 border border-white/80 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-base text-slate-800 flex items-center gap-2">
                <ClipboardCheck className="w-5 h-5 text-teal-600" />
                <span>
                  ติดตามความคืบหน้าการกรอกคะแนน (ชั้น{" "}
                  {formatShortClassroom(selectedClassroom)})
                </span>
              </h2>
              <p className="text-xs text-slate-500">
                ความคืบหน้าเฉลี่ยทั้งห้อง{" "}
                <strong className="text-teal-700">{overallProgress}%</strong>
              </p>
            </div>
            <Link
              href="/scores"
              className="text-xs font-bold text-teal-700 hover:underline"
            >
              ไปหน้ากรอกคะแนน →
            </Link>
          </div>

          {loading ? (
            <div className="py-10 text-center">
              <Loader2 className="w-6 h-6 animate-spin text-teal-600 mx-auto" />
            </div>
          ) : subjectProgress.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              ยังไม่มีรายวิชาในห้องเรียนที่เลือก
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
              {subjectProgress.map((item) => (
                <Link
                  key={item.subject.id}
                  href={`/scores/${item.subject.id}`}
                  className="block p-3 rounded-2xl bg-white/75 hover:bg-white border border-slate-200/70 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                    <div className="min-w-0">
                      <span className="font-bold text-slate-800">
                        {item.subject.subject_code} {item.subject.subject_name}
                      </span>
                      {item.subject.teacher_name && (
                        <span className="ml-2 text-[11px] text-slate-500">
                          ({item.subject.teacher_name})
                        </span>
                      )}
                    </div>
                    <span
                      className={`font-bold shrink-0 ${
                        item.percent === 100
                          ? "text-emerald-700"
                          : item.percent > 0
                            ? "text-sky-700"
                            : "text-slate-400"
                      }`}
                    >
                      {item.percent}% ({item.gradedCount}/{item.totalActive})
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        item.percent === 100
                          ? "bg-emerald-500"
                          : item.percent >= 50
                            ? "bg-sky-500"
                            : "bg-amber-400"
                      }`}
                      style={{ width: `${item.percent}%` }}
                    />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* At-Risk Alerts */}
        <div className="xl:col-span-5 glass-card rounded-3xl p-5 border border-white/80 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display font-bold text-base text-slate-800 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-rose-600" />
              <span>แจ้งเตือนนักเรียนกลุ่มเสี่ยง</span>
            </h2>
            <Link
              href="/remedial"
              className="px-3 py-1 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-bold inline-flex items-center gap-1"
            >
              <Wrench className="w-3 h-3" />
              <span>บันทึกซ่อมเสริม</span>
            </Link>
          </div>

          {loading ? (
            <div className="py-10 text-center">
              <Loader2 className="w-6 h-6 animate-spin text-teal-600 mx-auto" />
            </div>
          ) : atRiskAlerts.attendanceRisk.length === 0 &&
            atRiskAlerts.gradeRisk.length === 0 ? (
            <div className="py-10 text-center space-y-2 text-xs text-emerald-700">
              <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-500" />
              <div className="font-bold">
                ไม่พบนักเรียนกลุ่มเสี่ยงในห้อง {formatShortClassroom(selectedClassroom)}
              </div>
              <div className="text-slate-500">
                ทุกคนมีเวลาเรียน ≥ 80% และไม่มีเกรด 0 / ร / มส
              </div>
            </div>
          ) : (
            <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
              {/* Attendance < 80% */}
              {atRiskAlerts.attendanceRisk.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-amber-800 uppercase">
                    เวลาเรียนต่ำกว่า 80% — เสี่ยง มส ({atRiskAlerts.attendanceRisk.length} คน)
                  </div>
                  {atRiskAlerts.attendanceRisk.map((st) => (
                    <div
                      key={`att-${st.studentId}`}
                      className="p-2.5 rounded-xl bg-amber-50/90 border border-amber-200 flex items-center justify-between text-xs"
                    >
                      <span className="font-bold text-slate-800">
                        เลขที่ {st.seatNo} {st.name}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-amber-200 text-amber-900 font-bold text-[11px]">
                        มาเรียน {st.percentage.toFixed(1)}%
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Grade 0 / ร / มส / มผ */}
              {atRiskAlerts.gradeRisk.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-rose-800 uppercase">
                    นักเรียนติด 0 / ร / มส / มผ ({atRiskAlerts.gradeRisk.length} คน)
                  </div>
                  {atRiskAlerts.gradeRisk.map((st) => (
                    <div
                      key={`gr-${st.studentId}`}
                      className="p-2.5 rounded-xl bg-rose-50/90 border border-rose-200 space-y-1.5 text-xs"
                    >
                      <div className="font-bold text-slate-800">
                        เลขที่ {st.seatNo} {st.name}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {st.issues.map((iss) => (
                          <Link
                            key={`${st.studentId}-${iss.subjectId}`}
                            href={`/scores/${iss.subjectId}`}
                            className="px-2 py-0.5 rounded-md bg-white border border-rose-200 text-rose-700 text-[10px] font-bold hover:bg-rose-100"
                          >
                            {iss.subjectCode}: {iss.grade}
                          </Link>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
