"use client";

import React from "react";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { formatFullClassroom, formatShortClassroom } from "@/types/database";
import {
  ArrowRight,
  Award,
  BookOpenCheck,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Printer,
} from "lucide-react";

const REPORT_CARDS = [
  {
    href: "/reports/cover",
    badge: "เอกสารที่ 1 · ปพ.5",
    title: "หน้าปก ปพ.5 และสรุปสถิติผลการเรียน",
    description:
      "แบบบันทึกผลการเรียนประจำรายวิชา ระดับประถมศึกษา พร้อมตารางสรุปจำนวนนักเรียนที่ได้แต่ละระดับเกรด (4 ถึง มผ) ครบทุกรายวิชา และช่องลงนามผู้บริหาร",
    icon: FileSpreadsheet,
    accent: "from-teal-600 to-emerald-600",
    pill: "bg-teal-100 text-teal-800",
  },
  {
    href: "/reports/term1",
    badge: "เอกสารที่ 2 · กลางปี",
    title: "ใบรายงานผลการพัฒนาคุณภาพผู้เรียน ภาคเรียนที่ 1",
    description:
      "รายงานคะแนนภาคเรียนที่ 1 (เต็ม 50 คะแนนต่อวิชา) คะแนนรวมและร้อยละเฉลี่ย พร้อมช่องลงนามครูประจำชั้น ผู้ปกครอง และผู้อำนวยการ รองรับพิมพ์รายคนหรือพิมพ์ทั้งห้อง",
    icon: FileText,
    accent: "from-sky-600 to-blue-600",
    pill: "bg-sky-100 text-sky-800",
  },
  {
    href: "/reports/yearly",
    badge: "เอกสารที่ 3 · ปพ.6",
    title: "ใบรายงานผลการพัฒนาคุณภาพผู้เรียน ประจำปี (ปพ.6)",
    description:
      "ใบรายงานผลประจำปีฉบับสมบูรณ์: คะแนนเทอม 1 + เทอม 2 = 100, เกรดรายวิชา, GPA และลำดับที่, สรุปเวลาเรียนตลอดปี, ผลประเมิน 3 ด้านครบทุกข้อ พร้อมความเห็นครูอัจฉริยะและ QR ผู้ปกครอง",
    icon: GraduationCap,
    accent: "from-indigo-600 to-violet-600",
    pill: "bg-indigo-100 text-indigo-800",
  },
  {
    href: "/reports/pp7",
    badge: "เอกสารที่ 4 · ปพ.7",
    title: "ใบรับรองการเป็นนักเรียน / ใบรับรองผลการเรียน (ปพ.7)",
    description:
      "แบบฟอร์มใบรับรองทางการขนาด A4 ดึงชื่อ-รหัสนักเรียน, ระดับชั้น, เกรดเฉลี่ย (GPA), โลโก้โรงเรียน และลายเซ็น ผอ. อัตโนมัติ พร้อมช่องติดรูปถ่ายและ QR ตรวจสอบผลออนไลน์",
    icon: Award,
    accent: "from-amber-600 to-orange-600",
    pill: "bg-amber-100 text-amber-800",
  },
];

export default function ReportsHubPage() {
  const {
    activeYear,
    classrooms,
    selectedClassroom,
    selectedClassroomId,
    setSelectedClassroomId,
  } = useAuth();

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="glass-panel rounded-3xl p-6 border border-white/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-0.5 rounded-full bg-teal-100 text-teal-800 text-xs font-bold mb-1.5">
            <Printer className="w-3.5 h-3.5" />
            <span>
              มาตรฐานกระดาษ A4 · ฟอนต์ Sarabun · ชั้น{" "}
              {formatShortClassroom(selectedClassroom)}
            </span>
          </div>
          <h1 className="font-display font-bold text-xl sm:text-2xl text-slate-800">
            ศูนย์ออกรายงานเอกสาร ปพ.5 และ ปพ.6 (PDF / A4)
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            {activeYear.school_name} · ปีการศึกษา {activeYear.year_be} ·
            เลือกรูปแบบเอกสารที่ต้องการตรวจสอบและสั่งพิมพ์เป็น PDF
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <label className="text-xs font-bold text-slate-600 hidden sm:inline">
            ห้องเรียน:
          </label>
          <select
            value={selectedClassroomId}
            onChange={(e) => setSelectedClassroomId(e.target.value)}
            className="px-3 py-2.5 rounded-xl text-xs font-bold text-teal-900 glass-input"
          >
            {classrooms.map((c) => (
              <option key={c.id} value={c.id}>
                {formatFullClassroom(c)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Report Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {REPORT_CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.href}
              href={card.href}
              className="glass-card rounded-3xl p-6 border border-white/80 hover:bg-white/90 hover:shadow-lg transition-all flex flex-col justify-between gap-5 group"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span
                    className={`px-3 py-1 rounded-full text-[11px] font-bold ${card.pill}`}
                  >
                    {card.badge}
                  </span>
                  <div
                    className={`w-10 h-10 rounded-2xl bg-gradient-to-tr ${card.accent} text-white flex items-center justify-center shadow-sm`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                </div>
                <h2 className="font-display font-bold text-base sm:text-lg text-slate-800 group-hover:text-teal-700 transition-colors">
                  {card.title}
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {card.description}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-200/70 flex items-center justify-between text-xs font-bold text-teal-700">
                <span>เปิดตัวอย่าง A4 และสั่งพิมพ์</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </div>
            </Link>
          );
        })}
      </div>

      {/* Print Tips */}
      <div className="glass-card rounded-3xl p-5 border border-white/80 flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
          <BookOpenCheck className="w-5 h-5" />
        </div>
        <div className="text-xs text-slate-600 space-y-1">
          <div className="font-bold text-slate-800">
            คำแนะนำสำหรับการสั่งพิมพ์เป็นไฟล์ PDF ขนาด A4
          </div>
          <p>
            เมื่อกดปุ่มสั่งพิมพ์ (Ctrl+P หรือปุ่มพิมพ์บนหน้าเอกสาร) ให้เลือกปลายทางเป็น{" "}
            <strong className="text-slate-800">Save as PDF</strong>, ขนาดกระดาษ{" "}
            <strong className="text-slate-800">A4</strong>, ระยะขอบ{" "}
            <strong className="text-slate-800">Default</strong> (ระบบกำหนด{" "}
            <code>@page &#123; size: A4; margin: 15mm; &#125;</code> ไว้ให้แล้ว)
            และเปิดใช้งานตัวเลือก{" "}
            <strong className="text-slate-800">Background graphics</strong>{" "}
            เพื่อให้หัวตารางและเส้นกรอบคมชัดเหมือนต้นฉบับ
          </p>
        </div>
      </div>
    </div>
  );
}
