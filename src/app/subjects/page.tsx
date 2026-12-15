"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/context/auth-context";
import { supabase } from "@/lib/supabase/client";
import { formatThaiOfficialName } from "@/lib/utils";
import {
  Classroom,
  formatFullClassroom, formatShortClassroom,
  Profile,
  Subject,
  SubjectType,
} from "@/types/database";
import {
  Plus,
  Pencil,
  Trash2,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  X,
  ArrowUp,
  ArrowDown,
  Loader2,
} from "lucide-react";

const SUBJECT_TYPES: SubjectType[] = ["พื้นฐาน", "เพิ่มเติม", "กิจกรรม"];

interface StandardSubjectTemplate {
  codePrefix: string;
  codeSuffix: string;
  baseName: string;
  type: SubjectType;
  hours: number;
  formative: number;
  summative: number;
}

const STANDARD_16_TEMPLATE: StandardSubjectTemplate[] = [
  { codePrefix: "ท1", codeSuffix: "101", baseName: "ภาษาไทย", type: "พื้นฐาน", hours: 160, formative: 70, summative: 30 },
  { codePrefix: "ค1", codeSuffix: "101", baseName: "คณิตศาสตร์", type: "พื้นฐาน", hours: 160, formative: 70, summative: 30 },
  { codePrefix: "ว1", codeSuffix: "101", baseName: "วิทยาศาสตร์", type: "พื้นฐาน", hours: 120, formative: 70, summative: 30 },
  { codePrefix: "ส1", codeSuffix: "201", baseName: "สังคมศึกษา ศาสนาและวัฒนธรรม", type: "พื้นฐาน", hours: 80, formative: 70, summative: 30 },
  { codePrefix: "ส1", codeSuffix: "102", baseName: "ประวัติศาสตร์", type: "พื้นฐาน", hours: 40, formative: 70, summative: 30 },
  { codePrefix: "พ1", codeSuffix: "101", baseName: "สุขศึกษาและพลศึกษา", type: "พื้นฐาน", hours: 80, formative: 80, summative: 20 },
  { codePrefix: "ศ1", codeSuffix: "101", baseName: "ศิลปะ", type: "พื้นฐาน", hours: 40, formative: 80, summative: 20 },
  { codePrefix: "ง1", codeSuffix: "101", baseName: "การงานอาชีพ", type: "พื้นฐาน", hours: 80, formative: 80, summative: 20 },
  { codePrefix: "อ1", codeSuffix: "101", baseName: "ภาษาอังกฤษ", type: "พื้นฐาน", hours: 80, formative: 70, summative: 30 },
  { codePrefix: "ส1", codeSuffix: "101", baseName: "การป้องกันการทุจริต", type: "เพิ่มเติม", hours: 40, formative: 80, summative: 20 },
  { codePrefix: "ท1", codeSuffix: "201", baseName: "ภาษาไทยสร้างสรรค์", type: "เพิ่มเติม", hours: 40, formative: 80, summative: 20 },
  { codePrefix: "ค1", codeSuffix: "201", baseName: "คำนวณชวนคิด", type: "เพิ่มเติม", hours: 40, formative: 80, summative: 20 },
  { codePrefix: "ก1", codeSuffix: "901", baseName: "แนะแนว", type: "กิจกรรม", hours: 40, formative: 80, summative: 20 },
  { codePrefix: "ก1", codeSuffix: "902", baseName: "ลูกเสือ - เนตรนารี", type: "กิจกรรม", hours: 40, formative: 90, summative: 10 },
  { codePrefix: "ก1", codeSuffix: "903", baseName: "ชุมนุม", type: "กิจกรรม", hours: 30, formative: 90, summative: 10 },
  { codePrefix: "ก1", codeSuffix: "904", baseName: "เพื่อสังคมและสาธารณประโยชน์", type: "กิจกรรม", hours: 10, formative: 90, summative: 10 },
];

function extractGradeDigit(classroom?: Classroom | null): number {
  if (!classroom) return 6;
  const match = classroom.grade_level.match(/([1-6])/);
  return match ? Number(match[1]) : 6;
}

function buildDemoSubjects(classroomId: string, gradeDigit: number): Subject[] {
  return STANDARD_16_TEMPLATE.map((tpl, idx) => ({
    id: `demo-sub-${idx + 1}`,
    classroom_id: classroomId,
    subject_code: `${tpl.codePrefix}${gradeDigit}${tpl.codeSuffix}`,
    subject_name: `${tpl.baseName}${gradeDigit}`,
    subject_type: tpl.type,
    hours_per_year: tpl.hours,
    ratio_formative: tpl.formative,
    ratio_summative: tpl.summative,
    teacher_id: null,
    teacher_name: null,
    sort_order: idx + 1,
  }));
}

export default function SubjectsPage() {
  const {
    classrooms,
    selectedClassroom,
    selectedClassroomId,
    setSelectedClassroomId,
    teachersRoster,
    isConfigured,
    isSchemaReady,
  } = useAuth();

  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [msg, setMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Add/Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [subjectCode, setSubjectCode] = useState("");
  const [subjectName, setSubjectName] = useState("");
  const [subjectType, setSubjectType] = useState<SubjectType>("พื้นฐาน");
  const [hoursPerYear, setHoursPerYear] = useState<number>(80);
  const [ratioFormative, setRatioFormative] = useState<number>(70);
  const [ratioSummative, setRatioSummative] = useState<number>(30);
  const [teacherId, setTeacherId] = useState<string>("");
  const [teacherName, setTeacherName] = useState<string>("");
  const [sortOrder, setSortOrder] = useState<number>(1);

  const notify = (type: "success" | "error", text: string) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 4000);
  };

  const fetchSubjects = useCallback(async () => {
    if (!selectedClassroomId) return;

    if (!isConfigured || !isSchemaReady) {
      const digit = extractGradeDigit(selectedClassroom);
      setSubjects(buildDemoSubjects(selectedClassroomId, digit));
      return;
    }

    setLoading(true);
    try {
      const [subRes, profRes] = await Promise.all([
        supabase
          .from("subjects")
          .select("*")
          .eq("classroom_id", selectedClassroomId)
          .order("sort_order", { ascending: true }),
        supabase
          .from("profiles")
          .select("*")
          .order("full_name", { ascending: true }),
      ]);

      if (subRes.error) throw subRes.error;
      setSubjects((subRes.data || []) as Subject[]);
      if (profRes.data) setProfiles(profRes.data as Profile[]);
    } catch (err: unknown) {
      notify(
        "error",
        err instanceof Error ? err.message : "โหลดรายวิชาไม่สำเร็จ"
      );
    } finally {
      setLoading(false);
    }
  }, [selectedClassroomId, selectedClassroom, isConfigured, isSchemaReady]);

  useEffect(() => {
    fetchSubjects();
  }, [fetchSubjects]);

  const openAddModal = () => {
    const nextOrder =
      subjects.length > 0
        ? Math.max(...subjects.map((s) => s.sort_order)) + 1
        : 1;
    setEditingSubject(null);
    setSubjectCode("");
    setSubjectName("");
    setSubjectType("พื้นฐาน");
    setHoursPerYear(80);
    setRatioFormative(70);
    setRatioSummative(30);
    setTeacherId("");
    setTeacherName(selectedClassroom?.homeroom_teacher_1_name || "");
    setSortOrder(nextOrder);
    setModalOpen(true);
  };

  const openEditModal = (sub: Subject) => {
    setEditingSubject(sub);
    setSubjectCode(sub.subject_code);
    setSubjectName(sub.subject_name);
    setSubjectType(sub.subject_type);
    setHoursPerYear(sub.hours_per_year);
    setRatioFormative(sub.ratio_formative);
    setRatioSummative(sub.ratio_summative);
    setTeacherId(sub.teacher_id || "");
    setTeacherName(sub.teacher_name || "");
    setSortOrder(sub.sort_order);
    setModalOpen(true);
  };

  const handleSaveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConfigured || !selectedClassroomId) {
      notify("error", "กรุณาเชื่อมต่อ Supabase ก่อนบันทึกรายวิชา");
      return;
    }

    if (Number(ratioFormative) + Number(ratioSummative) !== 100) {
      notify(
        "error",
        "สัดส่วนคะแนนระหว่างเรียน + ปลายภาค ต้องรวมกันเท่ากับ 100 คะแนน"
      );
      return;
    }

    setSaving(true);
    try {
      const matchedProfile = profiles.find(
        (p) => p.id === teacherId || p.full_name === teacherName.trim()
      );

      const payload = {
        classroom_id: selectedClassroomId,
        subject_code: subjectCode.trim(),
        subject_name: subjectName.trim(),
        subject_type: subjectType,
        hours_per_year: Number(hoursPerYear),
        ratio_formative: Number(ratioFormative),
        ratio_summative: Number(ratioSummative),
        teacher_id: matchedProfile ? matchedProfile.id : null,
        teacher_name: teacherName.trim() || matchedProfile?.full_name || null,
        sort_order: Number(sortOrder),
      };

      if (editingSubject) {
        const { error } = await supabase
          .from("subjects")
          .update(payload)
          .eq("id", editingSubject.id);
        if (error) throw error;
        notify("success", "แก้ไขรายวิชาเรียบร้อยแล้ว");
      } else {
        const { error } = await supabase.from("subjects").insert(payload);
        if (error) throw error;
        notify("success", "เพิ่มรายวิชาใหม่เรียบร้อยแล้ว");
      }

      setModalOpen(false);
      await fetchSubjects();
    } catch (err: unknown) {
      notify(
        "error",
        err instanceof Error
          ? err.message
          : "บันทึกรายวิชาไม่สำเร็จ (ตรวจสอบรหัสวิชาซ้ำในห้องนี้)"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSubject = async (sub: Subject) => {
    if (!isConfigured) return;
    if (
      !window.confirm(
        `ยืนยันการลบรายวิชา "${sub.subject_code} ${sub.subject_name}" หรือไม่?`
      )
    ) {
      return;
    }
    try {
      const { error } = await supabase
        .from("subjects")
        .delete()
        .eq("id", sub.id);
      if (error) throw error;
      await fetchSubjects();
      notify("success", "ลบรายวิชาเรียบร้อยแล้ว");
    } catch (err: unknown) {
      notify("error", err instanceof Error ? err.message : "ลบไม่สำเร็จ");
    }
  };

  const handleMoveSort = async (index: number, direction: -1 | 1) => {
    if (!isConfigured) return;
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= subjects.length) return;

    const a = subjects[index];
    const b = subjects[targetIdx];

    try {
      await Promise.all([
        supabase
          .from("subjects")
          .update({ sort_order: b.sort_order })
          .eq("id", a.id),
        supabase
          .from("subjects")
          .update({ sort_order: a.sort_order })
          .eq("id", b.id),
      ]);
      await fetchSubjects();
    } catch {
      notify("error", "ปรับลำดับวิชาไม่สำเร็จ");
    }
  };

  const handleSeedStandard16 = async () => {
    if (!isConfigured || !selectedClassroomId) {
      notify("error", "กรุณาเชื่อมต่อ Supabase ก่อนสร้างโครงสร้างรายวิชา");
      return;
    }

    const gradeDigit = extractGradeDigit(selectedClassroom);
    const confirmed = window.confirm(
      `ต้องการโหลดโครงสร้างรายวิชามาตรฐาน 16 วิชา สำหรับชั้น ${formatShortClassroom(selectedClassroom)} (รหัส ป.${gradeDigit}) หรือไม่?`
    );
    if (!confirmed) return;

    setSaving(true);
    try {
      const rows = STANDARD_16_TEMPLATE.map((tpl, idx) => ({
        classroom_id: selectedClassroomId,
        subject_code: `${tpl.codePrefix}${gradeDigit}${tpl.codeSuffix}`,
        subject_name: `${tpl.baseName}${gradeDigit}`,
        subject_type: tpl.type,
        hours_per_year: tpl.hours,
        ratio_formative: tpl.formative,
        ratio_summative: tpl.summative,
        teacher_name: selectedClassroom?.homeroom_teacher_1_name || null,
        sort_order: idx + 1,
      }));

      const { error } = await supabase
        .from("subjects")
        .upsert(rows, { onConflict: "classroom_id,subject_code" });

      if (error) throw error;
      await fetchSubjects();
      notify(
        "success",
        `สร้างโครงสร้างรายวิชามาตรฐาน 16 วิชา สำหรับชั้น ${formatShortClassroom(selectedClassroom)} สำเร็จแล้ว`
      );
    } catch (err: unknown) {
      notify(
        "error",
        err instanceof Error ? err.message : "สร้างโครงสร้างรายวิชาไม่สำเร็จ"
      );
    } finally {
      setSaving(false);
    }
  };

  const filteredSubjects = subjects.filter((s) =>
    typeFilter === "all" ? true : s.subject_type === typeFilter
  );

  const basicCount = subjects.filter((s) => s.subject_type === "พื้นฐาน").length;
  const extraCount = subjects.filter((s) => s.subject_type === "เพิ่มเติม").length;
  const activityCount = subjects.filter(
    (s) => s.subject_type === "กิจกรรม"
  ).length;
  const totalHours = subjects.reduce((sum, s) => sum + s.hours_per_year, 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="glass-panel rounded-3xl p-6 border border-white/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-xs font-bold mb-1.5">
            <span>ชั้น {formatShortClassroom(selectedClassroom)}</span>
            <span>•</span>
            <span>
              รวม {subjects.length} รายวิชา ({totalHours} ชม./ปี)
            </span>
          </div>
          <h1 className="font-display font-bold text-xl sm:text-2xl text-slate-800">
            จัดการรายวิชาและสัดส่วนคะแนน
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            พื้นฐาน {basicCount} วิชา · เพิ่มเติม {extraCount} วิชา ·
            กิจกรรมพัฒนาผู้เรียน {activityCount} กิจกรรม
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={handleSeedStandard16}
            className="px-3.5 py-2.5 rounded-2xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold flex items-center gap-1.5"
          >
            <Sparkles className="w-4 h-4 text-amber-600" />
            <span>โหลดโครงสร้างมาตรฐาน 16 วิชา</span>
          </button>

          <button
            type="button"
            onClick={openAddModal}
            className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-teal-600 to-indigo-600 text-white text-xs sm:text-sm font-bold shadow-md hover:shadow-lg transition-all flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>เพิ่มรายวิชา</span>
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

      {/* Table Card */}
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

            <div className="flex p-1 bg-slate-100 rounded-xl">
              {["all", "พื้นฐาน", "เพิ่มเติม", "กิจกรรม"].map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setTypeFilter(type)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                    typeFilter === type
                      ? "bg-white text-teal-800 shadow-xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {type === "all" ? "ทั้งหมด" : type}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-700">
            <thead className="bg-slate-50/80 text-xs font-bold text-slate-600 uppercase border-b border-slate-200">
              <tr>
                <th className="py-3 px-3 text-center w-20">ลำดับ</th>
                <th className="py-3 px-4">รหัสวิชา</th>
                <th className="py-3 px-4">ชื่อรายวิชา</th>
                <th className="py-3 px-4 text-center">ประเภท</th>
                <th className="py-3 px-4 text-center">เวลาเรียน</th>
                <th className="py-3 px-4 text-center">สัดส่วนคะแนน</th>
                <th className="py-3 px-4">ครูผู้สอน</th>
                <th className="py-3 px-4 text-right">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    <Loader2 className="w-6 h-6 animate-spin text-teal-600 mx-auto mb-2" />
                    <span className="text-xs">กำลังโหลดรายวิชา...</span>
                  </td>
                </tr>
              ) : filteredSubjects.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="py-10 text-center text-slate-400 text-xs"
                  >
                    ยังไม่มีรายวิชาในห้องเรียนนี้ กดปุ่ม
                    &quot;โหลดโครงสร้างมาตรฐาน 16 วิชา&quot; หรือ
                    &quot;เพิ่มรายวิชา&quot;
                  </td>
                </tr>
              ) : (
                filteredSubjects.map((sub, idx) => (
                  <tr
                    key={sub.id}
                    className="hover:bg-white/60 transition-colors"
                  >
                    <td className="py-3 px-3 text-center">
                      <div className="inline-flex items-center gap-1">
                        <span className="w-6 text-center font-bold text-xs text-slate-600">
                          {sub.sort_order}
                        </span>
                        <div className="flex flex-col">
                          <button
                            type="button"
                            onClick={() => handleMoveSort(idx, -1)}
                            className="text-slate-400 hover:text-teal-700"
                            title="เลื่อนขึ้น"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveSort(idx, 1)}
                            className="text-slate-400 hover:text-teal-700"
                            title="เลื่อนลง"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-teal-800">
                      {sub.subject_code}
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-900">
                      {sub.subject_name}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          sub.subject_type === "พื้นฐาน"
                            ? "bg-teal-100 text-teal-800"
                            : sub.subject_type === "เพิ่มเติม"
                              ? "bg-sky-100 text-sky-800"
                              : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {sub.subject_type}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center font-semibold">
                      {sub.hours_per_year} ชม.
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-bold text-xs">
                        {sub.ratio_formative} : {sub.ratio_summative}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold text-slate-700">
                      {formatThaiOfficialName(sub.teacher_name, "-")}
                    </td>
                    <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEditModal(sub)}
                        className="p-2 rounded-xl bg-sky-50 text-sky-700 hover:bg-sky-100 border border-sky-200 inline-flex"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSubject(sub)}
                        className="p-2 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 border border-red-200 inline-flex"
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

      {/* Modal: Add/Edit Subject */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <form
            onSubmit={handleSaveSubject}
            className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-800">
                {editingSubject
                  ? "แก้ไขรายวิชา"
                  : `เพิ่มรายวิชา ชั้น ${formatShortClassroom(selectedClassroom)}`}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ลำดับที่
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  value={sortOrder}
                  onChange={(e) => setSortOrder(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl text-xs glass-input font-bold"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  รหัสวิชา
                </label>
                <input
                  type="text"
                  required
                  value={subjectCode}
                  onChange={(e) => setSubjectCode(e.target.value)}
                  placeholder="เช่น ท16101"
                  className="w-full px-3 py-2.5 rounded-xl text-xs glass-input font-mono font-bold"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                ชื่อรายวิชา
              </label>
              <input
                type="text"
                required
                value={subjectName}
                onChange={(e) => setSubjectName(e.target.value)}
                placeholder="เช่น ภาษาไทย6"
                className="w-full px-3 py-2.5 rounded-xl text-xs glass-input"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ประเภทวิชา
                </label>
                <select
                  value={subjectType}
                  onChange={(e) =>
                    setSubjectType(e.target.value as SubjectType)
                  }
                  className="w-full px-3 py-2.5 rounded-xl text-xs glass-input font-semibold"
                >
                  {SUBJECT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  เวลาเรียน (ชม./ปี)
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  value={hoursPerYear}
                  onChange={(e) => setHoursPerYear(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl text-xs glass-input font-bold"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  คะแนนเก็บระหว่างเรียน (%)
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  max={100}
                  value={ratioFormative}
                  onChange={(e) => {
                    const val = Math.min(100, Math.max(0, Number(e.target.value)));
                    setRatioFormative(val);
                    setRatioSummative(100 - val);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl text-xs glass-input font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  คะแนนสอบปลายภาค (%)
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  max={100}
                  value={ratioSummative}
                  onChange={(e) => {
                    const val = Math.min(100, Math.max(0, Number(e.target.value)));
                    setRatioSummative(val);
                    setRatioFormative(100 - val);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl text-xs glass-input font-bold"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                ครูผู้สอนประจำรายวิชา
              </label>
              <select
                value={teacherName}
                onChange={(e) => {
                  const selectedName = e.target.value;
                  setTeacherName(selectedName);
                  const matched = profiles.find(
                    (p) => p.full_name === selectedName
                  );
                  setTeacherId(matched ? matched.id : "");
                }}
                className="w-full px-3 py-2.5 rounded-xl text-xs glass-input font-medium"
              >
                <option value="">-- เลือกครูผู้สอน (ป.1–ป.6) --</option>
                {teachersRoster
                  .filter((t) => t.default_role !== "director")
                  .map((t) => (
                    <option key={t.id} value={t.name}>
                      {t.name} ({t.grade_level})
                    </option>
                  ))}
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
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-teal-600 to-indigo-600 text-white text-xs font-bold shadow-sm"
              >
                {saving ? "กำลังบันทึก..." : "บันทึกรายวิชา"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
