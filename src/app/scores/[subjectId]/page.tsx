"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { supabase } from "@/lib/supabase/client";
import {
  calculateSubjectGrade,
  calculateTermMaxScores,
  resolveSubjectGrade,
  type GradingScoreCellInput,
  type SubjectGradeCalculationResult,
} from "@/lib/grading";
import {
  formatShortClassroom,
  Indicator,
  IndicatorType,
  OverrideGrade,
  Student,
  StudentScore,
  Subject,
  SubjectEnrollment,
} from "@/types/database";
import {
  AlertCircle,
  ArrowDownToLine,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Lock,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";

type Tab = 1 | 2 | "year";

interface ParsedCell {
  score: number | null;
  is_missing: boolean;
  invalid: boolean;
}

/** แปลงค่าที่ครูพิมพ์ในช่อง -> score / is_missing ("-1" หรือ "ร" = ขาดส่ง ติด ร) */
function parseCell(raw: string | undefined, max: number): ParsedCell {
  const v = (raw ?? "").trim();
  if (v === "") return { score: null, is_missing: false, invalid: false };
  if (v === "-1" || v === "ร") return { score: null, is_missing: true, invalid: false };
  const n = Number(v);
  if (Number.isNaN(n) || n < 0 || n > max) return { score: null, is_missing: false, invalid: true };
  return { score: n, is_missing: false, invalid: false };
}

const scoreKey = (sid: string, iid: string) => `${sid}:${iid}`;
const finalKey = (sid: string, term: 1 | 2) => `${sid}:final${term}`;

const GRADE_STYLE = (g: string) =>
  g === "ร" || g === "มส" || g === "มผ" || g === "0"
    ? "bg-red-100 text-red-700 border-red-200"
    : g === "-"
      ? "bg-slate-100 text-slate-500 border-slate-200"
      : "bg-teal-100 text-teal-800 border-teal-200";

export default function SubjectScoreGridPage() {
  const params = useParams<{ subjectId: string }>();
  const subjectId = params?.subjectId as string;
  const { activeYear, isConfigured, isSchemaReady, classrooms } = useAuth();
  const isGradingLocked = Boolean(activeYear?.is_grading_locked);

  const [tab, setTab] = useState<Tab>(1);
  const [subject, setSubject] = useState<Subject | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [indicators, setIndicators] = useState<Indicator[]>([]);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [dirtyScores, setDirtyScores] = useState<Set<string>>(new Set());
  const [dirtyEnroll, setDirtyEnroll] = useState<Set<string>>(new Set());

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [autoSave, setAutoSave] = useState(true);
  const [lastSavedAt, setLastSavedAt] = useState<string>("");
  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [indModal, setIndModal] = useState(false);
  const [indTitle, setIndTitle] = useState("");
  const [indType, setIndType] = useState<IndicatorType>("ระหว่างทาง");
  const [indMax, setIndMax] = useState<number>(10);

  const [fillTarget, setFillTarget] = useState<{
    kind: "indicator" | "final";
    label: string;
    max: number;
    indicatorId?: string;
    term?: 1 | 2;
  } | null>(null);
  const [fillValue, setFillValue] = useState<string>("");
  const [fillOnlyEmpty, setFillOnlyEmpty] = useState<boolean>(true);

  const gridRef = useRef<HTMLTableElement | null>(null);

  const notify = (type: "success" | "error", text: string) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 3500);
  };

  // ---------------- Load ----------------
  const loadAll = useCallback(async () => {
    if (!subjectId || !isConfigured || !isSchemaReady) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data: sub, error: subErr } = await supabase.from("subjects").select("*").eq("id", subjectId).maybeSingle();
      if (subErr) throw subErr;
      if (!sub) throw new Error("ไม่พบรายวิชานี้");
      const subj = sub as Subject;
      setSubject(subj);

      const [stuRes, indRes, enrRes] = await Promise.all([
        supabase.from("students").select("*").eq("classroom_id", subj.classroom_id).order("seat_no", { ascending: true }),
        supabase
          .from("indicators")
          .select("*")
          .eq("subject_id", subjectId)
          .order("term", { ascending: true })
          .order("sort_order", { ascending: true }),
        supabase.from("subject_enrollments").select("*").eq("subject_id", subjectId),
      ]);
      if (stuRes.error) throw stuRes.error;
      if (indRes.error) throw indRes.error;

      const stuList = (stuRes.data || []) as Student[];
      const indList = (indRes.data || []) as Indicator[];
      setStudents(stuList);
      setIndicators(indList);

      const nextDraft: Record<string, string> = {};
      const nextOverrides: Record<string, string> = {};
      ((enrRes.data || []) as SubjectEnrollment[]).forEach((e) => {
        nextDraft[finalKey(e.student_id, 1)] = e.term1_final_missing
          ? "-1"
          : e.term1_final_score !== null
            ? String(Number(e.term1_final_score))
            : "";
        nextDraft[finalKey(e.student_id, 2)] = e.term2_final_missing
          ? "-1"
          : e.term2_final_score !== null
            ? String(Number(e.term2_final_score))
            : "";
        nextOverrides[e.student_id] = e.override_grade || "";
      });

      if (indList.length > 0) {
        const { data: scData, error: scErr } = await supabase
          .from("student_scores")
          .select("*")
          .in("indicator_id", indList.map((i) => i.id));
        if (scErr) throw scErr;
        ((scData || []) as StudentScore[]).forEach((sc) => {
          nextDraft[scoreKey(sc.student_id, sc.indicator_id)] = sc.is_missing
            ? "-1"
            : sc.score !== null
              ? String(Number(sc.score))
              : "";
        });
      }

      setDraft(nextDraft);
      setOverrides(nextOverrides);
      setDirtyScores(new Set());
      setDirtyEnroll(new Set());
    } catch (err: unknown) {
      notify("error", err instanceof Error ? err.message : "โหลดตารางคะแนนไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, [subjectId, isConfigured, isSchemaReady]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // ---------------- Derived ----------------
  const { formativeMax, summativeMax } = calculateTermMaxScores(subject?.ratio_formative ?? 70);
  const termIndicators = (t: 1 | 2) => indicators.filter((i) => i.term === t);
  const classroom = classrooms.find((c) => c.id === subject?.classroom_id) || null;

  const results = useMemo(() => {
    const map: Record<string, SubjectGradeCalculationResult> = {};
    if (!subject) return map;
    students.forEach((stu) => {
      const cells: GradingScoreCellInput[] = indicators.map((ind) => {
        const p = parseCell(draft[scoreKey(stu.id, ind.id)], Number(ind.max_score));
        return { indicator_id: ind.id, score: p.invalid ? null : p.score, is_missing: p.is_missing };
      });
      const f1 = parseCell(draft[finalKey(stu.id, 1)], summativeMax);
      const f2 = parseCell(draft[finalKey(stu.id, 2)], summativeMax);
      map[stu.id] = calculateSubjectGrade({
        studentStatus: stu.status,
        subject: {
          subject_type: subject.subject_type,
          hours_per_year: subject.hours_per_year,
          ratio_formative: subject.ratio_formative,
        },
        indicators: indicators.map((i) => ({ id: i.id, term: i.term, max_score: Number(i.max_score) })),
        scores: cells,
        enrollment: {
          term1_final_score: f1.invalid ? null : f1.score,
          term2_final_score: f2.invalid ? null : f2.score,
          term1_final_missing: f1.is_missing,
          term2_final_missing: f2.is_missing,
          override_grade: (overrides[stu.id] || null) as OverrideGrade | null,
        },
      });
    });
    return map;
  }, [subject, students, indicators, draft, overrides, summativeMax]);

  const isDirty = dirtyScores.size > 0 || dirtyEnroll.size > 0;

  // ---------------- Edit handlers ----------------
  const setCell = (key: string, value: string, studentId: string, isFinal: boolean) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    if (isFinal) setDirtyEnroll((prev) => new Set(prev).add(studentId));
    else setDirtyScores((prev) => new Set(prev).add(key));
  };

  const toggleMissing = (key: string, studentId: string, isFinal: boolean) => {
    const cur = (draft[key] ?? "").trim();
    setCell(key, cur === "-1" ? "" : "-1", studentId, isFinal);
  };

  const setOverride = (studentId: string, value: string) => {
    setOverrides((prev) => ({ ...prev, [studentId]: value }));
    setDirtyEnroll((prev) => new Set(prev).add(studentId));
  };

  const openFillColumn = (target: NonNullable<typeof fillTarget>) => {
    if (isGradingLocked) return;
    setFillTarget(target);
    setFillValue(String(target.max));
    setFillOnlyEmpty(true);
  };

  const handleApplyFillColumn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fillTarget || isGradingLocked) return;
    const parsed = parseCell(fillValue, fillTarget.max);
    if (parsed.invalid) {
      notify("error", `กรุณากรอกคะแนนระหว่าง 0 ถึง ${fillTarget.max} (หรือ -1/ร)`);
      return;
    }

    const normalizedVal = parsed.is_missing
      ? "-1"
      : parsed.score !== null
        ? String(parsed.score)
        : "";

    const updates: Record<string, string> = {};
    const nextScoreDirty: string[] = [];
    const nextEnrollDirty: string[] = [];
    let count = 0;

    students.forEach((stu) => {
      if (stu.status !== "active") return;
      const key =
        fillTarget.kind === "indicator"
          ? scoreKey(stu.id, fillTarget.indicatorId!)
          : finalKey(stu.id, fillTarget.term!);
      const cur = (draft[key] ?? "").trim();
      if (fillOnlyEmpty && cur !== "") return;
      updates[key] = normalizedVal;
      if (fillTarget.kind === "indicator") nextScoreDirty.push(key);
      else nextEnrollDirty.push(stu.id);
      count++;
    });

    if (count > 0) {
      setDraft((prev) => ({ ...prev, ...updates }));
      if (nextScoreDirty.length > 0) {
        setDirtyScores((prev) => {
          const n = new Set(prev);
          nextScoreDirty.forEach((k) => n.add(k));
          return n;
        });
      }
      if (nextEnrollDirty.length > 0) {
        setDirtyEnroll((prev) => {
          const n = new Set(prev);
          nextEnrollDirty.forEach((id) => n.add(id));
          return n;
        });
      }
      notify("success", `กรอกคะแนน "${fillTarget.label}" ให้ ${count} คนเรียบร้อยแล้ว`);
    } else {
      notify("error", "ไม่มีช่องว่างให้กรอก (หากต้องการเขียนทับให้เอาเครื่องหมาย 'เฉพาะช่องว่าง' ออก)");
    }
    setFillTarget(null);
  };

  /** วางคะแนนหลายช่องจาก Excel / Google Sheets (Ctrl+V รองรับทั้งแถวและคอลัมน์) */
  const handleGridPaste = (
    e: React.ClipboardEvent<HTMLInputElement>,
    startRow: number,
    startCol: number
  ) => {
    if (isGradingLocked || tab === "year") return;
    const text = e.clipboardData.getData("text/plain");
    if (!text || (!text.includes("\t") && !text.includes("\n"))) return;

    e.preventDefault();
    const rawRows = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
    if (rawRows.length > 0 && rawRows[rawRows.length - 1] === "") {
      rawRows.pop();
    }

    const activeInds = termIndicators(tab);
    const nextDraftUpdates: Record<string, string> = {};
    const nextScoreDirty: string[] = [];
    const nextEnrollDirty: string[] = [];
    let pastedCount = 0;

    rawRows.forEach((line, rOff) => {
      const stu = students[startRow + rOff];
      if (!stu || stu.status !== "active") return;
      const cols = line.split("\t");
      cols.forEach((rawVal, cOff) => {
        const colIdx = startCol + cOff;
        const cleaned = rawVal.trim();
        if (colIdx < activeInds.length) {
          const ind = activeInds[colIdx];
          const k = scoreKey(stu.id, ind.id);
          nextDraftUpdates[k] = cleaned === "ร" ? "-1" : cleaned;
          nextScoreDirty.push(k);
          pastedCount++;
        } else if (colIdx === activeInds.length) {
          const k = finalKey(stu.id, tab);
          nextDraftUpdates[k] = cleaned === "ร" ? "-1" : cleaned;
          nextEnrollDirty.push(stu.id);
          pastedCount++;
        }
      });
    });

    if (pastedCount > 0) {
      setDraft((prev) => ({ ...prev, ...nextDraftUpdates }));
      if (nextScoreDirty.length > 0) {
        setDirtyScores((prev) => {
          const n = new Set(prev);
          nextScoreDirty.forEach((k) => n.add(k));
          return n;
        });
      }
      if (nextEnrollDirty.length > 0) {
        setDirtyEnroll((prev) => {
          const n = new Set(prev);
          nextEnrollDirty.forEach((id) => n.add(id));
          return n;
        });
      }
      notify("success", `วางคะแนนจาก Excel สำเร็จ ${pastedCount} ช่อง`);
    }
  };

  /** Enter = ลงช่องล่าง, Shift+Enter = ขึ้น, ลูกศรขึ้น/ลง เลื่อนแถว, Tab = ช่องถัดไป (ค่าเริ่มต้นของเบราว์เซอร์) */
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, row: number, col: number) => {
    let target: [number, number] | null = null;
    if (e.key === "Enter") target = [e.shiftKey ? row - 1 : row + 1, col];
    else if (e.key === "ArrowDown") target = [row + 1, col];
    else if (e.key === "ArrowUp") target = [row - 1, col];
    if (!target) return;
    e.preventDefault();
    const el = gridRef.current?.querySelector<HTMLInputElement>(`input[data-cell="${target[0]}-${target[1]}"]`);
    if (el) {
      el.focus();
      el.select();
    }
  };

  // ---------------- Save ----------------
  const saveAll = useCallback(
    async (silent = false) => {
      if (!subject || !isConfigured || isGradingLocked) return;
      if (dirtyScores.size === 0 && dirtyEnroll.size === 0) return;

      const scoreRows: Array<{ student_id: string; indicator_id: string; score: number | null; is_missing: boolean }> = [];
      let invalidCount = 0;
      const savedScoreKeys: string[] = [];

      dirtyScores.forEach((key) => {
        const [sid, iid] = key.split(":");
        const ind = indicators.find((i) => i.id === iid);
        if (!ind) return;
        const p = parseCell(draft[key], Number(ind.max_score));
        if (p.invalid) {
          invalidCount++;
          return;
        }
        scoreRows.push({ student_id: sid, indicator_id: iid, score: p.score, is_missing: p.is_missing });
        savedScoreKeys.push(key);
      });

      const enrollRows: Array<Record<string, unknown>> = [];
      const savedEnrollIds: string[] = [];
      dirtyEnroll.forEach((sid) => {
        const f1 = parseCell(draft[finalKey(sid, 1)], summativeMax);
        const f2 = parseCell(draft[finalKey(sid, 2)], summativeMax);
        if (f1.invalid || f2.invalid) {
          invalidCount++;
          return;
        }
        enrollRows.push({
          student_id: sid,
          subject_id: subject.id,
          term1_final_score: f1.score,
          term2_final_score: f2.score,
          term1_final_missing: f1.is_missing,
          term2_final_missing: f2.is_missing,
          override_grade: overrides[sid] || null,
        });
        savedEnrollIds.push(sid);
      });

      if (scoreRows.length === 0 && enrollRows.length === 0) {
        if (!silent && invalidCount > 0) notify("error", `มี ${invalidCount} ช่องที่คะแนนไม่ถูกต้อง (เกินคะแนนเต็มหรือไม่ใช่ตัวเลข)`);
        return;
      }

      setSaving(true);
      try {
        if (scoreRows.length > 0) {
          const { error } = await supabase.from("student_scores").upsert(scoreRows, { onConflict: "student_id,indicator_id" });
          if (error) throw error;
        }
        if (enrollRows.length > 0) {
          const { error } = await supabase
            .from("subject_enrollments")
            .upsert(enrollRows, { onConflict: "student_id,subject_id" });
          if (error) throw error;
        }
        setDirtyScores((prev) => {
          const n = new Set(prev);
          savedScoreKeys.forEach((k) => n.delete(k));
          return n;
        });
        setDirtyEnroll((prev) => {
          const n = new Set(prev);
          savedEnrollIds.forEach((k) => n.delete(k));
          return n;
        });
        setLastSavedAt(new Date().toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
        if (invalidCount > 0) {
          notify("error", `บันทึกแล้ว แต่ข้าม ${invalidCount} ช่องที่คะแนนไม่ถูกต้อง (ไฮไลต์สีส้ม)`);
        } else if (!silent) {
          notify("success", "บันทึกคะแนนเรียบร้อยแล้ว");
        }
      } catch (err: unknown) {
        notify("error", err instanceof Error ? err.message : "บันทึกคะแนนไม่สำเร็จ");
      } finally {
        setSaving(false);
      }
    },
    [subject, isConfigured, dirtyScores, dirtyEnroll, indicators, draft, overrides, summativeMax]
  );

  // Auto-save (debounce 1.5 วินาทีหลังหยุดพิมพ์)
  useEffect(() => {
    if (!autoSave || !isDirty || saving) return;
    const t = setTimeout(() => saveAll(true), 1500);
    return () => clearTimeout(t);
  }, [autoSave, isDirty, saving, draft, overrides, saveAll]);

  // เตือนก่อนปิดหน้าหากยังไม่บันทึก
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (isDirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty]);

  // ---------------- Indicator CRUD ----------------
  const handleAddIndicator = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject || tab === "year") return;
    setSaving(true);
    try {
      const existing = termIndicators(tab);
      const nextSort = existing.length > 0 ? Math.max(...existing.map((i) => i.sort_order)) + 1 : 1;
      const { error } = await supabase.from("indicators").insert({
        subject_id: subject.id,
        term: tab,
        title: indTitle.trim(),
        indicator_type: indType,
        max_score: Number(indMax) || 10,
        sort_order: nextSort,
      });
      if (error) throw error;
      if (isDirty) await saveAll(true);
      setIndModal(false);
      setIndTitle("");
      await loadAll();
      notify("success", "เพิ่มหน่วย/ตัวชี้วัดเรียบร้อยแล้ว");
    } catch (err: unknown) {
      notify("error", err instanceof Error ? err.message : "เพิ่มตัวชี้วัดไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteIndicator = async (ind: Indicator) => {
    if (!window.confirm(`ลบ "${ind.title}" และคะแนนทั้งหมดในช่องนี้หรือไม่?`)) return;
    try {
      if (isDirty) await saveAll(true);
      const { error } = await supabase.from("indicators").delete().eq("id", ind.id);
      if (error) throw error;
      await loadAll();
      notify("success", "ลบตัวชี้วัดแล้ว");
    } catch (err: unknown) {
      notify("error", err instanceof Error ? err.message : "ลบไม่สำเร็จ");
    }
  };

  // ---------------- Render helpers ----------------
  const renderScoreInput = (
    key: string,
    max: number,
    row: number,
    col: number,
    studentId: string,
    isFinal: boolean,
    disabled: boolean
  ) => {
    const raw = draft[key] ?? "";
    const p = parseCell(raw, max);
    const dirty = isFinal ? dirtyEnroll.has(studentId) : dirtyScores.has(key);
    const isCellDisabled = disabled || isGradingLocked;
    return (
      <div className="group relative inline-flex items-center justify-center">
        {p.is_missing ? (
          <button
            type="button"
            data-cell={`${row}-${col}`}
            disabled={isCellDisabled}
            onClick={() => toggleMissing(key, studentId, isFinal)}
            onKeyDown={(e) => {
              if (e.key === "Backspace" || e.key === "Delete") {
                e.preventDefault();
                setCell(key, "", studentId, isFinal);
              }
            }}
            title="ขาดส่ง (ติด ร) — คลิกเพื่อยกเลิก"
            className="w-16 py-1.5 rounded-lg text-[11px] font-extrabold bg-red-600 text-white border border-red-700 shadow-xs disabled:opacity-50"
          >
            ร ขาดส่ง
          </button>
        ) : (
          <input
            type="text"
            inputMode="decimal"
            data-cell={`${row}-${col}`}
            disabled={isCellDisabled}
            value={raw}
            onChange={(e) => setCell(key, e.target.value, studentId, isFinal)}
            onKeyDown={(e) => handleKeyDown(e, row, col)}
            onPaste={(e) => handleGridPaste(e, row, col)}
            onFocus={(e) => e.target.select()}
            placeholder={`/${max}`}
            className={`w-16 text-center py-1.5 px-1 rounded-lg text-xs font-bold border transition-colors disabled:bg-slate-100 disabled:text-slate-400 ${
              p.invalid
                ? "bg-amber-50 border-amber-400 text-amber-800 ring-2 ring-amber-200"
                : dirty
                  ? "bg-sky-50 border-sky-300"
                  : "glass-input"
            }`}
          />
        )}
        {!isCellDisabled && !p.is_missing && (
          <button
            type="button"
            tabIndex={-1}
            onClick={() => toggleMissing(key, studentId, isFinal)}
            title="ทำเครื่องหมายขาดส่ง (ติด ร)"
            className="absolute -top-1.5 -right-1.5 hidden group-hover:flex w-4 h-4 rounded-full bg-red-500 text-white text-[9px] font-bold items-center justify-center shadow"
          >
            ร
          </button>
        )}
      </div>
    );
  };

  // ---------------- Render ----------------
  if (!isConfigured || !isSchemaReady) {
    return (
      <div className="glass-card rounded-3xl p-10 text-center text-sm text-slate-600">
        กรุณาเชื่อมต่อ Supabase และติดตั้งฐานข้อมูลก่อนใช้งานตารางกรอกคะแนน
      </div>
    );
  }

  if (loading) {
    return (
      <div className="glass-card rounded-3xl p-12 text-center">
        <Loader2 className="w-8 h-8 animate-spin text-teal-600 mx-auto mb-2" />
        <p className="text-sm text-slate-600">กำลังโหลดตารางคะแนน...</p>
      </div>
    );
  }

  if (!subject) {
    return (
      <div className="glass-card rounded-3xl p-10 text-center text-sm text-slate-600 space-y-3">
        <p>ไม่พบรายวิชานี้</p>
        <Link href="/scores" className="text-teal-700 font-bold underline">
          กลับไปเลือกรายวิชา
        </Link>
      </div>
    );
  }

  const activeTermInds = tab === "year" ? [] : termIndicators(tab);
  const termIndMaxSum = activeTermInds.reduce((s, i) => s + Number(i.max_score), 0);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="glass-panel rounded-3xl p-5 sm:p-6 border border-white/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <Link
            href="/scores"
            className="p-2 rounded-xl bg-white/80 border border-slate-200 text-slate-600 hover:text-teal-700 shrink-0"
            title="กลับไปเลือกรายวิชา"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold mb-1">
              <span className="px-2.5 py-0.5 rounded-full bg-teal-100 text-teal-800">ชั้น {formatShortClassroom(classroom)}</span>
              <span className="px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800">{subject.subject_type}</span>
              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">{subject.hours_per_year} ชม./ปี</span>
              <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                {subject.ratio_formative}:{subject.ratio_summative} → เก็บ {formativeMax} + ปลายภาค {summativeMax} = 50/เทอม
              </span>
            </div>
            <h1 className="font-display font-bold text-lg sm:text-xl text-slate-800 truncate">
              {subject.subject_code} {subject.subject_name}
            </h1>
            <p className="text-[11px] text-slate-500">
              Enter = ลงช่องล่าง · Tab = ช่องถัดไป · <strong>Ctrl+V</strong> = วางคะแนนจาก Excel หลายช่องพร้อมกัน · พิมพ์ <code className="px-1 bg-slate-100 rounded">-1</code> = ขาดส่ง/ติด ร
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs font-bold text-slate-600 px-2 cursor-pointer">
            <input type="checkbox" checked={autoSave} onChange={(e) => setAutoSave(e.target.checked)} className="accent-teal-600" />
            บันทึกอัตโนมัติ
          </label>
          <span className="text-[11px] text-slate-500 min-w-[110px]">
            {saving ? (
              <span className="inline-flex items-center gap-1 text-sky-700">
                <Loader2 className="w-3 h-3 animate-spin" /> กำลังบันทึก...
              </span>
            ) : isDirty ? (
              <span className="text-amber-700 font-semibold">● มีการแก้ไขที่ยังไม่บันทึก</span>
            ) : lastSavedAt ? (
              <span className="text-emerald-700">✔ บันทึกล่าสุด {lastSavedAt}</span>
            ) : null}
          </span>
          <Link
            href={`/audit-logs?subjectId=${subject.id}`}
            className="px-3 py-2 rounded-2xl bg-white/80 hover:bg-white border border-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition-colors"
            title="ดูประวัติการแก้ไขคะแนนของวิชานี้"
          >
            <ShieldCheck className="w-4 h-4 text-teal-600" />
            <span>ประวัติการแก้ไข</span>
          </Link>
          <button
            type="button"
            disabled={saving || !isDirty}
            onClick={() => saveAll(false)}
            className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-teal-600 to-sky-600 text-white text-xs sm:text-sm font-bold shadow-md hover:shadow-lg flex items-center gap-1.5 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            บันทึกคะแนน
          </button>
        </div>
      </div>

      {isGradingLocked && (
        <div className="p-3.5 rounded-2xl border bg-rose-50 border-rose-200 text-rose-800 text-xs font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-rose-600 shrink-0" />
            <span>
              ฝ่ายวิชาการได้<strong>ล็อกการแก้ไขคะแนน</strong>สำหรับปีการศึกษา {activeYear.year_be} แล้ว
              {activeYear.grading_locked_note ? ` (${activeYear.grading_locked_note})` : ""} — หากต้องการแก้ไขกรุณาติดต่อฝ่ายวิชาการเพื่อปลดล็อกที่หน้าแดชบอร์ด
            </span>
          </div>
        </div>
      )}

      {msg && (
        <div
          className={`p-3 rounded-2xl border text-xs font-semibold flex items-center gap-2 ${
            msg.type === "success" ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-red-50 border-red-200 text-red-700"
          }`}
        >
          {msg.type === "success" ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{msg.text}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="glass-card rounded-3xl p-4 sm:p-5 border border-white/80 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex p-1 bg-slate-100 rounded-xl">
            {([1, 2, "year"] as Tab[]).map((t) => (
              <button
                key={String(t)}
                type="button"
                onClick={() => setTab(t)}
                className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                  tab === t ? "bg-white text-teal-800 shadow-xs" : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {t === "year" ? "สรุปตลอดปี" : `ภาคเรียนที่ ${t}`}
                {t !== "year" && <span className="ml-1 text-[10px] text-slate-400">({termIndicators(t).length})</span>}
              </button>
            ))}
          </div>

          {tab !== "year" && (
            <button
              type="button"
              onClick={() => setIndModal(true)}
              className="px-3.5 py-2 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-xs font-bold flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              เพิ่มหน่วย/ตัวชี้วัด
            </button>
          )}
        </div>

        <div className="overflow-auto max-h-[70vh] rounded-2xl border border-slate-200 bg-white/70">
          <table ref={gridRef} className="w-full text-xs text-slate-700 border-collapse">
            {tab !== "year" ? (
              <>
                <thead className="sticky top-0 z-20 bg-slate-50 text-slate-600 font-bold">
                  <tr className="border-b border-slate-200">
                    <th className="sticky left-0 z-30 bg-slate-50 py-2.5 px-2 text-center w-12">เลขที่</th>
                    <th className="sticky left-12 z-30 bg-slate-50 py-2.5 px-3 text-left min-w-[190px] border-r border-slate-200">
                      ชื่อ - นามสกุล
                    </th>
                    {activeTermInds.length === 0 && (
                      <th className="py-2.5 px-4 text-center text-slate-400 font-normal min-w-[180px]">
                        ยังไม่มีตัวชี้วัด — กด &quot;เพิ่มหน่วย/ตัวชี้วัด&quot;
                      </th>
                    )}
                    {activeTermInds.map((ind) => (
                      <th key={ind.id} className="py-2 px-1.5 text-center min-w-[84px] border-r border-slate-100 align-top">
                        <div className="flex items-start justify-center gap-0.5">
                          <span className="line-clamp-2 max-w-[80px] leading-tight" title={ind.title}>
                            {ind.title}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDeleteIndicator(ind)}
                            className="text-slate-300 hover:text-red-500 shrink-0"
                            title="ลบตัวชี้วัด"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                        <div className="mt-1 flex items-center justify-center gap-1">
                          <div
                            className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-bold ${
                              ind.indicator_type === "ปลายทาง" ? "bg-indigo-100 text-indigo-700" : "bg-teal-50 text-teal-700"
                            }`}
                          >
                            {ind.indicator_type} · {Number(ind.max_score)}
                          </div>
                          {!isGradingLocked && (
                            <button
                              type="button"
                              onClick={() =>
                                openFillColumn({
                                  kind: "indicator",
                                  label: ind.title,
                                  max: Number(ind.max_score),
                                  indicatorId: ind.id,
                                })
                              }
                              className="p-0.5 rounded hover:bg-teal-100 text-slate-400 hover:text-teal-700 transition-colors"
                              title="กรอกคะแนนเท่ากันทั้งห้องในคอลัมน์นี้"
                            >
                              <ArrowDownToLine className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </th>
                    ))}
                    <th className="py-2 px-2 text-center min-w-[70px] bg-sky-50 border-l border-slate-200">
                      รวมเก็บ
                      <div className="text-[10px] font-normal text-slate-500">ดิบ /{termIndMaxSum}</div>
                    </th>
                    <th className="py-2 px-2 text-center min-w-[70px] bg-sky-50">
                      เก็บ
                      <div className="text-[10px] font-normal text-slate-500">ปรับ /{formativeMax}</div>
                    </th>
                    <th className="py-2 px-2 text-center min-w-[84px] bg-amber-50">
                      <div className="flex items-center justify-center gap-1">
                        <span>ปลายภาค {tab}</span>
                        {!isGradingLocked && (
                          <button
                            type="button"
                            onClick={() =>
                              openFillColumn({
                                kind: "final",
                                label: `ปลายภาค ${tab}`,
                                max: summativeMax,
                                term: tab,
                              })
                            }
                            className="p-0.5 rounded hover:bg-amber-200 text-amber-600 transition-colors"
                            title="กรอกคะแนนปลายภาคเท่ากันทั้งห้อง"
                          >
                            <ArrowDownToLine className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      <div className="text-[10px] font-normal text-slate-500">/{summativeMax}</div>
                    </th>
                    <th className="py-2 px-2 text-center min-w-[70px] bg-teal-50">
                      รวมเทอม
                      <div className="text-[10px] font-normal text-slate-500">/50</div>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {students.map((stu, row) => {
                    const r = results[stu.id];
                    const termRes = tab === 1 ? r?.term1 : r?.term2;
                    const inactive = stu.status !== "active";
                    return (
                      <tr key={stu.id} className={`hover:bg-teal-50/40 ${inactive ? "opacity-50" : ""}`}>
                        <td className="sticky left-0 z-10 bg-white py-1.5 px-2 text-center font-bold">{stu.seat_no}</td>
                        <td className="sticky left-12 z-10 bg-white py-1.5 px-3 font-bold text-slate-900 border-r border-slate-200 whitespace-nowrap">
                          {stu.prefix}
                          {stu.first_name} {stu.last_name}
                          {inactive && (
                            <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-600">
                              {stu.status === "transferred" ? "ย้าย" : "ออก"}
                            </span>
                          )}
                        </td>
                        {activeTermInds.length === 0 && <td />}
                        {activeTermInds.map((ind, col) => (
                          <td key={ind.id} className="py-1.5 px-1 text-center border-r border-slate-50">
                            {renderScoreInput(scoreKey(stu.id, ind.id), Number(ind.max_score), row, col, stu.id, false, inactive)}
                          </td>
                        ))}
                        <td className="py-1.5 px-2 text-center bg-sky-50/50 border-l border-slate-200 font-semibold text-slate-600">
                          {termRes ? termRes.sumIndicatorScores : 0}
                        </td>
                        <td className="py-1.5 px-2 text-center bg-sky-50/50 font-bold text-sky-800">
                          {termRes ? termRes.formativeScore : 0}
                        </td>
                        <td className="py-1.5 px-1 text-center bg-amber-50/50">
                          {renderScoreInput(
                            finalKey(stu.id, tab),
                            summativeMax,
                            row,
                            activeTermInds.length,
                            stu.id,
                            true,
                            inactive
                          )}
                        </td>
                        <td className="py-1.5 px-2 text-center bg-teal-50/50">
                          <span className={`font-extrabold ${termRes?.hasMissing ? "text-red-600" : "text-teal-800"}`}>
                            {termRes ? termRes.termTotal : 0}
                          </span>
                          {termRes?.hasMissing && <span className="ml-1 text-[9px] font-bold text-red-600">(ร)</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </>
            ) : (
              <>
                <thead className="sticky top-0 z-20 bg-slate-50 text-slate-600 font-bold">
                  <tr className="border-b border-slate-200">
                    <th className="sticky left-0 z-30 bg-slate-50 py-2.5 px-2 text-center w-12">เลขที่</th>
                    <th className="sticky left-12 z-30 bg-slate-50 py-2.5 px-3 text-left min-w-[190px] border-r border-slate-200">
                      ชื่อ - นามสกุล
                    </th>
                    <th className="py-2 px-2 text-center bg-sky-50">
                      เทอม 1<div className="text-[10px] font-normal text-slate-500">เก็บ+ปลายภาค /50</div>
                    </th>
                    <th className="py-2 px-2 text-center bg-sky-50">
                      เทอม 2<div className="text-[10px] font-normal text-slate-500">เก็บ+ปลายภาค /50</div>
                    </th>
                    <th className="py-2 px-2 text-center bg-teal-50">
                      รวมทั้งปี<div className="text-[10px] font-normal text-slate-500">/100</div>
                    </th>
                    <th className="py-2 px-2 text-center">เกรดอัตโนมัติ</th>
                    <th className="py-2 px-2 text-center bg-amber-50">ปรับเกรดด้วยมือ</th>
                    <th className="py-2 px-3 text-center bg-indigo-50">ผลการเรียน</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {students.map((stu) => {
                    const r = results[stu.id];
                    if (!r) return null;
                    // เกรดอัตโนมัติ (ไม่รวมการปรับด้วยมือ) จาก engine เดียวกัน
                    const autoGrade = resolveSubjectGrade({
                      studentStatus: stu.status,
                      overrideGrade: null,
                      hasAnyMissing: r.hasAnyMissing,
                      subjectType: subject.subject_type,
                      score: r.yearTotal,
                    });
                    const inactive = stu.status !== "active";
                    return (
                      <tr key={stu.id} className={`hover:bg-teal-50/40 ${inactive ? "opacity-50" : ""}`}>
                        <td className="sticky left-0 z-10 bg-white py-2 px-2 text-center font-bold">{stu.seat_no}</td>
                        <td className="sticky left-12 z-10 bg-white py-2 px-3 font-bold text-slate-900 border-r border-slate-200 whitespace-nowrap">
                          {stu.prefix}
                          {stu.first_name} {stu.last_name}
                        </td>
                        <td className="py-2 px-2 text-center font-semibold">
                          {r.term1.formativeScore} + {r.term1.finalScore} ={" "}
                          <span className="font-extrabold text-sky-800">{r.term1.termTotal}</span>
                        </td>
                        <td className="py-2 px-2 text-center font-semibold">
                          {r.term2.formativeScore} + {r.term2.finalScore} ={" "}
                          <span className="font-extrabold text-sky-800">{r.term2.termTotal}</span>
                        </td>
                        <td className="py-2 px-2 text-center bg-teal-50/50 font-extrabold text-teal-800 text-sm">{r.yearTotal}</td>
                        <td className="py-2 px-2 text-center">
                          <span className={`inline-block min-w-[40px] px-2 py-0.5 rounded-full border text-xs font-bold ${GRADE_STYLE(autoGrade)}`}>
                            {autoGrade}
                          </span>
                        </td>
                        <td className="py-2 px-2 text-center bg-amber-50/40">
                          <select
                            disabled={inactive}
                            value={overrides[stu.id] || ""}
                            onChange={(e) => setOverride(stu.id, e.target.value)}
                            className={`px-2 py-1.5 rounded-lg text-xs font-bold border ${
                              overrides[stu.id] ? "bg-amber-100 border-amber-300 text-amber-900" : "glass-input"
                            }`}
                          >
                            <option value="">อัตโนมัติ</option>
                            <option value="ร">ร</option>
                            <option value="มส">มส</option>
                            <option value="ผ">ผ</option>
                            <option value="มผ">มผ</option>
                          </select>
                        </td>
                        <td className="py-2 px-3 text-center bg-indigo-50/40">
                          <span className={`inline-block min-w-[44px] px-2.5 py-1 rounded-full border text-sm font-extrabold ${GRADE_STYLE(r.grade)}`}>
                            {r.grade}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </>
            )}
          </table>
        </div>

        {tab === "year" && (
          <p className="text-[11px] text-slate-500">
            ลำดับการตัดสิน: (1) นักเรียนย้าย/ออก = &quot;-&quot; → (2) ปรับเกรดด้วยมือ → (3) มีช่องขาดส่ง = &quot;ร&quot; → (4) กิจกรรม ≥50
            = ผ / &lt;50 = มผ → (5) เกณฑ์ 8 ระดับ จากคะแนนรวมทั้งปีที่ปัดเศษแล้ว
          </p>
        )}
      </div>

      {/* Add indicator modal */}
      {indModal && tab !== "year" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <form onSubmit={handleAddIndicator} className="w-full max-w-sm bg-white rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-800">เพิ่มหน่วย/ตัวชี้วัด · ภาคเรียนที่ {tab}</h3>
              <button type="button" onClick={() => setIndModal(false)} className="p-1 text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">ชื่อหน่วย / รหัสตัวชี้วัด</label>
              <input
                type="text"
                required
                autoFocus
                value={indTitle}
                onChange={(e) => setIndTitle(e.target.value)}
                placeholder="เช่น หน่วยที่ 1 หรือ ท 1.1 ป.6/1"
                className="w-full px-3 py-2.5 rounded-xl text-xs glass-input"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">ประเภท</label>
                <select
                  value={indType}
                  onChange={(e) => setIndType(e.target.value as IndicatorType)}
                  className="w-full px-3 py-2.5 rounded-xl text-xs glass-input font-semibold"
                >
                  <option value="ระหว่างทาง">ระหว่างทาง</option>
                  <option value="ปลายทาง">ปลายทาง</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">คะแนนเต็ม</label>
                <input
                  type="number"
                  required
                  min={1}
                  max={100}
                  step="0.5"
                  value={indMax}
                  onChange={(e) => setIndMax(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl text-xs glass-input font-bold"
                />
              </div>
            </div>
            <p className="text-[11px] text-slate-500">
              คะแนนดิบรวมทุกตัวชี้วัดของเทอมจะถูกปรับสัดส่วนเป็นคะแนนเก็บเต็ม {formativeMax} อัตโนมัติ
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setIndModal(false)} className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100">
                ยกเลิก
              </button>
              <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-bold">
                เพิ่มช่องคะแนน
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Fill Column Modal */}
      {fillTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleApplyFillColumn}
            className="w-full max-w-sm bg-white rounded-3xl shadow-2xl border border-slate-200 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center">
                  <ArrowDownToLine className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="font-display font-bold text-sm text-slate-800">
                    กรอกคะแนนเท่ากันทั้งห้อง
                  </h2>
                  <p className="text-[11px] text-slate-500 truncate max-w-[210px]">
                    {fillTarget.label} (เต็ม {fillTarget.max})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFillTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                คะแนนที่ต้องการกรอก (0 – {fillTarget.max} หรือ ร/-1)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  autoFocus
                  value={fillValue}
                  onChange={(e) => setFillValue(e.target.value)}
                  className="flex-1 px-3 py-2.5 rounded-xl text-sm font-bold glass-input text-center"
                />
                <button
                  type="button"
                  onClick={() => setFillValue(String(fillTarget.max))}
                  className="px-3 py-2.5 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs font-bold border border-teal-200"
                >
                  เต็ม ({fillTarget.max})
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={fillOnlyEmpty}
                onChange={(e) => setFillOnlyEmpty(e.target.checked)}
                className="w-4 h-4 accent-teal-600 rounded"
              />
              <span>กรอกเฉพาะช่องที่ยังว่าง (ไม่ทับคะแนนเดิม)</span>
            </label>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setFillTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold"
              >
                กรอกคะแนนทั้งห้อง
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
