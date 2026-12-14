"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { supabase } from "@/lib/supabase/client";
import { useESignatures } from "@/lib/use-e-signatures";
import {
  Lock,
  Mail,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  ArrowLeft,
  GraduationCap,
  Loader2,
} from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const { user, signIn, isConfigured, activeYear, teachersRoster } = useAuth();
  const { signatures } = useESignatures();
  const schoolLogo = signatures["school_logo"];

  const [mode, setMode] = useState<"signin" | "forgot">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [forgotTeacherId, setForgotTeacherId] = useState(
    teachersRoster[0]?.id || ""
  );

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  useEffect(() => {
    if (!forgotTeacherId && teachersRoster.length > 0) {
      setForgotTeacherId(teachersRoster[0].id);
    }
  }, [teachersRoster, forgotTeacherId]);

  useEffect(() => {
    if (user) {
      router.replace("/");
    }
  }, [user, router]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConfigured) {
      setErrorMsg(
        "กรุณาตั้งค่า NEXT_PUBLIC_SUPABASE_URL และ NEXT_PUBLIC_SUPABASE_ANON_KEY ก่อนเข้าสู่ระบบ"
      );
      return;
    }
    setLoading(true);
    setErrorMsg("");
    setSuccessMsg("");

    const { error } = await signIn(email, password);
    if (error) {
      setErrorMsg(error.message);
      setLoading(false);
      return;
    }

    router.replace("/");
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
          setPassword("");
          setConfirmPassword("");
          setSuccessMsg("");
        }, 1500);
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
          {schoolLogo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={schoolLogo.image_data_url}
              alt="ตราประจำโรงเรียน"
              className="w-20 h-20 mx-auto object-contain mb-3"
            />
          ) : (
            <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-tr from-teal-600 via-sky-600 to-indigo-600 flex items-center justify-center text-white shadow-lg mb-3">
              <GraduationCap className="w-8 h-8" />
            </div>
          )}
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

        {mode === "signin" ? (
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
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="กรอกอีเมลที่ใช้ในระบบโรงเรียน"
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
                  autoComplete="current-password"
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
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>กำลังเข้าสู่ระบบ...</span>
                </>
              ) : (
                <>
                  <span>เข้าสู่ระบบ ปพ.5</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        ) : (
          <form onSubmit={handleInstantResetPassword} className="space-y-4">
            <button
              type="button"
              onClick={() => {
                setMode("signin");
                setErrorMsg("");
                setSuccessMsg("");
              }}
              className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-teal-700"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>กลับหน้าเข้าสู่ระบบ</span>
            </button>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                เลือกรายชื่อครู / ผู้บริหาร
              </label>
              <select
                required
                value={forgotTeacherId}
                onChange={(e) => setForgotTeacherId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl text-xs font-bold glass-input"
              >
                {teachersRoster.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.grade_level})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                อีเมลที่ผูกกับบัญชี
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="กรอกอีเมลเดิมของท่าน"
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
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3 py-2.5 rounded-xl text-xs glass-input"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                ยืนยันรหัสผ่านใหม่
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3 py-2.5 rounded-xl text-xs glass-input"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-teal-600 to-indigo-600 text-white font-bold text-xs sm:text-sm shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {loading ? "กำลังตั้งรหัสผ่านใหม่..." : "ตั้งรหัสผ่านใหม่ทันที"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
