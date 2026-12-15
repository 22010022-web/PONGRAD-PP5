"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/context/auth-context";
import { supabase } from "@/lib/supabase/client";
import { formatThaiOfficialName } from "@/lib/utils";
import {
  formatFullClassroom, formatShortClassroom,
  Student,
  StudentPrefix,
  StudentStatus,
} from "@/types/database";
import {
  Plus,
  Upload,
  Download,
  Pencil,
  Trash2,
  Search,
  CheckCircle2,
  AlertCircle,
  X,
  FileSpreadsheet,
  Loader2,
} from "lucide-react";

const PREFIX_OPTIONS: StudentPrefix[] = [
  "เด็กชาย",
  "เด็กหญิง",
  "นาย",
  "นางสาว",
];

const STATUS_LABELS: Record<StudentStatus, string> = {
  active: "กำลังศึกษา (ปกติ)",
  transferred: "ย้ายสถานศึกษา",
  dropped: "ออกกลางคัน / จำหน่าย",
};

interface ParsedCsvStudent {
  seat_no: number;
  student_code: string;
  prefix: StudentPrefix;
  first_name: string;
  last_name: string;
  status: StudentStatus;
}

function normalizePrefix(raw: string): StudentPrefix {
  const s = raw.trim();
  if (s === "ด.ช." || s === "ดช." || s === "ดช" || s === "เด็กชาย")
    return "เด็กชาย";
  if (s === "ด.ญ." || s === "ดญ." || s === "ดญ" || s === "เด็กหญิง")
    return "เด็กหญิง";
  if (s === "นาย") return "นาย";
  if (s === "น.ส." || s === "นส." || s === "นางสาว") return "นางสาว";
  return "เด็กชาย";
}

function normalizeStatus(raw?: string): StudentStatus {
  const s = (raw || "").trim().toLowerCase();
  if (s === "transferred" || s === "ย้าย") return "transferred";
  if (s === "dropped" || s === "ออก") return "dropped";
  return "active";
}

function splitCsvLine(line: string): string[] {
  const cols: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      cols.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

function parseStudentsCsv(text: string): ParsedCsvStudent[] {
  const cleaned = text.replace(/^\uFEFF/, "").trim();
  if (!cleaned) return [];

  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const firstCols = splitCsvLine(lines[0]).map((c) => c.toLowerCase());
  const hasHeader =
    firstCols.some(
      (c) =>
        c.includes("seat") ||
        c.includes("เลขที่") ||
        c.includes("student_code") ||
        c.includes("รหัส") ||
        c.includes("ชื่อ")
    ) || isNaN(Number(firstCols[0]));

  const dataLines = hasHeader ? lines.slice(1) : lines;
  const results: ParsedCsvStudent[] = [];

  dataLines.forEach((line, idx) => {
    const cols = splitCsvLine(line);
    if (cols.length < 4) return;

    // Supports: seat_no, student_code, prefix, first_name, last_name, [status]
    const seatNo = Number(cols[0]) || idx + 1;
    const studentCode = cols[1]?.trim();
    const prefix = normalizePrefix(cols[2] || "เด็กชาย");
    const firstName = cols[3]?.trim() || "";
    const lastName = cols[4]?.trim() || "";
    const status = normalizeStatus(cols[5]);

    if (studentCode && firstName) {
      results.push({
        seat_no: seatNo,
        student_code: studentCode,
        prefix,
        first_name: firstName,
        last_name: lastName,
        status,
      });
    }
  });

  return results;
}

export default function StudentsPage() {
  const {
    classrooms,
    selectedClassroom,
    selectedClassroomId,
    setSelectedClassroomId,
    isConfigured,
    isSchemaReady,
  } = useAuth();

  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [msg, setMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Add/Edit Student modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [seatNo, setSeatNo] = useState<number>(1);
  const [studentCode, setStudentCode] = useState<string>("");
  const [prefix, setPrefix] = useState<StudentPrefix>("เด็กชาย");
  const [firstName, setFirstName] = useState<string>("");
  const [lastName, setLastName] = useState<string>("");
  const [status, setStatus] = useState<StudentStatus>("active");

  // CSV Import modal
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [csvPreview, setCsvPreview] = useState<ParsedCsvStudent[]>([]);
  const [csvModalOpen, setCsvModalOpen] = useState(false);

  const notify = (type: "success" | "error", text: string) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 4000);
  };

  const fetchStudents = useCallback(async () => {
    if (!selectedClassroomId) return;

    if (!isConfigured || !isSchemaReady) {
      if (selectedClassroomId.endsWith("0601")) {
        setStudents([
          {
            id: "30000000-0000-0000-0601-000000000001",
            classroom_id: selectedClassroomId,
            seat_no: 1,
            student_code: "2774",
            prefix: "เด็กชาย",
            first_name: "ธนธรณ์",
            last_name: "เพ็ชรมุณี",
            gender: "ชาย",
            status: "active",
          },
          {
            id: "30000000-0000-0000-0601-000000000002",
            classroom_id: selectedClassroomId,
            seat_no: 2,
            student_code: "2820",
            prefix: "เด็กชาย",
            first_name: "กนกพล",
            last_name: "อินทรประสาท",
            gender: "ชาย",
            status: "active",
          },
        ]);
      } else {
        setStudents([]);
      }
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("students")
        .select("*")
        .eq("classroom_id", selectedClassroomId)
        .order("seat_no", { ascending: true });

      if (error) throw error;
      setStudents((data || []) as Student[]);
    } catch (err: unknown) {
      notify(
        "error",
        err instanceof Error ? err.message : "โหลดรายชื่อนักเรียนไม่สำเร็จ"
      );
    } finally {
      setLoading(false);
    }
  }, [selectedClassroomId, isConfigured, isSchemaReady]);

  useEffect(() => {
    fetchStudents();
  }, [fetchStudents]);

  const openAddModal = () => {
    const nextSeat =
      students.length > 0
        ? Math.max(...students.map((s) => s.seat_no)) + 1
        : 1;
    setEditingStudent(null);
    setSeatNo(nextSeat);
    setStudentCode("");
    setPrefix("เด็กชาย");
    setFirstName("");
    setLastName("");
    setStatus("active");
    setModalOpen(true);
  };

  const openEditModal = (stu: Student) => {
    setEditingStudent(stu);
    setSeatNo(stu.seat_no);
    setStudentCode(stu.student_code);
    setPrefix(stu.prefix);
    setFirstName(stu.first_name);
    setLastName(stu.last_name);
    setStatus(stu.status);
    setModalOpen(true);
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConfigured) {
      notify("error", "กรุณาเชื่อมต่อ Supabase ก่อนบันทึกข้อมูลจริง");
      return;
    }
    if (!selectedClassroomId) {
      notify("error", "กรุณาเลือกห้องเรียนก่อนเพิ่มนักเรียน");
      return;
    }

    setSaving(true);
    try {
      // Note: Do NOT send `gender` since it is GENERATED ALWAYS AS STORED in PostgreSQL
      const payload = {
        classroom_id: selectedClassroomId,
        seat_no: Number(seatNo),
        student_code: studentCode.trim(),
        prefix,
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        status,
      };

      if (editingStudent) {
        const { error } = await supabase
          .from("students")
          .update(payload)
          .eq("id", editingStudent.id);
        if (error) throw error;
        notify("success", "แก้ไขข้อมูลนักเรียนเรียบร้อยแล้ว");
      } else {
        const { error } = await supabase.from("students").insert(payload);
        if (error) throw error;
        notify("success", "เพิ่มรายชื่อนักเรียนเรียบร้อยแล้ว");
      }

      setModalOpen(false);
      await fetchStudents();
    } catch (err: unknown) {
      notify(
        "error",
        err instanceof Error
          ? err.message
          : "บันทึกไม่สำเร็จ (ตรวจสอบรหัสประจำตัวนักเรียนซ้ำในห้องเดียวกัน)"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatusChange = async (
    stu: Student,
    newStatus: StudentStatus
  ) => {
    if (!isConfigured) {
      notify("error", "กรุณาเชื่อมต่อ Supabase ก่อนเปลี่ยนสถานะ");
      return;
    }

    try {
      const { error } = await supabase
        .from("students")
        .update({ status: newStatus })
        .eq("id", stu.id);
      if (error) throw error;

      setStudents((prev) =>
        prev.map((item) =>
          item.id === stu.id ? { ...item, status: newStatus } : item
        )
      );
      notify(
        "success",
        `อัปเดตสถานะของ ${stu.first_name} เป็น "${STATUS_LABELS[newStatus]}" แล้ว`
      );
    } catch (err: unknown) {
      notify(
        "error",
        err instanceof Error ? err.message : "เปลี่ยนสถานะไม่สำเร็จ"
      );
    }
  };

  const handleDeleteStudent = async (stu: Student) => {
    if (!isConfigured) return;
    if (
      !window.confirm(
        `ยืนยันการลบรายชื่อ "${stu.prefix}${stu.first_name} ${stu.last_name}" หรือไม่?`
      )
    ) {
      return;
    }
    try {
      const { error } = await supabase
        .from("students")
        .delete()
        .eq("id", stu.id);
      if (error) throw error;
      await fetchStudents();
      notify("success", "ลบรายชื่อนักเรียนเรียบร้อยแล้ว");
    } catch (err: unknown) {
      notify("error", err instanceof Error ? err.message : "ลบไม่สำเร็จ");
    }
  };

  const handleDownloadTemplate = () => {
    const csvContent =
      "\uFEFFเลขที่,รหัสประจำตัว,คำนำหน้า,ชื่อ,นามสกุล,สถานะ\n" +
      "1,2774,เด็กชาย,ธนธรณ์,เพ็ชรมุณี,active\n" +
      "2,2820,เด็กชาย,กนกพล,อินทรประสาท,active\n" +
      "3,2855,เด็กหญิง,กมลชนก,ใจดี,active\n";
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `template_students_${formatShortClassroom(selectedClassroom).replace("/", "-")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    const header =
      "\uFEFFเลขที่,รหัสประจำตัว,คำนำหน้า,ชื่อ,นามสกุล,เพศ,สถานะ\n";
    const rows = students
      .map(
        (s) =>
          `${s.seat_no},${s.student_code},${s.prefix},${s.first_name},${s.last_name},${s.gender},${s.status}`
      )
      .join("\n");
    const blob = new Blob([header + rows], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `students_${formatShortClassroom(selectedClassroom).replace("/", "-")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCsvFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = parseStudentsCsv(text);
      if (parsed.length === 0) {
        notify(
          "error",
          "ไม่พบข้อมูลนักเรียนที่ถูกต้องในไฟล์ CSV กรุณาตรวจสอบรูปแบบตามไฟล์ต้นแบบ"
        );
      } else {
        setCsvPreview(parsed);
        setCsvModalOpen(true);
      }
    } catch {
      notify("error", "อ่านไฟล์ CSV ไม่สำเร็จ");
    } finally {
      e.target.value = "";
    }
  };

  const handleConfirmCsvImport = async () => {
    if (!isConfigured || !selectedClassroomId) {
      notify("error", "กรุณาเชื่อมต่อ Supabase และเลือกห้องเรียนก่อนนำเข้าข้อมูล");
      return;
    }

    setSaving(true);
    try {
      const rows = csvPreview.map((item) => ({
        classroom_id: selectedClassroomId,
        seat_no: item.seat_no,
        student_code: item.student_code,
        prefix: item.prefix,
        first_name: item.first_name,
        last_name: item.last_name,
        status: item.status,
      }));

      const { error } = await supabase
        .from("students")
        .upsert(rows, { onConflict: "classroom_id,student_code" });

      if (error) throw error;
      setCsvModalOpen(false);
      setCsvPreview([]);
      await fetchStudents();
      notify(
        "success",
        `นำเข้ารายชื่อนักเรียนจาก CSV สำเร็จ ${rows.length} คน`
      );
    } catch (err: unknown) {
      notify(
        "error",
        err instanceof Error ? err.message : "นำเข้าข้อมูล CSV ไม่สำเร็จ"
      );
    } finally {
      setSaving(false);
    }
  };

  const filteredStudents = students.filter((s) => {
    if (statusFilter !== "all" && s.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        s.student_code.toLowerCase().includes(q) ||
        s.first_name.toLowerCase().includes(q) ||
        s.last_name.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const activeCount = students.filter((s) => s.status === "active").length;
  const maleCount = students.filter(
    (s) => s.status === "active" && s.gender === "ชาย"
  ).length;
  const femaleCount = students.filter(
    (s) => s.status === "active" && s.gender === "หญิง"
  ).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="glass-panel rounded-3xl p-6 border border-white/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-0.5 rounded-full bg-teal-100 text-teal-800 text-xs font-bold mb-1.5">
            <span>ชั้น {formatShortClassroom(selectedClassroom)}</span>
            <span>•</span>
            <span>
              ปกติ {activeCount} คน (ชาย {maleCount} / หญิง {femaleCount})
            </span>
          </div>
          <h1 className="font-display font-bold text-xl sm:text-2xl text-slate-800">
            จัดการรายชื่อนักเรียน
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            ครูประจำชั้น:{" "}
            {formatThaiOfficialName(
              selectedClassroom?.homeroom_teacher_1_name,
              "ยังไม่ระบุ"
            )}
            {selectedClassroom?.homeroom_teacher_2_name
              ? ` และ ${formatThaiOfficialName(selectedClassroom.homeroom_teacher_2_name)}`
              : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleCsvFileChange}
            className="hidden"
          />

          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="px-3.5 py-2.5 rounded-2xl bg-white/85 hover:bg-white text-slate-700 border border-slate-200 text-xs font-bold flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-4 h-4 text-teal-600" />
            <span>ไฟล์ต้นแบบ CSV</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-3.5 py-2.5 rounded-2xl bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 text-xs font-bold flex items-center gap-1.5"
          >
            <Upload className="w-4 h-4" />
            <span>Import CSV</span>
          </button>

          {students.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3.5 py-2.5 rounded-2xl bg-white/85 hover:bg-white text-slate-700 border border-slate-200 text-xs font-bold flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              <span>Export CSV</span>
            </button>
          )}

          <button
            type="button"
            onClick={openAddModal}
            className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-teal-600 to-sky-600 text-white text-xs sm:text-sm font-bold shadow-md hover:shadow-lg transition-all flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>เพิ่มนักเรียน</span>
          </button>
        </div>
      </div>

      {msg && (
        <div
          className={`p-4 rounded-2xl border text-xs sm:text-sm font-semibold flex items-center gap-2 ${
            msg.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-700"
          }`}
        >
          {msg.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          )}
          <span>{msg.text}</span>
        </div>
      )}

      {/* Filter Bar */}
      <div className="glass-card rounded-3xl p-5 border border-white/80 space-y-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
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

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 glass-input"
            >
              <option value="all">ทุกสถานะ ({students.length})</option>
              <option value="active">กำลังศึกษา ({activeCount})</option>
              <option value="transferred">ย้ายสถานศึกษา</option>
              <option value="dropped">ออกกลางคัน</option>
            </select>
          </div>

          <div className="relative min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหารหัสประจำตัว หรือ ชื่อ-นามสกุล..."
              className="w-full pl-9 pr-3 py-2 rounded-xl text-xs glass-input"
            />
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-700">
            <thead className="bg-slate-50/80 text-xs font-bold text-slate-600 uppercase border-b border-slate-200">
              <tr>
                <th className="py-3 px-4 text-center w-16">เลขที่</th>
                <th className="py-3 px-4">รหัสประจำตัว</th>
                <th className="py-3 px-4">ชื่อ - นามสกุล</th>
                <th className="py-3 px-4 text-center">เพศ (อัตโนมัติ)</th>
                <th className="py-3 px-4 text-center">สถานะนักเรียน</th>
                <th className="py-3 px-4 text-right">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    <Loader2 className="w-6 h-6 animate-spin text-teal-600 mx-auto mb-2" />
                    <span className="text-xs">กำลังโหลดรายชื่อนักเรียน...</span>
                  </td>
                </tr>
              ) : filteredStudents.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-10 text-center text-slate-400 text-xs"
                  >
                    ยังไม่มีรายชื่อนักเรียนในห้องนี้ กดปุ่ม &quot;เพิ่มนักเรียน&quot;
                    หรือ &quot;Import CSV&quot;
                  </td>
                </tr>
              ) : (
                filteredStudents.map((stu) => (
                  <tr
                    key={stu.id}
                    className={`hover:bg-white/60 transition-colors ${
                      stu.status !== "active" ? "opacity-65 bg-slate-50/50" : ""
                    }`}
                  >
                    <td className="py-3 px-4 text-center">
                      <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-teal-50 text-teal-800 font-bold text-xs border border-teal-200">
                        {stu.seat_no}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-slate-800">
                      {stu.student_code}
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-900">
                      {stu.prefix}
                      {stu.first_name} {stu.last_name}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          stu.gender === "ชาย"
                            ? "bg-sky-100 text-sky-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {stu.gender}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <select
                        value={stu.status}
                        onChange={(e) =>
                          handleQuickStatusChange(
                            stu,
                            e.target.value as StudentStatus
                          )
                        }
                        className={`px-2.5 py-1 rounded-xl text-xs font-bold border ${
                          stu.status === "active"
                            ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                            : stu.status === "transferred"
                              ? "bg-amber-50 text-amber-800 border-amber-200"
                              : "bg-red-50 text-red-700 border-red-200"
                        }`}
                      >
                        <option value="active">ปกติ</option>
                        <option value="transferred">ย้าย</option>
                        <option value="dropped">ออก</option>
                      </select>
                    </td>
                    <td className="py-3 px-4 text-right space-x-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(stu)}
                        className="p-2 rounded-xl bg-sky-50 text-sky-700 hover:bg-sky-100 border border-sky-200 inline-flex"
                        title="แก้ไขข้อมูล"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteStudent(stu)}
                        className="p-2 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 border border-red-200 inline-flex"
                        title="ลบรายชื่อ"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Add/Edit Student */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <form
            onSubmit={handleSaveStudent}
            className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-800">
                {editingStudent
                  ? "แก้ไขข้อมูลนักเรียน"
                  : `เพิ่มนักเรียน ชั้น ${formatShortClassroom(selectedClassroom)}`}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  เลขที่
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  value={seatNo}
                  onChange={(e) => setSeatNo(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl text-xs glass-input font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  รหัสประจำตัวนักเรียน
                </label>
                <input
                  type="text"
                  required
                  value={studentCode}
                  onChange={(e) => setStudentCode(e.target.value)}
                  placeholder="เช่น 2774"
                  className="w-full px-3 py-2.5 rounded-xl text-xs glass-input font-mono font-bold"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  คำนำหน้าชื่อ
                </label>
                <select
                  value={prefix}
                  onChange={(e) => setPrefix(e.target.value as StudentPrefix)}
                  className="w-full px-3 py-2.5 rounded-xl text-xs glass-input font-semibold"
                >
                  {PREFIX_OPTIONS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  เพศ (คำนวณอัตโนมัติ)
                </label>
                <div className="w-full px-3 py-2.5 rounded-xl text-xs bg-slate-100 text-slate-700 font-bold border border-slate-200">
                  {prefix === "เด็กชาย" || prefix === "นาย" ? "ชาย" : "หญิง"}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ชื่อจริง
                </label>
                <input
                  type="text"
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="ธนธรณ์"
                  className="w-full px-3 py-2.5 rounded-xl text-xs glass-input"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  นามสกุล
                </label>
                <input
                  type="text"
                  required
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="เพ็ชรมุณี"
                  className="w-full px-3 py-2.5 rounded-xl text-xs glass-input"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                สถานะนักเรียน
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as StudentStatus)}
                className="w-full px-3 py-2.5 rounded-xl text-xs glass-input font-semibold"
              >
                <option value="active">กำลังศึกษา (ปกติ)</option>
                <option value="transferred">ย้ายสถานศึกษา</option>
                <option value="dropped">ออกกลางคัน / จำหน่าย</option>
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-teal-600 to-sky-600 text-white text-xs font-bold shadow-sm"
              >
                {saving ? "กำลังบันทึก..." : "บันทึกข้อมูล"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: CSV Import Preview */}
      {csvModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-2xl bg-white rounded-3xl p-6 shadow-2xl space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display font-bold text-base text-slate-800">
                  ตรวจสอบรายชื่อก่อนนำเข้า CSV ({csvPreview.length} คน)
                </h3>
                <p className="text-xs text-slate-500">
                  นำเข้าสู่ห้องเรียน: ชั้น{" "}
                  {formatShortClassroom(selectedClassroom)} (รหัสซ้ำจะอัปเดตอัตโนมัติ)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCsvModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto border border-slate-200 rounded-2xl flex-1">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 font-bold text-slate-600 border-b border-slate-200 sticky top-0">
                  <tr>
                    <th className="py-2.5 px-3">เลขที่</th>
                    <th className="py-2.5 px-3">รหัส</th>
                    <th className="py-2.5 px-3">คำนำหน้า</th>
                    <th className="py-2.5 px-3">ชื่อ</th>
                    <th className="py-2.5 px-3">นามสกุล</th>
                    <th className="py-2.5 px-3">สถานะ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {csvPreview.map((item, i) => (
                    <tr key={`${item.student_code}-${i}`}>
                      <td className="py-2 px-3 font-bold">{item.seat_no}</td>
                      <td className="py-2 px-3 font-mono">
                        {item.student_code}
                      </td>
                      <td className="py-2 px-3">{item.prefix}</td>
                      <td className="py-2 px-3 font-semibold">
                        {item.first_name}
                      </td>
                      <td className="py-2 px-3">{item.last_name}</td>
                      <td className="py-2 px-3">{item.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCsvModalOpen(false)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmCsvImport}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 text-white text-xs font-bold shadow-sm"
              >
                {saving
                  ? "กำลังนำเข้าข้อมูล..."
                  : `✔ ยืนยันนำเข้า ${csvPreview.length} รายชื่อ`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
