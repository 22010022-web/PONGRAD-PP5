"use client";

import React, { useState } from "react";
import { useAuth } from "@/context/auth-context";
import { supabase } from "@/lib/supabase/client";
import {
  Classroom,
  Indicator,
  PRIMARY_GRADE_LEVELS,
  Student,
  Subject,
} from "@/types/database";
import {
  ArrowRight,
  CheckCircle2,
  CopyPlus,
  GraduationCap,
  Loader2,
  AlertCircle,
} from "lucide-react";

const NEXT_GRADE_MAP: Record<string, string | "GRADUATED"> = {
  "ประถมศึกษาปีที่ 1": "ประถมศึกษาปีที่ 2",
  "ประถมศึกษาปีที่ 2": "ประถมศึกษาปีที่ 3",
  "ประถมศึกษาปีที่ 3": "ประถมศึกษาปีที่ 4",
  "ประถมศึกษาปีที่ 4": "ประถมศึกษาปีที่ 5",
  "ประถมศึกษาปีที่ 5": "ประถมศึกษาปีที่ 6",
  "ประถมศึกษาปีที่ 6": "GRADUATED",
};

export default function YearToolsPanel() {
  const { academicYears, activeYear, isConfigured, refreshAcademicContext } =
    useAuth();

  const [sourceYearId, setSourceYearId] = useState<string>(activeYear.id);
  const [targetYearId, setTargetYearId] = useState<string>(
    academicYears.find((y) => y.id !== activeYear.id)?.id || ""
  );

  const [busyClone, setBusyClone] = useState(false);
  const [busyPromote, setBusyPromote] = useState(false);
  const [msg, setMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const notify = (type: "success" | "error", text: string) => {
    setMsg({ type, text });
  };

  /** คัดลอกห้องเรียน รายวิชา และตัวชี้วัดจากปีต้นทาง -> ปีปลายทาง */
  const handleCloneYear = async () => {
    if (!isConfigured) {
      notify("error", "กรุณาเชื่อมต่อ Supabase ก่อนใช้งาน");
      return;
    }
    if (!sourceYearId || !targetYearId || sourceYearId === targetYearId) {
      notify("error", "กรุณาเลือกปีการศึกษาต้นทางและปีปลายทางให้แตกต่างกัน");
      return;
    }

    const srcYear = academicYears.find((y) => y.id === sourceYearId);
    const dstYear = academicYears.find((y) => y.id === targetYearId);
    if (
      !window.confirm(
        `ยืนยันคัดลอกห้องเรียน รายวิชา และตัวชี้วัด\nจากปีการศึกษา ${srcYear?.year_be} → ${dstYear?.year_be} หรือไม่?`
      )
    ) {
      return;
    }

    setBusyClone(true);
    setMsg(null);
    try {
      const { data: srcRooms, error: rErr } = await supabase
        .from("classrooms")
        .select("*")
        .eq("academic_year_id", sourceYearId);
      if (rErr) throw rErr;
      const sourceClassrooms = (srcRooms || []) as Classroom[];

      let clonedRooms = 0;
      let clonedSubjects = 0;
      let clonedIndicators = 0;

      for (const room of sourceClassrooms) {
        const { data: dstRoom, error: dstErr } = await supabase
          .from("classrooms")
          .upsert(
            {
              academic_year_id: targetYearId,
              grade_level: room.grade_level,
              room_number: room.room_number,
              homeroom_teacher_1_name: room.homeroom_teacher_1_name,
              homeroom_teacher_2_name: room.homeroom_teacher_2_name,
            },
            { onConflict: "academic_year_id,grade_level,room_number" }
          )
          .select("id")
          .single();
        if (dstErr || !dstRoom) continue;
        clonedRooms++;

        const { data: srcSubs } = await supabase
          .from("subjects")
          .select("*")
          .eq("classroom_id", room.id)
          .order("sort_order", { ascending: true });

        for (const sub of (srcSubs || []) as Subject[]) {
          const { data: dstSub, error: subErr } = await supabase
            .from("subjects")
            .upsert(
              {
                classroom_id: dstRoom.id,
                subject_code: sub.subject_code,
                subject_name: sub.subject_name,
                subject_type: sub.subject_type,
                hours_per_year: sub.hours_per_year,
                ratio_formative: sub.ratio_formative,
                ratio_summative: sub.ratio_summative,
                teacher_id: sub.teacher_id,
                teacher_name: sub.teacher_name ?? null,
                sort_order: sub.sort_order,
              },
              { onConflict: "classroom_id,subject_code" }
            )
            .select("id")
            .single();
          if (subErr || !dstSub) continue;
          clonedSubjects++;

          const { data: srcInds } = await supabase
            .from("indicators")
            .select("*")
            .eq("subject_id", sub.id)
            .order("sort_order", { ascending: true });

          const { data: existingDstInds } = await supabase
            .from("indicators")
            .select("term, sort_order")
            .eq("subject_id", dstSub.id);

          const existingSet = new Set(
            (existingDstInds || []).map(
              (i: { term: number; sort_order: number }) =>
                `${i.term}:${i.sort_order}`
            )
          );

          const toInsert = ((srcInds || []) as Indicator[])
            .filter((i) => !existingSet.has(`${i.term}:${i.sort_order}`))
            .map((i) => ({
              subject_id: dstSub.id,
              term: i.term,
              title: i.title,
              indicator_type: i.indicator_type,
              max_score: i.max_score,
              sort_order: i.sort_order,
            }));

          if (toInsert.length > 0) {
            const { error: indErr } = await supabase
              .from("indicators")
              .insert(toInsert);
            if (!indErr) clonedIndicators += toInsert.length;
          }
        }
      }

      await refreshAcademicContext();
      notify(
        "success",
        `คัดลอกโครงสร้างข้ามปีสำเร็จ! ห้องเรียน ${clonedRooms} ห้อง · รายวิชา ${clonedSubjects} วิชา · ตัวชี้วัดใหม่ ${clonedIndicators} ช่อง`
      );
    } catch (err: unknown) {
      notify(
        "error",
        err instanceof Error ? err.message : "คัดลอกข้อมูลข้ามปีไม่สำเร็จ"
      );
    } finally {
      setBusyClone(false);
    }
  };

  /** เลื่อนชั้นนักเรียนอัตโนมัติ ป.1 -> ป.2 -> ... -> ป.6 และ ป.6 จบการศึกษา */
  const handlePromoteStudents = async () => {
    if (!isConfigured) {
      notify("error", "กรุณาเชื่อมต่อ Supabase ก่อนใช้งาน");
      return;
    }
    if (!sourceYearId || !targetYearId || sourceYearId === targetYearId) {
      notify("error", "กรุณาเลือกปีการศึกษาต้นทางและปีปลายทางให้แตกต่างกัน");
      return;
    }

    const srcYear = academicYears.find((y) => y.id === sourceYearId);
    const dstYear = academicYears.find((y) => y.id === targetYearId);
    if (
      !window.confirm(
        `ยืนยันเลื่อนชั้นนักเรียนอัตโนมัติ (ป.1 → ป.6) จากปี ${srcYear?.year_be} ไปยังปี ${dstYear?.year_be}?\n(นักเรียน ป.6 ที่กำลังเรียนจะถูกนับเป็นจบการศึกษา)`
      )
    ) {
      return;
    }

    setBusyPromote(true);
    setMsg(null);
    try {
      const { data: srcRooms, error: rErr } = await supabase
        .from("classrooms")
        .select("*")
        .eq("academic_year_id", sourceYearId);
      if (rErr) throw rErr;

      let promotedCount = 0;
      let graduatedCount = 0;

      for (const room of (srcRooms || []) as Classroom[]) {
        const nextGrade = NEXT_GRADE_MAP[room.grade_level];
        if (!nextGrade) continue;

        const { data: stuData } = await supabase
          .from("students")
          .select("*")
          .eq("classroom_id", room.id)
          .eq("status", "active")
          .order("seat_no", { ascending: true });

        const activeStudents = (stuData || []) as Student[];
        if (activeStudents.length === 0) continue;

        if (nextGrade === "GRADUATED") {
          graduatedCount += activeStudents.length;
          continue;
        }

        // Ensure destination classroom exists in target year
        const { data: dstRoom, error: dstErr } = await supabase
          .from("classrooms")
          .upsert(
            {
              academic_year_id: targetYearId,
              grade_level: nextGrade,
              room_number: room.room_number,
            },
            { onConflict: "academic_year_id,grade_level,room_number" }
          )
          .select("id")
          .single();
        if (dstErr || !dstRoom) continue;

        const payloads = activeStudents.map((s) => ({
          classroom_id: dstRoom.id,
          seat_no: s.seat_no,
          student_code: s.student_code,
          prefix: s.prefix,
          first_name: s.first_name,
          last_name: s.last_name,
          status: "active" as const,
          ...(s.birth_date ? { birth_date: s.birth_date } : {}),
        }));

        const { error: upErr } = await supabase
          .from("students")
          .upsert(payloads, { onConflict: "classroom_id,student_code" });
        if (!upErr) {
          promotedCount += payloads.length;
        }
      }

      await refreshAcademicContext();
      notify(
        "success",
        `เลื่อนชั้นนักเรียนสำเร็จ! เลื่อนชั้นขึ้นปี ${dstYear?.year_be} จำนวน ${promotedCount} คน · นักเรียน ป.6 จบการศึกษา ${graduatedCount} คน`
      );
    } catch (err: unknown) {
      notify(
        "error",
        err instanceof Error ? err.message : "เลื่อนชั้นนักเรียนไม่สำเร็จ"
      );
    } finally {
      setBusyPromote(false);
    }
  };

  return (
    <div className="space-y-5">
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

      {/* Year Selector Strip */}
      <div className="glass-card rounded-3xl p-5 border border-white/80 space-y-3">
        <div className="font-display font-bold text-sm text-slate-800">
          เลือกปีการศึกษาต้นทางและปีการศึกษาปลายทาง
        </div>
        <p className="text-xs text-slate-500">
          หากยังไม่มีปีการศึกษาใหม่ (เช่น 2570) ให้กดสร้างปีการศึกษาใหม่ในแท็บ &quot;ข้อมูลโรงเรียน&quot; ก่อน แล้วกลับมาเลือกที่นี่
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <div className="flex-1 min-w-[180px]">
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              ปีการศึกษาต้นทาง
            </label>
            <select
              value={sourceYearId}
              onChange={(e) => setSourceYearId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl text-xs font-bold glass-input"
            >
              {academicYears.map((y) => (
                <option key={y.id} value={y.id}>
                  ปีการศึกษา {y.year_be} {y.is_active ? "(ปีปัจจุบัน)" : ""}
                </option>
              ))}
            </select>
          </div>

          <ArrowRight className="w-5 h-5 text-teal-600 mt-5 hidden sm:block" />

          <div className="flex-1 min-w-[180px]">
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              ปีการศึกษาปลายทาง
            </label>
            <select
              value={targetYearId}
              onChange={(e) => setTargetYearId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl text-xs font-bold glass-input"
            >
              <option value="">-- เลือกปีการศึกษาปลายทาง --</option>
              {academicYears.map((y) => (
                <option key={y.id} value={y.id}>
                  ปีการศึกษา {y.year_be} {y.is_active ? "(ปีปัจจุบัน)" : ""}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* 2 Action Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Card 1: Clone Year */}
        <div className="glass-card rounded-3xl p-6 border border-white/80 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="w-11 h-11 rounded-2xl bg-sky-100 text-sky-700 flex items-center justify-center">
              <CopyPlus className="w-5 h-5" />
            </div>
            <h3 className="font-display font-bold text-base text-slate-800">
              1. คัดลอกรายวิชาและตัวชี้วัดข้ามปี (Clone Year)
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              ดึงโครงสร้างห้องเรียน รายวิชาทั้งหมด (สัดส่วนคะแนน, ชั่วโมงเรียน)
              และตัวชี้วัดจากปีการศึกษาเดิมไปสร้างในปีใหม่ในคลิกเดียว
              โดยไม่คัดลอกคะแนนนักเรียนเดิม
            </p>
          </div>

          <button
            type="button"
            disabled={busyClone || !targetYearId || sourceYearId === targetYearId}
            onClick={handleCloneYear}
            className="w-full py-2.5 px-4 rounded-2xl bg-gradient-to-r from-sky-600 to-indigo-600 text-white text-xs font-bold shadow-sm hover:shadow-md flex items-center justify-center gap-2 disabled:opacity-40"
          >
            {busyClone ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <CopyPlus className="w-4 h-4" />
            )}
            <span>คัดลอกรายวิชาและตัวชี้วัดไปยังปีปลายทาง</span>
          </button>
        </div>

        {/* Card 2: Promote Students */}
        <div className="glass-card rounded-3xl p-6 border border-white/80 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <GraduationCap className="w-5 h-5" />
            </div>
            <h3 className="font-display font-bold text-base text-slate-800">
              2. เลื่อนชั้นนักเรียนอัตโนมัติ (Promote Students)
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              เลื่อนชั้นนักเรียนที่กำลังเรียนอยู่จาก{" "}
              <strong>{PRIMARY_GRADE_LEVELS[0]} → ป.2 → ป.3 → ป.4 → ป.5 → ป.6</strong>{" "}
              ไปยังห้องเรียนในปีการศึกษาใหม่โดยอัตโนมัติ และแยกนักเรียน ป.6
              เป็นกลุ่มจบการศึกษา
            </p>
          </div>

          <button
            type="button"
            disabled={
              busyPromote || !targetYearId || sourceYearId === targetYearId
            }
            onClick={handlePromoteStudents}
            className="w-full py-2.5 px-4 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white text-xs font-bold shadow-sm hover:shadow-md flex items-center justify-center gap-2 disabled:opacity-40"
          >
            {busyPromote ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <GraduationCap className="w-4 h-4" />
            )}
            <span>เลื่อนชั้นนักเรียนอัตโนมัติ (ป.1 → ป.6)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
