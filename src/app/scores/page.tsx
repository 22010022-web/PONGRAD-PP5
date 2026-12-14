"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { supabase } from "@/lib/supabase/client";
import { calculateTermMaxScores } from "@/lib/grading";
import { formatFullClassroom, formatShortClassroom, Subject } from "@/types/database";
import { ArrowRight, Loader2, PenTool } from "lucide-react";

export default function ScoresHubPage() {
  const { classrooms, selectedClassroom, selectedClassroomId, setSelectedClassroomId, isConfigured, isSchemaReady } =
    useAuth();
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [indicatorCount, setIndicatorCount] = useState<Record<string, { t1: number; t2: number }>>({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!selectedClassroomId || !isConfigured || !isSchemaReady) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      const { data } = await supabase
        .from("subjects")
        .select("*")
        .eq("classroom_id", selectedClassroomId)
        .order("sort_order", { ascending: true });
      const list = (data || []) as Subject[];
      const counts: Record<string, { t1: number; t2: number }> = {};
      if (list.length > 0) {
        const { data: inds } = await supabase
          .from("indicators")
          .select("subject_id, term")
          .in("subject_id", list.map((s) => s.id));
        (inds || []).forEach((i: { subject_id: string; term: number }) => {
          counts[i.subject_id] = counts[i.subject_id] || { t1: 0, t2: 0 };
          if (i.term === 1) counts[i.subject_id].t1++;
          else counts[i.subject_id].t2++;
        });
      }
      if (!cancelled) {
        setSubjects(list);
        setIndicatorCount(counts);
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedClassroomId, isConfigured, isSchemaReady]);

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-3xl p-6 border border-white/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-0.5 rounded-full bg-sky-100 text-sky-800 text-xs font-bold mb-1.5">
            <PenTool className="w-3.5 h-3.5" />
            <span>ชั้น {formatShortClassroom(selectedClassroom)}</span>
          </div>
          <h1 className="font-display font-bold text-xl sm:text-2xl text-slate-800">กรอกคะแนนรายวิชา</h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            เลือกรายวิชาเพื่อเปิดตารางกรอกคะแนน (คะแนนแต่ละภาคเรียนปรับเป็นเต็ม 50 รวมทั้งปีเต็ม 100)
          </p>
        </div>
        <select
          value={selectedClassroomId}
          onChange={(e) => setSelectedClassroomId(e.target.value)}
          className="px-3 py-2.5 rounded-xl text-xs font-bold text-teal-900 glass-input self-start sm:self-auto"
        >
          {classrooms.map((c) => (
            <option key={c.id} value={c.id}>
              {formatFullClassroom(c)}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="glass-card rounded-3xl p-12 text-center">
          <Loader2 className="w-7 h-7 animate-spin text-teal-600 mx-auto" />
        </div>
      ) : subjects.length === 0 ? (
        <div className="glass-card rounded-3xl p-12 text-center text-sm text-slate-500">
          ยังไม่มีรายวิชาในห้องนี้ — ไปที่เมนู{" "}
          <Link href="/subjects" className="text-teal-700 font-bold underline">
            จัดการรายวิชา
          </Link>{" "}
          เพื่อเพิ่มรายวิชาก่อน
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {subjects.map((s) => {
            const { formativeMax, summativeMax } = calculateTermMaxScores(s.ratio_formative);
            const cnt = indicatorCount[s.id] || { t1: 0, t2: 0 };
            return (
              <Link
                key={s.id}
                href={`/scores/${s.id}`}
                className="glass-card rounded-2xl p-4 border border-white/80 hover:bg-white/90 transition-all group flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-mono font-bold text-teal-700">{s.subject_code}</div>
                    <div className="text-sm font-bold text-slate-900 truncate">{s.subject_name}</div>
                    <div className="text-[11px] text-slate-500 truncate">{s.teacher_name || "ยังไม่ระบุครูผู้สอน"}</div>
                  </div>
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      s.subject_type === "พื้นฐาน"
                        ? "bg-teal-100 text-teal-800"
                        : s.subject_type === "เพิ่มเติม"
                          ? "bg-sky-100 text-sky-800"
                          : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {s.subject_type}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <div className="flex flex-wrap gap-1.5 font-semibold">
                    <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700">
                      เก็บ {formativeMax} : ปลายภาค {summativeMax} /เทอม
                    </span>
                    <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700">
                      ตัวชี้วัด {cnt.t1}+{cnt.t2}
                    </span>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 group-hover:translate-x-0.5 transition-all" />
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
