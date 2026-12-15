export interface SmartRemarkInput {
  gpa: number | null;
  attendancePercent: number | null;
  failedOrMissingCount?: number;
  charCode?: string;
  rwCode?: string;
  compCode?: string;
  isInactive?: boolean;
}

export const REMARK_PRESETS: string[] = [
  "ตั้งใจเรียนดีเยี่ยม มีความรับผิดชอบสูง เป็นแบบอย่างที่ดีแก่เพื่อน ขอให้รักษามาตรฐานนี้ต่อไป",
  "มีผลการเรียนอยู่ในเกณฑ์ดี มีระเบียบวินัยและมาเรียนสม่ำเสมอ ควรพัฒนาทักษะการอ่านคิดวิเคราะห์เพิ่มเติม",
  "มีความตั้งใจในการทำกิจกรรมร่วมกับเพื่อน ควรทบทวนบทเรียนและส่งงานให้ครบตามกำหนดอย่างสม่ำเสมอ",
  "ควรได้รับการดูแลและส่งเสริมด้านการอ่าน เขียน และการมาเรียนอย่างสม่ำเสมอ ผู้ปกครองควรช่วยติดตามการบ้านใกล้ชิด",
  "มีพัฒนาการที่ดีขึ้นอย่างต่อเนื่อง กล้าแสดงออก และมีน้ำใจช่วยเหลือผู้อื่น",
];

/**
 * สร้างข้อความความเห็นครูประจำชั้นอัตโนมัติจากผลการเรียน เวลาเรียน และผลประเมิน 3 ด้าน
 */
export function generateSmartRemark(input: SmartRemarkInput): string {
  if (input.isInactive) {
    return "นักเรียนย้ายสถานศึกษา/พ้นสภาพนักเรียนระหว่างปีการศึกษา";
  }

  const parts: string[] = [];

  if (input.gpa !== null) {
    if (input.gpa >= 3.5) {
      parts.push("มีผลการเรียนดีเยี่ยม ตั้งใจศึกษาเล่าเรียนและมีความรับผิดชอบสูง");
    } else if (input.gpa >= 3.0) {
      parts.push("มีผลการเรียนอยู่ในเกณฑ์ดี ตั้งใจเรียนและปฏิบัติกิจกรรมได้ดี");
    } else if (input.gpa >= 2.0) {
      parts.push("มีผลการเรียนอยู่ในเกณฑ์ปานกลาง ควรหมั่นทบทวนบทเรียนอย่างสม่ำเสมอ");
    } else {
      parts.push("ควรได้รับการส่งเสริมและทบทวนบทเรียนเพิ่มเติมอย่างใกล้ชิด");
    }
  } else {
    parts.push("อยู่ระหว่างการรวบรวมผลการเรียนประจำภาคเรียน");
  }

  if (input.failedOrMissingCount && input.failedOrMissingCount > 0) {
    parts.push(`ควรติดตามส่งงานและสอบแก้ตัวในรายวิชาที่ค้าง (${input.failedOrMissingCount} วิชา)`);
  }

  if (input.attendancePercent !== null) {
    if (input.attendancePercent >= 95) {
      parts.push("มาเรียนสม่ำเสมอดีมาก");
    } else if (input.attendancePercent < 80) {
      parts.push("ควรดูแลเรื่องการมาเรียนให้สม่ำเสมอ (เวลาเรียนต่ำกว่า 80%)");
    }
  }

  if (input.charCode === "3" && input.rwCode === "3") {
    parts.push("มีคุณลักษณะอันพึงประสงค์และทักษะการอ่านคิดเขียนระดับดีเยี่ยม");
  }

  return parts.join(" ");
}
