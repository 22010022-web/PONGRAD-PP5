"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useClassroomReportData } from "@/lib/use-classroom-report-data";
import { useESignatures } from "@/lib/use-e-signatures";
import { formatThaiOfficialName } from "@/lib/utils";
import ParentQrBadge from "@/components/parent-qr-badge";
import { formatFullClassroom, formatShortClassroom } from "@/types/database";
import {
  AlertCircle,
  ArrowLeft,
  Loader2,
  Printer,
  QrCode,
  Users,
} from "lucide-react";

export default function ReportTerm1Page() {
  const {
    activeYear,
    classrooms,
    selectedClassroom,
    selectedClassroomId,
    setSelectedClassroomId,
    subjects,
    records,
    loading,
    errorMsg,
  } = useClassroomReportData();
  const { signatures } = useESignatures();

  const teacher1Sig = selectedClassroom
    ? signatures[`classroom:${selectedClassroom.id}:teacher1`]
    : undefined;
  const directorSig = signatures["director"];
  const schoolLogo = signatures["school_logo"];

  const [selectedStudentId, setSelectedStudentId] = useState<string>("all");
  const [showQr, setShowQr] = useState<boolean>(true);

  useEffect(() => {
    if (records.length > 0 && selectedStudentId !== "all") {
      const exists = records.some((r) => r.student.id === selectedStudentId);
      if (!exists) setSelectedStudentId(records[0].student.id);
    }
  }, [records, selectedStudentId]);

  const visibleRecords = useMemo(() => {
    if (selectedStudentId === "all") {
      return records.filter((r) => r.student.status === "active");
    }
    return records.filter((r) => r.student.id === selectedStudentId);
  }, [records, selectedStudentId]);

  const handlePrintAll = () => {
    setSelectedStudentId("all");
    setTimeout(() => {
      window.print();
    }, 120);
  };

  const homeroomTeacher = formatThaiOfficialName(
    selectedClassroom?.homeroom_teacher_1_name ||
      selectedClassroom?.homeroom_teacher_2_name ||
      "........................................"
  );

  return (
    <div className="space-y-6">
      {/* Toolbar (hidden on print) */}
      <div className="glass-panel rounded-3xl p-5 border border-white/80 flex flex-col xl:flex-row xl:items-center justify-between gap-4 print:hidden">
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
              ใบรายงานผลการพัฒนาคุณภาพผู้เรียน ภาคเรียนที่ 1 (กลางปี)
            </h1>
            <p className="text-xs text-slate-600 mt-0.5">
              ชั้น {formatShortClassroom(selectedClassroom)} · ปีการศึกษา{" "}
              {activeYear.year_be} · กำลังแสดง {visibleRecords.length} คน
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {classrooms.length > 1 && (
            <select
              value={selectedClassroomId}
              onChange={(e) => {
                setSelectedClassroomId(e.target.value);
                setSelectedStudentId("all");
              }}
              className="px-3 py-2 rounded-xl text-xs font-bold text-teal-900 glass-input"
            >
              {classrooms.map((c) => (
                <option key={c.id} value={c.id}>
                  {formatFullClassroom(c)}
                </option>
              ))}
            </select>
          )}

          <select
            value={selectedStudentId}
            onChange={(e) => setSelectedStudentId(e.target.value)}
            className="px-3 py-2 rounded-xl text-xs font-bold text-slate-800 glass-input min-w-[200px]"
          >
            <option value="all">
              แสดงทั้งห้อง ({records.filter((r) => r.student.status === "active").length} คน)
            </option>
            {records.map((r) => (
              <option key={r.student.id} value={r.student.id}>
                เลขที่ {r.student.seat_no} — {r.student.prefix}
                {r.student.first_name} {r.student.last_name}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/80 border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={showQr}
              onChange={(e) => setShowQr(e.target.checked)}
              className="w-3.5 h-3.5 accent-indigo-600 rounded"
            />
            <QrCode className="w-3.5 h-3.5 text-indigo-600" />
            <span>QR ผู้ปกครอง</span>
          </label>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2.5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-bold flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4 text-teal-700" />
            <span>พิมพ์ที่แสดงอยู่</span>
          </button>

          <button
            type="button"
            onClick={handlePrintAll}
            className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-sky-600 to-indigo-600 text-white text-xs font-bold shadow-md hover:shadow-lg transition-all flex items-center gap-1.5"
          >
            <Users className="w-4 h-4" />
            <span>พิมพ์รวดเดียวทั้งห้อง</span>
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
      ) : visibleRecords.length === 0 ? (
        <div className="glass-card rounded-3xl p-12 text-center text-sm text-slate-500 print:hidden">
          ไม่พบรายชื่อนักเรียนในระดับชั้นนี้
        </div>
      ) : (
        <div className="space-y-8 print:space-y-0">
          {visibleRecords.map((rec) => {
            const stu = rec.student;
            const isInactive = stu.status !== "active";

            return (
              <article
                key={stu.id}
                className="a4-sheet a4-page-break text-[12px] leading-snug text-black"
              >
                {/* Official School Header with Logo on Left */}
                <div className="relative flex items-center justify-center pb-2 border-b-2 border-black">
                  {schoolLogo && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={schoolLogo.image_data_url}
                      alt="ตราประจำโรงเรียน"
                      className="h-[50px] w-[50px] object-contain absolute left-1 top-0"
                    />
                  )}
                  {showQr && (
                    <div className="absolute right-0 top-0">
                      <ParentQrBadge
                        studentCode={stu.student_code}
                        yearBe={activeYear.year_be}
                        size={42}
                        showLabel={false}
                      />
                    </div>
                  )}
                  <div className="text-center space-y-0.5 px-14">
                    <h2 className="text-[16px] font-bold text-black">
                      ใบรายงานผลการพัฒนาคุณภาพผู้เรียน ภาคเรียนที่ 1 (กลางปี)
                    </h2>
                    <p className="text-[14.5px] font-bold text-black">
                      {activeYear.school_name}
                    </p>
                    <p className="text-[11px] font-medium text-black">
                      {activeYear.district_name} · {activeYear.address}
                    </p>
                  </div>
                </div>

                {/* Student Metadata Lines */}
                <div className="mt-2 mb-2 space-y-1 text-[12px]">
                  <div className="flex items-baseline justify-between gap-4">
                    <div className="flex items-baseline gap-2 flex-1">
                      <span className="font-bold shrink-0">ชื่อ - นามสกุล</span>
                      <span className="flex-1 border-b border-slate-400 px-2 font-semibold">
                        {stu.prefix}
                        {stu.first_name} {stu.last_name}
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2 w-48">
                      <span className="font-bold shrink-0">เลขประจำตัว</span>
                      <span className="flex-1 border-b border-slate-400 px-2 text-center font-medium">
                        {stu.student_code || "-"}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-baseline justify-between gap-4">
                    <div className="flex items-baseline gap-2 flex-1">
                      <span className="font-bold shrink-0">ระดับชั้น</span>
                      <span className="flex-1 border-b border-slate-400 px-2 font-medium">
                        {selectedClassroom
                          ? formatFullClassroom(selectedClassroom)
                          : "-"}
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2 w-28">
                      <span className="font-bold shrink-0">เลขที่</span>
                      <span className="flex-1 border-b border-slate-400 px-2 text-center font-medium">
                        {stu.seat_no}
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2 w-36">
                      <span className="font-bold shrink-0">ปีการศึกษา</span>
                      <span className="flex-1 border-b border-slate-400 px-2 text-center font-medium">
                        {activeYear.year_be}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Term 1 Subject Scores Table */}
                <table className="a4-table text-[11px]">
                  <thead>
                    <tr className="bg-[#f8d7be] font-bold text-black">
                      <th className="py-1.5 px-1 text-center w-10">ลำดับ</th>
                      <th className="py-1.5 px-1.5 text-center w-16">รหัสวิชา</th>
                      <th className="py-1.5 px-2 text-center">ชื่อรายวิชา</th>
                      <th className="py-1.5 px-1 text-center w-16">ประเภทวิชา</th>
                      <th className="py-1.5 px-1 text-center w-14">เวลาเรียน</th>
                      <th className="py-1.5 px-1 text-center w-16">คะแนนเต็ม</th>
                      <th className="py-1.5 px-1 text-center w-16">คะแนนที่ได้</th>
                      <th className="py-1.5 px-1 text-center w-16">ร้อยละ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {subjects.map((sub, idx) => {
                      const isActivity = sub.subject_type === "กิจกรรม";
                      const calc = rec.bySubject[sub.id];
                      const t1Score = calc?.term1.termTotal ?? 0;
                      const pct = Math.round((t1Score / 50) * 100);

                      return (
                        <tr key={sub.id}>
                          <td className="py-[2.5px] px-1 text-center">{idx + 1}</td>
                          <td className="py-[2.5px] px-1.5 text-center whitespace-nowrap">
                            {sub.subject_code}
                          </td>
                          <td className="py-[2.5px] px-2 text-left">
                            {sub.subject_name}
                          </td>
                          <td className="py-[2.5px] px-1 text-center whitespace-nowrap text-[10px]">
                            {sub.subject_type}
                          </td>
                          <td className="py-[2.5px] px-1 text-center">
                            {sub.hours_per_year}
                          </td>
                          {/* วิชากิจกรรมเว้นว่างช่องคะแนนตามต้นฉบับ */}
                          <td className="py-[2.5px] px-1 text-center">
                            {isActivity ? "" : "50"}
                          </td>
                          <td className="py-[2.5px] px-1 text-center font-semibold">
                            {isActivity ? "" : isInactive ? "-" : t1Score}
                          </td>
                          <td className="py-[2.5px] px-1 text-center">
                            {isActivity ? "" : isInactive ? "-" : `${pct}%`}
                          </td>
                        </tr>
                      );
                    })}

                    {/* Term 1 Summary Row */}
                    <tr className="bg-[#f8d7be] font-bold text-black">
                      <td colSpan={5} className="py-1.5 px-2 text-center">
                        รวมคะแนนภาคเรียนที่ 1 (เฉพาะวิชาพื้นฐานและเพิ่มเติม)
                      </td>
                      <td className="py-1.5 px-1 text-center">
                        {rec.term1AcademicMax}
                      </td>
                      <td className="py-1.5 px-1 text-center">
                        {rec.term1AcademicTotal === null
                          ? "-"
                          : rec.term1AcademicTotal}
                      </td>
                      <td className="py-1.5 px-1 text-center">
                        {rec.term1AveragePercent === null
                          ? "-"
                          : `${rec.term1AveragePercent.toFixed(2)}%`}
                      </td>
                    </tr>
                  </tbody>
                </table>

                {/* Summary 3-Box Strip */}
                <div className="mt-3 grid grid-cols-3 gap-2.5 text-center text-[11.5px] a4-avoid-break">
                  <div className="border border-black py-1.5 px-2">
                    <div className="text-[10.5px]">คะแนนรวมภาคเรียนที่ 1</div>
                    <div className="font-bold text-[13.5px]">
                      {rec.term1AcademicTotal === null
                        ? "-"
                        : `${rec.term1AcademicTotal} / ${rec.term1AcademicMax}`}
                    </div>
                  </div>
                  <div className="border border-black py-1.5 px-2">
                    <div className="text-[10.5px]">คะแนนเฉลี่ยร้อยละ</div>
                    <div className="font-bold text-[13.5px]">
                      {rec.term1AveragePercent === null
                        ? "-"
                        : `${rec.term1AveragePercent.toFixed(2)}%`}
                    </div>
                  </div>
                  <div className="border border-black py-1.5 px-2">
                    <div className="text-[10.5px]">ลำดับที่ (ภาคเรียนที่ 1)</div>
                    <div className="font-bold text-[13.5px]">
                      {rec.rankTerm1 === null ? "-" : `อันดับที่ ${rec.rankTerm1}`}
                    </div>
                  </div>
                </div>

                {/* Parent Feedback Box */}
                <div className="mt-2.5 border border-black p-2 space-y-1.5 text-[11px] a4-avoid-break">
                  <div className="font-bold">ความคิดเห็นของผู้ปกครอง:</div>
                  <div className="border-b border-dotted border-black h-3.5" />
                  <div className="border-b border-dotted border-black h-3.5" />
                </div>

                {/* Official Signatures Block (3 columns on 1 compact row so it never overflows to page 2) */}
                <div className="mt-5 pt-2 grid grid-cols-3 gap-4 text-center text-[11px] a4-avoid-break">
                  <div className="space-y-0.5">
                    {teacher1Sig ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={teacher1Sig.image_data_url}
                        alt="ลายเซ็นครูประจำชั้น"
                        className="h-7 mx-auto object-contain -mb-1"
                      />
                    ) : (
                      <div className="h-6" />
                    )}
                    <div>ลงชื่อ...........................................</div>
                    <div className="font-semibold">({homeroomTeacher})</div>
                    <div>ครูประจำชั้น {formatShortClassroom(selectedClassroom)}</div>
                    <div className="text-[10px]">
                      วันที่.......เดือน...................พ.ศ..........
                    </div>
                  </div>

                  <div className="space-y-0.5">
                    <div className="h-6" />
                    <div>ลงชื่อ...........................................</div>
                    <div>(...........................................)</div>
                    <div>ผู้ปกครองนักเรียน</div>
                    <div className="text-[10px]">
                      วันที่.......เดือน...................พ.ศ..........
                    </div>
                  </div>

                  <div className="space-y-0.5">
                    {directorSig ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={directorSig.image_data_url}
                        alt="ลายเซ็นผู้อำนวยการ"
                        className="h-7 mx-auto object-contain -mb-1"
                      />
                    ) : (
                      <div className="h-6" />
                    )}
                    <div>ลงชื่อ...........................................</div>
                    <div className="font-semibold">
                      ({formatThaiOfficialName(activeYear.director_name || "นางสาวอำพร คงเจริญ")})
                    </div>
                    <div>ผู้อำนวยการ{activeYear.school_name}</div>
                    <div className="text-[10px]">
                      วันที่.......เดือน...................พ.ศ..........
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
