/**
 * จัดรูปแบบชื่อ-นามสกุลภาษาไทยตามระเบียบงานสารบรรณ
 * - คำนำหน้าชื่อปกติ (นาย, นาง, นางสาว, เด็กชาย, เด็กหญิง) ชิดติดกับชื่อ
 * - เว้นวรรคระหว่างชื่อกับนามสกุล 2 เคาะด้วย Non-Breaking Space (\u00A0\u00A0)
 *   เพื่อป้องกันไม่ให้ HTML/Browser ยุบช่องว่างเหลือ 1 เคาะ ทั้งบนหน้าจอและตอนพิมพ์ A4
 */
export function formatThaiOfficialName(
  name: string | null | undefined,
  fallback = ""
): string {
  const raw = (name ?? "").trim();
  if (!raw) return fallback;

  // ลดช่องว่างซ้ำทั้งหมด (รวม NBSP เดิม) ให้เหลือช่องว่างปกติ 1 เคาะก่อน
  let normalized = raw.replace(/[\s\u00A0]+/g, " ").trim();

  // หากพิมพ์เว้นวรรคหลังคำนำหน้าชื่อปกติ เช่น "นางสาว อำพร คงเจริญ" ให้ชิดติดชื่อตามระเบียบราชการ
  normalized = normalized.replace(
    /^(นางสาว|นาย|นาง|เด็กชาย|เด็กหญิง)\s+/,
    "$1"
  );

  // แทนที่ช่องว่างสุดท้าย (ระหว่างชื่อกับนามสกุล) ด้วยเว้นวรรค 2 เคาะแบบ Non-Breaking Space
  const lastSpaceIdx = normalized.lastIndexOf(" ");
  if (lastSpaceIdx === -1) {
    return normalized;
  }

  return (
    normalized.slice(0, lastSpaceIdx) +
    "\u00A0\u00A0" +
    normalized.slice(lastSpaceIdx + 1)
  );
}
