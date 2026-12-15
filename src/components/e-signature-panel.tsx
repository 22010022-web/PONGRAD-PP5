"use client";

import React, { useMemo, useState } from "react";
import { useAuth } from "@/context/auth-context";
import { supabase } from "@/lib/supabase/client";
import { useESignatures } from "@/lib/use-e-signatures";
import { formatShortClassroom } from "@/types/database";
import { formatThaiOfficialName } from "@/lib/utils";
import {
  AlertCircle,
  CheckCircle2,
  PenLine,
  Trash2,
  Upload,
} from "lucide-react";

interface SignerSlot {
  key: string;
  name: string;
  roleLabel: string;
}

export default function ESignaturePanel() {
  const { activeYear, classrooms, isConfigured } = useAuth();
  const { signatures, reload } = useESignatures();

  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [msg, setMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const slots = useMemo<SignerSlot[]>(() => {
    const list: SignerSlot[] = [
      {
        key: "school_logo",
        name: activeYear.school_name || "ตราประจำโรงเรียน",
        roleLabel: "โลโก้ / ตราประจำโรงเรียน (แสดงบน ปพ.5, ปพ.6 และหัวเว็บ)",
      },
      {
        key: "director",
        name: formatThaiOfficialName(
          activeYear.director_name || "นางสาวอำพร คงเจริญ"
        ),
        roleLabel: `ผู้อำนวยการ${activeYear.school_name}`,
      },
      {
        key: "academic_head",
        name: formatThaiOfficialName(
          activeYear.academic_head_name || "นางสาวชมพูนุท บุญอากาศ"
        ),
        roleLabel: "หัวหน้างานวัดผล / หัวหน้าฝ่ายวิชาการ",
      },
    ];

    classrooms.forEach((room) => {
      const short = formatShortClassroom(room);
      list.push({
        key: `classroom:${room.id}:teacher1`,
        name: formatThaiOfficialName(
          room.homeroom_teacher_1_name || `ครูประจำชั้น ${short}`
        ),
        roleLabel: `ครูประจำชั้น ${short}`,
      });
      if (room.homeroom_teacher_2_name) {
        list.push({
          key: `classroom:${room.id}:teacher2`,
          name: formatThaiOfficialName(room.homeroom_teacher_2_name),
          roleLabel: `ครูประจำชั้น (ร่วม) ${short}`,
        });
      }
    });

    return list;
  }, [activeYear, classrooms]);

  const notify = (type: "success" | "error", text: string) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 4000);
  };

  const handleUpload = async (slot: SignerSlot, file: File | undefined) => {
    if (!file) return;
    if (!isConfigured) {
      notify("error", "กรุณาเชื่อมต่อ Supabase ก่อนอัปโหลดลายเซ็น");
      return;
    }
    if (!file.type.startsWith("image/")) {
      notify("error", "กรุณาเลือกไฟล์รูปภาพ PNG พื้นหลังโปร่งใส (หรือ JPG)");
      return;
    }
    if (file.size > 512 * 1024) {
      notify("error", "ขนาดไฟล์ลายเซ็นต้องไม่เกิน 512 KB");
      return;
    }

    setUploadingKey(slot.key);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("อ่านไฟล์ไม่สำเร็จ"));
        reader.readAsDataURL(file);
      });

      const { error } = await supabase.from("e_signatures").upsert(
        {
          signer_key: slot.key,
          signer_name: slot.name,
          role_label: slot.roleLabel,
          image_data_url: dataUrl,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "signer_key" }
      );

      if (error) throw error;
      await reload();
      notify("success", `บันทึกลายเซ็นของ ${slot.name} เรียบร้อยแล้ว`);
    } catch (err: unknown) {
      notify(
        "error",
        err instanceof Error
          ? `${err.message} (หากยังไม่ได้สร้างตาราง e_signatures กรุณารัน supabase/migrations/add_enterprise_addons.sql)`
          : "บันทึกลายเซ็นไม่สำเร็จ"
      );
    } finally {
      setUploadingKey(null);
    }
  };

  const handleDelete = async (slot: SignerSlot) => {
    if (!window.confirm(`ลบลายเซ็นของ ${slot.name} หรือไม่?`)) return;
    setUploadingKey(slot.key);
    try {
      const { error } = await supabase
        .from("e_signatures")
        .delete()
        .eq("signer_key", slot.key);
      if (error) throw error;
      await reload();
      notify("success", `ลบลายเซ็นของ ${slot.name} เรียบร้อยแล้ว`);
    } catch (err: unknown) {
      notify(
        "error",
        err instanceof Error ? err.message : "ลบลายเซ็นไม่สำเร็จ"
      );
    } finally {
      setUploadingKey(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="glass-card rounded-3xl p-5 border border-white/80 flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
          <PenLine className="w-5 h-5" />
        </div>
        <div className="text-xs text-slate-600 space-y-1">
          <div className="font-display font-bold text-sm text-slate-800">
            ลายเซ็นอิเล็กทรอนิกส์สำหรับเอกสาร ปพ.5 และ ปพ.6 (PNG พื้นหลังโปร่งใส)
          </div>
          <p>
            อัปโหลดไฟล์ลายเซ็นพื้นหลังโปร่งใส (แนะนำขนาดไม่เกิน 512 KB) ระบบจะนำไปวางเหนือเส้นลงนามใน{" "}
            <strong>หน้าปก ปพ.5</strong>, <strong>ใบรายงานภาคเรียนที่ 1</strong> และ{" "}
            <strong>ใบ ปพ.6 ประจำปี</strong> อัตโนมัติเมื่อสั่งพิมพ์ PDF
          </p>
        </div>
      </div>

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

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {slots.map((slot) => {
          const existing = signatures[slot.key];
          const busy = uploadingKey === slot.key;

          return (
            <div
              key={slot.key}
              className="glass-card rounded-2xl p-4 border border-white/80 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="text-[11px] font-bold text-teal-700">
                  {slot.roleLabel}
                </div>
                <div className="font-display font-bold text-sm text-slate-800 truncate">
                  {slot.name}
                </div>
              </div>

              <div className="h-24 rounded-xl border border-dashed border-slate-300 bg-white/90 flex items-center justify-center overflow-hidden p-2">
                {existing ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={existing.image_data_url}
                    alt={`ลายเซ็น ${slot.name}`}
                    className="max-h-20 max-w-full object-contain"
                  />
                ) : (
                  <span className="text-[11px] text-slate-400">
                    ยังไม่ได้อัปโหลดลายเซ็น
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <label className="flex-1 cursor-pointer py-2 px-3 rounded-xl bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  <span>
                    {busy
                      ? "กำลังบันทึก..."
                      : existing
                        ? "เปลี่ยนลายเซ็น"
                        : "อัปโหลด PNG"}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={busy}
                    className="hidden"
                    onChange={(e) => {
                      handleUpload(slot, e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>

                {existing && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDelete(slot)}
                    className="p-2 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-600"
                    title="ลบลายเซ็น"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
