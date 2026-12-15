"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import {
  formatShortClassroom,
  ROLE_LABELS,
} from "@/types/database";
import { SetupBanner } from "@/components/setup-banner";
import Footer from "@/components/footer";
import { useESignatures } from "@/lib/use-e-signatures";
import { formatThaiOfficialName } from "@/lib/utils";
import {
  LayoutDashboard,
  Building2,
  Settings,
  Users,
  BookOpen,
  CalendarCheck,
  PenTool,
  Award,
  BarChart3,
  FileSpreadsheet,
  FileUp,
  ShieldCheck,
  Wrench,
  UserSearch,
  LogIn,
  LogOut,
  Menu,
  X,
  GraduationCap,
  School,
} from "lucide-react";

const NAV_ITEMS: Array<{
  href: string;
  label: string;
  sub: string;
  icon: React.ComponentType<{ className?: string }>;
  managerOnly?: boolean;
}> = [
  {
    href: "/",
    label: "แดชบอร์ด",
    sub: "ภาพรวมห้องเรียน",
    icon: LayoutDashboard,
  },
  {
    href: "/executive",
    label: "ภาพรวมทั้งโรงเรียน",
    sub: "สถิติ ป.1–ป.6 & กลุ่มเสี่ยง",
    icon: Building2,
    managerOnly: true,
  },
  {
    href: "/settings",
    label: "ตั้งค่าโรงเรียน/ห้องเรียน",
    sub: "ปีการศึกษา & ครูประจำชั้น",
    icon: Settings,
    managerOnly: true,
  },
  {
    href: "/students",
    label: "รายชื่อนักเรียน",
    sub: "จัดการ & นำเข้า CSV",
    icon: Users,
  },
  {
    href: "/subjects",
    label: "จัดการรายวิชา",
    sub: "โครงสร้างวิชา & สัดส่วนคะแนน",
    icon: BookOpen,
  },
  {
    href: "/attendance",
    label: "เวลาเรียน",
    sub: "บันทึก ป่วย / ลา / ขาด",
    icon: CalendarCheck,
  },
  {
    href: "/scores",
    label: "กรอกคะแนนรายวิชา",
    sub: "ตัวชี้วัด & สอบปลายภาค",
    icon: PenTool,
  },
  {
    href: "/assessments",
    label: "ประเมิน 3 ด้าน",
    sub: "คุณลักษณะ · อ่านคิดเขียน · สมรรถนะ",
    icon: Award,
  },
  {
    href: "/summary",
    label: "สรุปผลการเรียนทั้งห้อง",
    sub: "สรุปการประเมินปี · GPA · กราฟเกรด",
    icon: BarChart3,
  },
  {
    href: "/reports",
    label: "สรุปผลและออกรายงาน",
    sub: "รายงาน ปพ.5 / ปพ.6 (PDF/A4)",
    icon: FileSpreadsheet,
  },
  {
    href: "/import",
    label: "นำเข้า Excel ปพ.5",
    sub: "อัปโหลดไฟล์ .xlsx เดิม",
    icon: FileUp,
    managerOnly: true,
  },
  {
    href: "/remedial",
    label: "บันทึกการซ่อมเสริม",
    sub: "แก้ 0 / ร / มส / มผ",
    icon: Wrench,
  },
  {
    href: "/audit-logs",
    label: "ประวัติการแก้ไขคะแนน",
    sub: "Audit Log ตรวจสอบย้อนหลัง",
    icon: ShieldCheck,
    managerOnly: true,
  },
  {
    href: "/parent",
    label: "พอร์ทัลผู้ปกครอง",
    sub: "ดูเกรด & เวลาเรียน (อ่านอย่างเดียว)",
    icon: UserSearch,
  },
];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    user,
    profile,
    teacher,
    activeYear,
    classrooms,
    selectedClassroom,
    selectedClassroomId,
    setSelectedClassroomId,
    isManager,
    signOut,
  } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { signatures } = useESignatures();
  const schoolLogo = signatures["school_logo"];

  const visibleNavItems = NAV_ITEMS.filter(
    (item) => !item.managerOnly || isManager
  );

  if (pathname === "/login" || pathname.startsWith("/parent")) {
    return (
      <div className="min-h-screen flex flex-col">
        <SetupBanner />
        <main className="flex-1">{children}</main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <SetupBanner />

      <div className="flex-1 flex">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex lg:flex-col lg:w-80 shrink-0 p-4 print:hidden">
          <div className="sticky top-4 glass-panel rounded-3xl p-4 flex flex-col justify-between min-h-[calc(100vh-2.5rem)] border border-white/80">
            <div>
              {/* Brand */}
              <Link
                href="/"
                className="flex items-center gap-2.5 px-1.5 py-2 rounded-2xl hover:bg-white/60 transition-colors mb-4"
              >
                {schoolLogo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={schoolLogo.image_data_url}
                    alt="โลโก้โรงเรียน"
                    className="w-10 h-10 rounded-xl object-contain bg-white/90 p-0.5 shadow-sm shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-teal-600 via-sky-600 to-indigo-600 flex items-center justify-center text-white shadow-md shrink-0">
                    <GraduationCap className="w-5 h-5" />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="font-display font-bold text-slate-800 text-sm leading-tight">
                    ปพ.5 ออนไลน์ (ประถม)
                  </div>
                  <div className="text-[11px] text-teal-700 font-semibold leading-snug mt-0.5 break-words">
                    {activeYear.school_name}
                  </div>
                </div>
              </Link>

              {/* Active Year Pill */}
              <div className="mb-4 px-3 py-2.5 rounded-2xl bg-gradient-to-r from-teal-500/10 via-sky-500/10 to-indigo-500/10 border border-teal-200/60">
                <div className="flex items-center justify-between text-[11px] font-bold text-teal-800">
                  <span>ปีการศึกษา {activeYear.year_be}</span>
                  <span className="px-2 py-0.5 rounded-full bg-teal-600 text-white text-[10px]">
                    ป.1–ป.6
                  </span>
                </div>
                <div className="text-[11px] text-slate-600 mt-1">
                  วันเรียน เทอม 1: {activeYear.term1_days} วัน · เทอม 2:{" "}
                  {activeYear.term2_days} วัน
                </div>
              </div>

              {/* Nav Menu */}
              <nav className="space-y-1">
                {visibleNavItems.map((item) => {
                  const Icon = item.icon;
                  const isActive =
                    item.href === "/"
                      ? pathname === "/"
                      : pathname.startsWith(item.href);

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`flex items-center gap-3 px-3.5 py-2.5 rounded-2xl transition-all group ${
                        isActive
                          ? "bg-gradient-to-r from-teal-600 via-sky-600 to-indigo-600 text-white shadow-md"
                          : "text-slate-700 hover:bg-white/70 hover:text-slate-900"
                      }`}
                    >
                      <div
                        className={`p-1.5 rounded-xl transition-colors ${
                          isActive
                            ? "bg-white/20 text-white"
                            : "bg-slate-100 text-teal-700 group-hover:bg-teal-50"
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs sm:text-[13px] font-bold leading-tight truncate">
                          {item.label}
                        </div>
                        <div
                          className={`text-[10px] truncate mt-0.5 ${
                            isActive ? "text-teal-50/90" : "text-slate-400"
                          }`}
                        >
                          {item.sub}
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </nav>
            </div>

            {/* Sidebar User Card */}
            <div className="mt-6 pt-4 border-t border-slate-200/70">
              {user ? (
                <div className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-white/70 border border-white">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-800 truncate">
                      {profile?.full_name || teacher?.name || user.email}
                    </div>
                    <div className="text-[10px] text-teal-700 font-semibold truncate">
                      {profile?.role
                        ? ROLE_LABELS[profile.role]
                        : teacher?.grade_level || "ครูผู้สอน"}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await signOut();
                      router.push("/login");
                    }}
                    title="ออกจากระบบ"
                    className="p-2 rounded-xl text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors shrink-0"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <Link
                  href="/login"
                  className="w-full py-2.5 px-4 rounded-2xl bg-gradient-to-r from-teal-600 to-sky-600 text-white text-xs font-bold shadow-sm hover:shadow-md transition-all flex items-center justify-center gap-2"
                >
                  <LogIn className="w-4 h-4" />
                  <span>เข้าสู่ระบบ</span>
                </Link>
              )}
            </div>
          </div>
        </aside>

        {/* Main Content Column */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Top Header Bar */}
          <header className="sticky top-0 z-40 px-4 sm:px-6 lg:px-8 pt-4 print:hidden">
            <div className="glass-panel rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 border border-white/80">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  className="lg:hidden p-2 rounded-xl bg-white/80 border border-slate-200 text-slate-700 hover:bg-white"
                  aria-label="เปิดเมนู"
                >
                  <Menu className="w-5 h-5" />
                </button>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <School className="w-4 h-4 text-teal-600 shrink-0 hidden sm:inline-block" />
                    <span className="font-display font-bold text-slate-800 text-sm sm:text-base truncate">
                      {activeYear.school_name}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 truncate hidden sm:block">
                    ผอ. {formatThaiOfficialName(activeYear.director_name)} · หัวหน้าวิชาการ/วัดผล:{" "}
                    {formatThaiOfficialName(activeYear.academic_head_name)}
                  </div>
                </div>
              </div>

              {/* Global Classroom Switcher */}
              <div className="flex items-center gap-2 ml-auto">
                <label className="text-xs font-bold text-slate-600 hidden sm:inline">
                  {isManager ? "ห้องเรียนที่กำลังทำงาน:" : "ชั้นประจำชั้นของฉัน:"}
                </label>
                {!isManager ? (
                  <div className="px-3.5 py-2 rounded-xl text-xs font-bold text-teal-900 bg-teal-50 border border-teal-200">
                    {selectedClassroom
                      ? `ชั้น ${formatShortClassroom(selectedClassroom)}`
                      : "ยังไม่ได้ผูกชั้นประจำชั้น"}
                  </div>
                ) : (
                  <select
                    value={selectedClassroomId}
                    onChange={(e) => setSelectedClassroomId(e.target.value)}
                    className="px-3 py-2 rounded-xl text-xs font-bold text-teal-900 glass-input min-w-[160px]"
                  >
                    {classrooms.length === 0 ? (
                      <option value="">ยังไม่มีห้องเรียน</option>
                    ) : (
                      classrooms.map((room) => (
                        <option key={room.id} value={room.id}>
                          ชั้น {formatShortClassroom(room)} (
                          {room.homeroom_teacher_1_name
                            ? room.homeroom_teacher_1_name.replace(
                                /^(นางสาว|นาง|นาย)/,
                                "ครู"
                              )
                            : "ยังไม่ระบุครู"}
                          )
                        </option>
                      ))
                    )}
                  </select>
                )}
              </div>
            </div>
          </header>

          {/* Mobile Drawer */}
          {mobileMenuOpen && (
            <div className="fixed inset-0 z-50 lg:hidden flex">
              <div
                className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
                onClick={() => setMobileMenuOpen(false)}
              />
              <div className="relative w-80 max-w-[88vw] bg-white/95 backdrop-blur-xl h-full p-4 flex flex-col justify-between shadow-2xl z-10 overflow-y-auto">
                <div>
                  <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-teal-600 to-indigo-600 flex items-center justify-center text-white">
                        <GraduationCap className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="font-display font-bold text-sm text-slate-800">
                          ปพ.5 ออนไลน์
                        </div>
                        <div className="text-[10px] text-teal-700 font-semibold">
                          ปีการศึกษา {activeYear.year_be}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMobileMenuOpen(false)}
                      className="p-1.5 rounded-xl text-slate-500 hover:bg-slate-100"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <nav className="space-y-1">
                    {visibleNavItems.map((item) => {
                      const Icon = item.icon;
                      const isActive =
                        item.href === "/"
                          ? pathname === "/"
                          : pathname.startsWith(item.href);
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => setMobileMenuOpen(false)}
                          className={`flex items-center gap-3 px-3 py-2.5 rounded-2xl text-xs font-bold transition-all ${
                            isActive
                              ? "bg-gradient-to-r from-teal-600 to-indigo-600 text-white shadow-sm"
                              : "text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          <span>{item.label}</span>
                        </Link>
                      );
                    })}
                  </nav>
                </div>

                <div className="pt-4 border-t border-slate-200">
                  {user ? (
                    <button
                      type="button"
                      onClick={async () => {
                        setMobileMenuOpen(false);
                        await signOut();
                        router.push("/login");
                      }}
                      className="w-full py-2.5 px-3 rounded-xl bg-red-50 text-red-700 text-xs font-bold flex items-center justify-center gap-2"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>ออกจากระบบ</span>
                    </button>
                  ) : (
                    <Link
                      href="/login"
                      onClick={() => setMobileMenuOpen(false)}
                      className="w-full py-2.5 px-3 rounded-xl bg-teal-600 text-white text-xs font-bold flex items-center justify-center gap-2"
                    >
                      <LogIn className="w-4 h-4" />
                      <span>เข้าสู่ระบบ</span>
                    </Link>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Page Content */}
          <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-7xl w-full mx-auto print:p-0 print:max-w-none">
            {children}
          </main>

          <Footer />
        </div>
      </div>
    </div>
  );
}
