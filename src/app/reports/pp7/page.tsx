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
  Award,
  Loader2,
  Printer,
} from "lucide-react";

const THAI_MONTHS = [
  "มกราคม",
  "กุมภาพันธ์",
  "มีนาคม",
  "เมษายน",
  "พฤษภาคม",
  "มิถุนายน",
  "กรกฎาคม",
  "สิงหาคม",
  "กันยายน",
  "ตุลาคม",
  "พฤศจิกายน",
  "ธันวาคม",
];

function getTodayThaiDate(): string {
  const now = new Date();
  return `${now.getDate()} ${THAI_MONTHS[now.getMonth()]} ${now.getFullYear() + 543}`;
}

export default function ReportPP7Page() {
  const {
    activeYear,
    classrooms,
    selectedClassroom,
    selectedClassroomId,
    setSelectedClassroomId,
    records,
    loading,
    errorMsg,
  } = useClassroomReportData();
  const { signatures } = useESignatures();

  const directorSig = signatures["director"];
  const schoolLogo = signatures["school_logo"];

  const [selectedStudentId, setSelectedStudentId] = useState<string>("");
  const [certType, setCertType] = useState<"enrollment" | "grades">("enrollment");
  const [docNumber, setDocNumber] = useState<string>(`001/${activeYear.year_be}`);
  const [issueDate, setIssueDate] = useState<string>(getTodayThaiDate());
  const [purpose, setPurpose] = useState<string>(
    "เพื่อใช้ประกอบการสมัครศึกษาต่อ / ติดต่อหน่วยงานที่เกี่ยวข้อง"
  );
  const [validDays, setValidDays] = useState<string>("60");
  const [showQr, setShowQr] = useState<boolean>(true);

  useEffect(() => {
    if (records.length > 0) {
      const exists = records.some((r) => r.student.id === selectedStudentId);
      if (!exists) {
        const firstActive = records.find((r) => r.student.status === "active") || records[0];
        setSelectedStudentId(firstActive.student.id);
      }
    }
  }, [records, selectedStudentId]);

  const currentRecord = useMemo(
    () => records.find((r) => r.student.id === selectedStudentId) || null,
    [records, selectedStudentId]
  );

  return (
    <div className="space-y-6">
      {/* Toolbar (hidden on print) */}
      <div className="glass-panel rounded-3xl p-5 border border-white/80 space-y-4 print:hidden">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Link
              href="/reports"
              className="p-2.5 rounded-xl bg-white/80 hover:bg-white border border-slate-200 text-slate-600 hover:text-slate-900 transition-colors shrink-0"
              title="กลับหน้าศูนย์ออกรายงาน"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold mb-1">
                <Award className="w-3 h-3" />
                <span>ปพ.7 · ใบรับรอง</span>
              </div>
              <h1 className="font-display font-bold text-lg sm:text-xl text-slate-800">
                แบบฟอร์มใบรับรองการเป็นนักเรียน / ผลการเรียน (ปพ.7)
              </h1>
              <p className="text-xs text-slate-600 mt-0.5">
                ชั้น {formatShortClassroom(selectedClassroom)} · ปีการศึกษา{" "}
                {activeYear.year_be}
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

            <select
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              className="px-3 py-2 rounded-xl text-xs font-bold text-slate-800 glass-input min-w-[220px]"
            >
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
              disabled={!currentRecord}
              className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-amber-600 to-orange-600 disabled:opacity-50 text-white text-xs font-bold shadow-md hover:shadow-lg transition-all flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" />
              <span>พิมพ์ใบรับรอง ปพ.7 (A4)</span>
            </button>
          </div>
        </div>

        {/* Certificate Options */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3 pt-2 border-t border-slate-200/70 text-xs">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              ประเภทใบรับรอง
            </label>
            <select
              value={certType}
              onChange={(e) =>
                setCertType(e.target.value as "enrollment" | "grades")
              }
              className="w-full px-3 py-2 rounded-xl glass-input font-semibold text-slate-800"
            >
              <option value="enrollment">ใบรับรองการเป็นนักเรียน</option>
              <option value="grades">ใบรับรองผลการเรียน (ระบุ GPA)</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              เลขที่หนังสือ
            </label>
            <input
              type="text"
              value={docNumber}
              onChange={(e) => setDocNumber(e.target.value)}
              className="w-full px-3 py-2 rounded-xl glass-input text-slate-800"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              วันที่ออกใบรับรอง
            </label>
            <input
              type="text"
              value={issueDate}
              onChange={(e) => setIssueDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl glass-input text-slate-800"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              วัตถุประสงค์
            </label>
            <input
              type="text"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              className="w-full px-3 py-2 rounded-xl glass-input text-slate-800"
            />
          </div>
          <div className="flex flex-col justify-between">
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              อายุใบรับรอง (วัน) & QR
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={validDays}
                onChange={(e) => setValidDays(e.target.value)}
                className="w-16 px-2.5 py-2 rounded-xl glass-input text-slate-800 text-center"
              />
              <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showQr}
                  onChange={(e) => setShowQr(e.target.checked)}
                  className="w-4 h-4 accent-teal-600"
                />
                <span>แนบ QR</span>
              </label>
            </div>
          </div>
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
      ) : !currentRecord ? (
        <div className="glass-card rounded-3xl p-12 text-center text-sm text-slate-500 print:hidden">
          ไม่พบรายชื่อนักเรียนในห้องเรียนนี้
        </div>
      ) : (
        <article className="a4-sheet text-[15px] leading-relaxed text-black flex flex-col justify-between min-h-[265mm]">
          <div>
            {/* Top Row: Document No. & ปพ.7 Badge */}
            <div className="flex items-start justify-between text-[13px] mb-2">
              <div>
                ที่ <span className="font-semibold">{docNumber}</span>
              </div>
              <div className="border-2 border-black px-3 py-0.5 font-bold text-[14px]">
                ปพ.7
              </div>
            </div>

            {/* Center School Logo & Header */}
            <div className="text-center space-y-1.5 mt-2 mb-6">
              {schoolLogo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={schoolLogo.image_data_url}
                  alt="ตราประจำโรงเรียน"
                  className="h-20 w-20 object-contain mx-auto mb-2"
                />
              ) : (
                <div className="h-16 w-16 rounded-full border-2 border-dashed border-slate-400 mx-auto mb-2 flex items-center justify-center text-[10px] text-slate-500">
                  ตราโรงเรียน
                </div>
              )}
              <h2 className="text-[22px] font-bold tracking-wide">
                {certType === "enrollment"
                  ? "ใบรับรองการเป็นนักเรียน"
                  : "ใบรับรองผลการเรียน"}
              </h2>
              <p className="text-[17px] font-bold">{activeYear.school_name}</p>
              <p className="text-[13px]">
                {activeYear.district_name} · {activeYear.address}
              </p>
            </div>

            {/* Main Official Paragraph */}
            <div className="px-4 space-y-5 text-[15.5px] leading-[2.0] text-justify">
              <p className="indent-12">
                หนังสือฉบับนี้ให้ไว้เพื่อรับรองว่า{" "}
                <strong className="font-bold underline decoration-dotted underline-offset-4">
                  {currentRecord.student.prefix}
                  {currentRecord.student.first_name}{" "}
                  {currentRecord.student.last_name}
                </strong>{" "}
                เลขประจำตัวนักเรียน{" "}
                <strong className="font-bold">
                  {currentRecord.student.student_code}
                </strong>{" "}
                กำลังศึกษาอยู่ระดับชั้น{" "}
                <strong className="font-bold">
                  {selectedClassroom?.grade_level || "ประถมศึกษาปีที่ 6"}
                </strong>{" "}
                ห้อง{" "}
                <strong className="font-bold">
                  {selectedClassroom?.room_number || "1"}
                </strong>{" "}
                ปีการศึกษา{" "}
                <strong className="font-bold">{activeYear.year_be}</strong>{" "}
                ณ {activeYear.school_name} จริง
              </p>

              {certType === "grades" && (
                <div className="border border-black rounded p-4 bg-slate-50/50 space-y-1.5 text-[14px] leading-relaxed">
                  <div className="font-bold text-[15px] mb-1">
                    สรุปผลการพัฒนาคุณภาพผู้เรียน ประจำปีการศึกษา{" "}
                    {activeYear.year_be}
                  </div>
                  <div className="grid grid-cols-2 gap-y-1 gap-x-6">
                    <div>
                      ระดับผลการเรียนเฉลี่ย (GPA):{" "}
                      <strong className="font-bold">
                        {currentRecord.gpa !== null
                          ? currentRecord.gpa.toFixed(2)
                          : "-"}
                      </strong>
                    </div>
                    <div>
                      เวลาเรียนตลอดปี:{" "}
                      <strong className="font-bold">
                        {`${currentRecord.attendance.percentage.toFixed(1)}%`}
                      </strong>
                    </div>
                    <div>
                      คุณลักษณะอันพึงประสงค์:{" "}
                      <strong className="font-bold">
                        {currentRecord.characteristics.label}
                      </strong>
                    </div>
                    <div>
                      การอ่าน คิดวิเคราะห์ และเขียน:{" "}
                      <strong className="font-bold">
                        {currentRecord.readingWriting.overall.label}
                      </strong>
                    </div>
                  </div>
                </div>
              )}

              {purpose.trim() && (
                <p className="indent-12">
                  ออกให้ {purpose} ทั้งนี้ ใบรับรองฉบับนี้มีอายุการใช้งาน{" "}
                  <strong>{validDays}</strong> วัน นับตั้งแต่วันที่ออกให้
                </p>
              )}

              <p className="text-center pt-4">
                ให้ไว้ ณ วันที่{" "}
                <strong className="font-bold">{issueDate}</strong>
              </p>
            </div>
          </div>

          {/* Bottom Photo Box & Director Signature */}
          <div className="px-4 pt-8 pb-4 grid grid-cols-2 items-end gap-8 a4-avoid-break">
            <div className="flex items-end gap-4">
              <div className="w-[30mm] h-[40mm] border border-black flex flex-col items-center justify-center text-[11px] text-slate-500 text-center p-1">
                <span>ติดรูปถ่ายนักเรียน</span>
                <span>ขนาด 1.5 นิ้ว</span>
                <span className="text-[9px] mt-1">(ประทับตราโรงเรียน)</span>
              </div>
              {showQr && (
                <ParentQrBadge
                  studentCode={currentRecord.student.student_code}
                  yearBe={activeYear.year_be}
                  size={64}
                  showLabel={true}
                />
              )}
            </div>

            <div className="text-center space-y-1 text-[14px]">
              {directorSig ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={directorSig.image_data_url}
                  alt="ลายเซ็นผู้อำนวยการ"
                  className="h-12 mx-auto object-contain -mb-2"
                />
              ) : (
                <div className="h-10" />
              )}
              <div>ลงชื่อ.........................................................</div>
              <div className="font-bold">
                ({formatThaiOfficialName(activeYear.director_name || "นางสาวอำพร คงเจริญ")})
              </div>
              <div>ผู้อำนวยการ{activeYear.school_name}</div>
            </div>
          </div>
        </article>
      )}
    </div>
  );
}
