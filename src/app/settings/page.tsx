"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { supabase } from "@/lib/supabase/client";
import {
  AcademicYear,
  Classroom,
  formatShortClassroom,
  PRIMARY_GRADE_LEVELS,
  ROLE_LABELS,
  TeacherRoster,
  UserRole,
} from "@/types/database";
import {
  Save,
  Plus,
  Pencil,
  Trash2,
  CheckCircle2,
  AlertCircle,
  School,
  Calendar,
  Users,
  X,
  FileUp,
  CopyPlus,
  PenLine,
  CalendarDays,
} from "lucide-react";
import YearToolsPanel from "@/components/year-tools-panel";
import ESignaturePanel from "@/components/e-signature-panel";
import SchoolCalendarPanel from "@/components/school-calendar-panel";

export default function SettingsPage() {
  const {
    academicYears,
    activeYear,
    classrooms,
    teachersRoster,
    isConfigured,
    refreshAcademicContext,
  } = useAuth();

  const [tab, setTab] = useState<
    "school" | "classrooms" | "teachers" | "calendar" | "year_tools" | "signatures"
  >("school");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // School & Academic Year form
  const [schoolForm, setSchoolForm] = useState<Omit<AcademicYear, "id">>({
    year_be: activeYear.year_be,
    school_name: activeYear.school_name,
    district_name: activeYear.district_name,
    address: activeYear.address,
    director_name: activeYear.director_name,
    academic_head_name: activeYear.academic_head_name,
    term1_days: activeYear.term1_days,
    term2_days: activeYear.term2_days,
    is_active: activeYear.is_active,
  });

  const [newYearModal, setNewYearModal] = useState(false);
  const [newYearBe, setNewYearBe] = useState(activeYear.year_be + 1);

  // Classroom modal form
  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState<Classroom | null>(null);
  const [roomGrade, setRoomGrade] = useState<string>(PRIMARY_GRADE_LEVELS[0]);
  const [roomNumber, setRoomNumber] = useState<string>("1");
  const [homeroom1, setHomeroom1] = useState<string>("");
  const [homeroom2, setHomeroom2] = useState<string>("");

  // Teacher modal form
  const [teacherModalOpen, setTeacherModalOpen] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<TeacherRoster | null>(
    null
  );
  const [tName, setTName] = useState("");
  const [tShort, setTShort] = useState("");
  const [tRole, setTRole] = useState<UserRole>("teacher");
  const [tGrade, setTGrade] = useState("ประจำชั้น ป.1");
  const [tSubject, setTSubject] = useState("");
  const [tOrder, setTOrder] = useState(1);

  useEffect(() => {
    setSchoolForm({
      year_be: activeYear.year_be,
      school_name: activeYear.school_name,
      district_name: activeYear.district_name,
      address: activeYear.address,
      director_name: activeYear.director_name,
      academic_head_name: activeYear.academic_head_name,
      term1_days: activeYear.term1_days,
      term2_days: activeYear.term2_days,
      is_active: activeYear.is_active,
    });
  }, [activeYear]);

  const notify = (type: "success" | "error", text: string) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 4000);
  };

  const handleSaveSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConfigured) {
      notify(
        "error",
        "ยังไม่ได้เชื่อมต่อ Supabase — กรุณาตั้งค่า .env.local ก่อนบันทึกข้อมูลจริง"
      );
      return;
    }

    setSaving(true);
    try {
      const { error } = await supabase
        .from("academic_years")
        .update({
          year_be: Number(schoolForm.year_be),
          school_name: schoolForm.school_name.trim(),
          district_name: schoolForm.district_name.trim(),
          address: schoolForm.address.trim(),
          director_name: schoolForm.director_name.trim(),
          academic_head_name: schoolForm.academic_head_name.trim(),
          term1_days: Number(schoolForm.term1_days) || 100,
          term2_days: Number(schoolForm.term2_days) || 100,
        })
        .eq("id", activeYear.id);

      if (error) throw error;
      await refreshAcademicContext();
      notify("success", "บันทึกข้อมูลโรงเรียนและปีการศึกษาเรียบร้อยแล้ว");
    } catch (err: unknown) {
      notify(
        "error",
        err instanceof Error ? err.message : "บันทึกข้อมูลไม่สำเร็จ"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCreateNewAcademicYear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConfigured) {
      notify("error", "กรุณาเชื่อมต่อ Supabase ก่อนเพิ่มปีการศึกษา");
      return;
    }

    setSaving(true);
    try {
      await supabase
        .from("academic_years")
        .update({ is_active: false })
        .neq("id", "00000000-0000-0000-0000-000000000000");

      const { error } = await supabase.from("academic_years").insert({
        year_be: Number(newYearBe),
        school_name: schoolForm.school_name.trim(),
        district_name: schoolForm.district_name.trim(),
        address: schoolForm.address.trim(),
        director_name: schoolForm.director_name.trim(),
        academic_head_name: schoolForm.academic_head_name.trim(),
        term1_days: Number(schoolForm.term1_days) || 100,
        term2_days: Number(schoolForm.term2_days) || 100,
        is_active: true,
      });

      if (error) throw error;
      setNewYearModal(false);
      await refreshAcademicContext();
      notify("success", `สร้างและเปิดใช้งานปีการศึกษา ${newYearBe} สำเร็จแล้ว`);
    } catch (err: unknown) {
      notify(
        "error",
        err instanceof Error ? err.message : "เพิ่มปีการศึกษาไม่สำเร็จ"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleActivateYear = async (yearId: string) => {
    if (!isConfigured) return;
    setSaving(true);
    try {
      await supabase
        .from("academic_years")
        .update({ is_active: false })
        .neq("id", yearId);
      const { error } = await supabase
        .from("academic_years")
        .update({ is_active: true })
        .eq("id", yearId);
      if (error) throw error;
      await refreshAcademicContext();
      notify("success", "สลับปีการศึกษาที่ใช้งานเรียบร้อยแล้ว");
    } catch (err: unknown) {
      notify(
        "error",
        err instanceof Error ? err.message : "สลับปีการศึกษาไม่สำเร็จ"
      );
    } finally {
      setSaving(false);
    }
  };

  const openAddRoom = () => {
    setEditingRoom(null);
    setRoomGrade(PRIMARY_GRADE_LEVELS[0]);
    setRoomNumber("1");
    setHomeroom1("");
    setHomeroom2("");
    setRoomModalOpen(true);
  };

  const openEditRoom = (room: Classroom) => {
    setEditingRoom(room);
    setRoomGrade(room.grade_level);
    setRoomNumber(room.room_number);
    setHomeroom1(room.homeroom_teacher_1_name || "");
    setHomeroom2(room.homeroom_teacher_2_name || "");
    setRoomModalOpen(true);
  };

  const handleSaveRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConfigured) {
      notify("error", "กรุณาเชื่อมต่อ Supabase ก่อนบันทึกห้องเรียน");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        academic_year_id: activeYear.id,
        grade_level: roomGrade,
        room_number: roomNumber.trim() || "1",
        homeroom_teacher_1_name: homeroom1.trim() || null,
        homeroom_teacher_2_name: homeroom2.trim() || null,
      };

      if (editingRoom) {
        const { error } = await supabase
          .from("classrooms")
          .update(payload)
          .eq("id", editingRoom.id);
        if (error) throw error;
        notify("success", "แก้ไขข้อมูลห้องเรียนเรียบร้อยแล้ว");
      } else {
        const { error } = await supabase.from("classrooms").insert(payload);
        if (error) throw error;
        notify("success", "เพิ่มห้องเรียนใหม่เรียบร้อยแล้ว");
      }

      setRoomModalOpen(false);
      await refreshAcademicContext();
    } catch (err: unknown) {
      notify(
        "error",
        err instanceof Error
          ? err.message
          : "บันทึกห้องเรียนไม่สำเร็จ (ตรวจสอบระดับชั้นและห้องซ้ำ)"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRoom = async (room: Classroom) => {
    if (!isConfigured) return;
    const confirmed = window.confirm(
      `ยืนยันการลบห้องเรียน "${formatShortClassroom(room)}" หรือไม่?\n(ข้อมูลนักเรียนและรายวิชาในห้องนี้จะถูกลบทั้งหมด)`
    );
    if (!confirmed) return;

    setSaving(true);
    try {
      const { error } = await supabase
        .from("classrooms")
        .delete()
        .eq("id", room.id);
      if (error) throw error;
      await refreshAcademicContext();
      notify("success", `ลบห้องเรียน ${formatShortClassroom(room)} เรียบร้อยแล้ว`);
    } catch (err: unknown) {
      notify(
        "error",
        err instanceof Error ? err.message : "ลบห้องเรียนไม่สำเร็จ"
      );
    } finally {
      setSaving(false);
    }
  };

  const openAddTeacher = () => {
    setEditingTeacher(null);
    setTName("");
    setTShort("");
    setTRole("teacher");
    setTGrade("ประจำชั้น ป.1");
    setTSubject("");
    setTOrder(teachersRoster.length + 1);
    setTeacherModalOpen(true);
  };

  const openEditTeacher = (t: TeacherRoster) => {
    setEditingTeacher(t);
    setTName(t.name);
    setTShort(t.short_name);
    setTRole(t.default_role);
    setTGrade(t.grade_level);
    setTSubject(t.default_subject || "");
    setTOrder(t.display_order);
    setTeacherModalOpen(true);
  };

  const handleSaveTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConfigured) {
      notify("error", "กรุณาเชื่อมต่อ Supabase ก่อนบันทึกรายชื่อครู");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: tName.trim(),
        short_name:
          tShort.trim() || tName.trim().replace(/^(นางสาว|นาง|นาย)/, "ครู"),
        default_role: tRole,
        grade_level: tGrade.trim(),
        default_subject: tSubject.trim() || null,
        display_order: Number(tOrder) || 1,
        is_active: true,
      };

      if (editingTeacher) {
        const { error } = await supabase
          .from("teachers")
          .update(payload)
          .eq("id", editingTeacher.id);
        if (error) throw error;
        notify("success", "แก้ไขข้อมูลครูเรียบร้อยแล้ว");
      } else {
        const { error } = await supabase.from("teachers").insert(payload);
        if (error) throw error;
        notify("success", "เพิ่มรายชื่อครูใหม่เรียบร้อยแล้ว");
      }

      setTeacherModalOpen(false);
      await refreshAcademicContext();
    } catch (err: unknown) {
      notify(
        "error",
        err instanceof Error ? err.message : "บันทึกข้อมูลครูไม่สำเร็จ"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTeacher = async (t: TeacherRoster) => {
    if (!isConfigured) return;
    if (!window.confirm(`ยืนยันการลบรายชื่อ "${t.name}" ออกจากทำเนียบหรือไม่?`))
      return;
    try {
      const { error } = await supabase.from("teachers").delete().eq("id", t.id);
      if (error) throw error;
      await refreshAcademicContext();
      notify("success", "ลบรายชื่อเรียบร้อยแล้ว");
    } catch (err: unknown) {
      notify("error", err instanceof Error ? err.message : "ลบไม่สำเร็จ");
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="glass-panel rounded-3xl p-6 border border-white/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-xl sm:text-2xl text-slate-800">
            ตั้งค่าโรงเรียน ห้องเรียน และทำเนียบครู (ป.1–ป.6)
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            กำหนดข้อมูลพื้นฐานโรงเรียน วันเรียนเต็มรายภาคเรียน ห้องเรียน และครูประจำชั้น
          </p>
        </div>

        {/* Sub-tabs & Excel Import Shortcut */}
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <Link
            href="/import"
            className="px-3.5 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white text-xs font-bold shadow-sm hover:shadow-md transition-all flex items-center gap-1.5"
          >
            <FileUp className="w-3.5 h-3.5" />
            <span>นำเข้าจาก Excel ปพ.5 (.xlsx)</span>
          </Link>

          <div className="flex p-1 bg-slate-100/90 rounded-2xl">
          <button
            type="button"
            onClick={() => setTab("school")}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
              tab === "school"
                ? "bg-white text-teal-800 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <School className="w-3.5 h-3.5" />
            <span>ข้อมูลโรงเรียน</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("classrooms")}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
              tab === "classrooms"
                ? "bg-white text-teal-800 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>ห้องเรียน ({classrooms.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("teachers")}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
              tab === "teachers"
                ? "bg-white text-teal-800 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>ทำเนียบครู ({teachersRoster.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("calendar")}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
              tab === "calendar"
                ? "bg-white text-teal-800 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            <span>ปฏิทินวันหยุด/ชดเชย</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("year_tools")}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
              tab === "year_tools"
                ? "bg-white text-teal-800 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <CopyPlus className="w-3.5 h-3.5" />
            <span>สิ้นปี / ปีใหม่</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("signatures")}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
              tab === "signatures"
                ? "bg-white text-teal-800 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <PenLine className="w-3.5 h-3.5" />
            <span>โลโก้ &amp; ลายเซ็น</span>
          </button>
        </div>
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

      {/* TAB 1: SCHOOL & ACADEMIC YEAR */}
      {tab === "school" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleSaveSchool}
            className="lg:col-span-2 glass-card rounded-3xl p-6 border border-white/80 space-y-4"
          >
            <h2 className="font-display font-bold text-base text-slate-800 flex items-center gap-2">
              <span className="w-2 h-5 rounded-full bg-teal-600" />
              ข้อมูลสถานศึกษาและปีการศึกษาปัจจุบัน (พ.ศ. {schoolForm.year_be})
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ชื่อโรงเรียน
                </label>
                <input
                  type="text"
                  required
                  value={schoolForm.school_name}
                  onChange={(e) =>
                    setSchoolForm({ ...schoolForm, school_name: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl text-xs sm:text-sm glass-input"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  สำนักงานเขตพื้นที่การศึกษา
                </label>
                <input
                  type="text"
                  required
                  value={schoolForm.district_name}
                  onChange={(e) =>
                    setSchoolForm({
                      ...schoolForm,
                      district_name: e.target.value,
                    })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl text-xs sm:text-sm glass-input"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                ที่อยู่สถานศึกษา
              </label>
              <input
                type="text"
                required
                value={schoolForm.address}
                onChange={(e) =>
                  setSchoolForm({ ...schoolForm, address: e.target.value })
                }
                className="w-full px-3.5 py-2.5 rounded-xl text-xs sm:text-sm glass-input"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ชื่อผู้อำนวยการสถานศึกษา
                </label>
                <input
                  type="text"
                  required
                  list="teachers-datalist"
                  placeholder="เช่น นางสาวอำพร คงเจริญ"
                  value={schoolForm.director_name}
                  onChange={(e) =>
                    setSchoolForm({
                      ...schoolForm,
                      director_name: e.target.value,
                    })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl text-xs sm:text-sm glass-input"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ชื่อหัวหน้างานวัดผล / หัวหน้าฝ่ายวิชาการ
                </label>
                <input
                  type="text"
                  required
                  list="teachers-datalist"
                  placeholder="เช่น นางสาวชมพูนุท บุญอากาศ"
                  value={schoolForm.academic_head_name}
                  onChange={(e) =>
                    setSchoolForm({
                      ...schoolForm,
                      academic_head_name: e.target.value,
                    })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl text-xs sm:text-sm glass-input"
                />
              </div>
              <p className="sm:col-span-2 text-[11px] text-teal-700 bg-teal-50/70 border border-teal-200/70 rounded-xl px-3 py-1.5">
                💡 พิมพ์ชื่อ-นามสกุลโดยเว้นวรรคปกติ 1 เคาะได้เลย ระบบจะจัดเว้นวรรคระหว่างชื่อกับนามสกุล <strong>2 เคาะตามระเบียบงานสารบรรณไทย</strong> ให้อัตโนมัติตอนแสดงผลและพิมพ์รายงาน A4
              </p>
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ปีการศึกษา (พ.ศ.)
                </label>
                <input
                  type="number"
                  required
                  min={2560}
                  max={2600}
                  value={schoolForm.year_be}
                  onChange={(e) =>
                    setSchoolForm({
                      ...schoolForm,
                      year_be: Number(e.target.value),
                    })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl text-xs sm:text-sm glass-input font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  วันเรียนเต็ม ภาคเรียนที่ 1
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={200}
                  value={schoolForm.term1_days}
                  onChange={(e) =>
                    setSchoolForm({
                      ...schoolForm,
                      term1_days: Number(e.target.value),
                    })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl text-xs sm:text-sm glass-input"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  วันเรียนเต็ม ภาคเรียนที่ 2
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={200}
                  value={schoolForm.term2_days}
                  onChange={(e) =>
                    setSchoolForm({
                      ...schoolForm,
                      term2_days: Number(e.target.value),
                    })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl text-xs sm:text-sm glass-input"
                />
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2.5 rounded-2xl bg-gradient-to-r from-teal-600 to-sky-600 text-white font-bold text-xs sm:text-sm shadow-md hover:shadow-lg transition-all flex items-center gap-2 disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? "กำลังบันทึก..." : "บันทึกข้อมูลโรงเรียน"}</span>
              </button>
            </div>
          </form>

          {/* Academic Years Switcher */}
          <div className="glass-card rounded-3xl p-6 border border-white/80 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-base text-slate-800">
                รายการปีการศึกษา
              </h2>
              <button
                type="button"
                onClick={() => setNewYearModal(true)}
                className="px-3 py-1.5 rounded-xl bg-teal-50 text-teal-700 hover:bg-teal-100 border border-teal-200 text-xs font-bold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>เปิดปีใหม่</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {academicYears.map((y) => (
                <div
                  key={y.id}
                  className={`p-3.5 rounded-2xl border flex items-center justify-between ${
                    y.is_active
                      ? "bg-teal-50/80 border-teal-300"
                      : "bg-white/70 border-slate-200"
                  }`}
                >
                  <div>
                    <div className="text-sm font-bold text-slate-800">
                      ปีการศึกษา {y.year_be}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      รวมวันเรียน {y.term1_days + y.term2_days} วัน/ปี (
                      {y.term1_days}+{y.term2_days})
                    </div>
                  </div>
                  {y.is_active ? (
                    <span className="px-2.5 py-1 rounded-full bg-teal-600 text-white text-[11px] font-bold">
                      กำลังใช้งาน
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleActivateYear(y.id)}
                      className="px-2.5 py-1 rounded-xl bg-white border border-slate-200 hover:border-teal-400 text-xs font-semibold text-slate-700"
                    >
                      เลือกใช้งาน
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CLASSROOMS */}
      {tab === "classrooms" && (
        <div className="glass-card rounded-3xl p-6 border border-white/80 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-base sm:text-lg text-slate-800">
                จัดการห้องเรียนและครูประจำชั้น (ปีการศึกษา {activeYear.year_be})
              </h2>
              <p className="text-xs text-slate-500">
                รองรับเฉพาะระดับประถมศึกษาปีที่ 1 ถึง 6 ไม่จำกัดจำนวนห้อง
              </p>
            </div>

            <button
              type="button"
              onClick={openAddRoom}
              className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-teal-600 to-sky-600 text-white font-bold text-xs sm:text-sm shadow-md hover:shadow-lg transition-all flex items-center gap-1.5 self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>เพิ่มห้องเรียน</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-700">
              <thead className="bg-slate-50/80 text-xs font-bold text-slate-600 uppercase border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">ระดับชั้น</th>
                  <th className="py-3 px-4 text-center">ห้องที่</th>
                  <th className="py-3 px-4">ครูประจำชั้นคนที่ 1</th>
                  <th className="py-3 px-4">ครูประจำชั้นคนที่ 2</th>
                  <th className="py-3 px-4 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {classrooms.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-8 text-center text-slate-400 text-xs"
                    >
                      ยังไม่มีห้องเรียนในปีการศึกษานี้ กดปุ่ม &quot;เพิ่มห้องเรียน&quot;
                      เพื่อเริ่มต้น
                    </td>
                  </tr>
                ) : (
                  classrooms.map((room) => (
                    <tr
                      key={room.id}
                      className="hover:bg-white/60 transition-colors"
                    >
                      <td className="py-3 px-4 font-bold text-slate-900">
                        {room.grade_level}{" "}
                        <span className="text-xs text-teal-700">
                          ({formatShortClassroom(room)})
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center font-bold">
                        {room.room_number}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-800">
                        {room.homeroom_teacher_1_name || "-"}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {room.homeroom_teacher_2_name || "-"}
                      </td>
                      <td className="py-3 px-4 text-right space-x-1.5">
                        <button
                          type="button"
                          onClick={() => openEditRoom(room)}
                          className="p-2 rounded-xl bg-sky-50 text-sky-700 hover:bg-sky-100 border border-sky-200 inline-flex items-center"
                          title="แก้ไขห้องเรียน"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRoom(room)}
                          className="p-2 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 border border-red-200 inline-flex items-center"
                          title="ลบห้องเรียน"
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
      )}

      {/* TAB 3: TEACHERS ROSTER */}
      {tab === "teachers" && (
        <div className="glass-card rounded-3xl p-6 border border-white/80 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-base sm:text-lg text-slate-800">
                ทำเนียบผู้บริหารและคณะครูระดับประถมศึกษา (ป.1–ป.6)
              </h2>
              <p className="text-xs text-slate-500">
                รายชื่อชุดนี้ใช้สำหรับเลือกลงทะเบียนเข้าใช้งานและอ้างอิงชื่อครูประจำชั้น/ครูผู้สอน
              </p>
            </div>

            <button
              type="button"
              onClick={openAddTeacher}
              className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-teal-600 to-sky-600 text-white font-bold text-xs sm:text-sm shadow-md hover:shadow-lg transition-all flex items-center gap-1.5 self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>เพิ่มรายชื่อครู</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-700">
              <thead className="bg-slate-50/80 text-xs font-bold text-slate-600 uppercase border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">ลำดับ</th>
                  <th className="py-3 px-4">ชื่อ - นามสกุล</th>
                  <th className="py-3 px-4">ชื่อย่อ</th>
                  <th className="py-3 px-4">หน้าที่ / ชั้นประจำ</th>
                  <th className="py-3 px-4">สิทธิ์เริ่มต้น</th>
                  <th className="py-3 px-4 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {teachersRoster.map((t) => (
                  <tr
                    key={t.id}
                    className="hover:bg-white/60 transition-colors"
                  >
                    <td className="py-3 px-4 font-semibold text-slate-500">
                      {t.display_order}
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-900">
                      {t.name}
                    </td>
                    <td className="py-3 px-4 text-slate-600">{t.short_name}</td>
                    <td className="py-3 px-4 text-teal-800 font-medium">
                      {t.grade_level}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-bold">
                        {ROLE_LABELS[t.default_role]}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right space-x-1.5">
                      <button
                        type="button"
                        onClick={() => openEditTeacher(t)}
                        className="p-2 rounded-xl bg-sky-50 text-sky-700 hover:bg-sky-100 border border-sky-200 inline-flex"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTeacher(t)}
                        className="p-2 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 border border-red-200 inline-flex"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "calendar" && <SchoolCalendarPanel />}
      {tab === "year_tools" && <YearToolsPanel />}
      {tab === "signatures" && <ESignaturePanel />}

      {/* Datalist for teacher suggestions */}
      <datalist id="teachers-datalist">
        {teachersRoster.map((t) => (
          <option key={t.id} value={t.name} />
        ))}
      </datalist>

      {/* Modal: New Academic Year */}
      {newYearModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <form
            onSubmit={handleCreateNewAcademicYear}
            className="w-full max-w-sm bg-white rounded-3xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-800">
                เปิดปีการศึกษาใหม่
              </h3>
              <button
                type="button"
                onClick={() => setNewYearModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                ปีการศึกษา (พ.ศ.)
              </label>
              <input
                type="number"
                required
                min={2560}
                max={2600}
                value={newYearBe}
                onChange={(e) => setNewYearBe(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl text-sm glass-input font-bold"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setNewYearModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-bold"
              >
                สร้างปีการศึกษา
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Add/Edit Classroom */}
      {roomModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <form
            onSubmit={handleSaveRoom}
            className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-800">
                {editingRoom ? "แก้ไขข้อมูลห้องเรียน" : "เพิ่มห้องเรียนใหม่"}
              </h3>
              <button
                type="button"
                onClick={() => setRoomModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ระดับชั้นประถมศึกษา
                </label>
                <select
                  value={roomGrade}
                  onChange={(e) => setRoomGrade(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl text-xs glass-input font-semibold"
                >
                  {PRIMARY_GRADE_LEVELS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ห้องที่
                </label>
                <input
                  type="text"
                  required
                  value={roomNumber}
                  onChange={(e) => setRoomNumber(e.target.value)}
                  placeholder="1"
                  className="w-full px-3 py-2.5 rounded-xl text-xs glass-input font-bold"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                ครูประจำชั้นคนที่ 1
              </label>
              <input
                type="text"
                list="teachers-datalist"
                value={homeroom1}
                onChange={(e) => setHomeroom1(e.target.value)}
                placeholder="เลือกหรือพิมพ์ชื่อครูประจำชั้นคนที่ 1"
                className="w-full px-3 py-2.5 rounded-xl text-xs glass-input"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                ครูประจำชั้นคนที่ 2 (ถ้ามี)
              </label>
              <input
                type="text"
                list="teachers-datalist"
                value={homeroom2}
                onChange={(e) => setHomeroom2(e.target.value)}
                placeholder="เว้นว่างได้หากมีครูประจำชั้นท่านเดียว"
                className="w-full px-3 py-2.5 rounded-xl text-xs glass-input"
              />
              <p className="text-[11px] text-slate-500 mt-1.5">
                พิมพ์เว้นวรรคปกติได้เลย ระบบจะจัดเป็น 2 เคาะตามระเบียบราชการให้ตอนออกรายงานอัตโนมัติ
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRoomModalOpen(false)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-teal-600 to-sky-600 text-white text-xs font-bold shadow-sm"
              >
                {saving ? "กำลังบันทึก..." : "บันทึกห้องเรียน"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Add/Edit Teacher */}
      {teacherModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <form
            onSubmit={handleSaveTeacher}
            className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-800">
                {editingTeacher ? "แก้ไขข้อมูลครู" : "เพิ่มรายชื่อครู (ป.1–ป.6)"}
              </h3>
              <button
                type="button"
                onClick={() => setTeacherModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ชื่อ - นามสกุล (พร้อมคำนำหน้า)
                </label>
                <input
                  type="text"
                  required
                  value={tName}
                  onChange={(e) => setTName(e.target.value)}
                  placeholder="เช่น นางสาวชมพูนุท บุญอากาศ"
                  className="w-full px-3 py-2.5 rounded-xl text-xs glass-input"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  พิมพ์เว้นวรรคปกติได้เลย ระบบจะจัดเป็น 2 เคาะตามระเบียบราชการให้ตอนออกรายงานอัตโนมัติ
                </p>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ชื่อเรียกสั้น
                </label>
                <input
                  type="text"
                  value={tShort}
                  onChange={(e) => setTShort(e.target.value)}
                  placeholder="ครูชมพูนุท"
                  className="w-full px-3 py-2.5 rounded-xl text-xs glass-input"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ชั้นประจำ / ตำแหน่ง
                </label>
                <input
                  type="text"
                  required
                  value={tGrade}
                  onChange={(e) => setTGrade(e.target.value)}
                  placeholder="ประจำชั้น ป.6"
                  className="w-full px-3 py-2.5 rounded-xl text-xs glass-input"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  บทบาทสิทธิ์เริ่มต้น
                </label>
                <select
                  value={tRole}
                  onChange={(e) => setTRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2.5 rounded-xl text-xs glass-input"
                >
                  <option value="teacher">ครูผู้สอน</option>
                  <option value="academic_head">หัวหน้าฝ่ายวิชาการ/วัดผล</option>
                  <option value="director">ผู้อำนวยการสถานศึกษา</option>
                  <option value="admin">ผู้ดูแลระบบ</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  กลุ่มสาระ / วิชาหลัก
                </label>
                <input
                  type="text"
                  value={tSubject}
                  onChange={(e) => setTSubject(e.target.value)}
                  placeholder="คณิตศาสตร์"
                  className="w-full px-3 py-2.5 rounded-xl text-xs glass-input"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ลำดับแสดงผล
                </label>
                <input
                  type="number"
                  value={tOrder}
                  onChange={(e) => setTOrder(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl text-xs glass-input"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTeacherModalOpen(false)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-teal-600 to-sky-600 text-white text-xs font-bold shadow-sm"
              >
                บันทึกรายชื่อ
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
