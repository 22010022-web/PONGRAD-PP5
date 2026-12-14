"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/context/auth-context";
import { supabase } from "@/lib/supabase/client";
import { calculateAttendanceSummary } from "@/lib/grading";
import {
  AttendanceLog,
  AttendanceStatus,
  formatFullClassroom,
  formatShortClassroom,
  SchoolCalendarDay,
  Student,
} from "@/types/database";
import {
  AlertCircle,
  AlertTriangle,
  CalendarCheck,
  CalendarDays,
  CheckCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  History,
  Loader2,
  MessageSquareShare,
  Search,
} from "lucide-react";

type DailyStatus = AttendanceStatus | "/";
type AttendanceView = "daily" | "monthly" | "summary";

const STATUS_STYLE: Record<DailyStatus, string> = {
  "/": "bg-emerald-600 text-white",
  ป: "bg-sky-600 text-white",
  ล: "bg-amber-500 text-white",
  ข: "bg-red-600 text-white",
};

const STATUS_SOFT_STYLE: Record<DailyStatus, string> = {
  "/": "bg-emerald-50 text-emerald-700 hover:bg-emerald-100",
  ป: "bg-sky-100 text-sky-800 font-extrabold hover:bg-sky-200",
  ล: "bg-amber-100 text-amber-800 font-extrabold hover:bg-amber-200",
  ข: "bg-red-100 text-red-700 font-extrabold hover:bg-red-200",
};

const STATUS_LABEL: Record<DailyStatus, string> = {
  "/": "มาเรียน",
  ป: "ป่วย",
  ล: "ลา",
  ข: "ขาด",
};

const STATUS_CYCLE: DailyStatus[] = ["/", "ป", "ล", "ข"];

function toLocalIsoDate(d: Date): string {
  const tz = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - tz).toISOString().slice(0, 10);
}

function shiftSchoolDate(
  iso: string,
  deltaDays: number,
  calendarMap: Map<string, SchoolCalendarDay>
): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  for (let guard = 0; guard < 14; guard++) {
    const curIso = toLocalIsoDate(dt);
    const cal = calendarMap.get(curIso);
    const isWknd = dt.getDay() === 0 || dt.getDay() === 6;
    if (cal?.day_type === "makeup") return curIso;
    if (!isWknd && cal?.day_type !== "holiday") return curIso;
    dt.setDate(dt.getDate() + (deltaDays >= 0 ? 1 : -1));
  }
  return toLocalIsoDate(dt);
}

function formatThaiFullDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString("th-TH", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function isWeekendIso(iso: string): boolean {
  const [y, m, d] = iso.split("-").map(Number);
  const day = new Date(y, (m || 1) - 1, d || 1).getDay();
  return day === 0 || day === 6;
}

function getMonthSchoolDays(
  monthYm: string,
  calendarMap: Map<string, SchoolCalendarDay>
): Array<{ iso: string; day: number; weekdayShort: string; calendar?: SchoolCalendarDay }> {
  const [y, m] = monthYm.split("-").map(Number);
  if (!y || !m) return [];
  const daysInMonth = new Date(y, m, 0).getDate();
  const weekdays = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];
  const list: Array<{
    iso: string;
    day: number;
    weekdayShort: string;
    calendar?: SchoolCalendarDay;
  }> = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dt = new Date(y, m - 1, d);
    const dow = dt.getDay();
    const iso = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const cal = calendarMap.get(iso);
    const isWknd = dow === 0 || dow === 6;
    // Include Mon-Fri AND any Sat/Sun marked as makeup or activity
    if (isWknd && cal?.day_type !== "makeup" && cal?.day_type !== "activity") {
      continue;
    }
    list.push({
      iso,
      day: d,
      weekdayShort: weekdays[dow],
      calendar: cal,
    });
  }
  return list;
}

export default function AttendancePage() {
  const {
    activeYear,
    classrooms,
    selectedClassroom,
    selectedClassroomId,
    setSelectedClassroomId,
    isConfigured,
    isSchemaReady,
  } = useAuth();

  const todayIso = useMemo(() => toLocalIsoDate(new Date()), []);

  const [view, setView] = useState<AttendanceView>("daily");
  const [term, setTerm] = useState<1 | 2>(1);
  const [logDate, setLogDate] = useState<string>(todayIso);
  const [monthYm, setMonthYm] = useState<string>(todayIso.slice(0, 7));
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [onlyAbsentFilter, setOnlyAbsentFilter] = useState<boolean>(false);

  const [students, setStudents] = useState<Student[]>([]);
  const [logs, setLogs] = useState<AttendanceLog[]>([]);
  const [calendarDays, setCalendarDays] = useState<SchoolCalendarDay[]>([]);
  const [loading, setLoading] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [copiedLine, setCopiedLine] = useState(false);
  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const notify = (type: "success" | "error", text: string) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 3500);
  };

  const fetchData = useCallback(async () => {
    if (!selectedClassroomId || !isConfigured || !isSchemaReady) return;
    setLoading(true);
    try {
      const { data: stuData, error: stuErr } = await supabase
        .from("students")
        .select("*")
        .eq("classroom_id", selectedClassroomId)
        .order("seat_no", { ascending: true });
      if (stuErr) throw stuErr;
      const stuList = (stuData || []) as Student[];
      setStudents(stuList);

      if (stuList.length > 0) {
        const { data: logData, error: logErr } = await supabase
          .from("attendance_logs")
          .select("*")
          .in("student_id", stuList.map((s) => s.id));
        if (logErr) throw logErr;
        setLogs((logData || []) as AttendanceLog[]);
      } else {
        setLogs([]);
      }

      if (activeYear?.id) {
        const { data: calData, error: calErr } = await supabase
          .from("school_calendar_days")
          .select("*")
          .eq("academic_year_id", activeYear.id);
        if (!calErr && calData) {
          setCalendarDays(calData as SchoolCalendarDay[]);
        }
      }
    } catch (err: unknown) {
      notify("error", err instanceof Error ? err.message : "โหลดข้อมูลเวลาเรียนไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, [selectedClassroomId, activeYear?.id, isConfigured, isSchemaReady]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Optimistic single-cell update (instant UI feedback, zero lag!)
  const handleSetStatus = async (
    studentId: string,
    status: DailyStatus,
    targetDate: string = logDate
  ) => {
    if (!isConfigured) {
      notify("error", "กรุณาเชื่อมต่อ Supabase ก่อนบันทึกเวลาเรียน");
      return;
    }

    const prevLogs = logs;
    // Optimistically update UI immediately
    if (status === "/") {
      setLogs((prev) =>
        prev.filter((l) => !(l.student_id === studentId && l.log_date === targetDate))
      );
    } else {
      const optimistic: AttendanceLog = {
        id: `temp-${studentId}-${targetDate}`,
        student_id: studentId,
        term,
        log_date: targetDate,
        status,
      };
      setLogs((prev) => [
        ...prev.filter((l) => !(l.student_id === studentId && l.log_date === targetDate)),
        optimistic,
      ]);
    }

    try {
      if (status === "/") {
        const { error } = await supabase
          .from("attendance_logs")
          .delete()
          .eq("student_id", studentId)
          .eq("log_date", targetDate);
        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from("attendance_logs")
          .upsert(
            { student_id: studentId, term, log_date: targetDate, status },
            { onConflict: "student_id,log_date" }
          )
          .select()
          .single();
        if (error) throw error;
        setLogs((prev) => [
          ...prev.filter((l) => !(l.student_id === studentId && l.log_date === targetDate)),
          data as AttendanceLog,
        ]);
      }
    } catch (err: unknown) {
      setLogs(prevLogs);
      notify("error", err instanceof Error ? err.message : "บันทึกเวลาเรียนไม่สำเร็จ");
    }
  };

  // 1-Click: มาครบทุกคนวันนี้ (/)
  const handleMarkAllPresentToday = async () => {
    if (!isConfigured || activeStudents.length === 0) return;
    const todayActiveIds = dayLogs
      .filter((l) => activeStudents.some((s) => s.id === l.student_id))
      .map((l) => l.student_id);

    if (todayActiveIds.length === 0) {
      notify("success", "นักเรียนทุกคนมาเรียนครบอยู่แล้วครับ");
      return;
    }

    setBulkBusy(true);
    try {
      const { error } = await supabase
        .from("attendance_logs")
        .delete()
        .eq("log_date", logDate)
        .in("student_id", todayActiveIds);
      if (error) throw error;
      setLogs((prev) =>
        prev.filter((l) => !(l.log_date === logDate && todayActiveIds.includes(l.student_id)))
      );
      notify("success", `ตั้งค่ามาเรียนครบทุกคนเรียบร้อยแล้ว (ล้างสถานะ ${todayActiveIds.length} คน)`);
    } catch (err: unknown) {
      notify("error", err instanceof Error ? err.message : "อัปเดตสถานะไม่สำเร็จ");
    } finally {
      setBulkBusy(false);
    }
  };

  // 1-Click: คัดลอกสถานะจากวันเรียนล่าสุดที่มีบันทึกก่อนหน้าวันนี้
  const handleCopyPreviousDay = async () => {
    if (!isConfigured || activeStudents.length === 0) return;
    const prevDates = Array.from(
      new Set(logs.filter((l) => l.log_date < logDate).map((l) => l.log_date))
    ).sort();
    const lastDate = prevDates[prevDates.length - 1];
    if (!lastDate) {
      notify("error", "ยังไม่พบข้อมูลการเช็กชื่อก่อนหน้าวันนี้");
      return;
    }

    const activeIds = new Set(activeStudents.map((s) => s.id));
    const sourceLogs = logs.filter(
      (l) => l.log_date === lastDate && activeIds.has(l.student_id)
    );
    if (sourceLogs.length === 0) {
      notify("error", "วันเรียนก่อนหน้าไม่มีนักเรียนลา/ป่วย/ขาด");
      return;
    }

    setBulkBusy(true);
    try {
      const payloads = sourceLogs.map((l) => ({
        student_id: l.student_id,
        term,
        log_date: logDate,
        status: l.status,
      }));
      const { data, error } = await supabase
        .from("attendance_logs")
        .upsert(payloads, { onConflict: "student_id,log_date" })
        .select("*");
      if (error) throw error;

      const updatedIds = new Set(payloads.map((p) => p.student_id));
      setLogs((prev) => [
        ...prev.filter((l) => !(l.log_date === logDate && updatedIds.has(l.student_id))),
        ...((data || []) as AttendanceLog[]),
      ]);
      notify(
        "success",
        `คัดลอกสถานะจากวันที่ ${lastDate} มาใส่วันนี้แล้ว (${payloads.length} คน)`
      );
    } catch (err: unknown) {
      notify("error", err instanceof Error ? err.message : "คัดลอกสถานะไม่สำเร็จ");
    } finally {
      setBulkBusy(false);
    }
  };

  const activeStudents = useMemo(
    () => students.filter((s) => s.status === "active"),
    [students]
  );

  const termDays = term === 1 ? activeYear.term1_days : activeYear.term2_days;
  const dayLogs = useMemo(
    () => logs.filter((l) => l.log_date === logDate),
    [logs, logDate]
  );

  const dayLogByStudent = useMemo(() => {
    const m = new Map<string, AttendanceLog>();
    dayLogs.forEach((l) => m.set(l.student_id, l));
    return m;
  }, [dayLogs]);

  const logByStudentDate = useMemo(() => {
    const m = new Map<string, AttendanceStatus>();
    logs.forEach((l) => m.set(`${l.student_id}:${l.log_date}`, l.status));
    return m;
  }, [logs]);

  const countToday = (st: AttendanceStatus) =>
    activeStudents.filter((s) => dayLogByStudent.get(s.id)?.status === st).length;
  const presentToday =
    activeStudents.length -
    activeStudents.filter((s) => dayLogByStudent.has(s.id)).length;

  // 1-Click: คัดลอกรายงานสรุปส่ง LINE กลุ่มโรงเรียน
  const handleCopyLineSummary = async () => {
    const males = activeStudents.filter((s) => s.gender === "ชาย");
    const females = activeStudents.filter((s) => s.gender === "หญิง");
    const malePresent = males.filter((s) => !dayLogByStudent.has(s.id)).length;
    const femalePresent = females.filter((s) => !dayLogByStudent.has(s.id)).length;
    const pct =
      activeStudents.length > 0
        ? ((presentToday * 100) / activeStudents.length).toFixed(1)
        : "0.0";

    const listByStatus = (st: AttendanceStatus) => {
      const matched = activeStudents.filter(
        (s) => dayLogByStudent.get(s.id)?.status === st
      );
      if (matched.length === 0) return "-";
      return matched
        .map((s) => `เลขที่ ${s.seat_no} ${s.prefix}${s.first_name} ${s.last_name}`)
        .join(", ");
    };

    const text = [
      `📋 รายงานการมาเรียน ชั้น ${formatShortClassroom(selectedClassroom)} (${activeYear.school_name})`,
      `📅 ${formatThaiFullDate(logDate)}`,
      `👦 ชาย: มา ${malePresent}/${males.length} คน`,
      `👧 หญิง: มา ${femalePresent}/${females.length} คน`,
      `✅ รวมมาเรียน: ${presentToday}/${activeStudents.length} คน (${pct}%)`,
      `------------------`,
      `🏥 ป่วย (${countToday("ป")}): ${listByStatus("ป")}`,
      `📝 ลา (${countToday("ล")}): ${listByStatus("ล")}`,
      `❌ ขาด (${countToday("ข")}): ${listByStatus("ข")}`,
    ].join("\n");

    try {
      await navigator.clipboard.writeText(text);
      setCopiedLine(true);
      notify("success", "คัดลอกรายงานการมาเรียนแล้ว นำไปวางส่งใน LINE ได้ทันที!");
      setTimeout(() => setCopiedLine(false), 3000);
    } catch {
      notify("error", "ไม่สามารถคัดลอกข้อความได้");
    }
  };

  const filteredDailyStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((stu) => {
      if (onlyAbsentFilter && (stu.status !== "active" || !dayLogByStudent.has(stu.id))) {
        return false;
      }
      if (!q) return true;
      const full = `${stu.seat_no} ${stu.student_code} ${stu.prefix}${stu.first_name} ${stu.last_name}`.toLowerCase();
      return full.includes(q);
    });
  }, [students, searchQuery, onlyAbsentFilter, dayLogByStudent]);

  const calendarByDate = useMemo(() => {
    const m = new Map<string, SchoolCalendarDay>();
    calendarDays.forEach((d) => m.set(d.event_date, d));
    return m;
  }, [calendarDays]);

  const currentDayCalendar = calendarByDate.get(logDate);
  const isSelectedHoliday = currentDayCalendar?.day_type === "holiday";

  const monthWeekdays = useMemo(
    () => getMonthSchoolDays(monthYm, calendarByDate),
    [monthYm, calendarByDate]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="glass-panel rounded-3xl p-6 border border-white/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold mb-1.5">
            <CalendarCheck className="w-3.5 h-3.5" />
            <span>ชั้น {formatShortClassroom(selectedClassroom)}</span>
            <span>•</span>
            <span>
              วันเรียนเต็ม {activeYear.term1_days + activeYear.term2_days} วัน ({activeYear.term1_days}+{activeYear.term2_days})
            </span>
          </div>
          <h1 className="font-display font-bold text-xl sm:text-2xl text-slate-800">บันทึกเวลาเรียน</h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            ค่าเริ่มต้นทุกคนคือ <strong>มาเรียน (/)</strong> — จิ้มเพื่อเปลี่ยนเป็น ป (ป่วย), ล (ลา), ข (ขาด) บันทึกทันทีแบบไม่ต้องรอ
          </p>
        </div>

        <div className="flex flex-wrap p-1 bg-slate-100/90 rounded-2xl self-start lg:self-auto gap-1">
          <button
            type="button"
            onClick={() => setView("daily")}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${view === "daily" ? "bg-white text-teal-800 shadow-xs" : "text-slate-600"}`}
          >
            เช็กชื่อรายวัน
          </button>
          <button
            type="button"
            onClick={() => setView("monthly")}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all inline-flex items-center gap-1 ${view === "monthly" ? "bg-white text-teal-800 shadow-xs" : "text-slate-600"}`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            <span>ตารางรายเดือน</span>
          </button>
          <button
            type="button"
            onClick={() => setView("summary")}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${view === "summary" ? "bg-white text-teal-800 shadow-xs" : "text-slate-600"}`}
          >
            สรุปตลอดปี
          </button>
        </div>
      </div>

      {msg && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-center gap-2 ${
            msg.type === "success" ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-red-50 border-red-200 text-red-700"
          }`}
        >
          {msg.type === "success" ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{msg.text}</span>
        </div>
      )}

      {/* Main Card */}
      <div className="glass-card rounded-3xl p-5 border border-white/80 space-y-4">
        {/* Top Controls Row */}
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

          {(view === "daily" || view === "monthly") && (
            <div className="flex p-1 bg-slate-100 rounded-xl">
              {([1, 2] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTerm(t)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold ${term === t ? "bg-white text-teal-800 shadow-xs" : "text-slate-500"}`}
                >
                  เทอม {t}
                </button>
              ))}
            </div>
          )}

          {view === "daily" && (
            <>
              {/* Quick Date Navigator */}
              <div className="inline-flex items-center gap-1 bg-white/80 p-1 rounded-xl border border-slate-200">
                <button
                  type="button"
                  onClick={() =>
                    setLogDate((d) => shiftSchoolDate(d, -1, calendarByDate))
                  }
                  title="วันเรียนก่อนหน้า"
                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <input
                  type="date"
                  value={logDate}
                  onChange={(e) => setLogDate(e.target.value)}
                  className="px-1.5 py-1 text-xs font-bold text-slate-800 bg-transparent outline-none"
                />
                <button
                  type="button"
                  onClick={() =>
                    setLogDate((d) => shiftSchoolDate(d, 1, calendarByDate))
                  }
                  title="วันเรียนถัดไป"
                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setLogDate(todayIso)}
                  className="px-2.5 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 text-[11px] font-bold"
                >
                  วันนี้
                </button>
              </div>

              <span className="text-xs font-bold text-slate-700 px-1 flex flex-wrap items-center gap-1.5">
                <span>{formatThaiFullDate(logDate)}</span>
                {currentDayCalendar?.day_type === "holiday" && (
                  <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200 text-[10px]">
                    วันหยุดพิเศษ: {currentDayCalendar.title}
                  </span>
                )}
                {currentDayCalendar?.day_type === "makeup" && (
                  <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 border border-sky-200 text-[10px]">
                    วันเรียนชดเชย: {currentDayCalendar.title}
                  </span>
                )}
                {currentDayCalendar?.day_type === "activity" && (
                  <span className="px-2 py-0.5 rounded-full bg-violet-100 text-violet-800 border border-violet-200 text-[10px]">
                    กิจกรรมพิเศษ: {currentDayCalendar.title}
                  </span>
                )}
                {!currentDayCalendar && isWeekendIso(logDate) && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px]">
                    วันหยุดเสาร์-อาทิตย์
                  </span>
                )}
              </span>

              <div className="flex flex-wrap gap-1.5 ml-auto text-[11px] font-bold">
                <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">มา {presentToday}</span>
                <span className="px-2.5 py-1 rounded-full bg-sky-100 text-sky-800">ป {countToday("ป")}</span>
                <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">ล {countToday("ล")}</span>
                <span className="px-2.5 py-1 rounded-full bg-red-100 text-red-700">ข {countToday("ข")}</span>
                <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">เทอมนี้ {termDays} วัน</span>
              </div>
            </>
          )}

          {view === "monthly" && (
            <div className="flex items-center gap-2">
              <input
                type="month"
                value={monthYm}
                onChange={(e) => setMonthYm(e.target.value)}
                className="px-3 py-2 rounded-xl text-xs font-bold text-slate-800 glass-input"
              />
              <span className="text-xs text-slate-500">
                คลิกที่ช่องเพื่อวนสถานะ: <strong>/ → ป → ล → ข → /</strong> (รวมวันเรียนชดเชยเสาร์-อาทิตย์ และล็อกวันหยุดพิเศษอัตโนมัติ)
              </span>
            </div>
          )}
        </div>

        {/* Holiday Notice Banner in Daily View */}
        {view === "daily" && isSelectedHoliday && currentDayCalendar && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>
              วันที่ {formatThaiFullDate(logDate)} เป็น<strong>วันหยุดพิเศษ ({currentDayCalendar.title})</strong> — ระบบงดเช็กชื่อวันนี้เพื่อป้องกันการบันทึกผิดวัน
            </span>
          </div>
        )}

        {/* Convenience Action Bar for Daily View */}
        {view === "daily" && students.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1 pb-1 border-y border-slate-200/70">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={bulkBusy}
                onClick={handleMarkAllPresentToday}
                className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>มาครบทุกคน (/)</span>
              </button>

              <button
                type="button"
                disabled={bulkBusy}
                onClick={handleCopyPreviousDay}
                className="px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800 text-xs font-bold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <History className="w-3.5 h-3.5" />
                <span>คัดลอกจากวันก่อนหน้า</span>
              </button>

              <button
                type="button"
                onClick={handleCopyLineSummary}
                className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:opacity-95 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-all"
              >
                {copiedLine ? <Copy className="w-3.5 h-3.5" /> : <MessageSquareShare className="w-3.5 h-3.5" />}
                <span>{copiedLine ? "คัดลอกแล้ว!" : "คัดลอกสรุปส่ง LINE"}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ค้นหาเลขที่ / ชื่อ..."
                  className="pl-8 pr-3 py-1.5 rounded-xl text-xs glass-input w-44"
                />
              </div>

              <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 cursor-pointer px-2 py-1 rounded-xl bg-slate-100">
                <input
                  type="checkbox"
                  checked={onlyAbsentFilter}
                  onChange={(e) => setOnlyAbsentFilter(e.target.checked)}
                  className="accent-teal-600"
                />
                <span>เฉพาะไม่มาเรียน</span>
              </label>
            </div>
          </div>
        )}

        {/* Content Views */}
        {loading ? (
          <div className="py-10 text-center">
            <Loader2 className="w-6 h-6 animate-spin text-teal-600 mx-auto" />
          </div>
        ) : students.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">ยังไม่มีรายชื่อนักเรียนในห้องเรียนนี้</div>
        ) : view === "daily" ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-700">
              <thead className="bg-slate-50/80 text-xs font-bold text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-3 text-center w-16">เลขที่</th>
                  <th className="py-3 px-3">ชื่อ - นามสกุล</th>
                  <th className="py-3 px-4 text-center">สถานะวันที่ {logDate}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredDailyStudents.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-8 text-center text-xs text-slate-400">
                      ไม่พบนักเรียนตามเงื่อนไขที่กรอง
                    </td>
                  </tr>
                ) : (
                  filteredDailyStudents.map((stu) => {
                    const inactive = stu.status !== "active";
                    const todayLog = dayLogByStudent.get(stu.id);
                    const current: DailyStatus = todayLog?.status || "/";
                    return (
                      <tr key={stu.id} className={`hover:bg-white/60 ${inactive ? "opacity-50" : ""}`}>
                        <td className="py-2.5 px-3 text-center font-bold">{stu.seat_no}</td>
                        <td className="py-2.5 px-3 font-bold text-slate-900">
                          {stu.prefix}
                          {stu.first_name} {stu.last_name}
                          {inactive && (
                            <span className="ml-2 text-[10px] px-2 py-0.5 rounded-full bg-slate-200 text-slate-600">
                              {stu.status === "transferred" ? "ย้าย" : "ออก"}
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-4 text-center">
                          {inactive ? (
                            <span className="text-xs text-slate-400">-</span>
                          ) : isSelectedHoliday ? (
                            <span className="px-3 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold">
                              วันหยุด
                            </span>
                          ) : (
                            <div className="inline-flex p-1 rounded-xl bg-slate-100 gap-1 items-center">
                              {(["/", "ป", "ล", "ข"] as DailyStatus[]).map((opt) => (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() => handleSetStatus(stu.id, opt)}
                                  title={STATUS_LABEL[opt]}
                                  className={`min-w-[42px] px-3 py-1.5 rounded-lg text-sm font-extrabold transition-all ${
                                    current === opt
                                      ? `${STATUS_STYLE[opt]} shadow-xs`
                                      : "text-slate-500 hover:bg-white"
                                  }`}
                                >
                                  {opt}
                                </button>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        ) : view === "monthly" ? (
          <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white/80">
            <table className="w-full text-left text-xs text-slate-700 border-collapse">
              <thead className="bg-slate-50 font-bold text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-2 text-center w-12 sticky left-0 bg-slate-50 z-10">เลขที่</th>
                  <th className="py-2.5 px-3 min-w-[165px] sticky left-12 bg-slate-50 z-10 border-r border-slate-200">
                    ชื่อ - นามสกุล
                  </th>
                  {monthWeekdays.map((d) => (
                    <th
                      key={d.iso}
                      title={d.calendar ? `${d.calendar.title}` : d.iso}
                      className={`py-1.5 px-1 text-center min-w-[36px] ${
                        d.calendar?.day_type === "holiday"
                          ? "bg-rose-100 text-rose-800"
                          : d.calendar?.day_type === "makeup"
                            ? "bg-sky-100 text-sky-900"
                            : d.calendar?.day_type === "activity"
                              ? "bg-violet-100 text-violet-900"
                              : d.iso === todayIso
                                ? "bg-teal-100 text-teal-900"
                                : ""
                      }`}
                    >
                      <div className="text-[9px] font-normal opacity-80">{d.weekdayShort}</div>
                      <div>{d.day}</div>
                      {d.calendar?.day_type === "makeup" && (
                        <div className="text-[8px] font-bold text-sky-700 leading-none">ชดเชย</div>
                      )}
                      {d.calendar?.day_type === "holiday" && (
                        <div className="text-[8px] font-bold text-rose-700 leading-none">หยุด</div>
                      )}
                      {d.calendar?.day_type === "activity" && (
                        <div className="text-[8px] font-bold text-violet-700 leading-none">กิจกรรม</div>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeStudents.map((stu) => (
                  <tr key={stu.id} className="hover:bg-teal-50/20">
                    <td className="py-1.5 px-2 text-center font-bold sticky left-0 bg-white/95 z-10">
                      {stu.seat_no}
                    </td>
                    <td className="py-1.5 px-3 font-bold text-slate-900 sticky left-12 bg-white/95 z-10 border-r border-slate-100 whitespace-nowrap">
                      {stu.prefix}
                      {stu.first_name} {stu.last_name}
                    </td>
                    {monthWeekdays.map((d) => {
                      if (d.calendar?.day_type === "holiday") {
                        return (
                          <td
                            key={`${stu.id}-${d.iso}`}
                            title={`วันหยุดพิเศษ: ${d.calendar.title}`}
                            className="p-0.5 text-center bg-rose-50/70"
                          >
                            <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg text-[9px] font-bold text-rose-400">
                              หยุด
                            </span>
                          </td>
                        );
                      }
                      const cur: DailyStatus =
                        logByStudentDate.get(`${stu.id}:${d.iso}`) || "/";
                      const nextIdx =
                        (STATUS_CYCLE.indexOf(cur) + 1) % STATUS_CYCLE.length;
                      const nextStatus = STATUS_CYCLE[nextIdx];
                      return (
                        <td
                          key={`${stu.id}-${d.iso}`}
                          className={`p-0.5 text-center ${
                            d.calendar?.day_type === "makeup" ? "bg-sky-50/50" : ""
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleSetStatus(stu.id, nextStatus, d.iso)}
                            title={`${stu.first_name} วันที่ ${d.iso}${d.calendar ? ` (${d.calendar.title})` : ""}: ${STATUS_LABEL[cur]} (คลิกเปลี่ยนเป็น ${STATUS_LABEL[nextStatus]})`}
                            className={`w-7 h-7 rounded-lg text-[11px] font-bold transition-colors ${STATUS_SOFT_STYLE[cur]}`}
                          >
                            {cur}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-700">
              <thead className="bg-slate-50/80 text-xs font-bold text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-3 text-center w-14" rowSpan={2}>เลขที่</th>
                  <th className="py-3 px-3" rowSpan={2}>ชื่อ - นามสกุล</th>
                  <th className="py-2 px-3 text-center border-l border-slate-200" colSpan={3}>เทอม 1</th>
                  <th className="py-2 px-3 text-center border-l border-slate-200" colSpan={3}>เทอม 2</th>
                  <th className="py-2 px-3 text-center border-l border-slate-200" colSpan={3}>รวมทั้งปี</th>
                  <th className="py-3 px-3 text-center border-l border-slate-200" rowSpan={2}>วันมาเรียน</th>
                  <th className="py-3 px-3 text-center" rowSpan={2}>ร้อยละ</th>
                </tr>
                <tr className="text-[11px]">
                  {[0, 1, 2].map((g) => (
                    <React.Fragment key={g}>
                      <th className="py-1.5 px-2 text-center border-l border-slate-200 text-sky-700">ป</th>
                      <th className="py-1.5 px-2 text-center text-amber-700">ล</th>
                      <th className="py-1.5 px-2 text-center text-red-600">ข</th>
                    </React.Fragment>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeStudents.map((stu) => {
                  const sl = logs.filter((l) => l.student_id === stu.id);
                  const c = (t: 1 | 2, st: AttendanceStatus) => sl.filter((l) => l.term === t && l.status === st).length;
                  const sick = c(1, "ป") + c(2, "ป");
                  const leave = c(1, "ล") + c(2, "ล");
                  const absent = c(1, "ข") + c(2, "ข");
                  const sum = calculateAttendanceSummary({
                    term1Days: activeYear.term1_days,
                    term2Days: activeYear.term2_days,
                    sickCount: sick,
                    leaveCount: leave,
                    absentCount: absent,
                  });
                  return (
                    <tr key={stu.id} className={sum.isRiskMs ? "bg-red-50/70" : "hover:bg-white/60"}>
                      <td className="py-2.5 px-3 text-center font-bold">{stu.seat_no}</td>
                      <td className="py-2.5 px-3 font-bold text-slate-900">
                        {stu.prefix}
                        {stu.first_name} {stu.last_name}
                      </td>
                      <td className="py-2.5 px-2 text-center border-l border-slate-100">{c(1, "ป")}</td>
                      <td className="py-2.5 px-2 text-center">{c(1, "ล")}</td>
                      <td className="py-2.5 px-2 text-center">{c(1, "ข")}</td>
                      <td className="py-2.5 px-2 text-center border-l border-slate-100">{c(2, "ป")}</td>
                      <td className="py-2.5 px-2 text-center">{c(2, "ล")}</td>
                      <td className="py-2.5 px-2 text-center">{c(2, "ข")}</td>
                      <td className="py-2.5 px-2 text-center border-l border-slate-100 font-bold text-sky-700">{sick}</td>
                      <td className="py-2.5 px-2 text-center font-bold text-amber-700">{leave}</td>
                      <td className="py-2.5 px-2 text-center font-bold text-red-600">{absent}</td>
                      <td className="py-2.5 px-3 text-center border-l border-slate-100 font-bold">
                        {sum.attendedDays}/{sum.totalDays}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${
                            sum.isRiskMs ? "bg-red-600 text-white" : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          {sum.isRiskMs && <AlertTriangle className="w-3 h-3" />}
                          {sum.percentage.toFixed(2)}%{sum.isRiskMs && " เสี่ยง มส"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="text-[11px] text-slate-500 mt-3">
              วันมาเรียน = (วันเรียนเต็มเทอม 1 + เทอม 2) − ป่วย − ลา − ขาด · ร้อยละ = วันมาเรียน × 100 ÷ วันเรียนเต็ม · ต่ำกว่า 80% แสดงสีแดง (เสี่ยงไม่มีสิทธิ์สอบ มส)
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
