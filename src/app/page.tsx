"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { supabase } from "@/lib/supabase/client";
import {
  formatFullClassroom, formatShortClassroom,
  ROLE_LABELS,
  Student,
  Subject,
} from "@/types/database";
import AcademicMonitorPanel from "@/components/academic-monitor-panel";
import { formatThaiOfficialName } from "@/lib/utils";
import {
  Users,
  BookOpen,
  School,
  UserCheck,
  ArrowRight,
  PenTool,
  CalendarCheck,
  FileSpreadsheet,
  Loader2,
  Settings,
} from "lucide-react";

const DEMO_P6_STUDENTS: Student[] = [
  {
    id: "30000000-0000-0000-0601-000000000001",
    classroom_id: "20000000-0000-0000-2569-000000000601",
    seat_no: 1,
    student_code: "2774",
    prefix: "เด็กชาย",
    first_name: "ธนธรณ์",
    last_name: "เพ็ชรมุณี",
    gender: "ชาย",
    status: "active",
  },
  {
    id: "30000000-0000-0000-0601-000000000002",
    classroom_id: "20000000-0000-0000-2569-000000000601",
    seat_no: 2,
    student_code: "2820",
    prefix: "เด็กชาย",
    first_name: "กนกพล",
    last_name: "อินทรประสาท",
    gender: "ชาย",
    status: "active",
  },
];

export default function DashboardPage() {
  const {
    activeYear,
    classrooms,
    teachersRoster,
    setSelectedClassroomId,
    isManager,
    isConfigured,
    isSchemaReady,
  } = useAuth();

  const [students, setStudents] = useState<Student[]>(DEMO_P6_STUDENTS);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    if (!isConfigured || !isSchemaReady || classrooms.length === 0) return;

    let cancelled = false;
    async function fetchOverview() {
      setLoading(true);
      try {
        const roomIds = classrooms.map((c) => c.id);
        const [stuRes, subRes] = await Promise.all([
          supabase
            .from("students")
            .select("*")
            .in("classroom_id", roomIds)
            .order("seat_no", { ascending: true }),
          supabase
            .from("subjects")
            .select("*")
            .in("classroom_id", roomIds)
            .order("sort_order", { ascending: true }),
        ]);

        if (cancelled) return;
        if (stuRes.data) setStudents(stuRes.data as Student[]);
        if (subRes.data) setSubjects(subRes.data as Subject[]);
      } catch (err) {
        console.error("Dashboard load error:", err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchOverview();
    return () => {
      cancelled = true;
    };
  }, [isConfigured, isSchemaReady, classrooms]);

  const activeStudents = students.filter((s) => s.status === "active");
  const maleCount = activeStudents.filter((s) => s.gender === "ชาย").length;
  const femaleCount = activeStudents.filter((s) => s.gender === "หญิง").length;
  const primaryTeachers = teachersRoster.filter(
    (t) => t.default_role !== "director"
  );

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="glass-panel rounded-3xl p-6 sm:p-8 bg-gradient-to-r from-teal-500/10 via-sky-500/10 to-indigo-500/10 border border-white/80">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-100/90 text-teal-800 text-xs font-bold mb-2.5">
              <span>ปีการศึกษา {activeYear.year_be}</span>
              <span>•</span>
              <span>ระดับประถมศึกษา (ป.1–ป.6)</span>
            </div>
            <h1 className="font-display font-bold text-xl sm:text-2xl text-slate-800">
              ระบบบันทึกผลการเรียน ปพ.5 ออนไลน์
            </h1>
            <p className="text-sm sm:text-base font-bold text-teal-800 mt-0.5">
              {activeYear.school_name}
            </p>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              {activeYear.district_name} · ที่อยู่ {activeYear.address}
            </p>
          </div>

          <div className="flex flex-wrap lg:flex-nowrap shrink-0 gap-2">
            <Link
              href="/students"
              className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-teal-600 to-sky-600 text-white font-bold text-xs sm:text-sm shadow-md hover:shadow-lg transition-all flex items-center gap-1.5"
            >
              <Users className="w-4 h-4" />
              <span>จัดการนักเรียน</span>
            </Link>
            <Link
              href="/subjects"
              className="px-4 py-2.5 rounded-2xl bg-white/85 hover:bg-white text-teal-800 border border-teal-200 font-bold text-xs sm:text-sm shadow-xs transition-all flex items-center gap-1.5"
            >
              <BookOpen className="w-4 h-4" />
              <span>จัดการรายวิชา</span>
            </Link>
            {isManager && (
              <Link
                href="/settings"
                className="px-4 py-2.5 rounded-2xl bg-white/85 hover:bg-white text-slate-700 border border-slate-200 font-bold text-xs sm:text-sm shadow-xs transition-all flex items-center gap-1.5"
              >
                <Settings className="w-4 h-4" />
                <span>ตั้งค่าโรงเรียน</span>
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card rounded-2xl p-5 border-l-4 border-l-teal-600">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-xs font-semibold text-slate-500">
                ห้องเรียนประถมศึกษา
              </p>
              <h3 className="text-2xl sm:text-3xl font-extrabold text-teal-700 mt-1">
                {classrooms.length}
              </h3>
            </div>
            <div className="p-2.5 rounded-xl bg-teal-50 text-teal-600">
              <School className="w-5 h-5" />
            </div>
          </div>
          <p className="text-xs text-slate-500 mt-2 font-medium">
            ระดับชั้น ป.1 ถึง ป.6 (ไม่มีระดับอนุบาล)
          </p>
        </div>

        <div className="glass-card rounded-2xl p-5 border-l-4 border-l-sky-600">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-xs font-semibold text-slate-500">
                นักเรียนที่มีสถานะปกติ
              </p>
              <h3 className="text-2xl sm:text-3xl font-extrabold text-sky-700 mt-1">
                {activeStudents.length}
              </h3>
            </div>
            <div className="p-2.5 rounded-xl bg-sky-50 text-sky-600">
              <Users className="w-5 h-5" />
            </div>
          </div>
          <p className="text-xs text-slate-500 mt-2 font-medium">
            ชาย {maleCount} คน · หญิง {femaleCount} คน
          </p>
        </div>

        <div className="glass-card rounded-2xl p-5 border-l-4 border-l-indigo-600">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-xs font-semibold text-slate-500">
                รายวิชาที่เปิดสอนรวม
              </p>
              <h3 className="text-2xl sm:text-3xl font-extrabold text-indigo-700 mt-1">
                {subjects.length || 16}
              </h3>
            </div>
            <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600">
              <BookOpen className="w-5 h-5" />
            </div>
          </div>
          <p className="text-xs text-slate-500 mt-2 font-medium">
            พื้นฐาน · เพิ่มเติม · กิจกรรมพัฒนาผู้เรียน
          </p>
        </div>

        <div className="glass-card rounded-2xl p-5 border-l-4 border-l-amber-500">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-xs font-semibold text-slate-500">
                คณะครูระดับประถมศึกษา
              </p>
              <h3 className="text-2xl sm:text-3xl font-extrabold text-amber-600 mt-1">
                {primaryTeachers.length}
              </h3>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600">
              <UserCheck className="w-5 h-5" />
            </div>
          </div>
          <p className="text-xs text-slate-500 mt-2 font-medium">
            ผอ. {formatThaiOfficialName(activeYear.director_name.replace(/^นางสาว/, ""))}
          </p>
        </div>
      </div>

      {/* Quick Action Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link
          href="/attendance"
          className="glass-card rounded-2xl p-4 hover:bg-white/85 transition-all flex items-center justify-between group border border-white/80"
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-700">
              <CalendarCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-800">
                บันทึกเวลาเรียน
              </div>
              <div className="text-[11px] text-slate-500">
                เช็กป่วย (ป) / ลา (ล) / ขาด (ข)
              </div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 group-hover:translate-x-0.5 transition-all" />
        </Link>

        <Link
          href="/scores"
          className="glass-card rounded-2xl p-4 hover:bg-white/85 transition-all flex items-center justify-between group border border-white/80"
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-sky-50 text-sky-700">
              <PenTool className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-800">
                กรอกคะแนนรายวิชา
              </div>
              <div className="text-[11px] text-slate-500">
                ตัวชี้วัดระหว่างทาง/ปลายทาง
              </div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-sky-600 group-hover:translate-x-0.5 transition-all" />
        </Link>

        <Link
          href="/assessments"
          className="glass-card rounded-2xl p-4 hover:bg-white/85 transition-all flex items-center justify-between group border border-white/80"
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-700">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-800">
                ประเมิน 3 ด้านหลัก
              </div>
              <div className="text-[11px] text-slate-500">
                คุณลักษณะ · อ่านคิดเขียน · สมรรถนะ
              </div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition-all" />
        </Link>

        <Link
          href="/reports"
          className="glass-card rounded-2xl p-4 hover:bg-white/85 transition-all flex items-center justify-between group border border-white/80"
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-50 text-amber-700">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-800">
                สรุปผลและออกรายงาน
              </div>
              <div className="text-[11px] text-slate-500">
                พิมพ์ใบปะหน้า & สรุปเกรด ปพ.5
              </div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-amber-600 group-hover:translate-x-0.5 transition-all" />
        </Link>
      </div>

      {/* Classrooms Table */}
      <div className="glass-card rounded-3xl p-6 border border-white/80">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display font-bold text-base sm:text-lg text-slate-800 flex items-center gap-2">
            <span className="w-2.5 h-6 rounded-full bg-gradient-to-b from-teal-600 to-sky-600" />
            ข้อมูลห้องเรียนและครูประจำชั้น ระดับประถมศึกษา (ป.1–ป.6)
          </h2>
          {loading && (
            <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-700">
            <thead className="bg-slate-50/80 text-xs font-bold text-slate-600 uppercase border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">ระดับชั้น / ห้อง</th>
                <th className="py-3 px-4">ครูประจำชั้นคนที่ 1</th>
                <th className="py-3 px-4">ครูประจำชั้นคนที่ 2</th>
                <th className="py-3 px-4 text-center">จำนวนนักเรียน</th>
                <th className="py-3 px-4 text-center">จำนวนรายวิชา</th>
                <th className="py-3 px-4 text-right">จัดการข้อมูล</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {classrooms.map((room) => {
                const roomStudents = students.filter(
                  (s) => s.classroom_id === room.id && s.status === "active"
                );
                const roomSubjects = subjects.filter(
                  (sub) => sub.classroom_id === room.id
                );

                return (
                  <tr
                    key={room.id}
                    className="hover:bg-white/60 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">
                        {formatFullClassroom(room)}
                      </div>
                      <div className="text-xs text-teal-700 font-semibold">
                        ({formatShortClassroom(room)})
                      </div>
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-800">
                      {formatThaiOfficialName(room.homeroom_teacher_1_name, "-")}
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {formatThaiOfficialName(room.homeroom_teacher_2_name, "-")}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className="px-2.5 py-1 rounded-full bg-sky-50 text-sky-800 border border-sky-200 text-xs font-bold">
                        {roomStudents.length} คน
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200 text-xs font-bold">
                        {roomSubjects.length} วิชา
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                      <Link
                        href="/students"
                        onClick={() => setSelectedClassroomId(room.id)}
                        className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-teal-50 text-teal-700 hover:bg-teal-100 border border-teal-200 inline-block"
                      >
                        รายชื่อนักเรียน
                      </Link>
                      <Link
                        href="/subjects"
                        onClick={() => setSelectedClassroomId(room.id)}
                        className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 inline-block"
                      >
                        รายวิชา
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Academic Progress, Lock Grading & At-Risk Alerts */}
      <AcademicMonitorPanel />

      {/* School Personnel Roster (Primary Only, No Kindergarten) */}
      <div className="glass-card rounded-3xl p-6 border border-white/80">
        <h2 className="font-display font-bold text-base sm:text-lg text-slate-800 flex items-center gap-2 mb-4">
          <span className="w-2.5 h-6 rounded-full bg-gradient-to-b from-indigo-600 to-amber-500" />
          ทำเนียบผู้บริหารและคณะครูระดับประถมศึกษา ({teachersRoster.length} ท่าน)
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {teachersRoster.map((t) => (
            <div
              key={t.id}
              className="p-3.5 rounded-2xl bg-white/75 border border-white shadow-xs flex items-start gap-3"
            >
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-teal-600 to-sky-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
                {t.short_name.replace("ครู", "").slice(0, 2)}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 truncate">
                  {t.name}
                </div>
                <div className="text-[11px] text-teal-700 font-semibold truncate">
                  {t.grade_level}
                </div>
                <div className="text-[10px] text-slate-500 truncate mt-0.5">
                  {ROLE_LABELS[t.default_role]}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
