"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/context/auth-context";
import { supabase } from "@/lib/supabase/client";
import {
  AssessmentLevelCode,
  calculateCharacteristicsAssessment,
  calculateCompetenciesAssessment,
  calculateReadingWritingAssessment,
} from "@/lib/grading";
import {
  CHARACTERISTIC_ITEMS,
  COMPETENCY_ITEMS,
  CompetencyTermScore,
  formatFullClassroom, formatShortClassroom,
  READING_WRITING_ITEMS,
  Student,
  StudentAssessment,
} from "@/types/database";
import {
  Save,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Award,
} from "lucide-react";

type AssessmentTab = "characteristics" | "reading_writing" | "competencies";

interface StudentDraft {
  characteristics: Record<string, number>;
  reading_writing: Record<string, number>;
  competencies: Record<string, CompetencyTermScore>;
}

const EMPTY_DRAFT: StudentDraft = {
  characteristics: {},
  reading_writing: {},
  competencies: {},
};

function levelBadgeClass(code: AssessmentLevelCode): string {
  switch (code) {
    case "3":
      return "bg-emerald-100 text-emerald-800 border-emerald-200";
    case "2":
      return "bg-sky-100 text-sky-800 border-sky-200";
    case "1":
      return "bg-amber-100 text-amber-800 border-amber-200";
    case "0":
      return "bg-red-100 text-red-700 border-red-200";
    default:
      return "bg-slate-100 text-slate-500 border-slate-200";
  }
}

function formatLevelBadge(code: AssessmentLevelCode, label: string): string {
  if (code === "-") return "-";
  return `${code} (${label})`;
}

function statusTag(status: Student["status"]): string | null {
  if (status === "transferred") return "ย้ายออก";
  if (status === "dropped") return "ออกกลางคัน";
  return null;
}

export default function AssessmentsPage() {
  const {
    classrooms,
    selectedClassroom,
    selectedClassroomId,
    setSelectedClassroomId,
    isConfigured,
    isSchemaReady,
  } = useAuth();

  const [tab, setTab] = useState<AssessmentTab>("characteristics");
  const [students, setStudents] = useState<Student[]>([]);
  const [drafts, setDrafts] = useState<Record<string, StudentDraft>>({});

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const notify = (type: "success" | "error", text: string) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 4000);
  };

  const fetchAssessments = useCallback(async () => {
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
        const { data: assData, error: assErr } = await supabase
          .from("student_assessments")
          .select("*")
          .in(
            "student_id",
            stuList.map((s) => s.id)
          );

        if (assErr) throw assErr;

        const nextDrafts: Record<string, StudentDraft> = {};
        const assByStudent = new Map<string, StudentAssessment>();
        ((assData || []) as StudentAssessment[]).forEach((a) => {
          assByStudent.set(a.student_id, a);
        });

        stuList.forEach((s) => {
          const found = assByStudent.get(s.id);
          const normChar: Record<string, number> = {};
          CHARACTERISTIC_ITEMS.forEach((item, idx) => {
            const raw =
              found?.characteristics?.[item.key] ??
              found?.characteristics?.[String(idx + 1)];
            if (raw !== undefined && raw !== null) normChar[item.key] = Number(raw);
          });
          const normRw: Record<string, number> = {};
          READING_WRITING_ITEMS.forEach((item, idx) => {
            const raw =
              found?.reading_writing?.[item.key] ??
              found?.reading_writing?.[String(idx + 1)];
            if (raw !== undefined && raw !== null) normRw[item.key] = Number(raw);
          });
          nextDrafts[s.id] = {
            characteristics: normChar,
            reading_writing: normRw,
            competencies: found?.competencies || {},
          };
        });
        setDrafts(nextDrafts);
      } else {
        setDrafts({});
      }
    } catch (err: unknown) {
      notify(
        "error",
        err instanceof Error ? err.message : "โหลดข้อมูลการประเมินไม่สำเร็จ"
      );
    } finally {
      setLoading(false);
    }
  }, [selectedClassroomId, isConfigured, isSchemaReady]);

  useEffect(() => {
    fetchAssessments();
  }, [fetchAssessments]);

  const handleQuickFill = () => {
    setDrafts((prev) => {
      const updated = { ...prev };
      students.forEach((stu) => {
        if (stu.status !== "active") return;
        const cur = updated[stu.id] || EMPTY_DRAFT;
        if (tab === "characteristics") {
          const cObj = { ...cur.characteristics };
          CHARACTERISTIC_ITEMS.forEach((item) => {
            cObj[item.key] = 3;
          });
          updated[stu.id] = { ...cur, characteristics: cObj };
        } else if (tab === "reading_writing") {
          const rObj = { ...cur.reading_writing };
          READING_WRITING_ITEMS.forEach((item) => {
            rObj[item.key] = 3;
          });
          updated[stu.id] = { ...cur, reading_writing: rObj };
        } else {
          const compObj = { ...cur.competencies };
          COMPETENCY_ITEMS.forEach((item) => {
            compObj[item.key] = {
              term1: 45,
              term2: 45,
            };
          });
          updated[stu.id] = { ...cur, competencies: compObj };
        }
      });
      return updated;
    });
  };

  const handleSaveAll = async () => {
    if (!isConfigured) {
      notify("error", "กรุณาเชื่อมต่อ Supabase ก่อนบันทึกผลการประเมิน");
      return;
    }

    setSaving(true);
    try {
      const rows = students.map((stu) => ({
        student_id: stu.id,
        characteristics: drafts[stu.id]?.characteristics || {},
        reading_writing: drafts[stu.id]?.reading_writing || {},
        competencies: drafts[stu.id]?.competencies || {},
      }));

      if (rows.length > 0) {
        const { error } = await supabase
          .from("student_assessments")
          .upsert(rows, { onConflict: "student_id" });
        if (error) throw error;
      }

      notify("success", "บันทึกผลการประเมินทั้ง 3 ด้านเรียบร้อยแล้ว");
    } catch (err: unknown) {
      notify(
        "error",
        err instanceof Error ? err.message : "บันทึกผลการประเมินไม่สำเร็จ"
      );
    } finally {
      setSaving(false);
    }
  };

  // Summary counts for the currently selected tab
  const tabSummary = useMemo(() => {
    const counts: Record<AssessmentLevelCode, number> = {
      "3": 0,
      "2": 0,
      "1": 0,
      "0": 0,
      "-": 0,
    };
    students.forEach((stu) => {
      const d = drafts[stu.id] || EMPTY_DRAFT;
      if (tab === "characteristics") {
        const res = calculateCharacteristicsAssessment(
          d.characteristics,
          stu.status
        );
        counts[res.code]++;
      } else if (tab === "reading_writing") {
        const res = calculateReadingWritingAssessment(
          d.reading_writing,
          stu.status
        );
        counts[res.overall.code]++;
      } else {
        const res = calculateCompetenciesAssessment(d.competencies, stu.status);
        counts[res.overall.code]++;
      }
    });
    return counts;
  }, [students, drafts, tab]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="glass-panel rounded-3xl p-6 border border-white/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-xs font-bold mb-1.5">
            <Award className="w-3.5 h-3.5" />
            <span>ชั้น {formatShortClassroom(selectedClassroom)}</span>
          </div>
          <h1 className="font-display font-bold text-xl sm:text-2xl text-slate-800">
            ประเมินคุณลักษณะ อ่านคิดวิเคราะห์เขียน และสมรรถนะ
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            เกณฑ์ 4 ระดับ (ปัดร้อยละด้วย Math.round): 0–49 = ไม่ผ่าน (0) ·
            50–64 = ผ่าน (1) · 65–79 = ดี (2) · 80–100 = ดีเยี่ยม (3)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleQuickFill}
            className="px-3.5 py-2.5 rounded-2xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold flex items-center gap-1.5 transition-colors"
          >
            <Sparkles className="w-4 h-4 text-amber-600" />
            <span>
              {tab === "competencies"
                ? "เติม 45/50 ทั้ง 2 เทอม (ดีเยี่ยม)"
                : "ให้คะแนน 3 ทั้งหมด"}
            </span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={handleSaveAll}
            className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-teal-600 to-indigo-600 text-white text-xs sm:text-sm font-bold shadow-md hover:shadow-lg transition-all flex items-center gap-1.5 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? "กำลังบันทึก..." : "บันทึกผลประเมิน"}</span>
          </button>
        </div>
      </div>

      {msg && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-center gap-2 ${
            msg.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-700"
          }`}
        >
          {msg.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-600" />
          )}
          <span>{msg.text}</span>
        </div>
      )}

      {/* Level Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { code: "3" as const, title: "ดีเยี่ยม (3)", cls: "text-emerald-700 bg-emerald-50/80 border-emerald-200/70" },
          { code: "2" as const, title: "ดี (2)", cls: "text-sky-700 bg-sky-50/80 border-sky-200/70" },
          { code: "1" as const, title: "ผ่าน (1)", cls: "text-amber-700 bg-amber-50/80 border-amber-200/70" },
          { code: "0" as const, title: "ไม่ผ่าน (0)", cls: "text-red-700 bg-red-50/80 border-red-200/70" },
          { code: "-" as const, title: "ย้าย/ออก (-)", cls: "text-slate-600 bg-slate-50/80 border-slate-200/70" },
        ].map((card) => (
          <div
            key={card.code}
            className={`rounded-2xl px-4 py-3 border flex items-center justify-between ${card.cls}`}
          >
            <span className="text-xs font-bold">{card.title}</span>
            <span className="text-lg font-display font-extrabold">
              {tabSummary[card.code]}
            </span>
          </div>
        ))}
      </div>

      {/* Tabs & Table */}
      <div className="glass-card rounded-3xl p-5 border border-white/80 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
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

            <div className="flex flex-wrap p-1 bg-slate-100 rounded-xl gap-1">
              <button
                type="button"
                onClick={() => setTab("characteristics")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  tab === "characteristics"
                    ? "bg-white text-teal-800 shadow-xs"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                1. คุณลักษณะอันพึงประสงค์ (8 ข้อ / 24)
              </button>
              <button
                type="button"
                onClick={() => setTab("reading_writing")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  tab === "reading_writing"
                    ? "bg-white text-teal-800 shadow-xs"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                2. อ่าน คิดวิเคราะห์ เขียน (5 ข้อ / 15)
              </button>
              <button
                type="button"
                onClick={() => setTab("competencies")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  tab === "competencies"
                    ? "bg-white text-teal-800 shadow-xs"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                3. สมรรถนะสำคัญ (5 ด้าน / ท.1+ท.2 = 100)
              </button>
            </div>
          </div>
        </div>

        {/* Table Content */}
        <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white/70">
          {tab === "characteristics" && (
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50/90 font-bold text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-3 text-center w-14 sticky left-0 bg-slate-50 z-10">
                    เลขที่
                  </th>
                  <th className="py-3 px-3 min-w-[180px] sticky left-14 bg-slate-50 z-10 border-r border-slate-200">
                    ชื่อ - นามสกุล
                  </th>
                  {CHARACTERISTIC_ITEMS.map((item) => (
                    <th
                      key={item.key}
                      className="py-2.5 px-2 text-center min-w-[92px]"
                    >
                      <div>{item.label}</div>
                      <div className="text-[10px] font-normal text-slate-400">
                        (เต็ม 3)
                      </div>
                    </th>
                  ))}
                  <th className="py-3 px-2.5 text-center min-w-[72px] bg-teal-50/60 border-l border-slate-200">
                    รวม (24)
                  </th>
                  <th className="py-3 px-2.5 text-center min-w-[68px] bg-teal-50/60">
                    ร้อยละ
                  </th>
                  <th className="py-3 px-3 text-center min-w-[115px] bg-teal-50/80">
                    ผลประเมิน
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={13} className="py-10 text-center">
                      <Loader2 className="w-6 h-6 animate-spin text-teal-600 mx-auto" />
                    </td>
                  </tr>
                ) : students.length === 0 ? (
                  <tr>
                    <td colSpan={13} className="py-10 text-center text-slate-400">
                      ยังไม่มีรายชื่อนักเรียนในห้องนี้
                    </td>
                  </tr>
                ) : (
                  students.map((stu) => {
                    const isInactive = stu.status !== "active";
                    const tag = statusTag(stu.status);
                    const stuDraft = drafts[stu.id] || EMPTY_DRAFT;
                    const res = calculateCharacteristicsAssessment(
                      stuDraft.characteristics,
                      stu.status
                    );

                    return (
                      <tr
                        key={stu.id}
                        className={
                          isInactive
                            ? "bg-slate-50/70 text-slate-400"
                            : "hover:bg-white/90"
                        }
                      >
                        <td className="py-2.5 px-3 text-center font-bold sticky left-0 bg-white/95 z-10">
                          {stu.seat_no}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-slate-900 sticky left-14 bg-white/95 z-10 border-r border-slate-100">
                          <div className="flex items-center gap-1.5">
                            <span className={isInactive ? "line-through text-slate-400" : ""}>
                              {stu.prefix}
                              {stu.first_name} {stu.last_name}
                            </span>
                            {tag && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-600 text-[10px]">
                                {tag}
                              </span>
                            )}
                          </div>
                        </td>
                        {CHARACTERISTIC_ITEMS.map((item) => (
                          <td key={item.key} className="py-2 px-1.5 text-center">
                            <select
                              disabled={isInactive}
                              value={stuDraft.characteristics[item.key] ?? ""}
                              onChange={(e) => {
                                const raw = e.target.value;
                                setDrafts((prev) => {
                                  const cur = prev[stu.id] || EMPTY_DRAFT;
                                  const nextMap = { ...cur.characteristics };
                                  if (raw === "") {
                                    delete nextMap[item.key];
                                  } else {
                                    nextMap[item.key] = Number(raw);
                                  }
                                  return {
                                    ...prev,
                                    [stu.id]: {
                                      ...cur,
                                      characteristics: nextMap,
                                    },
                                  };
                                });
                              }}
                              className="w-16 px-1.5 py-1.5 rounded-lg text-xs font-bold glass-input text-center disabled:opacity-40"
                            >
                              <option value="">-</option>
                              <option value={3}>3</option>
                              <option value={2}>2</option>
                              <option value={1}>1</option>
                              <option value={0}>0</option>
                            </select>
                          </td>
                        ))}
                        <td className="py-2.5 px-2.5 text-center font-bold bg-teal-50/30 border-l border-slate-100">
                          {isInactive ? "-" : res.totalScore}
                        </td>
                        <td className="py-2.5 px-2.5 text-center font-bold bg-teal-50/30">
                          {res.percent === null ? "-" : `${res.percent}%`}
                        </td>
                        <td className="py-2.5 px-3 text-center bg-teal-50/40">
                          <span
                            className={`inline-block px-2.5 py-1 rounded-full border font-bold text-[11px] ${levelBadgeClass(
                              res.code
                            )}`}
                          >
                            {formatLevelBadge(res.code, res.label)}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}

          {tab === "reading_writing" && (
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50/90 font-bold text-slate-600 border-b border-slate-200">
                <tr className="border-b border-slate-200">
                  <th
                    rowSpan={2}
                    className="py-3 px-3 text-center w-14 sticky left-0 bg-slate-50 z-10"
                  >
                    เลขที่
                  </th>
                  <th
                    rowSpan={2}
                    className="py-3 px-3 min-w-[180px] sticky left-14 bg-slate-50 z-10 border-r border-slate-200"
                  >
                    ชื่อ - นามสกุล
                  </th>
                  <th
                    colSpan={2}
                    className="py-2 px-2 text-center bg-sky-50/70 text-sky-900 border-r border-slate-200"
                  >
                    การอ่าน (ข้อ 1–2 · เต็ม 6)
                  </th>
                  <th
                    colSpan={2}
                    className="py-2 px-2 text-center bg-indigo-50/70 text-indigo-900 border-r border-slate-200"
                  >
                    การคิดวิเคราะห์ (ข้อ 3–4 · เต็ม 6)
                  </th>
                  <th
                    colSpan={1}
                    className="py-2 px-2 text-center bg-purple-50/70 text-purple-900 border-r border-slate-200"
                  >
                    การเขียน (ข้อ 5 · เต็ม 3)
                  </th>
                  <th
                    colSpan={3}
                    className="py-2 px-2 text-center bg-amber-50/70 text-amber-900 border-r border-slate-200"
                  >
                    สรุปแยกรายด้าน (ระดับ 0–3)
                  </th>
                  <th
                    colSpan={3}
                    className="py-2 px-2 text-center bg-teal-50/80 text-teal-900"
                  >
                    สรุปภาพรวม (เต็ม 15)
                  </th>
                </tr>
                <tr>
                  {READING_WRITING_ITEMS.map((item) => (
                    <th
                      key={item.key}
                      className="py-2 px-2 text-center min-w-[100px] border-r border-slate-100"
                    >
                      {item.label}
                    </th>
                  ))}
                  <th className="py-2 px-2 text-center min-w-[82px] bg-amber-50/40">
                    การอ่าน
                  </th>
                  <th className="py-2 px-2 text-center min-w-[92px] bg-amber-50/40">
                    คิดวิเคราะห์
                  </th>
                  <th className="py-2 px-2 text-center min-w-[82px] bg-amber-50/40 border-r border-slate-200">
                    การเขียน
                  </th>
                  <th className="py-2 px-2 text-center min-w-[64px] bg-teal-50/50">
                    รวม
                  </th>
                  <th className="py-2 px-2 text-center min-w-[64px] bg-teal-50/50">
                    ร้อยละ
                  </th>
                  <th className="py-2 px-2 text-center min-w-[110px] bg-teal-50/70">
                    ผลประเมิน
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={13} className="py-10 text-center">
                      <Loader2 className="w-6 h-6 animate-spin text-teal-600 mx-auto" />
                    </td>
                  </tr>
                ) : students.length === 0 ? (
                  <tr>
                    <td colSpan={13} className="py-10 text-center text-slate-400">
                      ยังไม่มีรายชื่อนักเรียนในห้องนี้
                    </td>
                  </tr>
                ) : (
                  students.map((stu) => {
                    const isInactive = stu.status !== "active";
                    const tag = statusTag(stu.status);
                    const stuDraft = drafts[stu.id] || EMPTY_DRAFT;
                    const res = calculateReadingWritingAssessment(
                      stuDraft.reading_writing,
                      stu.status
                    );

                    return (
                      <tr
                        key={stu.id}
                        className={
                          isInactive
                            ? "bg-slate-50/70 text-slate-400"
                            : "hover:bg-white/90"
                        }
                      >
                        <td className="py-2.5 px-3 text-center font-bold sticky left-0 bg-white/95 z-10">
                          {stu.seat_no}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-slate-900 sticky left-14 bg-white/95 z-10 border-r border-slate-100">
                          <div className="flex items-center gap-1.5">
                            <span className={isInactive ? "line-through text-slate-400" : ""}>
                              {stu.prefix}
                              {stu.first_name} {stu.last_name}
                            </span>
                            {tag && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-600 text-[10px]">
                                {tag}
                              </span>
                            )}
                          </div>
                        </td>
                        {READING_WRITING_ITEMS.map((item) => (
                          <td
                            key={item.key}
                            className="py-2 px-1.5 text-center border-r border-slate-100"
                          >
                            <select
                              disabled={isInactive}
                              value={stuDraft.reading_writing[item.key] ?? ""}
                              onChange={(e) => {
                                const raw = e.target.value;
                                setDrafts((prev) => {
                                  const cur = prev[stu.id] || EMPTY_DRAFT;
                                  const nextMap = { ...cur.reading_writing };
                                  if (raw === "") {
                                    delete nextMap[item.key];
                                  } else {
                                    nextMap[item.key] = Number(raw);
                                  }
                                  return {
                                    ...prev,
                                    [stu.id]: {
                                      ...cur,
                                      reading_writing: nextMap,
                                    },
                                  };
                                });
                              }}
                              className="w-16 px-1.5 py-1.5 rounded-lg text-xs font-bold glass-input text-center disabled:opacity-40"
                            >
                              <option value="">-</option>
                              <option value={3}>3</option>
                              <option value={2}>2</option>
                              <option value={1}>1</option>
                              <option value={0}>0</option>
                            </select>
                          </td>
                        ))}

                        {/* 3 Sub-aspect summaries */}
                        <td className="py-2 px-1.5 text-center bg-amber-50/20">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full border font-bold text-[10px] ${levelBadgeClass(
                              res.reading.code
                            )}`}
                          >
                            {formatLevelBadge(res.reading.code, res.reading.label)}
                          </span>
                        </td>
                        <td className="py-2 px-1.5 text-center bg-amber-50/20">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full border font-bold text-[10px] ${levelBadgeClass(
                              res.thinking.code
                            )}`}
                          >
                            {formatLevelBadge(
                              res.thinking.code,
                              res.thinking.label
                            )}
                          </span>
                        </td>
                        <td className="py-2 px-1.5 text-center bg-amber-50/20 border-r border-slate-200">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full border font-bold text-[10px] ${levelBadgeClass(
                              res.writing.code
                            )}`}
                          >
                            {formatLevelBadge(res.writing.code, res.writing.label)}
                          </span>
                        </td>

                        {/* Overall summary */}
                        <td className="py-2.5 px-2 text-center font-bold bg-teal-50/30">
                          {isInactive ? "-" : res.totalScore}
                        </td>
                        <td className="py-2.5 px-2 text-center font-bold bg-teal-50/30">
                          {res.overall.percent === null
                            ? "-"
                            : `${res.overall.percent}%`}
                        </td>
                        <td className="py-2.5 px-2 text-center bg-teal-50/40">
                          <span
                            className={`inline-block px-2.5 py-1 rounded-full border font-bold text-[11px] ${levelBadgeClass(
                              res.overall.code
                            )}`}
                          >
                            {formatLevelBadge(
                              res.overall.code,
                              res.overall.label
                            )}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}

          {tab === "competencies" && (
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50/90 font-bold text-slate-600 border-b border-slate-200">
                <tr className="border-b border-slate-200">
                  <th
                    rowSpan={2}
                    className="py-3 px-3 text-center w-14 sticky left-0 bg-slate-50 z-10"
                  >
                    เลขที่
                  </th>
                  <th
                    rowSpan={2}
                    className="py-3 px-3 min-w-[180px] sticky left-14 bg-slate-50 z-10 border-r border-slate-200"
                  >
                    ชื่อ - นามสกุล
                  </th>
                  {COMPETENCY_ITEMS.map((item) => (
                    <th
                      key={item.key}
                      colSpan={3}
                      className="py-2 px-2 text-center border-r border-slate-200 bg-sky-50/50 text-sky-900"
                    >
                      {item.label}
                    </th>
                  ))}
                  <th
                    rowSpan={2}
                    className="py-3 px-2.5 text-center min-w-[80px] bg-teal-50/60"
                  >
                    เฉลี่ย 5 ด้าน
                  </th>
                  <th
                    rowSpan={2}
                    className="py-3 px-3 text-center min-w-[115px] bg-teal-50/80"
                  >
                    ผลประเมิน
                  </th>
                </tr>
                <tr>
                  {COMPETENCY_ITEMS.map((item) => (
                    <React.Fragment key={`${item.key}-sub`}>
                      <th className="py-1.5 px-1 text-center text-[10px] min-w-[54px] text-slate-500">
                        ท.1 (50)
                      </th>
                      <th className="py-1.5 px-1 text-center text-[10px] min-w-[54px] text-slate-500">
                        ท.2 (50)
                      </th>
                      <th className="py-1.5 px-1 text-center text-[10px] min-w-[48px] text-indigo-700 bg-indigo-50/40 border-r border-slate-200">
                        รวม
                      </th>
                    </React.Fragment>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={19} className="py-10 text-center">
                      <Loader2 className="w-6 h-6 animate-spin text-teal-600 mx-auto" />
                    </td>
                  </tr>
                ) : students.length === 0 ? (
                  <tr>
                    <td colSpan={19} className="py-10 text-center text-slate-400">
                      ยังไม่มีรายชื่อนักเรียนในห้องนี้
                    </td>
                  </tr>
                ) : (
                  students.map((stu) => {
                    const isInactive = stu.status !== "active";
                    const tag = statusTag(stu.status);
                    const stuDraft = drafts[stu.id] || EMPTY_DRAFT;
                    const compMap = stuDraft.competencies;
                    const res = calculateCompetenciesAssessment(
                      compMap,
                      stu.status
                    );

                    return (
                      <tr
                        key={stu.id}
                        className={
                          isInactive
                            ? "bg-slate-50/70 text-slate-400"
                            : "hover:bg-white/90"
                        }
                      >
                        <td className="py-2.5 px-3 text-center font-bold sticky left-0 bg-white/95 z-10">
                          {stu.seat_no}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-slate-900 sticky left-14 bg-white/95 z-10 border-r border-slate-100">
                          <div className="flex items-center gap-1.5">
                            <span className={isInactive ? "line-through text-slate-400" : ""}>
                              {stu.prefix}
                              {stu.first_name} {stu.last_name}
                            </span>
                            {tag && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-600 text-[10px]">
                                {tag}
                              </span>
                            )}
                          </div>
                        </td>

                        {COMPETENCY_ITEMS.map((item) => {
                          const entry = compMap[item.key] || {};
                          const aspectTotal = res.aspectTotals[item.key] ?? 0;

                          const updateComp = (
                            termKey: "term1" | "term2",
                            rawVal: string
                          ) => {
                            setDrafts((prev) => {
                              const cur = prev[stu.id] || EMPTY_DRAFT;
                              const curComp = cur.competencies[item.key] || {};
                              const nextEntry: CompetencyTermScore = {
                                ...curComp,
                              };
                              if (rawVal === "") {
                                delete nextEntry[termKey];
                              } else {
                                const parsed = Number(rawVal);
                                if (!Number.isNaN(parsed)) {
                                  nextEntry[termKey] = Math.min(
                                    50,
                                    Math.max(0, parsed)
                                  );
                                }
                              }
                              return {
                                ...prev,
                                [stu.id]: {
                                  ...cur,
                                  competencies: {
                                    ...cur.competencies,
                                    [item.key]: nextEntry,
                                  },
                                },
                              };
                            });
                          };

                          return (
                            <React.Fragment key={item.key}>
                              <td className="py-2 px-1 text-center">
                                <input
                                  type="number"
                                  disabled={isInactive}
                                  min={0}
                                  max={50}
                                  step="0.5"
                                  value={entry.term1 ?? ""}
                                  onChange={(e) =>
                                    updateComp("term1", e.target.value)
                                  }
                                  placeholder="0-50"
                                  className="w-12 text-center py-1 px-1 rounded-lg text-xs font-bold glass-input disabled:opacity-40"
                                />
                              </td>
                              <td className="py-2 px-1 text-center">
                                <input
                                  type="number"
                                  disabled={isInactive}
                                  min={0}
                                  max={50}
                                  step="0.5"
                                  value={entry.term2 ?? ""}
                                  onChange={(e) =>
                                    updateComp("term2", e.target.value)
                                  }
                                  placeholder="0-50"
                                  className="w-12 text-center py-1 px-1 rounded-lg text-xs font-bold glass-input disabled:opacity-40"
                                />
                              </td>
                              <td className="py-2 px-1 text-center font-bold text-indigo-700 bg-indigo-50/30 border-r border-slate-200">
                                {isInactive ? "-" : aspectTotal}
                              </td>
                            </React.Fragment>
                          );
                        })}

                        <td className="py-2.5 px-2.5 text-center font-bold text-teal-800 bg-teal-50/30">
                          {res.overall.percent === null
                            ? "-"
                            : `${res.overall.percent}%`}
                        </td>
                        <td className="py-2.5 px-3 text-center bg-teal-50/40">
                          <span
                            className={`inline-block px-2.5 py-1 rounded-full border font-bold text-[11px] ${levelBadgeClass(
                              res.overall.code
                            )}`}
                          >
                            {formatLevelBadge(
                              res.overall.code,
                              res.overall.label
                            )}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
