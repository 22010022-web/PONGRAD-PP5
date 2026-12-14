"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { supabase } from "@/lib/supabase/client";
import {
  FALLBACK_TEACHERS_ROSTER,
  ROLE_LABELS,
  TeacherRoster,
} from "@/types/database";
import {
  Lock,
  Mail,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  ArrowLeft,
  GraduationCap,
} from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const { user, signIn, signUp, isConfigured, activeYear } = useAuth();

  const [mode, setMode] = useState<"signin" | "signup" | "forgot">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [signupTeacherId, setSignupTeacherId] = useState("");
  const [forgotTeacherId, setForgotTeacherId] = useState("");

  const [teachersList, setTeachersList] = useState<TeacherRoster[]>(
    FALLBACK_TEACHERS_ROSTER
  );
  const [registeredTeacherIds, setRegisteredTeacherIds] = useState<string[]>(
    []
  );
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const availableTeachers = teachersList.filter(
    (t) => !registeredTeacherIds.includes(t.id)
  );

  useEffect(() => {
    if (user) {
      router.push("/");
      router.refresh();
    }
  }, [user, router]);

  const loadTeachersAndRegistrations = useCallback(async () => {
    if (!isConfigured) return;
    try {
      const [{ data: teachersData }, { data: profilesData }] = await Promise.all(
        [
          supabase
            .from("teachers")
            .select("*")
            .eq("is_active", true)
            .order("display_order", { ascending: true }),
          supabase
            .from("profiles")
            .select("teacher_id")
            .not("teacher_id", "is", null),
        ]
      );

      if (teachersData && teachersData.length > 0) {
        const list = teachersData as TeacherRoster[];
        setTeachersList(list);
        setForgotTeacherId((prev) => prev || list[0].id);
      }

      if (profilesData) {
        const boundIds = profilesData
          .map((p: { teacher_id: string | null }) => p.teacher_id)
          .filter((id): id is string => Boolean(id));
        setRegisteredTeacherIds(boundIds);
        setSignupTeacherId((prev) =>
          prev && boundIds.includes(prev) ? "" : prev
        );
      }
    } catch {
      // fallback roster remains available
    }
  }, [isConfigured]);

  useEffect(() => {
    loadTeachersAndRegistrations();
  }, [loadTeachersAndRegistrations]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConfigured) {
      setErrorMsg(
        "กรุณาตั้งค่า NEXT_PUBLIC_SUPABASE_URL และ NEXT_PUBLIC_SUPABASE_ANON_KEY ในไฟล์ .env.local ก่อนเข้าสู่ระบบจริง"
      );
      return;
    }
    setLoading(true);
    setErrorMsg("");
    setSuccessMsg("");

    const { error } = await signIn(email, password);
    setLoading(false);

    if (error) {
      setErrorMsg(error.message);
    } else {
      router.push("/");
      router.refresh();
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConfigured) {
      setErrorMsg(
        "กรุณาตั้งค่าเชื่อมต่อ Supabase ใน .env.local ก่อนลงทะเบียนบัญชีจริง"
      );
      return;
    }

    setLoading(true);
    setErrorMsg("");
    setSuccessMsg("");

    if (!signupTeacherId) {
      setErrorMsg("กรุณาเลือกรายชื่อครูหรือผู้บริหารของท่านในระบบ");
      setLoading(false);
      return;
    }

    if (password !== confirmPassword) {
      setErrorMsg("รหัสผ่านและการยืนยันรหัสผ่านไม่ตรงกัน");
      setLoading(false);
      return;
    }

    if (password.length < 6) {
      setErrorMsg("รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร");
      setLoading(false);
      return;
    }

    const matchedTeacher = availableTeachers.find(
      (t) => t.id === signupTeacherId
    );
    if (!matchedTeacher) {
      setErrorMsg("รายชื่อนี้มีผู้ลงทะเบียนรับสิทธิ์ไปแล้ว");
      await loadTeachersAndRegistrations();
      setLoading(false);
      return;
    }

    try {
      const res = await fetch("/api/auth/register-teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
          teacherId: signupTeacherId,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setErrorMsg(data.error || "ไม่สามารถลงทะเบียนได้");
        await loadTeachersAndRegistrations();
        setLoading(false);
        return;
      }

      if (data.fallbackClientSignUp) {
        const { error } = await signUp(
          email,
          password,
          matchedTeacher.name,
          matchedTeacher.default_role,
          signupTeacherId,
          matchedTeacher.name
        );
        if (error) {
          setErrorMsg(error.message);
          setLoading(false);
          return;
        }
      } else {
        const { error: signInErr } = await signIn(
          email.trim().toLowerCase(),
          password
        );
        if (signInErr) {
          setSuccessMsg(
            "ลงทะเบียนบัญชีสำเร็จแล้ว! กรุณาเข้าสู่ระบบด้วยอีเมลและรหัสผ่านที่ตั้งไว้"
          );
          setMode("signin");
          await loadTeachersAndRegistrations();
          setLoading(false);
          return;
        }
      }

      setSuccessMsg(
        "ลงทะเบียนสำเร็จและเข้าสู่ระบบเรียบร้อยแล้ว กำลังนำท่านเข้าสู่แดชบอร์ด..."
      );
      setTimeout(() => {
        router.push("/");
        router.refresh();
      }, 1200);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการลงทะเบียน"
      );
    } finally {
      setLoading(false);
    }
  };

  const handleInstantResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg("");
    setSuccessMsg("");

    if (password !== confirmPassword) {
      setErrorMsg("รหัสผ่านและการยืนยันรหัสผ่านไม่ตรงกัน");
      setLoading(false);
      return;
    }

    if (password.length < 6) {
      setErrorMsg("รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร");
      setLoading(false);
      return;
    }

    try {
      const { data, error } = await supabase.rpc("reset_teacher_password", {
        p_email: email.trim().toLowerCase(),
        p_teacher_id: forgotTeacherId,
        p_new_password: password,
      });

      if (error) throw error;

      if (data === true) {
        setSuccessMsg(
          "เปลี่ยนรหัสผ่านใหม่สำเร็จแล้ว! กรุณาเข้าสู่ระบบด้วยรหัสผ่านใหม่ได้ทันที"
        );
        setTimeout(() => {
          setMode("signin");
          setSuccessMsg("");
        }, 1800);
      } else {
        setErrorMsg(
          "ไม่พบบัญชีที่ตรงกับอีเมลและรายชื่อครูที่เลือก กรุณาตรวจสอบอีกครั้ง"
        );
      }
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการรีเซ็ตรหัสผ่าน"
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-120px)] flex items-center justify-center py-8 px-4">
      <div className="w-full max-w-md p-6 sm:p-8 glass-panel rounded-3xl border border-white/80 shadow-xl">
        <div className="text-center mb-6">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-tr from-teal-600 via-sky-600 to-indigo-600 flex items-center justify-center text-white shadow-lg mb-3">
            <GraduationCap className="w-8 h-8" />
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-[11px] font-bold mb-2">
            <span>ปีการศึกษา {activeYear.year_be}</span>
            <span>•</span>
            <span>ระดับประถมศึกษา (ป.1–ป.6)</span>
          </div>
          <h1 className="font-display font-bold text-xl sm:text-2xl text-slate-800">
            ระบบบันทึกผลการเรียน ปพ.5 ออนไลน์
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {activeYear.school_name} · สพป.จันทบุรี เขต 1
          </p>
        </div>

        {/* Tabs Switcher */}
        <div className="grid grid-cols-2 p-1 bg-slate-100/90 rounded-2xl mb-6">
          <button
            type="button"
            onClick={() => {
              setMode("signin");
              setErrorMsg("");
              setSuccessMsg("");
            }}
            className={`py-2 text-xs font-bold rounded-xl transition-all ${
              mode === "signin"
                ? "bg-white text-teal-800 shadow-sm"
                : "text-slate-500 hover:text-slate-900"
            }`}
          >
            เข้าสู่ระบบ
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("signup");
              setErrorMsg("");
              setSuccessMsg("");
              loadTeachersAndRegistrations();
            }}
            className={`py-2 text-xs font-bold rounded-xl transition-all ${
              mode === "signup"
                ? "bg-white text-teal-800 shadow-sm"
                : "text-slate-500 hover:text-slate-900"
            }`}
          >
            ลงทะเบียนครู/บุคลากร
          </button>
        </div>

        {errorMsg && (
          <div className="mb-4 p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="mb-4 p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
        )}

        {mode === "signin" && (
          <form onSubmit={handleSignIn} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                อีเมลผู้ใช้งาน
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="teacher@pongrad.ac.th หรืออีเมลที่ลงทะเบียน"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl text-xs glass-input"
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="block text-xs font-bold text-slate-700">
                  รหัสผ่าน
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setMode("forgot");
                    setErrorMsg("");
                    setSuccessMsg("");
                  }}
                  className="text-[11px] font-semibold text-teal-700 hover:underline"
                >
                  ลืมรหัสผ่าน?
                </button>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl text-xs glass-input"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-teal-600 via-sky-600 to-indigo-600 text-white font-bold text-xs sm:text-sm shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {loading ? "กำลังเข้าสู่ระบบ..." : "เข้าสู่ระบบ ปพ.5"}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}

        {mode === "signup" && (
          <form onSubmit={handleSignUp} className="space-y-4">
            <div className="p-3 rounded-2xl bg-sky-50 border border-sky-200 text-[11px] text-sky-900 font-medium leading-relaxed">
              จำกัดสิทธิ์ <span className="font-bold">1 อีเมล ต่อ 1 รายชื่อ</span>{" "}
              (เฉพาะผู้บริหารและครูระดับประถมศึกษา ป.1–ป.6)
            </div>

            {availableTeachers.length === 0 ? (
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                <p className="font-bold">
                  รายชื่อครู ป.1–ป.6 และผู้บริหารลงทะเบียนครบทุกท่านแล้ว
                </p>
                <p className="text-[11px] text-amber-800 leading-relaxed">
                  หากลืมรหัสผ่าน กรุณาเลือกแท็บ &quot;เข้าสู่ระบบ&quot; แล้วกด
                  &quot;ลืมรหัสผ่าน?&quot;
                </p>
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    เลือกชื่อของท่านในระบบ (คงเหลือ {availableTeachers.length}{" "}
                    ท่าน)
                  </label>
                  <select
                    required
                    value={signupTeacherId}
                    onChange={(e) => setSignupTeacherId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl text-xs glass-input font-medium"
                  >
                    <option value="">-- กรุณาเลือกรายชื่อ --</option>
                    {availableTeachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.grade_level} ·{" "}
                        {ROLE_LABELS[t.default_role]})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    อีเมลสำหรับเข้าใช้งาน
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="your-email@pongrad.ac.th หรือ gmail..."
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl text-xs glass-input"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    ตั้งรหัสผ่าน (อย่างน้อย 6 ตัวอักษร)
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl text-xs glass-input"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    ยืนยันรหัสผ่านอีกครั้ง
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                    <input
                      type="password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl text-xs glass-input"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading || !signupTeacherId}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white font-bold text-xs sm:text-sm shadow-md hover:shadow-lg transition-all disabled:opacity-50"
                >
                  {loading ? "กำลังลงทะเบียน..." : "✔ ยืนยันการลงทะเบียน"}
                </button>
              </>
            )}
          </form>
        )}

        {mode === "forgot" && (
          <form onSubmit={handleInstantResetPassword} className="space-y-4">
            <div className="flex items-center gap-2 mb-2">
              <button
                type="button"
                onClick={() => {
                  setMode("signin");
                  setErrorMsg("");
                  setSuccessMsg("");
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-bold text-slate-800">
                รีเซ็ตรหัสผ่านด่วน (สำหรับครูและบุคลากร)
              </span>
            </div>

            <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800">
              เลือกรายชื่อของท่าน ระบุอีเมลที่เคยผูกไว้ และตั้งรหัสผ่านใหม่ได้ทันที
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                เลือกรายชื่อในระบบ
              </label>
              <select
                value={forgotTeacherId}
                onChange={(e) => setForgotTeacherId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl text-xs glass-input font-medium"
              >
                {teachersList.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.grade_level})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                อีเมลที่เคยลงทะเบียนไว้
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="example@pongrad.ac.th"
                className="w-full px-3 py-2.5 rounded-xl text-xs glass-input"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                รหัสผ่านใหม่ (อย่างน้อย 6 ตัวอักษร)
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3 py-2.5 rounded-xl text-xs glass-input"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                ยืนยันรหัสผ่านใหม่อีกครั้ง
              </label>
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3 py-2.5 rounded-xl text-xs glass-input"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-teal-600 to-indigo-600 text-white font-bold text-xs sm:text-sm shadow-md hover:shadow-lg transition-all disabled:opacity-50"
            >
              {loading ? "กำลังบันทึก..." : "✔ เปลี่ยนรหัสผ่านใหม่"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
