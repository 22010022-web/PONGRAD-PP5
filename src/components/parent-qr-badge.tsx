"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";

interface ParentQrBadgeProps {
  studentCode: string;
  yearBe: number;
  size?: number;
  className?: string;
  showLabel?: boolean;
}

export default function ParentQrBadge({
  studentCode,
  yearBe,
  size = 52,
  className = "",
  showLabel = true,
}: ParentQrBadgeProps) {
  const [dataUrl, setDataUrl] = useState<string>("");

  useEffect(() => {
    let active = true;
    const origin =
      typeof window !== "undefined" ? window.location.origin : "";
    const url = `${origin}/parent?code=${encodeURIComponent(
      studentCode
    )}&year=${encodeURIComponent(String(yearBe))}`;

    QRCode.toDataURL(url, {
      width: size * 2,
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#0f172a", light: "#ffffff" },
    })
      .then((res) => {
        if (active) setDataUrl(res);
      })
      .catch(() => {
        if (active) setDataUrl("");
      });

    return () => {
      active = false;
    };
  }, [studentCode, yearBe, size]);

  if (!dataUrl) return null;

  return (
    <div
      className={`inline-flex flex-col items-center justify-center bg-white border border-slate-300 rounded p-0.5 ${className}`}
      title="สแกนเพื่อดูผลการเรียนออนไลน์ในพอร์ทัลผู้ปกครอง"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={dataUrl}
        alt={`QR พอร์ทัลผู้ปกครอง รหัส ${studentCode}`}
        style={{ width: size, height: size }}
        className="block"
      />
      {showLabel && (
        <span className="text-[7px] leading-tight text-slate-700 font-semibold mt-0.5">
          สแกนดูผลออนไลน์
        </span>
      )}
    </div>
  );
}
