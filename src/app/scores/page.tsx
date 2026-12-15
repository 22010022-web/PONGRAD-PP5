"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { supabase } from "@/lib/supabase/client";
import { formatThaiOfficialName } from "@/lib/utils";
import { calculateTermMaxScores } from "@/lib/grading";
import {
  formatFullClassroom,
  formatShortClassroom,
  Subject,
} from "@/types/database";
import { ArrowRight, Loader2, PenTool } from "lucide-react";

export default function ScoresHubPage() {
  const {
    user,
    profile,
    teacher,
    allClassrooms,
    classrooms,
    selectedClassroom,
    selectedClassroomId,
    setSelectedClassroomId,
    isManager,
    isConfigured,
    isSchemaReady,
  } = useAuth();

  const [scope, setScope] = useState<"mine" | "classroom">("classroom");
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [indicatorCount, setIndicatorCount] = useState<
    Record<string, { t1: number; t2: number }>
  >({});
  const [loading, setLoading] = useState(false);

  const currentTeacherName = (teacher?.name || profile?.full_name || "").trim();

  // Default regular teachers to "รายวิชาที่ฉันสอน"
  useEffect(() => {
    if (!isManager && currentTeacherName) {
      setScope("mine");
    }
  }, [isManager, currentTeacherName]);

  const classroomById = useMemo(() => {
    const m = new Map<string, (typeof allClassrooms)[number]>();
    allClassrooms.forEach((c) => m.set(c.id, c));
    return m;
  }, [allClassrooms]);

  useEffect(() => {
    if (!isConfigured || !isSchemaReady) return;
    if (scope === "classroom" && !selectedClassroomId) return;

    let cancelled = false;
    (async () => {
      setLoading(true);
      let list: Subject[] = [];

      if (scope === "mine" && (currentTeacherName || user?.id)) {
        const roomIds = allClassrooms.map((c) => c.id);
        if (roomIds.length > 0) {
          const { data } = await supabase
            .from("subjects")
            .select("*")
            .in("classroom_id", roomIds)
            .order("sort_order", { ascending: true });
          const allSubs = (data || []) as Subject[];
          list = allSubs.filter(
            (s) =>
              (currentTeacherName &&
                s.teacher_name?.trim() === currentTeacherName) ||
              (user?.id && s.teacher_id === user.id)
          );
        }
      } else if (selectedClassroomId) {
        const { data } = await supabase
          .from("subjects")
          .select("*")
          .eq("classroom_id", selectedClassroomId)
          .order("sort_order", { ascending: true });
        list = (data || []) as Subject[];
      }

      const counts: Record<string, { t1: number; t2: number }> = {};
      if (list.length > 0) {
        const { data: inds } = await supabase
          .from("indicators")
          .select("subject_id, term")
          .in(
            "subject_id",
            list.map((s) => s.id)
          );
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
  }, [
    scope,
    selectedClassroomId,
    allClassrooms,
    currentTeacherName,
    user?.id,
    isConfigured,
    isSchemaReady,
  ]);

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-3xl p-6 border border-white/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-0.5 rounded-full bg-sky-100 text-sky-800 text-xs font-bold mb-1.5">
            <PenTool className="w-3.5 h-3.5" />
            <span>
              {scope === "mine"
                ? `รายวิชาที่สอนโดย ${currentTeacherName || "ฉัน"}`
                : `ชั้น ${formatShortClassroom(selectedClassroom)}`}
            </span>
          </div>
          <h1 className="font-display font-bold text-xl sm:text-2xl text-slate-800">
            กรอกคะแนนรายวิชา
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            เลือกรายวิชาเพื่อเปิดตารางกรอกคะแนน (คะแนนแต่ละภาคเรียนปรับเป็นเต็ม 50 รวมทั้งปีเต็ม 100)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setScope("mine")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                scope === "mine"
                  ? "bg-white text-teal-800 shadow-xs"
                  : "text-slate-500"
              }`}
            >
              วิชาที่ฉันสอน
            </button>
            <button
              type="button"
              onClick={() => setScope("classroom")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                scope === "classroom"
                  ? "bg-white text-teal-800 shadow-xs"
                  : "text-slate-500"
              }`}
            >
              {isManager ? "ดูตามชั้นเรียน" : "ชั้นประจำชั้นของฉัน"}
            </button>
          </div>

          {scope === "classroom" && classrooms.length > 1 && (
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
        </div>
      </div>

      {loading ? (
        <div className="glass-card rounded-3xl p-12 text-center">
          <Loader2 className="w-7 h-7 animate-spin text-teal-600 mx-auto" />
        </div>
      ) : subjects.length === 0 ? (
        <div className="glass-card rounded-3xl p-12 text-center text-sm text-slate-500">
          {scope === "mine" ? (
            <>
              ยังไม่พบรายวิชาที่ระบุชื่อคุณเป็นผู้สอน — ลองสลับไปแท็บ{" "}
              <button
                type="button"
                onClick={() => setScope("classroom")}
                className="text-teal-700 font-bold underline"
              >
                ชั้นประจำชั้นของฉัน
              </button>{" "}
              หรือกำหนดชื่อครูผู้สอนในเมนู{" "}
              <Link href="/subjects" className="text-teal-700 font-bold underline">
                จัดการรายวิชา
              </Link>
            </>
          ) : (
            <>
              ยังไม่มีรายวิชาในชั้นนี้ — ไปที่เมนู{" "}
              <Link href="/subjects" className="text-teal-700 font-bold underline">
                จัดการรายวิชา
              </Link>{" "}
              เพื่อเพิ่มรายวิชาก่อน
            </>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {subjects.map((s) => {
            const { formativeMax, summativeMax } = calculateTermMaxScores(
              s.ratio_formative
            );
            const cnt = indicatorCount[s.id] || { t1: 0, t2: 0 };
            const room = classroomById.get(s.classroom_id);
            return (
              <Link
                key={s.id}
                href={`/scores/${s.id}`}
                className="glass-card rounded-2xl p-4 border border-white/80 hover:bg-white/90 transition-all group flex flex-col justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-teal-100 text-teal-800 text-[11px] font-bold">
                        {s.subject_code}
                      </span>
                      {room && (
                        <span className="px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                          ชั้น {formatShortClassroom(room)}
                        </span>
                      )}
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">
                      {s.subject_type} · {s.hours_per_year} ชม.
                    </span>
                  </div>
                  <div className="font-display font-bold text-sm text-slate-900 group-hover:text-teal-700">
                    {s.subject_name}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    สัดส่วน {s.ratio_formative}:{s.ratio_summative} (เก็บ{" "}
                    {formativeMax} + ปลายภาค {summativeMax} = 50/เทอม)
                  </div>
                  {s.teacher_name && (
                    <div className="text-[11px] text-teal-700 font-medium">
                      ครูผู้สอน: {formatThaiOfficialName(s.teacher_name)}
                    </div>
                  )}
                </div>

                <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px]">
                  <span className="text-slate-600 font-semibold">
                    ตัวชี้วัด ท.1: {cnt.t1} · ท.2: {cnt.t2}
                  </span>
                  <span className="text-teal-700 font-bold inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                    เปิดตารางคะแนน <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
