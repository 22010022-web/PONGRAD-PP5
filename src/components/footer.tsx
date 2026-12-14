"use client";

import { Code2, MapPin, School } from "lucide-react";
import { useAuth } from "@/context/auth-context";

export default function Footer() {
  const { activeYear } = useAuth();

  return (
    <footer className="mt-10 py-6 px-4 sm:px-6 lg:px-8 border-t border-white/60 bg-white/40 backdrop-blur-md print:hidden">
      <div className="max-w-7xl mx-auto space-y-4">
        <div className="flex flex-col md:flex-row items-center justify-between gap-4 text-center md:text-left">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200/80 flex items-center justify-center text-teal-700 shrink-0">
              <School className="w-5 h-5" />
            </div>
            <div>
              <div className="font-display font-bold text-slate-800 text-sm">
                {activeYear.school_name}
              </div>
              <div className="text-xs text-slate-600 flex items-center justify-center md:justify-start gap-1 mt-0.5">
                <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                <span>{activeYear.district_name}</span>
              </div>
            </div>
          </div>

          <div className="text-xs text-slate-600 md:text-right space-y-0.5">
            <div className="font-semibold text-slate-800">
              ระบบบันทึกผลการเรียน ปพ.5 ออนไลน์ (ระดับประถมศึกษา ป.1–ป.6)
            </div>
            <div>
              พัฒนาเพื่อการวัดและประเมินผลการเรียนรู้ตามหลักสูตรแกนกลางการศึกษาขั้นพื้นฐาน
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-white/60 flex flex-col sm:flex-row items-center justify-center gap-1.5 text-[11px] text-teal-900/80 text-center">
          <Code2 className="w-3.5 h-3.5 text-teal-700 hidden sm:inline-block" />
          <span>
            พัฒนาโดย ครูเอก · © 2026 Crafted with code &amp; coffee by Kru Aek.
            All rights reserved.
          </span>
        </div>
      </div>
    </footer>
  );
}
