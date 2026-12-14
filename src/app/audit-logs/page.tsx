"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { supabase } from "@/lib/supabase/client";
import {
  formatShortClassroom,
  ROLE_LABELS,
  ScoreAuditLog,
  Subject,
  UserRole,
} from "@/types/database";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Copy,
  Download,
  History,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
} from "lucide-react";

type ActionFilter = "ALL" | "INSERT" | "UPDATE" | "DELETE";
type DateRangeFilter = "all" | "today" | "7d" | "30d";

const AUDIT_MIGRATION_HINT = `-- รันคำสั่งนี้ใน Supabase SQL Editor (หรือเปิดไฟล์ supabase/migrations/add_score_audit_logs.sql)
-- เพื่อสร้างตาราง score_audit_logs และ Trigger บันทึกประวัติการแก้ไขคะแนนอัตโนมัติ`;

function formatThaiDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString("th-TH", {
      year: "2-digit",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return iso;
  }
}

function actionBadge(action: ScoreAuditLog["action_type"]): {
  label: string;
  cls: string;
} {
  switch (action) {
    case "INSERT":
      return {
        label: "เพิ่มคะแนน",
        cls: "bg-emerald-100 text-emerald-800 border-emerald-200",
      };
    case "UPDATE":
      return {
        label: "แก้ไขคะแนน",
        cls: "bg-amber-100 text-amber-800 border-amber-200",
      };
    case "DELETE":
      return {
        label: "ลบคะแนน",
        cls: "bg-red-100 text-red-700 border-red-200",
      };
  }
}

function roleLabel(role: string | null): string {
  if (!role) return "";
  if (role in ROLE_LABELS) return ROLE_LABELS[role as UserRole];
  return role;
}

function AuditLogsContent() {
  const searchParams = useSearchParams();
  const initialSubjectId = searchParams.get("subjectId") || "all";

  const { classrooms, selectedClassroomId, isConfigured, isSchemaReady } =
    useAuth();

  const [classroomFilter, setClassroomFilter] = useState<string>("all");
  const [subjectFilter, setSubjectFilter] = useState<string>(initialSubjectId);
  const [actionFilter, setActionFilter] = useState<ActionFilter>("ALL");
  const [dateRange, setDateRange] = useState<DateRangeFilter>("30d");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [logs, setLogs] = useState<ScoreAuditLog[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [tableMissing, setTableMissing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedSql, setCopiedSql] = useState<boolean>(false);

  // Sync default classroom if user came from a subject
  useEffect(() => {
    if (initialSubjectId === "all" && selectedClassroomId) {
      setClassroomFilter(selectedClassroomId);
    }
  }, [initialSubjectId, selectedClassroomId]);

  const loadSubjects = useCallback(async () => {
    if (!isConfigured || !isSchemaReady) return;
    let query = supabase
      .from("subjects")
      .select("*")
      .order("sort_order", { ascending: true });
    if (classroomFilter !== "all") {
      query = query.eq("classroom_id", classroomFilter);
    }
    const { data } = await query;
    setSubjects((data || []) as Subject[]);
  }, [classroomFilter, isConfigured, isSchemaReady]);

  const loadLogs = useCallback(async () => {
    if (!isConfigured || !isSchemaReady) return;
    setLoading(true);
    setErrorMsg(null);
    setTableMissing(false);

    try {
      let query = supabase
        .from("score_audit_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(500);

      if (classroomFilter !== "all") {
        query = query.eq("classroom_id", classroomFilter);
      }
      if (subjectFilter !== "all") {
        query = query.eq("subject_id", subjectFilter);
      }
      if (actionFilter !== "ALL") {
        query = query.eq("action_type", actionFilter);
      }
      if (dateRange !== "all") {
        const now = new Date();
        if (dateRange === "today") {
          now.setHours(0, 0, 0, 0);
        } else if (dateRange === "7d") {
          now.setDate(now.getDate() - 7);
        } else if (dateRange === "30d") {
          now.setDate(now.getDate() - 30);
        }
        query = query.gte("created_at", now.toISOString());
      }

      const { data, error } = await query;
      if (error) {
        if (
          error.message.includes("score_audit_logs") ||
          error.code === "42P01" ||
          error.code === "PGRST205"
        ) {
          setTableMissing(true);
          setLogs([]);
          return;
        }
        throw error;
      }

      setLogs((data || []) as ScoreAuditLog[]);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "โหลดประวัติการแก้ไขคะแนนไม่สำเร็จ"
      );
    } finally {
      setLoading(false);
    }
  }, [
    classroomFilter,
    subjectFilter,
    actionFilter,
    dateRange,
    isConfigured,
    isSchemaReady,
  ]);

  useEffect(() => {
    loadSubjects();
  }, [loadSubjects]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (log) =>
        log.student_name.toLowerCase().includes(q) ||
        log.actor_name.toLowerCase().includes(q) ||
        log.subject_label.toLowerCase().includes(q) ||
        log.field_label.toLowerCase().includes(q)
    );
  }, [logs, searchQuery]);

  const kpi = useMemo(() => {
    let updates = 0;
    let inserts = 0;
    const actors = new Set<string>();
    filteredLogs.forEach((l) => {
      if (l.action_type === "UPDATE") updates++;
      else if (l.action_type === "INSERT") inserts++;
      actors.add(l.actor_name);
    });
    return {
      total: filteredLogs.length,
      updates,
      inserts,
      actorCount: actors.size,
    };
  }, [filteredLogs]);

  const handleExportCsv = () => {
    if (filteredLogs.length === 0) return;
    const header = [
      "วัน-เวลา",
      "ผู้ดำเนินการ",
      "ตำแหน่ง",
      "นักเรียน",
      "รายวิชา",
      "ช่องคะแนน",
      "การกระทำ",
      "ค่าเดิม",
      "ค่าใหม่",
    ];
    const escapeCsv = (val: string | null | undefined) => {
      const s = val ?? "";
      return `"${s.replace(/"/g, '""')}"`;
    };
    const rows = filteredLogs.map((l) => [
      escapeCsv(formatThaiDateTime(l.created_at)),
      escapeCsv(l.actor_name),
      escapeCsv(roleLabel(l.actor_role)),
      escapeCsv(l.student_name),
      escapeCsv(l.subject_label),
      escapeCsv(l.field_label),
      escapeCsv(actionBadge(l.action_type).label),
      escapeCsv(l.old_value ?? "(ว่าง)"),
      escapeCsv(l.new_value ?? "(ว่าง)"),
    ]);

    const csv =
      "\uFEFF" + [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopySqlBundle = async () => {
    try {
      const res = await fetch("/api/sql-bundle");
      const text = await res.text();
      await navigator.clipboard.writeText(text);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 3000);
    } catch {
      await navigator.clipboard.writeText(AUDIT_MIGRATION_HINT);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 3000);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="glass-panel rounded-3xl p-6 border border-white/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-0.5 rounded-full bg-teal-100 text-teal-800 text-xs font-bold mb-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Security &amp; Audit Trail · บันทึกอัตโนมัติระดับฐานข้อมูล</span>
          </div>
          <h1 className="font-display font-bold text-xl sm:text-2xl text-slate-800">
            ประวัติการแก้ไขคะแนน (Audit Log)
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            บันทึกอัตโนมัติทุกครั้งที่มีการเพิ่ม/แก้ไข/ลบคะแนนตัวชี้วัด สอบปลายภาค และเกรดพิเศษ — ไม่สามารถลบหรือแก้ไขประวัติย้อนหลังได้
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadLogs}
            disabled={loading}
            className="px-4 py-2.5 rounded-2xl bg-white/80 hover:bg-white border border-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            <span>รีเฟรช</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredLogs.length === 0}
            className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-teal-600 to-indigo-600 text-white text-xs font-bold shadow-sm hover:shadow-md flex items-center gap-1.5 disabled:opacity-40"
          >
            <Download className="w-4 h-4" />
            <span>ส่งออก CSV</span>
          </button>
        </div>
      </div>

      {/* Missing table helper banner */}
      {tableMissing && (
        <div className="p-5 rounded-3xl border bg-amber-50 border-amber-200 text-amber-950 space-y-3">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs">
              <div className="font-bold text-sm">
                ยังไม่ได้สร้างตาราง score_audit_logs ในฐานข้อมูล Supabase
              </div>
              <p>
                กรุณานำไฟล์{" "}
                <code className="px-1.5 py-0.5 rounded bg-amber-100 font-bold">
                  supabase/migrations/add_score_audit_logs.sql
                </code>{" "}
                (หรือกดคัดลอก SQL ด้านล่าง) ไปวางและรันใน{" "}
                <strong>Supabase SQL Editor</strong> เพื่อเปิดใช้งาน Trigger บันทึกประวัติอัตโนมัติ
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopySqlBundle}
            className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            {copiedSql ? (
              <CheckCircle2 className="w-4 h-4" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
            <span>
              {copiedSql ? "คัดลอก SQL แล้ว!" : "คัดลอก SQL (Schema ล่าสุดรวม Audit Log)"}
            </span>
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-2xl border bg-red-50 border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="glass-card rounded-2xl p-4 border border-white/80 flex items-center justify-between">
          <div>
            <div className="text-[11px] text-slate-500 font-semibold">
              รายการทั้งหมด
            </div>
            <div className="font-display font-extrabold text-xl text-slate-800">
              {kpi.total.toLocaleString()}
            </div>
          </div>
          <History className="w-6 h-6 text-teal-600 opacity-80" />
        </div>

        <div className="glass-card rounded-2xl p-4 border border-white/80 flex items-center justify-between">
          <div>
            <div className="text-[11px] text-slate-500 font-semibold">
              แก้ไขคะแนน (UPDATE)
            </div>
            <div className="font-display font-extrabold text-xl text-amber-700">
              {kpi.updates.toLocaleString()}
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
            แก้ไข
          </span>
        </div>

        <div className="glass-card rounded-2xl p-4 border border-white/80 flex items-center justify-between">
          <div>
            <div className="text-[11px] text-slate-500 font-semibold">
              เพิ่มคะแนนใหม่ (INSERT)
            </div>
            <div className="font-display font-extrabold text-xl text-emerald-700">
              {kpi.inserts.toLocaleString()}
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
            เพิ่มใหม่
          </span>
        </div>

        <div className="glass-card rounded-2xl p-4 border border-white/80 flex items-center justify-between">
          <div>
            <div className="text-[11px] text-slate-500 font-semibold">
              ครูผู้ทำรายการ
            </div>
            <div className="font-display font-extrabold text-xl text-indigo-700">
              {kpi.actorCount} คน
            </div>
          </div>
          <UserCheck className="w-6 h-6 text-indigo-600 opacity-80" />
        </div>
      </div>

      {/* Filters + Audit Table */}
      <div className="glass-card rounded-3xl p-5 border border-white/80 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหาชื่อนักเรียน, ครูผู้แก้ไข, รายวิชา, ช่องคะแนน..."
              className="w-full pl-9 pr-3 py-2 rounded-xl text-xs glass-input"
            />
          </div>

          <select
            value={classroomFilter}
            onChange={(e) => {
              setClassroomFilter(e.target.value);
              setSubjectFilter("all");
            }}
            className="px-3 py-2 rounded-xl text-xs font-bold text-teal-900 glass-input"
          >
            <option value="all">ทุกห้องเรียน</option>
            {classrooms.map((c) => (
              <option key={c.id} value={c.id}>
                ชั้น {formatShortClassroom(c)}
              </option>
            ))}
          </select>

          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="px-3 py-2 rounded-xl text-xs font-bold text-slate-800 glass-input"
          >
            <option value="all">ทุกรายวิชา</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.subject_code} {s.subject_name}
              </option>
            ))}
          </select>

          <div className="flex gap-2">
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value as ActionFilter)}
              className="flex-1 px-2.5 py-2 rounded-xl text-xs font-bold text-slate-800 glass-input"
            >
              <option value="ALL">ทุกการกระทำ</option>
              <option value="UPDATE">แก้ไขคะแนน</option>
              <option value="INSERT">เพิ่มคะแนน</option>
              <option value="DELETE">ลบคะแนน</option>
            </select>

            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as DateRangeFilter)}
              className="flex-1 px-2.5 py-2 rounded-xl text-xs font-bold text-slate-800 glass-input"
            >
              <option value="today">วันนี้</option>
              <option value="7d">7 วันล่าสุด</option>
              <option value="30d">30 วันล่าสุด</option>
              <option value="all">ทั้งหมด</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white/80">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 font-bold text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-3 px-3 min-w-[140px]">วัน - เวลา</th>
                <th className="py-3 px-3 min-w-[160px]">ครูผู้ดำเนินการ</th>
                <th className="py-3 px-3 min-w-[170px]">นักเรียน</th>
                <th className="py-3 px-3 min-w-[190px]">รายวิชา / ช่องคะแนน</th>
                <th className="py-3 px-3 text-center min-w-[95px]">ประเภท</th>
                <th className="py-3 px-3 text-center min-w-[165px]">
                  การเปลี่ยนแปลง (เดิม → ใหม่)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center">
                    <Loader2 className="w-6 h-6 animate-spin text-teal-600 mx-auto" />
                  </td>
                </tr>
              ) : filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    ยังไม่มีประวัติการแก้ไขคะแนนตามเงื่อนไขที่เลือก
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => {
                  const badge = actionBadge(log.action_type);
                  return (
                    <tr key={log.id} className="hover:bg-teal-50/20">
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                        {formatThaiDateTime(log.created_at)}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-slate-900">
                          {log.actor_name}
                        </div>
                        {log.actor_role && (
                          <div className="text-[10px] text-teal-700 font-semibold">
                            {roleLabel(log.actor_role)}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">
                        {log.student_name}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-slate-800">
                          {log.subject_label}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {log.field_label}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full border text-[10px] font-bold ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200">
                            {log.old_value ?? "ว่าง"}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="px-2 py-0.5 rounded-md bg-teal-100 text-teal-900 border border-teal-200">
                            {log.new_value ?? "ว่าง"}
                          </span>
                        </div>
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

export default function AuditLogsPage() {
  return (
    <Suspense
      fallback={
        <div className="glass-card rounded-3xl p-12 text-center">
          <Loader2 className="w-6 h-6 animate-spin text-teal-600 mx-auto" />
        </div>
      }
    >
      <AuditLogsContent />
    </Suspense>
  );
}
