"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import {
  REPORT_GRADE_BUCKETS,
  useClassroomReportData,
} from "@/lib/use-classroom-report-data";
import { useESignatures } from "@/lib/use-e-signatures";
import { formatThaiOfficialName } from "@/lib/utils";
import { formatFullClassroom, formatShortClassroom } from "@/types/database";
import {
  AlertCircle,
  ArrowLeft,
  Loader2,
  Printer,
  RefreshCw,
} from "lucide-react";

const NUMERIC_BUCKETS = ["4", "3.5", "3", "2.5", "2", "1.5", "1", "0"] as const;
const SPECIAL_BUCKETS = ["ร", "มส"] as const;
const ACTIVITY_BUCKETS = ["ผ", "มผ"] as const;

export default function ReportCoverPage() {
  const {
    activeYear,
    classrooms,
    selectedClassroom,
    selectedClassroomId,
    setSelectedClassroomId,
    records,
    subjectGradeStats,
    loading,
    errorMsg,
    reload,
  } = useClassroomReportData();
  const { signatures } = useESignatures();

  const teacher1Sig = selectedClassroom
    ? signatures[`classroom:${selectedClassroom.id}:teacher1`]
    : undefined;
  const academicSig = signatures["academic_head"];
  const directorSig = signatures["director"];
  const schoolLogo = signatures["school_logo"];

  const grandTotals = useMemo(() => {
    const sums: Record<string, number> = {};
    REPORT_GRADE_BUCKETS.forEach((b) => {
      sums[b] = 0;
    });
    subjectGradeStats.forEach((row) => {
      REPORT_GRADE_BUCKETS.forEach((b) => {
        sums[b] += row.counts[b];
      });
    });
    return sums;
  }, [subjectGradeStats]);

  // Table 2: สรุปผลประเมิน 3 ด้าน (คุณลักษณะฯ, อ่านคิดวิเคราะห์เขียน, สมรรถนะ)
  const assessmentSummary = useMemo(() => {
    const makeRow = (label: string) => ({
      label,
      l3: 0,
      l2: 0,
      l1: 0,
      l0: 0,
      total: 0,
    });
    const charRow = makeRow("คุณลักษณะอันพึงประสงค์");
    const rwRow = makeRow("การอ่านคิดวิเคราะห์และเขียน");
    const compRow = makeRow("สมรรถนะ");

    records.forEach((rec) => {
      if (rec.student.status !== "active") return;
      const tally = (
        row: ReturnType<typeof makeRow>,
        code: "0" | "1" | "2" | "3" | "-"
      ) => {
        if (code === "3") {
          row.l3++;
          row.total++;
        } else if (code === "2") {
          row.l2++;
          row.total++;
        } else if (code === "1") {
          row.l1++;
          row.total++;
        } else if (code === "0") {
          row.l0++;
          row.total++;
        }
      };
      tally(charRow, rec.characteristics.code);
      tally(rwRow, rec.readingWriting.overall.code);
      tally(compRow, rec.competencies.overall.code);
    });

    return [charRow, rwRow, compRow];
  }, [records]);

  const homeroomTeacherText = [
    selectedClassroom?.homeroom_teacher_1_name,
    selectedClassroom?.homeroom_teacher_2_name,
  ]
    .filter(Boolean)
    .map((n) => formatThaiOfficialName(n))
    .join("   ");

  const minRows = Math.max(18, subjectGradeStats.length);
  const emptyFillerCount = Math.max(0, minRows - subjectGradeStats.length);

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
              หน้าปก ปพ.5 และสรุปผลการประเมิน (แบบฉบับโรงเรียนวัดโป่งแรดฯ)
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
        <article className="a4-sheet text-[12px] leading-snug text-black">
          {/* Official School Header with Logo on Left */}
          <div className="relative flex items-center justify-center pb-2">
            {schoolLogo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={schoolLogo.image_data_url}
                alt="ตราประจำโรงเรียน"
                className="h-[62px] w-[62px] object-contain absolute left-1 top-0"
              />
            )}
            <div className="text-center space-y-0.5 px-16">
              <h2 className="text-[17px] font-bold text-black">
                แบบบันทึกผลการเรียนประจำรายวิชา ระดับประถมศึกษา
              </h2>
              <p className="text-[16px] font-bold text-black">
                {activeYear.school_name}
              </p>
              <p className="text-[12.5px] font-semibold text-black">
                {activeYear.address}
              </p>
            </div>
          </div>

          {/* Class & Homeroom Metadata */}
          <div className="mt-1.5 mb-2 space-y-1 text-[12.5px]">
            <div className="flex items-baseline justify-between gap-4">
              <div className="flex items-baseline gap-2 flex-1">
                <span className="font-bold shrink-0">ระดับชั้น</span>
                <span className="flex-1 border-b border-slate-400 px-2 font-medium">
                  {selectedClassroom
                    ? formatFullClassroom(selectedClassroom)
                    : "-"}
                </span>
              </div>
              <div className="flex items-baseline gap-2 w-44">
                <span className="font-bold shrink-0">ปีการศึกษา</span>
                <span className="flex-1 border-b border-slate-400 px-2 text-center font-medium">
                  {activeYear.year_be}
                </span>
              </div>
            </div>

            <div className="flex items-baseline gap-2">
              <span className="font-bold shrink-0">ครูประจำชั้น</span>
              <span className="flex-1 border-b border-slate-400 px-2 font-medium">
                {homeroomTeacherText || "-"}
              </span>
            </div>
          </div>

          {/* Section Title */}
          <div className="text-center font-bold text-[13.5px] mb-1.5">
            สรุปผลการประเมิน
          </div>

          {/* Table 1: Subjects & Grade Distribution (Matches School Original with Cleaner Column Proportions) */}
          <table className="a4-table text-[10.5px]">
            <thead>
              <tr className="bg-[#f8d7be] font-bold text-black">
                <th rowSpan={2} className="py-1 px-0.5 text-center w-8">
                  ลำดับ
                </th>
                <th rowSpan={2} className="py-1 px-1 text-center w-[54px]">
                  รหัสวิชา
                </th>
                <th rowSpan={2} className="py-1 px-1.5 text-center">
                  ชื่อวิชา
                </th>
                <th rowSpan={2} className="py-1 px-1 text-center w-[48px]">
                  ประเภทวิชา
                </th>
                <th rowSpan={2} className="py-1 px-0.5 text-center w-9">
                  เวลาเรียน
                </th>
                <th rowSpan={2} className="py-1 px-0.5 text-center w-10">
                  จำนวนนักเรียน
                </th>
                <th colSpan={8} className="py-1 px-0.5 text-center">
                  จำนวนนักเรียนที่ได้ระดับผลการเรียน
                </th>
                <th colSpan={2} className="py-1 px-0.5 text-center">
                  ผลการประเมิน
                </th>
                <th colSpan={2} className="py-1 px-0.5 text-center">
                  กิจกรรม
                </th>
              </tr>
              <tr className="bg-[#f8d7be] font-bold text-black">
                {NUMERIC_BUCKETS.map((b) => (
                  <th key={b} className="py-0.5 px-0.5 text-center w-[24px]">
                    {b}
                  </th>
                ))}
                {SPECIAL_BUCKETS.map((b) => (
                  <th key={b} className="py-0.5 px-0.5 text-center w-[24px]">
                    {b}
                  </th>
                ))}
                {ACTIVITY_BUCKETS.map((b) => (
                  <th key={b} className="py-0.5 px-0.5 text-center w-[26px]">
                    {b}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {subjectGradeStats.map((row, idx) => (
                <tr key={row.subject.id}>
                  <td className="py-[2.5px] px-0.5 text-center">{idx + 1}</td>
                  <td className="py-[2.5px] px-1 text-center whitespace-nowrap">
                    {row.subject.subject_code}
                  </td>
                  <td className="py-[2.5px] px-1.5 text-left">
                    {row.subject.subject_name}
                  </td>
                  <td className="py-[2.5px] px-0.5 text-center whitespace-nowrap text-[10px]">
                    {row.subject.subject_type}
                  </td>
                  <td className="py-[2.5px] px-0.5 text-center">
                    {row.subject.hours_per_year}
                  </td>
                  <td className="py-[2.5px] px-0.5 text-center">
                    {row.totalStudents}
                  </td>
                  {REPORT_GRADE_BUCKETS.map((b) => (
                    <td
                      key={`${row.subject.id}-${b}`}
                      className="py-[2.5px] px-0.5 text-center"
                    >
                      {row.counts[b] > 0 ? row.counts[b] : "-"}
                    </td>
                  ))}
                </tr>
              ))}

              {/* Pad blank rows up to 18 to match standard PP.5 sheet aesthetics */}
              {Array.from({ length: emptyFillerCount }).map((_, i) => (
                <tr key={`empty-${i}`}>
                  <td className="py-[2.5px] px-0.5 text-center">
                    {subjectGradeStats.length + i + 1}
                  </td>
                  <td className="py-[2.5px] px-1">&nbsp;</td>
                  <td className="py-[2.5px] px-1.5">&nbsp;</td>
                  <td className="py-[2.5px] px-0.5">&nbsp;</td>
                  <td className="py-[2.5px] px-0.5">&nbsp;</td>
                  <td className="py-[2.5px] px-0.5">&nbsp;</td>
                  {REPORT_GRADE_BUCKETS.map((b) => (
                    <td key={`e-${i}-${b}`} className="py-[2.5px] px-0.5">
                      &nbsp;
                    </td>
                  ))}
                </tr>
              ))}

              {/* Total Row */}
              <tr className="bg-[#f8d7be] font-bold">
                <td colSpan={6} className="py-1 px-2 text-center">
                  รวม
                </td>
                {REPORT_GRADE_BUCKETS.map((b) => (
                  <td key={`sum-${b}`} className="py-1 px-0.5 text-center">
                    {grandTotals[b] > 0 ? grandTotals[b] : "-"}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>

          {/* Table 2: 3-Aspect Assessment Summary (คุณลักษณะฯ, อ่านคิดวิเคราะห์เขียน, สมรรถนะ) */}
          <div className="mt-2.5">
            <table className="a4-table text-[11px] w-[72%]">
              <thead>
                <tr className="bg-[#f8d7be] font-bold text-black">
                  <th className="py-1 px-2 text-center w-[42%]">ผลการประเมิน</th>
                  <th className="py-1 px-1.5 text-center w-[11%]">ดีเยี่ยม</th>
                  <th className="py-1 px-1.5 text-center w-[10%]">ดี</th>
                  <th className="py-1 px-1.5 text-center w-[10%]">ผ่าน</th>
                  <th className="py-1 px-1.5 text-center w-[12%]">ไม่ผ่าน</th>
                  <th className="py-1 px-1.5 text-center w-[15%]">จำนวนนักเรียน</th>
                </tr>
              </thead>
              <tbody>
                {assessmentSummary.map((item) => (
                  <tr key={item.label}>
                    <td className="py-1 px-2 text-left font-medium">
                      {item.label}
                    </td>
                    <td className="py-1 px-1 text-center">
                      {item.l3 > 0 ? item.l3 : "-"}
                    </td>
                    <td className="py-1 px-1 text-center">
                      {item.l2 > 0 ? item.l2 : "-"}
                    </td>
                    <td className="py-1 px-1 text-center">
                      {item.l1 > 0 ? item.l1 : "-"}
                    </td>
                    <td className="py-1 px-1 text-center">
                      {item.l0 > 0 ? item.l0 : "-"}
                    </td>
                    <td className="py-1 px-1 text-center font-semibold">
                      {item.total > 0 ? item.total : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Official Approval Section (Matches School Original) */}
          <div className="mt-3 pt-1 space-y-2 text-[12px] a4-avoid-break">
            <div className="font-bold">การอนุมัติผลการเรียน</div>

            <div className="space-y-2 pl-4">
              <div className="flex items-end gap-2">
                <span className="shrink-0">ลงชื่อ</span>
                <div className="w-[260px] border-b border-slate-400 text-center relative">
                  {teacher1Sig && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={teacher1Sig.image_data_url}
                      alt="ลายเซ็นครูประจำชั้น"
                      className="h-7 mx-auto object-contain -mb-1"
                    />
                  )}
                </div>
                <span className="shrink-0">
                  ครูประจำชั้น
                  {selectedClassroom?.homeroom_teacher_1_name
                    ? ` (${formatThaiOfficialName(selectedClassroom.homeroom_teacher_1_name)})`
                    : ""}
                </span>
              </div>

              <div className="flex items-end gap-2">
                <span className="shrink-0">ลงชื่อ</span>
                <div className="w-[260px] border-b border-slate-400 text-center relative">
                  {academicSig && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={academicSig.image_data_url}
                      alt="ลายเซ็นหัวหน้างานวัดผล"
                      className="h-7 mx-auto object-contain -mb-1"
                    />
                  )}
                </div>
                <span className="shrink-0">
                  หัวหน้างานวัดผล/หัวหน้าวิชาการ
                  {activeYear.academic_head_name
                    ? ` (${formatThaiOfficialName(activeYear.academic_head_name)})`
                    : ""}
                </span>
              </div>
            </div>

            <div className="font-bold pt-1">เรียนเสนอ เพื่อโปรดพิจารณา</div>

            <div className="flex items-center justify-center gap-8 pt-1 text-[13px] font-semibold">
              <span className="inline-flex items-center gap-2">
                <span className="inline-block w-5 h-5 border-2 border-black" />
                อนุมัติ
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="inline-block w-5 h-5 border-2 border-black" />
                ไม่อนุมัติ
              </span>
            </div>

            <div className="pt-2 text-center space-y-1">
              <div className="inline-flex items-end gap-2">
                <span>ลงชื่อ</span>
                <div className="w-[210px] border-b border-slate-400 text-center">
                  {directorSig && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={directorSig.image_data_url}
                      alt="ลายเซ็นผู้อำนวยการ"
                      className="h-8 mx-auto object-contain -mb-1"
                    />
                  )}
                </div>
                <span>ผู้อำนวยการ</span>
              </div>
              <div className="font-semibold">
                ({formatThaiOfficialName(activeYear.director_name || "นางสาวอำพร คงเจริญ")})
              </div>
              <div className="text-[11.5px]">
                วันที่..............เดือน.......................................พ.ศ...................
              </div>
            </div>
          </div>
        </article>
      )}
    </div>
  );
}
