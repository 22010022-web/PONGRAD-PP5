"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/context/auth-context";
import { supabase } from "@/lib/supabase/client";
import { calculateAttendanceSummary } from "@/lib/grading";
import {
  AttendanceLog,
  AttendanceStatus,
  formatFullClassroom, formatShortClassroom,
  Student,
} from "@/types/database";
import {
  AlertCircle,
  AlertTriangle,
  CalendarCheck,
  CheckCircle2,
  Loader2,
} from "lucide-react";

type DailyStatus = AttendanceStatus | "/";

const STATUS_STYLE: Record<DailyStatus, string> = {
  "/": "bg-emerald-600 text-white",
  ป: "bg-sky-600 text-white",
  ล: "bg-amber-500 text-white",
  ข: "bg-red-600 text-white",
};

const STATUS_LABEL: Record<DailyStatus, string> = {
  "/": "มาเรียน",
  ป: "ป่วย",
  ล: "ลา",
  ข: "ขาด",
};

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

  const [view, setView] = useState<"daily" | "summary">("daily");
  const [term, setTerm] = useState<1 | 2>(1);
  const [logDate, setLogDate] = useState<string>(() => {
    const d = new Date();
    const tz = d.getTimezoneOffset() * 60000;
    return new Date(d.getTime() - tz).toISOString().slice(0, 10);
  });
  const [students, setStudents] = useState<Student[]>([]);
  const [logs, setLogs] = useState<AttendanceLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const notify = (type: "success" | "error", text: string) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 3000);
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
    } catch (err: unknown) {
      notify("error", err instanceof Error ? err.message : "โหลดข้อมูลเวลาเรียนไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, [selectedClassroomId, isConfigured, isSchemaReady]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleSetStatus = async (studentId: string, status: DailyStatus) => {
    if (!isConfigured) {
      notify("error", "กรุณาเชื่อมต่อ Supabase ก่อนบันทึกเวลาเรียน");
      return;
    }
    setSavingId(studentId);
    try {
      if (status === "/") {
        // มาเรียน = ค่าเริ่มต้น ไม่ต้องเก็บลง DB -> ลบ log ของวันนั้นออก
        const { error } = await supabase
          .from("attendance_logs")
          .delete()
          .eq("student_id", studentId)
          .eq("log_date", logDate);
        if (error) throw error;
        setLogs((prev) => prev.filter((l) => !(l.student_id === studentId && l.log_date === logDate)));
      } else {
        const { data, error } = await supabase
          .from("attendance_logs")
          .upsert(
            { student_id: studentId, term, log_date: logDate, status },
            { onConflict: "student_id,log_date" }
          )
          .select()
          .single();
        if (error) throw error;
        setLogs((prev) => [
          ...prev.filter((l) => !(l.student_id === studentId && l.log_date === logDate)),
          data as AttendanceLog,
        ]);
      }
    } catch (err: unknown) {
      notify("error", err instanceof Error ? err.message : "บันทึกเวลาเรียนไม่สำเร็จ");
    } finally {
      setSavingId(null);
    }
  };

  const activeStudents = students.filter((s) => s.status === "active");
  const termDays = term === 1 ? activeYear.term1_days : activeYear.term2_days;
  const dayLogs = logs.filter((l) => l.log_date === logDate);
  const countToday = (st: AttendanceStatus) => dayLogs.filter((l) => l.status === st).length;
  const presentToday = activeStudents.length - dayLogs.filter((l) => activeStudents.some((s) => s.id === l.student_id)).length;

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
            ค่าเริ่มต้นทุกคนคือ <strong>มาเรียน (/)</strong> — คลิกเพื่อเปลี่ยนเป็น ป (ป่วย), ล (ลา), ข (ขาด) ระบบบันทึกทันที
          </p>
        </div>

        <div className="flex p-1 bg-slate-100/90 rounded-2xl self-start lg:self-auto">
          <button
            type="button"
            onClick={() => setView("daily")}
            className={`px-4 py-2 rounded-xl text-xs font-bold ${view === "daily" ? "bg-white text-teal-800 shadow-xs" : "text-slate-600"}`}
          >
            เช็กชื่อรายวัน
          </button>
          <button
            type="button"
            onClick={() => setView("summary")}
            className={`px-4 py-2 rounded-xl text-xs font-bold ${view === "summary" ? "bg-white text-teal-800 shadow-xs" : "text-slate-600"}`}
          >
            สรุปเวลาเรียนตลอดปี
          </button>
        </div>
      </div>

      {msg && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-center gap-2 ${
            msg.type === "success" ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-red-50 border-red-200 text-red-700"
          }`}
        >
          {msg.type === "success" ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{msg.text}</span>
        </div>
      )}

      {/* Filters */}
      <div className="glass-card rounded-3xl p-5 border border-white/80 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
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

          {view === "daily" && (
            <>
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
              <input
                type="date"
                value={logDate}
                onChange={(e) => setLogDate(e.target.value)}
                className="px-3 py-2 rounded-xl text-xs font-bold text-slate-800 glass-input"
              />
              <div className="flex flex-wrap gap-1.5 ml-auto text-[11px] font-bold">
                <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">มา {presentToday}</span>
                <span className="px-2.5 py-1 rounded-full bg-sky-100 text-sky-800">ป {countToday("ป")}</span>
                <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">ล {countToday("ล")}</span>
                <span className="px-2.5 py-1 rounded-full bg-red-100 text-red-700">ข {countToday("ข")}</span>
                <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">เทอมนี้ {termDays} วัน</span>
              </div>
            </>
          )}
        </div>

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
                {students.map((stu) => {
                  const inactive = stu.status !== "active";
                  const todayLog = dayLogs.find((l) => l.student_id === stu.id);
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
                        ) : (
                          <div className="inline-flex p-1 rounded-xl bg-slate-100 gap-1 items-center">
                            {(["/", "ป", "ล", "ข"] as DailyStatus[]).map((opt) => (
                              <button
                                key={opt}
                                type="button"
                                disabled={savingId === stu.id}
                                onClick={() => handleSetStatus(stu.id, opt)}
                                title={STATUS_LABEL[opt]}
                                className={`min-w-[40px] px-3 py-1.5 rounded-lg text-sm font-extrabold transition-all ${
                                  current === opt ? `${STATUS_STYLE[opt]} shadow-xs` : "text-slate-500 hover:bg-white"
                                }`}
                              >
                                {opt}
                              </button>
                            ))}
                            {savingId === stu.id && <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-600 ml-1" />}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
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
