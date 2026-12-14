"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/context/auth-context";
import { supabase } from "@/lib/supabase/client";
import { useClassroomReportData } from "@/lib/use-classroom-report-data";
import { formatFullClassroom, formatShortClassroom, RemedialRecord } from "@/types/database";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Save,
  Wrench,
} from "lucide-react";

interface PendingRemedialItem {
  studentId: string;
  seatNo: number;
  studentName: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  subjectType: string;
  currentGrade: string;
}

export default function RemedialPage() {
  const {
    profile,
    teacher,
    classrooms,
    selectedClassroom,
    selectedClassroomId,
    setSelectedClassroomId,
    isConfigured,
    isSchemaReady,
  } = useAuth();

  const {
    subjects,
    records,
    loading: loadingReport,
    reload: reloadReport,
  } = useClassroomReportData();

  const [history, setHistory] = useState<RemedialRecord[]>([]);
  const [loadingHist, setLoadingHist] = useState(false);
  const [tableMissing, setTableMissing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Modal / active edit state
  const [activeItem, setActiveItem] = useState<PendingRemedialItem | null>(null);
  const [newGrade, setNewGrade] = useState<string>("1");
  const [remedialDate, setRemedialDate] = useState<string>(
    new Date().toISOString().slice(0, 10)
  );
  const [workNote, setWorkNote] = useState<string>("");
  const [applyToGrade, setApplyToGrade] = useState<boolean>(true);

  const notify = (type: "success" | "error", text: string) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 4500);
  };

  const loadHistory = useCallback(async () => {
    if (!selectedClassroomId || !isConfigured || !isSchemaReady) return;
    setLoadingHist(true);
    setTableMissing(false);
    try {
      const { data, error } = await supabase
        .from("remedial_records")
        .select("*")
        .eq("classroom_id", selectedClassroomId)
        .order("created_at", { ascending: false });

      if (error) {
        if (
          error.message.includes("remedial_records") ||
          error.code === "42P01" ||
          error.code === "PGRST205"
        ) {
          setTableMissing(true);
          setHistory([]);
          return;
        }
        throw error;
      }
      setHistory((data || []) as RemedialRecord[]);
    } catch (err: unknown) {
      notify(
        "error",
        err instanceof Error ? err.message : "โหลดประวัติการซ่อมเสริมไม่สำเร็จ"
      );
    } finally {
      setLoadingHist(false);
    }
  }, [selectedClassroomId, isConfigured, isSchemaReady]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const pendingItems = useMemo<PendingRemedialItem[]>(() => {
    const list: PendingRemedialItem[] = [];
    records.forEach((rec) => {
      if (rec.student.status !== "active") return;
      const studentName = `${rec.student.prefix}${rec.student.first_name} ${rec.student.last_name}`;
      subjects.forEach((sub) => {
        const g = rec.bySubject[sub.id]?.grade;
        if (g === "0" || g === "ร" || g === "มส" || g === "มผ") {
          list.push({
            studentId: rec.student.id,
            seatNo: rec.student.seat_no,
            studentName,
            subjectId: sub.id,
            subjectCode: sub.subject_code,
            subjectName: sub.subject_name,
            subjectType: sub.subject_type,
            currentGrade: g,
          });
        }
      });
    });
    return list;
  }, [records, subjects]);

  const studentNameById = useMemo(() => {
    const m = new Map<string, string>();
    records.forEach((r) => {
      m.set(
        r.student.id,
        `${r.student.prefix}${r.student.first_name} ${r.student.last_name}`
      );
    });
    return m;
  }, [records]);

  const subjectLabelById = useMemo(() => {
    const m = new Map<string, string>();
    subjects.forEach((s) => m.set(s.id, `${s.subject_code} ${s.subject_name}`));
    return m;
  }, [subjects]);

  const openModal = (item: PendingRemedialItem) => {
    setActiveItem(item);
    setNewGrade(item.subjectType === "กิจกรรม" ? "ผ" : "1");
    setRemedialDate(new Date().toISOString().slice(0, 10));
    setWorkNote("");
    setApplyToGrade(true);
  };

  const handleSaveRemedial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeItem || !selectedClassroomId) return;

    setSaving(true);
    try {
      const recorderName =
        profile?.full_name || teacher?.name || "ครูผู้สอน";

      const { error: recErr } = await supabase.from("remedial_records").insert({
        classroom_id: selectedClassroomId,
        student_id: activeItem.studentId,
        subject_id: activeItem.subjectId,
        original_grade: activeItem.currentGrade,
        new_grade: newGrade,
        remedial_date: remedialDate,
        work_note: workNote.trim() || null,
        recorded_by_name: recorderName,
      });
      if (recErr) throw recErr;

      // Update subject_enrollments if requested and grade is an override ('ผ') or clearing 'ร'/'มส'
      if (applyToGrade) {
        if (newGrade === "ผ") {
          await supabase.from("subject_enrollments").upsert(
            {
              student_id: activeItem.studentId,
              subject_id: activeItem.subjectId,
              override_grade: "ผ",
            },
            { onConflict: "student_id,subject_id" }
          );
        } else if (
          activeItem.currentGrade === "ร" ||
          activeItem.currentGrade === "มส"
        ) {
          await supabase.from("subject_enrollments").upsert(
            {
              student_id: activeItem.studentId,
              subject_id: activeItem.subjectId,
              term1_final_missing: false,
              term2_final_missing: false,
              override_grade: null,
            },
            { onConflict: "student_id,subject_id" }
          );
        }
      }

      setActiveItem(null);
      await Promise.all([loadHistory(), reloadReport()]);
      notify(
        "success",
        `บันทึกการซ่อมเสริมของ ${activeItem.studentName} (${activeItem.currentGrade} → ${newGrade}) เรียบร้อยแล้ว`
      );
    } catch (err: unknown) {
      notify(
        "error",
        err instanceof Error ? err.message : "บันทึกการซ่อมเสริมไม่สำเร็จ"
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="glass-panel rounded-3xl p-6 border border-white/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-0.5 rounded-full bg-rose-100 text-rose-800 text-xs font-bold mb-1.5">
            <Wrench className="w-3.5 h-3.5" />
            <span>ชั้น {formatShortClassroom(selectedClassroom)} · ซ่อมเสริม</span>
          </div>
          <h1 className="font-display font-bold text-xl sm:text-2xl text-slate-800">
            ระบบบันทึกการซ่อมเสริม (แก้ 0 / ร / มส / มผ)
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            ติดตามนักเรียนที่ต้องซ่อมเสริม บันทึกการส่งงานแก้ ปรับผลการเรียน และเก็บประวัติเดิม → ใหม่พร้อมวันที่
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedClassroomId}
            onChange={(e) => setSelectedClassroomId(e.target.value)}
            className="px-3 py-2.5 rounded-xl text-xs font-bold text-teal-900 glass-input"
          >
            {classrooms.map((c) => (
              <option key={c.id} value={c.id}>
                {formatFullClassroom(c)}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => {
              reloadReport();
              loadHistory();
            }}
            className="px-4 py-2.5 rounded-2xl bg-white/80 hover:bg-white border border-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5"
          >
            <RefreshCw className="w-4 h-4" />
            <span>รีเฟรช</span>
          </button>
        </div>
      </div>

      {tableMissing && (
        <div className="p-4 rounded-2xl border bg-amber-50 border-amber-200 text-amber-900 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            ยังไม่ได้สร้างตาราง <code>remedial_records</code> — กรุณารันไฟล์{" "}
            <code>supabase/migrations/add_enterprise_addons.sql</code> ใน Supabase SQL Editor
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

      {/* Pending Remedial Students */}
      <div className="glass-card rounded-3xl p-5 border border-white/80 space-y-3">
        <h2 className="font-display font-bold text-base text-slate-800">
          รายชื่อนักเรียนที่ติด 0 / ร / มส / มผ ปัจจุบัน ({pendingItems.length} รายการ)
        </h2>

        <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white/80">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 font-bold text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3 text-center w-14">เลขที่</th>
                <th className="py-2.5 px-3">ชื่อ - นามสกุล</th>
                <th className="py-2.5 px-3">รายวิชา</th>
                <th className="py-2.5 px-3 text-center">เกรดปัจจุบัน</th>
                <th className="py-2.5 px-3 text-right">ดำเนินการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loadingReport ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center">
                    <Loader2 className="w-6 h-6 animate-spin text-teal-600 mx-auto" />
                  </td>
                </tr>
              ) : pendingItems.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-emerald-700 font-semibold">
                    ไม่มีนักเรียนติด 0 / ร / มส / มผ ในห้องนี้
                  </td>
                </tr>
              ) : (
                pendingItems.map((item) => (
                  <tr
                    key={`${item.studentId}-${item.subjectId}`}
                    className="hover:bg-rose-50/30"
                  >
                    <td className="py-2.5 px-3 text-center font-bold">
                      {item.seatNo}
                    </td>
                    <td className="py-2.5 px-3 font-bold text-slate-900">
                      {item.studentName}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="font-bold text-teal-800">
                        {item.subjectCode}
                      </span>{" "}
                      {item.subjectName}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span className="px-2.5 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-200 font-bold">
                        {item.currentGrade}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => openModal(item)}
                        className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold inline-flex items-center gap-1"
                      >
                        <Wrench className="w-3.5 h-3.5" />
                        <span>บันทึกการซ่อมเสริม</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Remedial History Table */}
      <div className="glass-card rounded-3xl p-5 border border-white/80 space-y-3">
        <h2 className="font-display font-bold text-base text-slate-800">
          ประวัติการซ่อมเสริมที่บันทึกไว้ ({history.length} รายการ)
        </h2>

        <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white/80">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 font-bold text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3 w-28">วันที่แก้</th>
                <th className="py-2.5 px-3">นักเรียน</th>
                <th className="py-2.5 px-3">รายวิชา</th>
                <th className="py-2.5 px-3 text-center">ผลการแก้</th>
                <th className="py-2.5 px-3">รายละเอียดงานแก้</th>
                <th className="py-2.5 px-3">ผู้บันทึก</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loadingHist ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center">
                    <Loader2 className="w-6 h-6 animate-spin text-teal-600 mx-auto" />
                  </td>
                </tr>
              ) : history.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    ยังไม่มีประวัติการซ่อมเสริมในห้องนี้
                  </td>
                </tr>
              ) : (
                history.map((h) => (
                  <tr key={h.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-mono text-slate-600">
                      {h.remedial_date}
                    </td>
                    <td className="py-2.5 px-3 font-bold text-slate-900">
                      {studentNameById.get(h.student_id) || "-"}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-slate-800">
                      {subjectLabelById.get(h.subject_id) || "-"}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span className="inline-flex items-center gap-1.5 font-bold">
                        <span className="px-2 py-0.5 rounded bg-red-100 text-red-700">
                          {h.original_grade}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                        <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                          {h.new_grade}
                        </span>
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">
                      {h.work_note || "-"}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700 font-semibold">
                      {h.recorded_by_name}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Remedial Modal */}
      {activeItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <form
            onSubmit={handleSaveRemedial}
            className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-4"
          >
            <div>
              <h3 className="font-display font-bold text-base text-slate-800">
                บันทึกการซ่อมเสริม (แก้ {activeItem.currentGrade})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {activeItem.studentName} · {activeItem.subjectCode}{" "}
                {activeItem.subjectName}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  เกรดใหม่หลังแก้
                </label>
                <select
                  value={newGrade}
                  onChange={(e) => setNewGrade(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl font-bold glass-input"
                >
                  {activeItem.subjectType === "กิจกรรม" ? (
                    <option value="ผ">ผ (ผ่าน)</option>
                  ) : (
                    <>
                      <option value="1">1 (ผ่านเกณฑ์ซ่อมเสริม)</option>
                      <option value="1.5">1.5</option>
                      <option value="2">2</option>
                      <option value="2.5">2.5</option>
                      <option value="3">3</option>
                      <option value="3.5">3.5</option>
                      <option value="4">4</option>
                    </>
                  )}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  วันที่ส่งงานแก้
                </label>
                <input
                  type="date"
                  required
                  value={remedialDate}
                  onChange={(e) => setRemedialDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl font-bold glass-input"
                />
              </div>
            </div>

            <div className="text-xs">
              <label className="block font-bold text-slate-700 mb-1">
                รายละเอียดงานแก้ / การซ่อมเสริม
              </label>
              <textarea
                rows={3}
                value={workNote}
                onChange={(e) => setWorkNote(e.target.value)}
                placeholder="เช่น ส่งใบงานซ่อมเสริมหน่วยที่ 3 และสอบแก้ปลายภาคผ่านเกณฑ์"
                className="w-full px-3 py-2 rounded-xl glass-input"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={applyToGrade}
                onChange={(e) => setApplyToGrade(e.target.checked)}
                className="accent-teal-600"
              />
              <span>อัปเดตสถานะ ร/มส/ผ ในตารางคะแนนอัตโนมัติ (ถ้ามี)</span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActiveItem(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-teal-600 to-indigo-600 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? "กำลังบันทึก..." : "บันทึกการซ่อมเสริม"}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
