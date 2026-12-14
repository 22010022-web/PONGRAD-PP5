"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import {
  REPORT_GRADE_BUCKETS,
  useClassroomReportData,
} from "@/lib/use-classroom-report-data";
import { useESignatures } from "@/lib/use-e-signatures";
import { formatShortClassroom } from "@/types/database";
import {
  AlertCircle,
  ArrowLeft,
  Loader2,
  Printer,
  RefreshCw,
} from "lucide-react";

export default function ReportCoverPage() {
  const {
    activeYear,
    classrooms,
    selectedClassroom,
    selectedClassroomId,
    setSelectedClassroomId,
    students,
    subjectGradeStats,
    loading,
    errorMsg,
    reload,
  } = useClassroomReportData();
  const { signatures } = useESignatures();
  const teacher1Sig = selectedClassroom
    ? signatures[`classroom:${selectedClassroom.id}:teacher1`]
    : undefined;
  const teacher2Sig = selectedClassroom
    ? signatures[`classroom:${selectedClassroom.id}:teacher2`]
    : undefined;
  const academicSig = signatures["academic_head"];
  const directorSig = signatures["director"];

  const studentCounts = useMemo(() => {
    const active = students.filter((s) => s.status === "active");
    const male = active.filter((s) => s.gender === "ชาย").length;
    const female = active.filter((s) => s.gender === "หญิง").length;
    return { total: active.length, male, female };
  }, [students]);

  const grandTotals = useMemo(() => {
    const sums: Record<string, number> = {};
    REPORT_GRADE_BUCKETS.forEach((b) => {
      sums[b] = 0;
    });
    let totalAll = 0;
    subjectGradeStats.forEach((row) => {
      REPORT_GRADE_BUCKETS.forEach((b) => {
        sums[b] += row.counts[b];
      });
      totalAll += row.totalStudents;
    });
    return { sums, totalAll };
  }, [subjectGradeStats]);

  const homeroomTeacherText = [
    selectedClassroom?.homeroom_teacher_1_name,
    selectedClassroom?.homeroom_teacher_2_name,
  ]
    .filter(Boolean)
    .join(" / ");

  return (
    <div className="space-y-6">
      {/* Toolbar (hidden on print) */}
      <div className="glass-panel rounded-3xl p-5 border border-white/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4 print:hidden">
        <div className="flex items-start gap-3">
          <Link
            href="/reports"
            className="p-2.5 rounded-xl bg-white/80 hover:bg-white border border-slate-200 text-slate-600 hover:text-slate-900 transition-colors shrink-0"
            title="กลับหน้าศูนย์ออกรายงาน"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="font-display font-bold text-lg sm:text-xl text-slate-800">
              หน้าปก ปพ.5 และสรุปสถิติผลการเรียน
            </h1>
            <p className="text-xs text-slate-600 mt-0.5">
              ชั้น {formatShortClassroom(selectedClassroom)} · ปีการศึกษา{" "}
              {activeYear.year_be} · เอกสารมาตรฐาน A4
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedClassroomId}
            onChange={(e) => setSelectedClassroomId(e.target.value)}
            className="px-3 py-2 rounded-xl text-xs font-bold text-teal-900 glass-input"
          >
            {classrooms.map((c) => (
              <option key={c.id} value={c.id}>
                {c.grade_level} ห้อง {c.room_number}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={reload}
            disabled={loading}
            className="px-3.5 py-2 rounded-xl bg-white/80 hover:bg-white border border-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>รีเฟรช</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-teal-600 to-indigo-600 text-white text-xs sm:text-sm font-bold shadow-md hover:shadow-lg transition-all flex items-center gap-2"
          >
            <Printer className="w-4 h-4" />
            <span>สั่งพิมพ์ ปพ.5 (PDF / A4)</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-2xl border bg-red-50 border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2 print:hidden">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="glass-card rounded-3xl p-16 text-center print:hidden">
          <Loader2 className="w-7 h-7 animate-spin text-teal-600 mx-auto" />
        </div>
      ) : (
        <article className="a4-sheet space-y-5 text-[13px] leading-relaxed">
          {/* Official Header */}
          <div className="text-center space-y-1 border-b-2 border-slate-800 pb-4">
            <div className="inline-block px-3 py-0.5 border border-slate-800 text-[11px] font-bold tracking-wider mb-1">
              ปพ.5
            </div>
            <h2 className="text-[18px] font-bold text-slate-900">
              แบบบันทึกผลการเรียนประจำรายวิชา ระดับประถมศึกษา
            </h2>
            <p className="text-[15px] font-bold text-slate-900">
              {activeYear.school_name}
            </p>
            <p className="text-[12px] text-slate-700">
              {activeYear.district_name}
            </p>
            <p className="text-[12px] text-slate-700">
              ที่อยู่: {activeYear.address}
            </p>
          </div>

          {/* Classroom Metadata Box */}
          <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 px-4 py-3 border border-slate-800 bg-slate-50/70 text-[12.5px]">
            <div>
              <span className="font-bold">ระดับชั้น / ห้อง:</span>{" "}
              {selectedClassroom
                ? `${selectedClassroom.grade_level} ห้อง ${selectedClassroom.room_number} (${formatShortClassroom(selectedClassroom)})`
                : "-"}
            </div>
            <div>
              <span className="font-bold">ปีการศึกษา:</span>{" "}
              {activeYear.year_be}
            </div>
            <div className="col-span-2">
              <span className="font-bold">ครูประจำชั้น:</span>{" "}
              {homeroomTeacherText || "-"}
            </div>
            <div>
              <span className="font-bold">จำนวนนักเรียน (กำลังเรียน):</span>{" "}
              รวม {studentCounts.total} คน (ชาย {studentCounts.male} คน · หญิง{" "}
              {studentCounts.female} คน)
            </div>
            <div>
              <span className="font-bold">จำนวนรายวิชาทั้งหมด:</span>{" "}
              {subjectGradeStats.length} รายวิชา
            </div>
          </div>

          {/* Summary Table of Subjects & Grade Distribution */}
          <div className="space-y-2">
            <div className="text-[13px] font-bold text-slate-900">
              ตารางสรุปสถิติผลการเรียนรายวิชา (จำนวนนักเรียนที่ได้แต่ละระดับผลการเรียน)
            </div>

            <table className="a4-table text-[11px]">
              <thead>
                <tr className="bg-slate-100 text-slate-900 font-bold">
                  <th rowSpan={2} className="py-1.5 px-1 text-center w-7">
                    ที่
                  </th>
                  <th rowSpan={2} className="py-1.5 px-1.5 text-center w-16">
                    รหัสวิชา
                  </th>
                  <th rowSpan={2} className="py-1.5 px-2 text-left">
                    ชื่อรายวิชา
                  </th>
                  <th rowSpan={2} className="py-1.5 px-1 text-center w-12">
                    ประเภท
                  </th>
                  <th colSpan={12} className="py-1 px-1 text-center">
                    จำนวนนักเรียนที่ได้ระดับผลการเรียน
                  </th>
                  <th rowSpan={2} className="py-1.5 px-1 text-center w-10">
                    รวม
                  </th>
                </tr>
                <tr className="bg-slate-100 text-slate-900 font-bold">
                  {REPORT_GRADE_BUCKETS.map((b) => (
                    <th key={b} className="py-1 px-0.5 text-center w-7">
                      {b}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {subjectGradeStats.length === 0 ? (
                  <tr>
                    <td
                      colSpan={17}
                      className="py-6 text-center text-slate-500"
                    >
                      ยังไม่มีรายวิชาในห้องเรียนนี้
                    </td>
                  </tr>
                ) : (
                  subjectGradeStats.map((row, idx) => (
                    <tr key={row.subject.id}>
                      <td className="py-1 px-1 text-center">{idx + 1}</td>
                      <td className="py-1 px-1.5 text-center font-medium">
                        {row.subject.subject_code}
                      </td>
                      <td className="py-1 px-2 text-left">
                        {row.subject.subject_name}
                      </td>
                      <td className="py-1 px-1 text-center text-[10px]">
                        {row.subject.subject_type}
                      </td>
                      {REPORT_GRADE_BUCKETS.map((b) => (
                        <td
                          key={`${row.subject.id}-${b}`}
                          className="py-1 px-0.5 text-center"
                        >
                          {row.counts[b] > 0 ? row.counts[b] : "-"}
                        </td>
                      ))}
                      <td className="py-1 px-1 text-center font-bold">
                        {row.totalStudents}
                      </td>
                    </tr>
                  ))
                )}

                {subjectGradeStats.length > 0 && (
                  <tr className="bg-slate-100 font-bold">
                    <td colSpan={4} className="py-1.5 px-2 text-center">
                      รวมทั้งสิ้น (ครั้ง / ระดับผลการเรียน)
                    </td>
                    {REPORT_GRADE_BUCKETS.map((b) => (
                      <td key={`sum-${b}`} className="py-1.5 px-0.5 text-center">
                        {grandTotals.sums[b]}
                      </td>
                    ))}
                    <td className="py-1.5 px-1 text-center">
                      {grandTotals.totalAll}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Official Signature Block */}
          <div className="pt-8 a4-avoid-break">
            <div className="grid grid-cols-3 gap-6 text-center text-[12px]">
              {/* Homeroom Teacher */}
              <div className="space-y-1.5">
                {teacher1Sig && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={teacher1Sig.image_data_url}
                    alt="ลายเซ็นครูประจำชั้น"
                    className="h-10 mx-auto object-contain -mb-2"
                  />
                )}
                <div>ลงชื่อ................................................</div>
                <div className="font-semibold">
                  ({selectedClassroom?.homeroom_teacher_1_name || "........................................"})
                </div>
                <div className="text-[11px] text-slate-700">
                  ครูประจำชั้น {formatShortClassroom(selectedClassroom)}
                </div>
                <div className="text-[11px] text-slate-500">
                  วันที่........../................../..........
                </div>
              </div>

              {/* Academic Head */}
              <div className="space-y-1.5">
                {academicSig && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={academicSig.image_data_url}
                    alt="ลายเซ็นหัวหน้าฝ่ายวิชาการ"
                    className="h-10 mx-auto object-contain -mb-2"
                  />
                )}
                <div>ลงชื่อ................................................</div>
                <div className="font-semibold">
                  ({activeYear.academic_head_name || "นางสาวชมพูนุท บุญอากาศ"})
                </div>
                <div className="text-[11px] text-slate-700">
                  หัวหน้างานวัดผล / หัวหน้าฝ่ายวิชาการ
                </div>
                <div className="text-[11px] text-slate-500">
                  วันที่........../................../..........
                </div>
              </div>

              {/* Director */}
              <div className="space-y-1.5">
                {directorSig && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={directorSig.image_data_url}
                    alt="ลายเซ็นผู้อำนวยการ"
                    className="h-10 mx-auto object-contain -mb-2"
                  />
                )}
                <div>ลงชื่อ................................................</div>
                <div className="font-semibold">
                  ({activeYear.director_name || "นางสาวอำพร คงเจริญ"})
                </div>
                <div className="text-[11px] text-slate-700">
                  ผู้อำนวยการ{activeYear.school_name}
                </div>
                <div className="text-[11px] text-slate-500">
                  วันที่........../................../..........
                </div>
              </div>
            </div>

            {selectedClassroom?.homeroom_teacher_2_name && (
              <div className="mt-6 grid grid-cols-3 gap-6 text-center text-[12px]">
                <div className="space-y-1.5">
                  {teacher2Sig && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={teacher2Sig.image_data_url}
                      alt="ลายเซ็นครูประจำชั้นร่วม"
                      className="h-10 mx-auto object-contain -mb-2"
                    />
                  )}
                  <div>ลงชื่อ................................................</div>
                  <div className="font-semibold">
                    ({selectedClassroom.homeroom_teacher_2_name})
                  </div>
                  <div className="text-[11px] text-slate-700">
                    ครูประจำชั้น (ร่วม) {formatShortClassroom(selectedClassroom)}
                  </div>
                </div>
              </div>
            )}
          </div>
        </article>
      )}
    </div>
  );
}
