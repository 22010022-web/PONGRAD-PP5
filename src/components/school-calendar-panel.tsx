"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/context/auth-context";
import { supabase } from "@/lib/supabase/client";
import type { SchoolCalendarDay, SchoolCalendarDayType } from "@/types/database";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";

const DAY_TYPE_META: Record<
  SchoolCalendarDayType,
  { label: string; badge: string }
> = {
  holiday: {
    label: "วันหยุดพิเศษ / งดเช็กชื่อ",
    badge: "bg-rose-100 text-rose-800 border-rose-200",
  },
  makeup: {
    label: "วันเรียนชดเชย (เสาร์-อาทิตย์)",
    badge: "bg-sky-100 text-sky-800 border-sky-200",
  },
  activity: {
    label: "วันกิจกรรมพิเศษ (เปิดเรียน)",
    badge: "bg-violet-100 text-violet-800 border-violet-200",
  },
};

function formatThaiDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString("th-TH", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function SchoolCalendarPanel() {
  const { activeYear, isConfigured, isSchemaReady } = useAuth();

  const [days, setDays] = useState<SchoolCalendarDay[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [tableMissing, setTableMissing] = useState(false);
  const [msg, setMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [eventDate, setEventDate] = useState<string>(() => {
    const d = new Date();
    const tz = d.getTimezoneOffset() * 60000;
    return new Date(d.getTime() - tz).toISOString().slice(0, 10);
  });
  const [dayType, setDayType] = useState<SchoolCalendarDayType>("holiday");
  const [title, setTitle] = useState<string>("");

  const notify = (type: "success" | "error", text: string) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 4000);
  };

  const loadDays = useCallback(async () => {
    if (!isConfigured || !isSchemaReady || !activeYear?.id) return;
    setLoading(true);
    setTableMissing(false);
    try {
      const { data, error } = await supabase
        .from("school_calendar_days")
        .select("*")
        .eq("academic_year_id", activeYear.id)
        .order("event_date", { ascending: true });

      if (error) {
        if (
          error.message.includes("school_calendar_days") ||
          error.code === "42P01" ||
          error.code === "PGRST205"
        ) {
          setTableMissing(true);
          setDays([]);
          return;
        }
        throw error;
      }
      setDays((data || []) as SchoolCalendarDay[]);
    } catch (err: unknown) {
      notify(
        "error",
        err instanceof Error ? err.message : "โหลดปฏิทินวันหยุดไม่สำเร็จ"
      );
    } finally {
      setLoading(false);
    }
  }, [activeYear?.id, isConfigured, isSchemaReady]);

  useEffect(() => {
    loadDays();
  }, [loadDays]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConfigured || !title.trim() || !eventDate) return;
    setSaving(true);
    try {
      const { error } = await supabase.from("school_calendar_days").upsert(
        {
          academic_year_id: activeYear.id,
          event_date: eventDate,
          day_type: dayType,
          title: title.trim(),
        },
        { onConflict: "academic_year_id,event_date" }
      );
      if (error) throw error;
      setTitle("");
      await loadDays();
      notify("success", "บันทึกวันในปฏิทินโรงเรียนเรียบร้อยแล้ว");
    } catch (err: unknown) {
      notify(
        "error",
        err instanceof Error ? err.message : "บันทึกปฏิทินไม่สำเร็จ"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (row: SchoolCalendarDay) => {
    if (!window.confirm(`ลบรายการ "${row.title}" (${row.event_date}) หรือไม่?`))
      return;
    try {
      const { error } = await supabase
        .from("school_calendar_days")
        .delete()
        .eq("id", row.id);
      if (error) throw error;
      setDays((prev) => prev.filter((d) => d.id !== row.id));
      notify("success", "ลบรายการเรียบร้อยแล้ว");
    } catch (err: unknown) {
      notify("error", err instanceof Error ? err.message : "ลบรายการไม่สำเร็จ");
    }
  };

  const handleSeedThaiHolidays = async () => {
    if (!isConfigured || !activeYear?.id) return;
    const ceYear = activeYear.year_be - 543;
    const nextCeYear = ceYear + 1;
    const presets: Array<{
      academic_year_id: string;
      event_date: string;
      day_type: SchoolCalendarDayType;
      title: string;
    }> = [
      { academic_year_id: activeYear.id, event_date: `${ceYear}-06-03`, day_type: "holiday", title: "วันเฉลิมพระชนมพรรษาสมเด็จพระนางเจ้าฯ พระบรมราชินี" },
      { academic_year_id: activeYear.id, event_date: `${ceYear}-07-28`, day_type: "holiday", title: "วันเฉลิมพระชนมพรรษาพระบาทสมเด็จพระเจ้าอยู่หัว" },
      { academic_year_id: activeYear.id, event_date: `${ceYear}-08-12`, day_type: "holiday", title: "วันแม่แห่งชาติ" },
      { academic_year_id: activeYear.id, event_date: `${ceYear}-10-13`, day_type: "holiday", title: "วันนวมินทรมหาราช" },
      { academic_year_id: activeYear.id, event_date: `${ceYear}-10-23`, day_type: "holiday", title: "วันปิยมหาราช" },
      { academic_year_id: activeYear.id, event_date: `${ceYear}-12-05`, day_type: "holiday", title: "วันพ่อแห่งชาติ" },
      { academic_year_id: activeYear.id, event_date: `${ceYear}-12-10`, day_type: "holiday", title: "วันรัฐธรรมนูญ" },
      { academic_year_id: activeYear.id, event_date: `${ceYear}-12-31`, day_type: "holiday", title: "วันสิ้นปี" },
      { academic_year_id: activeYear.id, event_date: `${nextCeYear}-01-01`, day_type: "holiday", title: "วันขึ้นปีใหม่" },
      { academic_year_id: activeYear.id, event_date: `${nextCeYear}-01-16`, day_type: "holiday", title: "วันครูแห่งชาติ" },
    ];

    setSaving(true);
    try {
      const { error } = await supabase
        .from("school_calendar_days")
        .upsert(presets, { onConflict: "academic_year_id,event_date" });
      if (error) throw error;
      await loadDays();
      notify(
        "success",
        `เพิ่มวันหยุดราชการหลักประจำปีการศึกษา ${activeYear.year_be} (${presets.length} วัน) เรียบร้อยแล้ว`
      );
    } catch (err: unknown) {
      notify(
        "error",
        err instanceof Error ? err.message : "เพิ่มวันหยุดอัตโนมัติไม่สำเร็จ"
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="glass-card rounded-3xl p-5 border border-white/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center shrink-0">
            <CalendarDays className="w-5 h-5" />
          </div>
          <div className="text-xs text-slate-600 space-y-0.5">
            <div className="font-display font-bold text-sm text-slate-800">
              ปฏิทินวันหยุดพิเศษ &amp; วันเรียนชดเชย (ปีการศึกษา {activeYear.year_be})
            </div>
            <p>
              กำหนดครั้งเดียวมีผลทุกชั้น ป.1–ป.6: <strong>วันหยุดพิเศษ</strong> จะล็อกงดเช็กชื่อในหน้าเวลาเรียน ·{" "}
              <strong>วันเรียนชดเชย (เสาร์/อาทิตย์)</strong> จะไปโผล่ในตารางรายเดือนและปุ่มเลื่อนวันอัตโนมัติ
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={saving || tableMissing}
          onClick={handleSeedThaiHolidays}
          className="px-4 py-2.5 rounded-2xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-40"
        >
          <Sparkles className="w-4 h-4 text-amber-600" />
          <span>เพิ่มวันหยุดราชการหลักอัตโนมัติ</span>
        </button>
      </div>

      {tableMissing && (
        <div className="p-4 rounded-2xl border bg-amber-50 border-amber-200 text-amber-950 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            ยังไม่ได้สร้างตาราง <code>pp5.school_calendar_days</code> — กรุณานำไฟล์{" "}
            <code>supabase/migrations/add_school_calendar_days.sql</code> ไปรันใน Supabase SQL Editor
          </span>
        </div>
      )}

      {msg && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-center gap-2 ${
            msg.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-700"
          }`}
        >
          {msg.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{msg.text}</span>
        </div>
      )}

      {/* Add Form */}
      <form
        onSubmit={handleAdd}
        className="glass-card rounded-3xl p-5 border border-white/80 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end text-xs"
      >
        <div className="sm:col-span-3">
          <label className="block font-bold text-slate-700 mb-1">วันที่</label>
          <input
            type="date"
            required
            value={eventDate}
            onChange={(e) => setEventDate(e.target.value)}
            className="w-full px-3 py-2 rounded-xl font-bold glass-input"
          />
        </div>

        <div className="sm:col-span-3">
          <label className="block font-bold text-slate-700 mb-1">ประเภทวัน</label>
          <select
            value={dayType}
            onChange={(e) => setDayType(e.target.value as SchoolCalendarDayType)}
            className="w-full px-3 py-2 rounded-xl font-bold glass-input"
          >
            <option value="holiday">วันหยุดพิเศษ / งดเช็กชื่อ</option>
            <option value="makeup">วันเรียนชดเชย (เสาร์-อาทิตย์)</option>
            <option value="activity">วันกิจกรรมพิเศษ (เปิดเรียน)</option>
          </select>
        </div>

        <div className="sm:col-span-4">
          <label className="block font-bold text-slate-700 mb-1">
            ชื่อวันหยุด / กิจกรรม
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="เช่น เรียนชดเชยวันหยุดพิเศษ, วันพืชมงคล, กีฬาสี"
            className="w-full px-3 py-2 rounded-xl glass-input"
          />
        </div>

        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={saving || tableMissing}
            className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-teal-600 to-indigo-600 text-white font-bold flex items-center justify-center gap-1.5 disabled:opacity-40"
          >
            <Plus className="w-4 h-4" />
            <span>เพิ่มวัน</span>
          </button>
        </div>
      </form>

      {/* List Table */}
      <div className="glass-card rounded-3xl p-5 border border-white/80">
        <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white/80">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 font-bold text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-4 w-44">วันที่</th>
                <th className="py-2.5 px-4 w-52">ประเภท</th>
                <th className="py-2.5 px-4">รายละเอียด</th>
                <th className="py-2.5 px-4 text-right w-20">ลบ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={4} className="py-10 text-center">
                    <Loader2 className="w-6 h-6 animate-spin text-teal-600 mx-auto" />
                  </td>
                </tr>
              ) : days.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-slate-400">
                    ยังไม่มีวันหยุดพิเศษหรือวันเรียนชดเชยในปีการศึกษา {activeYear.year_be}
                  </td>
                </tr>
              ) : (
                days.map((row) => {
                  const meta = DAY_TYPE_META[row.day_type];
                  return (
                    <tr key={row.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-bold text-slate-900 whitespace-nowrap">
                        {formatThaiDate(row.event_date)}
                      </td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full border text-[10.5px] font-bold ${meta.badge}`}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-slate-800">
                        {row.title}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete(row)}
                          className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 border border-red-200"
                          title="ลบรายการ"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
