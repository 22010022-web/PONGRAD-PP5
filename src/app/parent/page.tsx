"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { supabase } from "@/lib/supabase/client";
import { useESignatures } from "@/lib/use-e-signatures";
import ParentQrBadge from "@/components/parent-qr-badge";
import { formatThaiOfficialName } from "@/lib/utils";
import {
  calculateAttendanceSummary,
  calculateCharacteristicsAssessment,
  calculateCompetenciesAssessment,
  calculateReadingWritingAssessment,
  calculateSubjectGrade,
  calculateWeightedGPA,
} from "@/lib/grading";
import {
  AcademicYear,
  AttendanceLog,
  Classroom,
  formatShortClassroom,
  Indicator,
  Student,
  StudentAssessment,
  StudentScore,
  Subject,
  SubjectEnrollment,
} from "@/types/database";
import {
  AlertCircle,
  ArrowLeft,
  Award,
  BookOpen,
  CalendarCheck,
  Check,
  Copy,
  GraduationCap,
  Loader2,
  QrCode,
  Search,
  ShieldCheck,
} from "lucide-react";

interface ParentReportPayload {
  academic_year: AcademicYear;
  classroom: Classroom;
  student: Student;
  subjects: Subject[];
  indicators: Indicator[];
  scores: StudentScore[];
  enrollments: SubjectEnrollment[];
  attendance_logs: AttendanceLog[];
  assessment: StudentAssessment | null;
}

function ParentPortalContent() {
  const searchParams = useSearchParams();
  const { activeYear, isConfigured } = useAuth();
  const { signatures } = useESignatures();
  const schoolLogo = signatures["school_logo"];

  const urlCode = searchParams.get("code") || "";
  const [studentCode, setStudentCode] = useState(urlCode);
  const [verifyToken, setVerifyToken] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [report, setReport] = useState<ParentReportPayload | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const verifyInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (urlCode && verifyInputRef.current) {
      verifyInputRef.current.focus();
    }
  }, [urlCode]);

  const handleCopyParentLink = async () => {
    if (!report) return;
    const url = `${window.location.origin}/parent?code=${encodeURIComponent(
      report.student.student_code
    )}&year=${encodeURIComponent(String(report.academic_year.year_be))}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConfigured) {
      setErrorMsg("ระบบยังไม่ได้เชื่อมต่อฐานข้อมูล Supabase");
      return;
    }
    if (!studentCode.trim() || !verifyToken.trim()) {
      setErrorMsg("กรุณากรอกเลขประจำตัวนักเรียน และวันเกิดหรือนามสกุลให้ครบถ้วน");
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setReport(null);

    try {
      const { data, error } = await supabase.rpc("lookup_student_parent_report", {
        p_student_code: studentCode.trim(),
        p_verify_token: verifyToken.trim(),
      });

      if (error) {
        if (error.message.includes("lookup_student_parent_report")) {
          throw new Error(
            "ยังไม่พบฟังก์ชัน Parent Portal บน Supabase — กรุณารัน supabase/migrations/add_enterprise_addons.sql"
          );
        }
        throw error;
      }

      if (!data) {
        setErrorMsg(
          "ไม่พบข้อมูลนักเรียน หรือวันเกิด/นามสกุลไม่ตรงกับที่ลงทะเบียนไว้"
        );
        return;
      }

      setReport(data as ParentReportPayload);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "ตรวจสอบผลการเรียนไม่สำเร็จ"
      );
    } finally {
      setLoading(false);
    }
  };

  const computed = useMemo(() => {
    if (!report) return null;

    const indBySub = new Map<string, Indicator[]>();
    (report.indicators || []).forEach((ind) => {
      const list = indBySub.get(ind.subject_id) || [];
      list.push(ind);
      indBySub.set(ind.subject_id, list);
    });

    const enrollBySub = new Map<string, SubjectEnrollment>();
    (report.enrollments || []).forEach((en) => {
      enrollBySub.set(en.subject_id, en);
    });

    const subjectRows = (report.subjects || []).map((sub) => {
      const calc = calculateSubjectGrade({
        studentStatus: report.student.status,
        subject: sub,
        indicators: indBySub.get(sub.id) || [],
        scores: report.scores || [],
        enrollment: enrollBySub.get(sub.id) || null,
      });
      return { subject: sub, calc };
    });

    const gpa = calculateWeightedGPA(
      subjectRows.map((r) => ({
        grade: r.calc.grade,
        hours_per_year: r.subject.hours_per_year,
      }))
    );

    const logs = report.attendance_logs || [];
    const sickCount = logs.filter((l) => l.status === "ป").length;
    const leaveCount = logs.filter((l) => l.status === "ล").length;
    const absentCount = logs.filter((l) => l.status === "ข").length;
    const attendance = calculateAttendanceSummary({
      term1Days: report.academic_year.term1_days,
      term2Days: report.academic_year.term2_days,
      sickCount,
      leaveCount,
      absentCount,
    });

    const characteristics = calculateCharacteristicsAssessment(
      report.assessment?.characteristics,
      report.student.status
    );
    const readingWriting = calculateReadingWritingAssessment(
      report.assessment?.reading_writing,
      report.student.status
    );
    const competencies = calculateCompetenciesAssessment(
      report.assessment?.competencies,
      report.student.status
    );

    return {
      subjectRows,
      gpa,
      attendance: { ...attendance, sickCount, leaveCount, absentCount },
      characteristics,
      readingWriting,
      competencies,
    };
  }, [report]);

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">
      {/* Top School Banner */}
      <div className="glass-panel rounded-3xl p-6 border border-white/80 text-center space-y-2">
        {schoolLogo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={schoolLogo.image_data_url}
            alt="ตราประจำโรงเรียน"
            className="w-16 h-16 mx-auto object-contain"
          />
        ) : (
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-teal-600 via-sky-600 to-indigo-600 text-white flex items-center justify-center mx-auto shadow-md">
            <GraduationCap className="w-8 h-8" />
          </div>
        )}
        <h1 className="font-display font-bold text-xl sm:text-2xl text-slate-800">
          ระบบตรวจสอบผลการเรียนสำหรับผู้ปกครอง
        </h1>
        <p className="text-xs sm:text-sm text-teal-800 font-semibold">
          {report?.academic_year.school_name || activeYear.school_name}
        </p>
        <p className="text-[11px] text-slate-500">
          ดูผลการเรียนรายวิชา เกรดเฉลี่ย (GPA) เวลาเรียน และผลประเมิน 3 ด้าน (อ่านอย่างเดียว)
        </p>
      </div>

      {/* Verification Form */}
      <form
        onSubmit={handleLookup}
        className="glass-card rounded-3xl p-6 border border-white/80 space-y-4"
      >
        {urlCode && !report && (
          <div className="p-3 rounded-2xl bg-teal-50 border border-teal-200 text-teal-800 text-xs font-semibold flex items-center gap-2">
            <QrCode className="w-4 h-4 shrink-0 text-teal-600" />
            <span>
              อ่านรหัสนักเรียน <strong>{urlCode}</strong> จาก QR Code แล้ว — กรุณากรอกนามสกุลหรือวันเกิดของนักเรียนเพื่อยืนยันตัวตน
            </span>
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1.5">
              เลขประจำตัวนักเรียน
            </label>
            <input
              type="text"
              required
              value={studentCode}
              onChange={(e) => setStudentCode(e.target.value)}
              placeholder="เช่น 66001"
              className="w-full px-3.5 py-2.5 rounded-xl font-bold glass-input"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1.5">
              นามสกุลนักเรียน หรือ วันเกิด (ค.ศ. YYYY-MM-DD)
            </label>
            <input
              ref={verifyInputRef}
              type="text"
              required
              value={verifyToken}
              onChange={(e) => setVerifyToken(e.target.value)}
              placeholder="เช่น ใจดี หรือ 2015-05-12"
              className="w-full px-3.5 py-2.5 rounded-xl font-bold glass-input"
            />
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="text-xs font-bold text-slate-500 hover:text-teal-700 inline-flex items-center gap-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>กลับหน้าระบบครู</span>
          </Link>

          <button
            type="submit"
            disabled={loading}
            className="px-6 py-2.5 rounded-2xl bg-gradient-to-r from-teal-600 to-indigo-600 text-white text-xs sm:text-sm font-bold shadow-md hover:shadow-lg flex items-center gap-2 disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Search className="w-4 h-4" />
            )}
            <span>ตรวจสอบผลการเรียน</span>
          </button>
        </div>
      </form>

      {/* Read-Only Student Report */}
      {report && computed && (
        <div className="space-y-5">
          {/* Student Profile & Highlights */}
          <div className="glass-card rounded-3xl p-5 border border-white/80 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200/70">
              <div>
                <div className="text-xs font-bold text-teal-700">
                  ชั้น {formatShortClassroom(report.classroom)} · ปีการศึกษา{" "}
                  {report.academic_year.year_be}
                </div>
                <h2 className="font-display font-bold text-lg text-slate-900">
                  {report.student.prefix}
                  {report.student.first_name} {report.student.last_name}
                </h2>
                <div className="text-xs text-slate-500">
                  เลขที่ {report.student.seat_no} · รหัสนักเรียน{" "}
                  {report.student.student_code}
                </div>
                <div className="flex flex-wrap items-center gap-2 mt-1.5">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>ข้อมูลอย่างเป็นทางการ</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyParentLink}
                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-100 hover:bg-teal-50 text-slate-700 hover:text-teal-800 text-[11px] font-bold transition-colors"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span className="text-emerald-700">คัดลอกลิงก์แล้ว</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>คัดลอกลิงก์ดูผลการเรียน</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
              <ParentQrBadge
                studentCode={report.student.student_code}
                yearBe={report.academic_year.year_be}
                size={60}
                showLabel={true}
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div className="p-3 rounded-2xl bg-indigo-50/80 border border-indigo-200/70">
                <div className="text-[11px] text-indigo-700 font-semibold">
                  เกรดเฉลี่ย (GPA)
                </div>
                <div className="font-display font-extrabold text-xl text-indigo-900">
                  {computed.gpa.toFixed(2)}
                </div>
              </div>

              <div
                className={`p-3 rounded-2xl border ${
                  computed.attendance.isRiskMs
                    ? "bg-amber-50 border-amber-200 text-amber-900"
                    : "bg-emerald-50/80 border-emerald-200/70 text-emerald-900"
                }`}
              >
                <div className="text-[11px] font-semibold opacity-80">
                  ร้อยละการมาเรียน
                </div>
                <div className="font-display font-extrabold text-xl">
                  {computed.attendance.percentage.toFixed(1)}%
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-sky-50/80 border border-sky-200/70">
                <div className="text-[11px] text-sky-700 font-semibold">
                  มาเรียน / วันเต็ม
                </div>
                <div className="font-display font-extrabold text-lg text-sky-900">
                  {computed.attendance.attendedDays}/
                  {computed.attendance.totalDays}
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                <div className="text-[11px] text-slate-600 font-semibold">
                  ป่วย / ลา / ขาด
                </div>
                <div className="font-display font-bold text-sm text-slate-800 mt-1">
                  {computed.attendance.sickCount} /{" "}
                  {computed.attendance.leaveCount} /{" "}
                  {computed.attendance.absentCount}
                </div>
              </div>
            </div>
          </div>

          {/* 3 Assessments Card */}
          <div className="glass-card rounded-3xl p-5 border border-white/80 space-y-3">
            <h3 className="font-display font-bold text-sm text-slate-800 flex items-center gap-2">
              <Award className="w-4 h-4 text-teal-600" />
              <span>ผลการประเมินคุณลักษณะ อ่านคิดวิเคราะห์ และสมรรถนะ</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-2xl bg-white/80 border border-slate-200/80 flex items-center justify-between">
                <span className="font-semibold text-slate-700">
                  คุณลักษณะฯ (8 ข้อ)
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-teal-100 text-teal-800 font-bold">
                  {computed.characteristics.code === "-"
                    ? "-"
                    : `${computed.characteristics.code} (${computed.characteristics.label})`}
                </span>
              </div>
              <div className="p-3 rounded-2xl bg-white/80 border border-slate-200/80 flex items-center justify-between">
                <span className="font-semibold text-slate-700">
                  อ่าน คิดวิเคราะห์ เขียน
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-800 font-bold">
                  {computed.readingWriting.overall.code === "-"
                    ? "-"
                    : `${computed.readingWriting.overall.code} (${computed.readingWriting.overall.label})`}
                </span>
              </div>
              <div className="p-3 rounded-2xl bg-white/80 border border-slate-200/80 flex items-center justify-between">
                <span className="font-semibold text-slate-700">
                  สมรรถนะสำคัญ (5 ด้าน)
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800 font-bold">
                  {computed.competencies.overall.code === "-"
                    ? "-"
                    : `${computed.competencies.overall.code} (${computed.competencies.overall.label})`}
                </span>
              </div>
            </div>
          </div>

          {/* Subject Grades Table */}
          <div className="glass-card rounded-3xl p-5 border border-white/80 space-y-3">
            <h3 className="font-display font-bold text-sm text-slate-800 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-teal-600" />
              <span>ผลการเรียนรายวิชา ({computed.subjectRows.length} วิชา)</span>
            </h3>
            <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white/85">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 font-bold text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3">รายวิชา</th>
                    <th className="py-2.5 px-2 text-center">ท.1</th>
                    <th className="py-2.5 px-2 text-center">ท.2</th>
                    <th className="py-2.5 px-2 text-center">รวม</th>
                    <th className="py-2.5 px-3 text-center">เกรด</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {computed.subjectRows.map(({ subject, calc }) => {
                    const isActivity = subject.subject_type === "กิจกรรม";
                    const isWarning =
                      calc.grade === "0" ||
                      calc.grade === "ร" ||
                      calc.grade === "มส" ||
                      calc.grade === "มผ";
                    return (
                      <tr key={subject.id}>
                        <td className="py-2 px-3">
                          <div className="font-bold text-slate-900">
                            {subject.subject_code} {subject.subject_name}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {subject.subject_type} · {subject.hours_per_year} ชม.
                          </div>
                        </td>
                        <td className="py-2 px-2 text-center">
                          {isActivity ? "-" : calc.term1.termTotal}
                        </td>
                        <td className="py-2 px-2 text-center">
                          {isActivity ? "-" : calc.term2.termTotal}
                        </td>
                        <td className="py-2 px-2 text-center font-bold">
                          {isActivity ? "-" : calc.yearTotal}
                        </td>
                        <td className="py-2 px-3 text-center">
                          <span
                            className={`inline-block min-w-[32px] px-2 py-0.5 rounded-full font-bold text-[11px] ${
                              isWarning
                                ? "bg-red-100 text-red-700"
                                : "bg-teal-100 text-teal-800"
                            }`}
                          >
                            {calc.grade}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 pt-1">
              <CalendarCheck className="w-3.5 h-3.5 text-teal-600" />
              <span>
                ครูประจำชั้น: {formatThaiOfficialName(report.classroom.homeroom_teacher_1_name, "-")}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ParentPortalPage() {
  return (
    <Suspense
      fallback={
        <div className="p-16 text-center">
          <Loader2 className="w-7 h-7 animate-spin text-teal-600 mx-auto" />
        </div>
      }
    >
      <ParentPortalContent />
    </Suspense>
  );
}
