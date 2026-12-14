"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import {
  REPORT_GRADE_BUCKETS,
  useClassroomReportData,
} from "@/lib/use-classroom-report-data";
import { useESignatures } from "@/lib/use-e-signatures";
import { formatFullClassroom, formatShortClassroom } from "@/types/database";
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
  const schoolLogo = signatures["school_logo"];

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
    .join(" และ ");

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
              หน้าปก ปพ.5 และสรุปสถิติผลการเรียน (ฉบับราชการ สพฐ.)
            </h1>
            <p className="text-xs text-slate-600 mt-0.5">
              ชั้น {formatShortClassroom(selectedClassroom)} · ปีการศึกษา{" "}
              {activeYear.year_be} · ขนาด A4 ไร้ส่วนหัว-ท้ายของเบราว์เซอร์
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {classrooms.length > 1 && (
            <select
              value={selectedClassroomId}
              onChange={(e) => setSelectedClassroomId(e.target.value)}
              className="px-3 py-2 rounded-xl text-xs font-bold text-teal-900 glass-input"
            >
              {classrooms.map((c) => (
                <option key={c.id} value={c.id}>
                  {formatFullClassroom(c)}
                </option>
              ))}
            </select>
          )}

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
            <span>สั่งพิมพ์ ปพ.5 (A4)</span>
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
        <article className="a4-sheet text-[13px] leading-relaxed text-black">
          {/* Top-right Official Document Code */}
          <div className="flex justify-end mb-1">
            <div className="border border-black px-3 py-0.5 text-[13px] font-bold tracking-wide">
              ปพ.5
            </div>
          </div>

          {/* Official Ministry of Education / OBEC Header */}
          <div className="text-center space-y-0.5 pb-3 border-b-2 border-black">
            {schoolLogo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={schoolLogo.image_data_url}
                alt="ตราประจำโรงเรียน"
                className="h-16 w-16 mx-auto object-contain mb-1.5"
              />
            )}
            <h2 className="text-[18px] font-bold text-black">
              แบบบันทึกผลการพัฒนาคุณภาพผู้เรียน (ปพ.5)
            </h2>
            <p className="text-[13px] font-semibold">
              ระดับประถมศึกษา ตามหลักสูตรแกนกลางการศึกษาขั้นพื้นฐาน พุทธศักราช ๒๕๕๑
            </p>
            <p className="text-[15px] font-bold pt-1">
              {activeYear.school_name}
            </p>
            <p className="text-[12.5px]">
              {activeYear.district_name} · สำนักงานคณะกรรมการการศึกษาขั้นพื้นฐาน
            </p>
            <p className="text-[12px]">
              ที่อยู่ {activeYear.address}
            </p>
          </div>

          {/* Formal Metadata Section (Clean Government Form Style) */}
          <div className="mt-3 mb-4 space-y-1.5 text-[13px]">
            <div className="flex flex-wrap justify-between gap-2">
              <div>
                <span className="font-bold">ระดับชั้น</span>{" "}
                <span className="inline-block min-w-[140px] border-b border-dotted border-black px-2 text-center font-semibold">
                  {selectedClassroom
                    ? formatFullClassroom(selectedClassroom)
                    : "-"}
                </span>
              </div>
              <div>
                <span className="font-bold">ปีการศึกษา</span>{" "}
                <span className="inline-block min-w-[70px] border-b border-dotted border-black px-2 text-center font-semibold">
                  {activeYear.year_be}
                </span>
              </div>
              <div>
                <span className="font-bold">จำนวนวันเรียนเต็ม</span>{" "}
                <span className="inline-block min-w-[55px] border-b border-dotted border-black px-2 text-center font-semibold">
                  {activeYear.term1_days + activeYear.term2_days}
                </span>{" "}
                <span>วัน</span>
              </div>
            </div>

            <div className="flex flex-wrap justify-between gap-2">
              <div>
                <span className="font-bold">ครูประจำชั้น</span>{" "}
                <span className="inline-block min-w-[230px] border-b border-dotted border-black px-2 font-semibold">
                  {homeroomTeacherText || "-"}
                </span>
              </div>
              <div>
                <span className="font-bold">จำนวนนักเรียนทั้งหมด</span>{" "}
                <span className="inline-block min-w-[36px] border-b border-dotted border-black px-1 text-center font-semibold">
                  {studentCounts.total}
                </span>{" "}
                <span>คน (ชาย</span>{" "}
                <span className="inline-block min-w-[28px] border-b border-dotted border-black px-1 text-center font-semibold">
                  {studentCounts.male}
                </span>{" "}
                <span>คน หญิง</span>{" "}
                <span className="inline-block min-w-[28px] border-b border-dotted border-black px-1 text-center font-semibold">
                  {studentCounts.female}
                </span>{" "}
                <span>คน)</span>
              </div>
            </div>
          </div>

          {/* Summary Table of Subjects & Grade Distribution */}
          <div className="space-y-1.5">
            <div className="text-[13px] font-bold">
              สรุปผลการเรียนประจำรายวิชา (จำนวนนักเรียนที่ได้แต่ละระดับผลการเรียน)
            </div>

            <table className="a4-table text-[11px]">
              <thead>
                <tr className="font-bold">
                  <th rowSpan={2} className="py-1.5 px-1 text-center w-7">
                    ที่
                  </th>
                  <th rowSpan={2} className="py-1.5 px-1 text-center w-16">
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
                <tr className="font-bold">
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
                    <td colSpan={17} className="py-5 text-center">
                      ยังไม่มีรายวิชาในระดับชั้นนี้
                    </td>
                  </tr>
                ) : (
                  subjectGradeStats.map((row, idx) => (
                    <tr key={row.subject.id}>
                      <td className="py-1 px-1 text-center">{idx + 1}</td>
                      <td className="py-1 px-1 text-center">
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
                  <tr className="font-bold">
                    <td colSpan={4} className="py-1.5 px-2 text-center">
                      รวมจำนวนผลการเรียนทั้งสิ้น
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

          {/* Official Government Approval & Signature Block (Pinned cleanly toward bottom) */}
          <div className="mt-auto pt-8 space-y-6 a4-avoid-break text-[12.5px]">
            {/* Row 1: Homeroom Teacher(s) + Academic Head */}
            <div className="grid grid-cols-2 gap-8 text-center">
              <div className="space-y-1">
                {teacher1Sig && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={teacher1Sig.image_data_url}
                    alt="ลายเซ็นครูประจำชั้น"
                    className="h-10 mx-auto object-contain -mb-2"
                  />
                )}
                <div>ลงชื่อ..................................................................</div>
                <div>
                  ({selectedClassroom?.homeroom_teacher_1_name || "...................................................."})
                </div>
                <div>
                  ครูประจำชั้น {formatShortClassroom(selectedClassroom)}
                </div>
                <div className="text-[11.5px]">
                  วันที่ ........ เดือน ........................... พ.ศ. ............
                </div>

                {selectedClassroom?.homeroom_teacher_2_name && (
                  <div className="pt-4 space-y-1">
                    {teacher2Sig && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={teacher2Sig.image_data_url}
                        alt="ลายเซ็นครูประจำชั้นร่วม"
                        className="h-10 mx-auto object-contain -mb-2"
                      />
                    )}
                    <div>ลงชื่อ..................................................................</div>
                    <div>({selectedClassroom.homeroom_teacher_2_name})</div>
                    <div>
                      ครูประจำชั้น (ร่วม) {formatShortClassroom(selectedClassroom)}
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-1">
                {academicSig && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={academicSig.image_data_url}
                    alt="ลายเซ็นหัวหน้าฝ่ายวิชาการ"
                    className="h-10 mx-auto object-contain -mb-2"
                  />
                )}
                <div>ลงชื่อ..................................................................</div>
                <div>
                  ({activeYear.academic_head_name || "นางสาวชมพูนุท บุญอากาศ"})
                </div>
                <div>หัวหน้างานวัดผลและประเมินผล / หัวหน้าฝ่ายวิชาการ</div>
                <div className="text-[11.5px]">
                  วันที่ ........ เดือน ........................... พ.ศ. ............
                </div>
              </div>
            </div>

            {/* Row 2: Director Formal Approval Box */}
            <div className="border border-black p-4 text-center space-y-2 max-w-[460px] mx-auto">
              <div className="font-bold text-[13px]">
                การอนุมัติผลการเรียนของผู้อำนวยการสถานศึกษา
              </div>
              <div className="flex items-center justify-center gap-10 text-[12.5px]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block w-3.5 h-3.5 border border-black" />
                  อนุมัติผลการเรียน
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block w-3.5 h-3.5 border border-black" />
                  ไม่อนุมัติ (ระบุเหตุผล) ................................
                </span>
              </div>
              <div className="pt-2 space-y-1">
                {directorSig && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={directorSig.image_data_url}
                    alt="ลายเซ็นผู้อำนวยการ"
                    className="h-10 mx-auto object-contain -mb-2"
                  />
                )}
                <div>ลงชื่อ..................................................................</div>
                <div className="font-semibold">
                  ({activeYear.director_name || "นางสาวอำพร คงเจริญ"})
                </div>
                <div>ผู้อำนวยการ{activeYear.school_name}</div>
                <div className="text-[11.5px]">
                  วันที่ ........ เดือน ........................... พ.ศ. ............
                </div>
              </div>
            </div>
          </div>
        </article>
      )}
    </div>
  );
}
