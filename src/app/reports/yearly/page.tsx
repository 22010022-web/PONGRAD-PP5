"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useClassroomReportData } from "@/lib/use-classroom-report-data";
import { useESignatures } from "@/lib/use-e-signatures";
import { formatThaiOfficialName } from "@/lib/utils";
import ParentQrBadge from "@/components/parent-qr-badge";
import { generateSmartRemark, REMARK_PRESETS } from "@/lib/smart-remarks";
import {
  CHARACTERISTIC_ITEMS,
  COMPETENCY_ITEMS,
  formatFullClassroom,
  formatShortClassroom,
  READING_WRITING_ITEMS,
} from "@/types/database";
import {
  AlertCircle,
  ArrowLeft,
  Loader2,
  MessageSquareText,
  Printer,
  QrCode,
  Sparkles,
  Users,
} from "lucide-react";

export default function ReportYearlyPage() {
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
  const academicSig = signatures["academic_head"];
  const directorSig = signatures["director"];
  const schoolLogo = signatures["school_logo"];

  const [selectedStudentId, setSelectedStudentId] = useState<string>("all");
  const [showRemarks, setShowRemarks] = useState<boolean>(true);
  const [showQr, setShowQr] = useState<boolean>(true);
  const [remarksMap, setRemarksMap] = useState<Record<string, string>>({});

  const remarksStorageKey = `pp5_remarks:${activeYear.year_be}:${selectedClassroomId}`;

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(remarksStorageKey);
      setRemarksMap(saved ? JSON.parse(saved) : {});
    } catch {
      setRemarksMap({});
    }
  }, [remarksStorageKey]);

  const updateRemark = (studentId: string, value: string) => {
    setRemarksMap((prev) => {
      const next = { ...prev, [studentId]: value };
      try {
        window.localStorage.setItem(remarksStorageKey, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

  const getAutoRemarkForRecord = (rec: (typeof records)[number]) => {
    const failedOrMissingCount = subjects.filter((s) => {
      const g = rec.bySubject[s.id]?.grade;
      return g === "0" || g === "ร" || g === "มส" || g === "มผ";
    }).length;

    return generateSmartRemark({
      gpa: rec.gpa,
      attendancePercent: rec.attendance.percentage,
      failedOrMissingCount,
      charCode: rec.characteristics.code,
      rwCode: rec.readingWriting.overall.code,
      compCode: rec.competencies.overall.code,
      isInactive: rec.student.status !== "active",
    });
  };

  const handleAutoFillAllRemarks = () => {
    const next: Record<string, string> = {};
    records.forEach((rec) => {
      next[rec.student.id] = getAutoRemarkForRecord(rec);
    });
    setRemarksMap(next);
    setShowRemarks(true);
    try {
      window.localStorage.setItem(remarksStorageKey, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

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
              ใบรายงานผลการพัฒนาคุณภาพผู้เรียน ประจำปี (ปพ.6)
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
            className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-xs font-bold shadow-md hover:shadow-lg transition-all flex items-center gap-1.5"
          >
            <Users className="w-4 h-4" />
            <span>พิมพ์รวดเดียวทั้งห้อง</span>
          </button>
        </div>
      </div>

      {/* Smart Remarks & QR Controls Bar (hidden on print) */}
      <div className="glass-card rounded-2xl px-4 py-3 border border-white/80 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="inline-flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={showRemarks}
              onChange={(e) => setShowRemarks(e.target.checked)}
              className="w-4 h-4 accent-teal-600 rounded"
            />
            <MessageSquareText className="w-3.5 h-3.5 text-teal-600" />
            <span>แสดงความเห็นครูประจำชั้นบนใบ ปพ.6</span>
          </label>
          <label className="inline-flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={showQr}
              onChange={(e) => setShowQr(e.target.checked)}
              className="w-4 h-4 accent-indigo-600 rounded"
            />
            <QrCode className="w-3.5 h-3.5 text-indigo-600" />
            <span>แสดง QR พอร์ทัลผู้ปกครอง</span>
          </label>
        </div>

        <button
          type="button"
          onClick={handleAutoFillAllRemarks}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-bold transition-colors"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>สร้างความเห็นอัตโนมัติทั้งห้อง</span>
        </button>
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
            const charMap = rec.rawAssessment?.characteristics || {};
            const rwMap = rec.rawAssessment?.reading_writing || {};
            const remarkText =
              remarksMap[stu.id] !== undefined
                ? remarksMap[stu.id]
                : getAutoRemarkForRecord(rec);

            return (
              <div key={stu.id} className="space-y-2 print:space-y-0">
                {/* Inline Remark Editor (screen only) */}
                {showRemarks && (
                  <div className="max-w-[210mm] mx-auto bg-white/85 border border-slate-200/90 rounded-2xl p-3 space-y-2 print:hidden">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-700">
                        ความเห็นครูประจำชั้น — เลขที่ {stu.seat_no} {stu.prefix}
                        {stu.first_name} {stu.last_name}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateRemark(stu.id, getAutoRemarkForRecord(rec))
                        }
                        className="text-[11px] font-bold text-amber-700 hover:text-amber-800 inline-flex items-center gap-1"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>สร้างอัตโนมัติ</span>
                      </button>
                    </div>
                    <input
                      type="text"
                      value={remarkText}
                      onChange={(e) => updateRemark(stu.id, e.target.value)}
                      placeholder="พิมพ์ความเห็นครูประจำชั้น..."
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                    />
                    <div className="flex flex-wrap gap-1">
                      {REMARK_PRESETS.map((preset, pIdx) => (
                        <button
                          key={pIdx}
                          type="button"
                          onClick={() => updateRemark(stu.id, preset)}
                          className="text-[10px] px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-teal-50 hover:text-teal-800 text-slate-600 transition-colors truncate max-w-[220px]"
                          title={preset}
                        >
                          + {preset}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <article
                  className="a4-sheet a4-page-break text-[11px] leading-snug text-black"
                >
                  {/* Official School Header with Logo Left & ปพ.6 + QR Right */}
                  <div className="relative flex items-center justify-center pb-1.5 border-b-2 border-black">
                    {schoolLogo && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={schoolLogo.image_data_url}
                        alt="ตราประจำโรงเรียน"
                        className="h-[46px] w-[46px] object-contain absolute left-1 top-0"
                      />
                    )}
                    <div className="absolute right-0 top-0 flex items-start gap-1.5">
                      {showQr && (
                        <ParentQrBadge
                          studentCode={stu.student_code}
                          yearBe={activeYear.year_be}
                          size={38}
                          showLabel={false}
                        />
                      )}
                      <div className="border border-black px-2 py-0.5 text-[11px] font-bold">
                        ปพ.6
                      </div>
                    </div>
                  <div className="text-center space-y-0 px-14">
                    <h2 className="text-[14.5px] font-bold text-black">
                      แบบรายงานผลการพัฒนาคุณภาพผู้เรียนรายบุคคล ประจำปีการศึกษา{" "}
                      {activeYear.year_be}
                    </h2>
                    <p className="text-[13.5px] font-bold text-black">
                      {activeYear.school_name}
                    </p>
                    <p className="text-[10.5px] text-black">
                      {activeYear.district_name} · {activeYear.address}
                    </p>
                  </div>
                </div>

                {/* Student Metadata Lines */}
                <div className="mt-1 mb-1.5 space-y-0.5 text-[11px]">
                  <div className="flex items-baseline justify-between gap-4">
                    <div className="flex items-baseline gap-2 flex-1">
                      <span className="font-bold shrink-0">ชื่อ - นามสกุล</span>
                      <span className="flex-1 border-b border-slate-400 px-2 font-semibold">
                        {stu.prefix}
                        {stu.first_name} {stu.last_name}
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2 w-44">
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
                    <div className="flex items-baseline gap-2 w-24">
                      <span className="font-bold shrink-0">เลขที่</span>
                      <span className="flex-1 border-b border-slate-400 px-2 text-center font-medium">
                        {stu.seat_no}
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2 w-32">
                      <span className="font-bold shrink-0">ปีการศึกษา</span>
                      <span className="flex-1 border-b border-slate-400 px-2 text-center font-medium">
                        {activeYear.year_be}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Yearly Subject Grades Table */}
                <table className="a4-table text-[9.5px]">
                  <thead>
                    <tr className="bg-[#f8d7be] font-bold text-black">
                      <th className="py-0.5 px-1 text-center w-7">ที่</th>
                      <th className="py-0.5 px-1 text-center w-14">รหัสวิชา</th>
                      <th className="py-0.5 px-1.5 text-center">รายวิชา</th>
                      <th className="py-0.5 px-1 text-center w-14">ประเภทวิชา</th>
                      <th className="py-0.5 px-1 text-center w-10">ชั่วโมง</th>
                      <th className="py-0.5 px-1 text-center w-13">เทอม 1 (50)</th>
                      <th className="py-0.5 px-1 text-center w-13">เทอม 2 (50)</th>
                      <th className="py-0.5 px-1 text-center w-13">รวม (100)</th>
                      <th className="py-0.5 px-1 text-center w-14">ผลการเรียน</th>
                    </tr>
                  </thead>
                  <tbody>
                    {subjects.map((sub, idx) => {
                      const isActivity = sub.subject_type === "กิจกรรม";
                      const calc = rec.bySubject[sub.id];
                      return (
                        <tr key={sub.id}>
                          <td className="py-[1.5px] px-1 text-center">{idx + 1}</td>
                          <td className="py-[1.5px] px-1 text-center whitespace-nowrap">
                            {sub.subject_code}
                          </td>
                          <td className="py-[1.5px] px-1.5 text-left">
                            {sub.subject_name}
                          </td>
                          <td className="py-[1.5px] px-1 text-center whitespace-nowrap text-[9px]">
                            {sub.subject_type}
                          </td>
                          <td className="py-[1.5px] px-1 text-center">
                            {sub.hours_per_year}
                          </td>
                          <td className="py-[1.5px] px-1 text-center">
                            {isActivity
                              ? "-"
                              : isInactive
                                ? "-"
                                : calc?.term1.termTotal ?? 0}
                          </td>
                          <td className="py-[1.5px] px-1 text-center">
                            {isActivity
                              ? "-"
                              : isInactive
                                ? "-"
                                : calc?.term2.termTotal ?? 0}
                          </td>
                          <td className="py-[1.5px] px-1 text-center font-semibold">
                            {isActivity
                              ? "-"
                              : isInactive
                                ? "-"
                                : calc?.yearTotal ?? 0}
                          </td>
                          <td className="py-[1.5px] px-1 text-center font-bold">
                            {calc?.grade ?? "-"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                {/* GPA, Rank & Attendance Summary Row */}
                <div className="mt-2 grid grid-cols-12 gap-2 a4-avoid-break">
                  <div className="col-span-5">
                    <table className="a4-table text-[10px] h-full">
                      <thead>
                        <tr className="bg-[#f8d7be] font-bold">
                          <th colSpan={2} className="py-0.5 px-1.5 text-center">
                            สรุปผลการเรียนประจำปี
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td className="py-1 px-2 font-semibold">
                            เกรดเฉลี่ยประจำปี (GPA)
                          </td>
                          <td className="py-1 px-2 text-center font-bold text-[12px]">
                            {rec.gpa === null ? "-" : rec.gpa.toFixed(2)}
                          </td>
                        </tr>
                        <tr>
                          <td className="py-1 px-2 font-semibold">
                            ลำดับที่ / คะแนนรวมทั้งปี
                          </td>
                          <td className="py-1 px-2 text-center font-bold">
                            ที่ {rec.rankGpa ?? "-"} ({rec.yearAcademicTotal ?? "-"})
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  <div className="col-span-7">
                    <table className="a4-table text-[10px] text-center h-full">
                      <thead>
                        <tr className="bg-[#f8d7be] font-bold">
                          <th colSpan={6} className="py-0.5 px-1">
                            สรุปเวลาเรียนตลอดปีการศึกษา
                          </th>
                        </tr>
                        <tr className="font-bold">
                          <th className="py-0.5 px-1">วันเรียนเต็ม</th>
                          <th className="py-0.5 px-1">มาเรียน</th>
                          <th className="py-0.5 px-1">ป่วย</th>
                          <th className="py-0.5 px-1">ลา</th>
                          <th className="py-0.5 px-1">ขาด</th>
                          <th className="py-0.5 px-1">ร้อยละ</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="font-semibold">
                          <td className="py-1 px-1">{rec.attendance.totalDays}</td>
                          <td className="py-1 px-1">
                            {isInactive ? "-" : rec.attendance.attendedDays}
                          </td>
                          <td className="py-1 px-1">
                            {isInactive ? "-" : rec.attendance.sickCount}
                          </td>
                          <td className="py-1 px-1">
                            {isInactive ? "-" : rec.attendance.leaveCount}
                          </td>
                          <td className="py-1 px-1">
                            {isInactive ? "-" : rec.attendance.absentCount}
                          </td>
                          <td className="py-1 px-1 font-bold">
                            {isInactive
                              ? "-"
                              : `${rec.attendance.percentage.toFixed(1)}%`}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* 3 Detailed Assessments Section */}
                <div className="mt-2 grid grid-cols-12 gap-2 a4-avoid-break">
                  {/* 1. Characteristics 8 items */}
                  <div className="col-span-4">
                    <table className="a4-table text-[9px]">
                      <thead>
                        <tr className="bg-[#f8d7be] font-bold">
                          <th className="py-0.5 px-1.5 text-left">
                            คุณลักษณะอันพึงประสงค์ (8 ข้อ)
                          </th>
                          <th className="py-0.5 px-1 text-center w-14">ระดับ</th>
                        </tr>
                      </thead>
                      <tbody>
                        {CHARACTERISTIC_ITEMS.map((item, idx) => (
                          <tr key={item.key}>
                            <td className="py-[1.5px] px-1.5 truncate max-w-[130px]">
                              {item.label}
                            </td>
                            <td className="py-[1.5px] px-1 text-center">
                              {isInactive
                                ? "-"
                                : charMap[item.key] ??
                                  charMap[String(idx + 1)] ??
                                  "-"}
                            </td>
                          </tr>
                        ))}
                        <tr className="bg-[#f8d7be] font-bold">
                          <td className="py-0.5 px-1.5">สรุปผลประเมิน</td>
                          <td className="py-0.5 px-1 text-center">
                            {rec.characteristics.code === "-"
                              ? "-"
                              : `${rec.characteristics.code} (${rec.characteristics.label})`}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {/* 2. Reading, Thinking, Writing 5 items */}
                  <div className="col-span-4">
                    <table className="a4-table text-[9px]">
                      <thead>
                        <tr className="bg-[#f8d7be] font-bold">
                          <th className="py-0.5 px-1.5 text-left">
                            อ่าน คิดวิเคราะห์ เขียน (5 ข้อ)
                          </th>
                          <th className="py-0.5 px-1 text-center w-14">ระดับ</th>
                        </tr>
                      </thead>
                      <tbody>
                        {READING_WRITING_ITEMS.map((item, idx) => (
                          <tr key={item.key}>
                            <td className="py-[1.5px] px-1.5 truncate max-w-[130px]">
                              {item.label}
                            </td>
                            <td className="py-[1.5px] px-1 text-center">
                              {isInactive
                                ? "-"
                                : rwMap[item.key] ??
                                  rwMap[String(idx + 1)] ??
                                  "-"}
                            </td>
                          </tr>
                        ))}
                        <tr>
                          <td className="py-[1.5px] px-1.5 font-medium">
                            อ่าน / คิดวิเคราะห์ / เขียน
                          </td>
                          <td className="py-[1.5px] px-1 text-center font-semibold">
                            {isInactive
                              ? "-"
                              : `${rec.readingWriting.reading.code}/${rec.readingWriting.thinking.code}/${rec.readingWriting.writing.code}`}
                          </td>
                        </tr>
                        <tr className="bg-[#f8d7be] font-bold">
                          <td className="py-0.5 px-1.5">สรุปภาพรวม</td>
                          <td className="py-0.5 px-1 text-center">
                            {rec.readingWriting.overall.code === "-"
                              ? "-"
                              : `${rec.readingWriting.overall.code} (${rec.readingWriting.overall.label})`}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {/* 3. Competencies 5 items */}
                  <div className="col-span-4">
                    <table className="a4-table text-[9px]">
                      <thead>
                        <tr className="bg-[#f8d7be] font-bold">
                          <th className="py-0.5 px-1.5 text-left">
                            สมรรถนะสำคัญ (5 ด้าน)
                          </th>
                          <th className="py-0.5 px-1 text-center w-14">
                            คะแนน
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {COMPETENCY_ITEMS.map((item) => (
                          <tr key={item.key}>
                            <td className="py-[1.5px] px-1.5 truncate max-w-[125px]">
                              {item.label}
                            </td>
                            <td className="py-[1.5px] px-1 text-center">
                              {isInactive
                                ? "-"
                                : rec.competencies.aspectTotals[item.key] ?? 0}
                            </td>
                          </tr>
                        ))}
                        <tr>
                          <td className="py-[1.5px] px-1.5 font-medium">
                            ค่าเฉลี่ย 5 ด้าน
                          </td>
                          <td className="py-[1.5px] px-1 text-center font-semibold">
                            {rec.competencies.overall.percent === null
                              ? "-"
                              : `${rec.competencies.overall.percent}%`}
                          </td>
                        </tr>
                        <tr className="bg-[#f8d7be] font-bold">
                          <td className="py-0.5 px-1.5">สรุปผลประเมิน</td>
                          <td className="py-0.5 px-1 text-center">
                            {rec.competencies.overall.code === "-"
                              ? "-"
                              : `${rec.competencies.overall.code} (${rec.competencies.overall.label})`}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Smart Homeroom Teacher Remark Box */}
                {showRemarks && remarkText.trim() && (
                  <div className="mt-1.5 border border-black px-2 py-1 text-[10px] leading-tight a4-avoid-break">
                    <span className="font-bold">ความเห็นครูประจำชั้น: </span>
                    <span>{remarkText}</span>
                  </div>
                )}

                {/* Official Signatures (Consistent Pongrad School Style) */}
                <div
                  className={`${
                    showRemarks && remarkText.trim() ? "mt-2" : "mt-4"
                  } pt-1 grid grid-cols-3 gap-4 text-center text-[10px] a4-avoid-break`}
                >
                  <div className="space-y-0.5">
                    {teacher1Sig ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={teacher1Sig.image_data_url}
                        alt="ลายเซ็นครูประจำชั้น"
                        className="h-7 mx-auto object-contain -mb-1"
                      />
                    ) : (
                      <div className="h-5" />
                    )}
                    <div>ลงชื่อ...........................................</div>
                    <div className="font-semibold">({homeroomTeacher})</div>
                    <div>ครูประจำชั้น {formatShortClassroom(selectedClassroom)}</div>
                    <div className="text-[9px]">
                      วันที่.......เดือน...................พ.ศ..........
                    </div>
                  </div>

                  <div className="space-y-0.5">
                    {academicSig ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={academicSig.image_data_url}
                        alt="ลายเซ็นหัวหน้างานวัดผล"
                        className="h-7 mx-auto object-contain -mb-1"
                      />
                    ) : (
                      <div className="h-5" />
                    )}
                    <div>ลงชื่อ...........................................</div>
                    <div className="font-semibold">
                      ({formatThaiOfficialName(activeYear.academic_head_name || "นางสาวชมพูนุท บุญอากาศ")})
                    </div>
                    <div>หัวหน้างานวัดผล/หัวหน้าวิชาการ</div>
                    <div className="text-[9px]">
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
                      <div className="h-5" />
                    )}
                    <div>ลงชื่อ...........................................</div>
                    <div className="font-semibold">
                      ({formatThaiOfficialName(activeYear.director_name || "นางสาวอำพร คงเจริญ")})
                    </div>
                    <div>ผู้อำนวยการ{activeYear.school_name}</div>
                    <div className="text-[9px]">
                      วันที่.......เดือน...................พ.ศ..........
                    </div>
                  </div>
                </div>
                </article>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
