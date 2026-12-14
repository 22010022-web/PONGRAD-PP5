"use client";

import { useState } from "react";
import { useAuth } from "@/context/auth-context";
import { getSupabaseProjectRef } from "@/lib/supabase/client";
import {
  AlertTriangle,
  Copy,
  Check,
  ExternalLink,
  RefreshCw,
} from "lucide-react";

export function SetupBanner() {
  const { isConfigured, isSchemaReady, checkSchema, refreshAcademicContext } =
    useAuth();
  const [copied, setCopied] = useState(false);
  const [copyLoading, setCopyLoading] = useState(false);
  const [checking, setChecking] = useState(false);

  const projectRef = getSupabaseProjectRef();
  const sqlEditorUrl = projectRef
    ? `https://supabase.com/dashboard/project/${projectRef}/sql/new`
    : "https://supabase.com/dashboard";

  if (isConfigured && isSchemaReady) return null;

  const copySql = async () => {
    setCopyLoading(true);
    try {
      const res = await fetch("/api/sql-bundle");
      const data = await res.json();
      const sqlText = data?.sql || "";
      if (!sqlText) throw new Error("ไม่พบข้อมูล SQL");

      try {
        await navigator.clipboard.writeText(sqlText);
      } catch {
        const el = document.createElement("textarea");
        el.value = sqlText;
        document.body.appendChild(el);
        el.select();
        document.execCommand("copy");
        document.body.removeChild(el);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } catch (err) {
      console.error("Copy SQL failed:", err);
    } finally {
      setCopyLoading(false);
    }
  };

  const handleRefresh = async () => {
    setChecking(true);
    await checkSchema();
    await refreshAcademicContext();
    setTimeout(() => setChecking(false), 600);
  };

  return (
    <div className="bg-slate-900 border-b border-teal-500/40 text-teal-50 px-4 py-2.5 print:hidden">
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs leading-relaxed">
            {!isConfigured ? (
              <span>
                <strong className="text-amber-300">
                  โหมดแสดงผลตัวอย่าง (ยังไม่ได้ตั้งค่า Supabase):
                </strong>{" "}
                ตั้งค่า <code>NEXT_PUBLIC_SUPABASE_URL</code> และ{" "}
                <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> ใน{" "}
                <code>.env.local</code> หรือบน Vercel เพื่อบันทึกฐานข้อมูลจริง
              </span>
            ) : (
              <span>
                <strong className="text-amber-300">
                  ฐานข้อมูล ปพ.5 ยังไม่ได้ติดตั้งตาราง:
                </strong>{" "}
                กดปุ่ม <strong>&quot;1. คัดลอก SQL (Schema + Seed)&quot;</strong>{" "}
                แล้วกด <strong>&quot;2. เปิด SQL Editor&quot;</strong> เพื่อวางและกด
                Run ได้ทันที
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
          <button
            type="button"
            onClick={copySql}
            disabled={copyLoading}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-xl text-xs font-bold shadow-sm transition-colors disabled:opacity-60"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>
              {copied
                ? "คัดลอก SQL แล้ว!"
                : "1. คัดลอก SQL (Schema + Seed)"}
            </span>
          </button>

          <a
            href={sqlEditorUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-3 py-1.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold shadow-sm transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>2. เปิด SQL Editor</span>
          </a>

          {isConfigured && (
            <button
              type="button"
              onClick={handleRefresh}
              disabled={checking}
              title="ตรวจสอบการเชื่อมต่ออีกครั้ง"
              className="p-1.5 text-teal-300 hover:text-white rounded-lg hover:bg-slate-800"
            >
              <RefreshCw
                className={`w-4 h-4 ${checking ? "animate-spin" : ""}`}
              />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
