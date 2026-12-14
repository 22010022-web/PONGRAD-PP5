"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useClassroomReportData } from "@/lib/use-classroom-report-data";
import { useESignatures } from "@/lib/use-e-signatures";
import {
  CHARACTERISTIC_ITEMS,
  COMPETENCY_ITEMS,
  formatFullClassroom, formatShortClassroom,
  READING_WRITING_ITEMS,
} from "@/types/database";
import {
  AlertCircle,
  ArrowLeft,
  Loader2,
  Printer,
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

  const homeroomTeacher =
    selectedClassroom?.homeroom_teacher_1_name ||
    selectedClassroom?.homeroom_teacher_2_name ||
    "........................................";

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
          ไม่พบรายชื่อนักเรียนในห้องเรียนนี้
        </div>
      ) : (
        <div className="space-y-8 print:space-y-0">
          {visibleRecords.map((rec) => {
            const stu = rec.student;
            const isInactive = stu.status !== "active";
            const charMap = rec.rawAssessment?.characteristics || {};
            const rwMap = rec.rawAssessment?.reading_writing || {};

            return (
              <article
                key={stu.id}
                className="a4-sheet a4-page-break space-y-3 text-[11.5px] leading-snug"
              >
                {/* Header */}
                <div className="text-center space-y-0.5 border-b-2 border-black pb-2">
                  <div className="flex items-center justify-end text-[11px] font-bold">
                    <span className="px-2.5 py-0.5 border border-black">
                      ปพ.6
                    </span>
                  </div>
                  {schoolLogo && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={schoolLogo.image_data_url}
                      alt="ตราประจำโรงเรียน"
                      className="h-12 w-12 mx-auto object-contain mb-1"
                    />
                  )}
                  <h2 className="text-[16px] font-bold text-black">
                    แบบรายงานผลการพัฒนาคุณภาพผู้เรียนรายบุคคล ประจำปีการศึกษา{" "}
                    {activeYear.year_be}
                  </h2>
                  <p className="text-[11px]">
                    ตามหลักสูตรแกนกลางการศึกษาขั้นพื้นฐาน พุทธศักราช ๒๕๕๑
                  </p>
                  <p className="text-[13px] font-bold text-black">
                    {activeYear.school_name} · {activeYear.district_name}
                  </p>
                </div>

                {/* Student Info */}
                <div className="grid grid-cols-3 gap-x-4 gap-y-0.5 py-1.5 border-b border-black text-[11.5px]">
                  <div className="col-span-2">
                    <span className="font-bold">ชื่อ - นามสกุล:</span>{" "}
                    {stu.prefix}
                    {stu.first_name} {stu.last_name}
                  </div>
                  <div>
                    <span className="font-bold">เลขประจำตัว:</span>{" "}
                    {stu.student_code || "-"}
                  </div>
                  <div className="col-span-2">
                    <span className="font-bold">ระดับชั้น:</span>{" "}
                    {selectedClassroom
                      ? formatFullClassroom(selectedClassroom)
                      : "-"}
                  </div>
                  <div>
                    <span className="font-bold">เลขที่:</span> {stu.seat_no}
                  </div>
                </div>

                {/* Yearly Subject Grades Table */}
                <table className="a4-table text-[10.5px]">
                  <thead>
                    <tr className="bg-slate-100 font-bold text-slate-900">
                      <th className="py-1 px-1 text-center w-14">รหัสวิชา</th>
                      <th className="py-1 px-2 text-left">รายวิชา</th>
                      <th className="py-1 px-1 text-center w-14">ประเภท</th>
                      <th className="py-1 px-1 text-center w-12">ชั่วโมง</th>
                      <th className="py-1 px-1 text-center w-14">
                        เทอม 1 (50)
                      </th>
                      <th className="py-1 px-1 text-center w-14">
                        เทอม 2 (50)
                      </th>
                      <th className="py-1 px-1 text-center w-14">รวม (100)</th>
                      <th className="py-1 px-1 text-center w-16">ผลการเรียน</th>
                    </tr>
                  </thead>
                  <tbody>
                    {subjects.map((sub) => {
                      const isActivity = sub.subject_type === "กิจกรรม";
                      const calc = rec.bySubject[sub.id];
                      return (
                        <tr key={sub.id}>
                          <td className="py-0.5 px-1 text-center">
                            {sub.subject_code}
                          </td>
                          <td className="py-0.5 px-2 text-left">
                            {sub.subject_name}
                          </td>
                          <td className="py-0.5 px-1 text-center text-[10px]">
                            {sub.subject_type}
                          </td>
                          <td className="py-0.5 px-1 text-center">
                            {sub.hours_per_year}
                          </td>
                          <td className="py-0.5 px-1 text-center">
                            {isActivity
                              ? "-"
                              : isInactive
                                ? "-"
                                : calc?.term1.termTotal ?? 0}
                          </td>
                          <td className="py-0.5 px-1 text-center">
                            {isActivity
                              ? "-"
                              : isInactive
                                ? "-"
                                : calc?.term2.termTotal ?? 0}
                          </td>
                          <td className="py-0.5 px-1 text-center font-semibold">
                            {isActivity
                              ? "-"
                              : isInactive
                                ? "-"
                                : calc?.yearTotal ?? 0}
                          </td>
                          <td className="py-0.5 px-1 text-center font-bold">
                            {calc?.grade ?? "-"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                {/* GPA, Rank & Attendance Summary Row */}
                <div className="grid grid-cols-12 gap-2.5 a4-avoid-break">
                  {/* GPA & Rank */}
                  <div className="col-span-5 border border-slate-800 p-2 flex flex-col justify-center">
                    <div className="font-bold text-[11px] border-b border-slate-300 pb-1 mb-1">
                      สรุปผลการเรียนประจำปี
                    </div>
                    <div className="grid grid-cols-2 gap-1 text-[11px]">
                      <div>
                        เกรดเฉลี่ย (GPA):{" "}
                        <strong className="text-[13px]">
                          {rec.gpa === null ? "-" : rec.gpa.toFixed(2)}
                        </strong>
                      </div>
                      <div>
                        ลำดับที่:{" "}
                        <strong className="text-[13px]">
                          {rec.rankGpa === null ? "-" : rec.rankGpa}
                        </strong>
                      </div>
                      <div className="col-span-2">
                        คะแนนรวมทั้งปี:{" "}
                        <strong>
                          {rec.yearAcademicTotal === null
                            ? "-"
                            : rec.yearAcademicTotal}
                        </strong>
                      </div>
                    </div>
                  </div>

                  {/* Yearly Attendance Table */}
                  <div className="col-span-7">
                    <table className="a4-table text-[10px] text-center h-full">
                      <thead>
                        <tr className="bg-slate-100 font-bold">
                          <th colSpan={6} className="py-1 px-1">
                            สรุปเวลาเรียนตลอดปีการศึกษา
                          </th>
                        </tr>
                        <tr className="bg-slate-50 font-bold">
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
                          <td className="py-1.5 px-1">
                            {rec.attendance.totalDays}
                          </td>
                          <td className="py-1.5 px-1">
                            {isInactive ? "-" : rec.attendance.attendedDays}
                          </td>
                          <td className="py-1.5 px-1">
                            {isInactive ? "-" : rec.attendance.sickCount}
                          </td>
                          <td className="py-1.5 px-1">
                            {isInactive ? "-" : rec.attendance.leaveCount}
                          </td>
                          <td className="py-1.5 px-1">
                            {isInactive ? "-" : rec.attendance.absentCount}
                          </td>
                          <td className="py-1.5 px-1 font-bold">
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
                <div className="grid grid-cols-12 gap-2.5 a4-avoid-break">
                  {/* 1. Characteristics 8 items */}
                  <div className="col-span-4">
                    <table className="a4-table text-[9.5px]">
                      <thead>
                        <tr className="bg-slate-100 font-bold">
                          <th className="py-1 px-1.5 text-left">
                            คุณลักษณะอันพึงประสงค์ (8 ข้อ)
                          </th>
                          <th className="py-1 px-1 text-center w-9">ระดับ</th>
                        </tr>
                      </thead>
                      <tbody>
                        {CHARACTERISTIC_ITEMS.map((item, idx) => (
                          <tr key={item.key}>
                            <td className="py-0.5 px-1.5 truncate max-w-[135px]">
                              {item.label}
                            </td>
                            <td className="py-0.5 px-1 text-center">
                              {isInactive
                                ? "-"
                                : charMap[item.key] ??
                                  charMap[String(idx + 1)] ??
                                  "-"}
                            </td>
                          </tr>
                        ))}
                        <tr className="bg-slate-100 font-bold">
                          <td className="py-1 px-1.5">สรุปผลประเมิน</td>
                          <td className="py-1 px-1 text-center">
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
                    <table className="a4-table text-[9.5px]">
                      <thead>
                        <tr className="bg-slate-100 font-bold">
                          <th className="py-1 px-1.5 text-left">
                            อ่าน คิดวิเคราะห์ เขียน (5 ข้อ)
                          </th>
                          <th className="py-1 px-1 text-center w-9">ระดับ</th>
                        </tr>
                      </thead>
                      <tbody>
                        {READING_WRITING_ITEMS.map((item, idx) => (
                          <tr key={item.key}>
                            <td className="py-0.5 px-1.5 truncate max-w-[135px]">
                              {item.label}
                            </td>
                            <td className="py-0.5 px-1 text-center">
                              {isInactive
                                ? "-"
                                : rwMap[item.key] ??
                                  rwMap[String(idx + 1)] ??
                                  "-"}
                            </td>
                          </tr>
                        ))}
                        <tr className="bg-slate-50">
                          <td className="py-0.5 px-1.5">
                            การอ่าน / คิดวิเคราะห์ / เขียน
                          </td>
                          <td className="py-0.5 px-1 text-center font-semibold">
                            {isInactive
                              ? "-"
                              : `${rec.readingWriting.reading.code}/${rec.readingWriting.thinking.code}/${rec.readingWriting.writing.code}`}
                          </td>
                        </tr>
                        <tr className="bg-slate-100 font-bold">
                          <td className="py-1 px-1.5">สรุปภาพรวม</td>
                          <td className="py-1 px-1 text-center">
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
                    <table className="a4-table text-[9.5px]">
                      <thead>
                        <tr className="bg-slate-100 font-bold">
                          <th className="py-1 px-1.5 text-left">
                            สมรรถนะสำคัญ (5 ด้าน)
                          </th>
                          <th className="py-1 px-1 text-center w-11">
                            คะแนน
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {COMPETENCY_ITEMS.map((item) => (
                          <tr key={item.key}>
                            <td className="py-0.5 px-1.5 truncate max-w-[130px]">
                              {item.label}
                            </td>
                            <td className="py-0.5 px-1 text-center">
                              {isInactive
                                ? "-"
                                : rec.competencies.aspectTotals[item.key] ?? 0}
                            </td>
                          </tr>
                        ))}
                        <tr className="bg-slate-50">
                          <td className="py-0.5 px-1.5">ค่าเฉลี่ย 5 ด้าน</td>
                          <td className="py-0.5 px-1 text-center font-semibold">
                            {rec.competencies.overall.percent === null
                              ? "-"
                              : `${rec.competencies.overall.percent}%`}
                          </td>
                        </tr>
                        <tr className="bg-slate-100 font-bold">
                          <td className="py-1 px-1.5">สรุปผลประเมิน</td>
                          <td className="py-1 px-1 text-center">
                            {rec.competencies.overall.code === "-"
                              ? "-"
                              : `${rec.competencies.overall.code} (${rec.competencies.overall.label})`}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Official Signatures */}
                <div className="pt-4 grid grid-cols-3 gap-5 text-center text-[11px] a4-avoid-break">
                  <div className="space-y-1">
                    {teacher1Sig && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={teacher1Sig.image_data_url}
                        alt="ลายเซ็นครูประจำชั้น"
                        className="h-9 mx-auto object-contain -mb-2"
                      />
                    )}
                    <div>ลงชื่อ............................................</div>
                    <div className="font-semibold">({homeroomTeacher})</div>
                    <div className="text-[10.5px] text-slate-700">
                      ครูประจำชั้น {formatShortClassroom(selectedClassroom)}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      วันที่........../................../..........
                    </div>
                  </div>

                  <div className="space-y-1">
                    {academicSig && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={academicSig.image_data_url}
                        alt="ลายเซ็นหัวหน้าฝ่ายวิชาการ"
                        className="h-9 mx-auto object-contain -mb-2"
                      />
                    )}
                    <div>ลงชื่อ............................................</div>
                    <div className="font-semibold">
                      ({activeYear.academic_head_name || "นางสาวชมพูนุท บุญอากาศ"})
                    </div>
                    <div className="text-[10.5px] text-slate-700">
                      หัวหน้างานวัดผล / หัวหน้าฝ่ายวิชาการ
                    </div>
                    <div className="text-[10px] text-slate-500">
                      วันที่........../................../..........
                    </div>
                  </div>

                  <div className="space-y-1">
                    {directorSig && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={directorSig.image_data_url}
                        alt="ลายเซ็นผู้อำนวยการ"
                        className="h-9 mx-auto object-contain -mb-2"
                      />
                    )}
                    <div>ลงชื่อ............................................</div>
                    <div className="font-semibold">
                      ({activeYear.director_name || "นางสาวอำพร คงเจริญ"})
                    </div>
                    <div className="text-[10.5px] text-slate-700">
                      ผู้อำนวยการ{activeYear.school_name}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      วันที่........../................../..........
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
