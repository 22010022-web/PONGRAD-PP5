"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { supabase } from "@/lib/supabase/client";
import {
  parsePP5Workbook,
  type ParsedPP5Workbook,
} from "@/lib/excel-parser";
import {
  downloadPP5TemplateExcel,
  type TemplateIndicatorInput,
  type TemplateStudentInput,
  type TemplateSubjectInput,
} from "@/lib/excel-template";
import {
  formatShortClassroom,
  type StudentPrefix,
  type StudentStatus,
  type SubjectType,
} from "@/types/database";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileUp,
  Loader2,
  PenTool,
  RotateCcw,
  Upload,
  Users,
} from "lucide-react";

type WizardStep = 1 | 2 | 3;

interface ImportOptions {
  students: boolean;
  subjectsAndIndicators: boolean;
  scores: boolean;
  assessments: boolean;
}

interface ImportReportSummary {
  students: { success: number; skipped: number; failed: number };
  subjects: { success: number; skipped: number; failed: number };
  indicators: { success: number; skipped: number; failed: number };
  scores: { success: number; skipped: number; failed: number };
  enrollments: { success: number; skipped: number; failed: number };
  assessments: { success: number; skipped: number; failed: number };
  errors: string[];
  targetClassroomLabel: string;
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export default function ImportExcelPage() {
  const {
    activeYear,
    selectedClassroom,
    selectedClassroomId,
    setSelectedClassroomId,
    isConfigured,
    isSchemaReady,
    refreshAcademicContext,
  } = useAuth();

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [step, setStep] = useState<WizardStep>(1);
  const [dragging, setDragging] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [downloadingTemplate, setDownloadingTemplate] = useState<
    "classroom" | "sample" | null
  >(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedPP5Workbook | null>(null);
  const [previewTab, setPreviewTab] = useState<"students" | "subjects">(
    "students"
  );
  const [targetMode, setTargetMode] = useState<"excel" | "current">("excel");

  const [options, setOptions] = useState<ImportOptions>({
    students: true,
    subjectsAndIndicators: true,
    scores: true,
    assessments: true,
  });

  // Step 3 import execution state
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState("");
  const [result, setResult] = useState<ImportReportSummary | null>(null);

  const handleDownloadTemplate = async (mode: "classroom" | "sample") => {
    setDownloadingTemplate(mode);
    setParseError(null);
    try {
      let students: TemplateStudentInput[] | undefined;
      let subjects: TemplateSubjectInput[] | undefined;

      if (
        mode === "classroom" &&
        isConfigured &&
        isSchemaReady &&
        selectedClassroomId
      ) {
        const [{ data: stuRows }, { data: subRows }] = await Promise.all([
          supabase
            .from("students")
            .select("seat_no, student_code, prefix, first_name, last_name, status")
            .eq("classroom_id", selectedClassroomId)
            .order("seat_no", { ascending: true }),
          supabase
            .from("subjects")
            .select(
              "id, subject_code, subject_name, subject_type, hours_per_year, ratio_formative, ratio_summative, sort_order"
            )
            .eq("classroom_id", selectedClassroomId)
            .order("sort_order", { ascending: true }),
        ]);

        if (stuRows && stuRows.length > 0) {
          students = stuRows.map(
            (s: {
              seat_no: number;
              student_code: string;
              prefix: StudentPrefix;
              first_name: string;
              last_name: string;
              status: StudentStatus;
            }) => ({
              seat_no: s.seat_no,
              student_code: s.student_code,
              prefix: s.prefix,
              first_name: s.first_name,
              last_name: s.last_name,
              status: s.status,
            })
          );
        }

        if (subRows && subRows.length > 0) {
          const subjectIds = subRows.map((s: { id: string }) => s.id);
          const { data: indRows } = await supabase
            .from("indicators")
            .select("subject_id, term, sort_order, title, max_score")
            .in("subject_id", subjectIds)
            .order("term", { ascending: true })
            .order("sort_order", { ascending: true });

          const indsBySub = new Map<string, TemplateIndicatorInput[]>();
          (indRows || []).forEach(
            (ind: {
              subject_id: string;
              term: number;
              sort_order: number;
              title: string;
              max_score: number;
            }) => {
              const list = indsBySub.get(ind.subject_id) || [];
              list.push({
                term: ind.term === 2 ? 2 : 1,
                sort_order: ind.sort_order,
                title: ind.title,
                max_score: ind.max_score,
              });
              indsBySub.set(ind.subject_id, list);
            }
          );

          subjects = subRows.map(
            (sub: {
              id: string;
              subject_code: string;
              subject_name: string;
              subject_type: SubjectType;
              hours_per_year: number;
              ratio_formative: number;
              ratio_summative: number;
            }) => ({
              subject_code: sub.subject_code,
              subject_name: sub.subject_name,
              subject_type: sub.subject_type,
              hours_per_year: sub.hours_per_year,
              ratio_formative: sub.ratio_formative,
              ratio_summative: sub.ratio_summative,
              indicators: indsBySub.get(sub.id) || [],
            })
          );
        }
      }

      downloadPP5TemplateExcel({
        mode,
        academicYear: activeYear,
        classroom: selectedClassroom,
        students,
        subjects,
      });
    } catch (err: unknown) {
      setParseError(
        err instanceof Error
          ? `ไม่สามารถสร้างไฟล์แม่แบบได้: ${err.message}`
          : "ไม่สามารถสร้างไฟล์แม่แบบได้"
      );
    } finally {
      setDownloadingTemplate(null);
    }
  };

  const handleFileSelected = async (file: File | null | undefined) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      setParseError("กรุณาเลือกไฟล์ Excel นามสกุล .xlsx เท่านั้น");
      return;
    }

    setParsing(true);
    setParseError(null);
    try {
      const buffer = await file.arrayBuffer();
      const workbookData = parsePP5Workbook(buffer, file.name);
      setParsed(workbookData);
      setResult(null);
      setStep(2);
    } catch (err: unknown) {
      setParseError(
        err instanceof Error
          ? `ไม่สามารถอ่านไฟล์ Excel ได้: ${err.message}`
          : "ไม่สามารถอ่านไฟล์ Excel ได้"
      );
    } finally {
      setParsing(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    handleFileSelected(file);
  };

  const handleRunImport = async () => {
    if (!parsed) return;
    if (!isConfigured || !isSchemaReady) {
      setParseError("กรุณาเชื่อมต่อ Supabase และรัน Schema ให้เรียบร้อยก่อนนำเข้า");
      return;
    }

    setStep(3);
    setImporting(true);
    setProgress(5);
    setStatusText("กำลังเตรียมข้อมูลปีการศึกษาและห้องเรียน...");

    const report: ImportReportSummary = {
      students: { success: 0, skipped: 0, failed: 0 },
      subjects: { success: 0, skipped: 0, failed: 0 },
      indicators: { success: 0, skipped: 0, failed: 0 },
      scores: { success: 0, skipped: 0, failed: 0 },
      enrollments: { success: 0, skipped: 0, failed: 0 },
      assessments: { success: 0, skipped: 0, failed: 0 },
      errors: [],
      targetClassroomLabel: "",
    };

    try {
      // 1. Resolve target classroom_id
      let classroomId = selectedClassroomId;
      let classroomLabel = formatShortClassroom(selectedClassroom);

      if (targetMode === "excel" || !classroomId) {
        setStatusText("กำลังตรวจสอบ/อัปเดตปีการศึกษาและห้องเรียนจากชีต หน้าหลัก...");
        const { data: yearRow, error: yearErr } = await supabase
          .from("academic_years")
          .upsert(
            {
              year_be: parsed.meta.year_be,
              school_name: parsed.meta.school_name,
              district_name: parsed.meta.district_name,
              address: parsed.meta.address,
              director_name: parsed.meta.director_name,
              academic_head_name: parsed.meta.academic_head_name,
            },
            { onConflict: "year_be" }
          )
          .select("id")
          .single();

        if (yearErr || !yearRow) {
          throw new Error(
            `อัปเดตปีการศึกษาไม่สำเร็จ: ${yearErr?.message || "ไม่พบข้อมูล"}`
          );
        }

        const { data: roomRow, error: roomErr } = await supabase
          .from("classrooms")
          .upsert(
            {
              academic_year_id: yearRow.id,
              grade_level: parsed.meta.grade_level,
              room_number: parsed.meta.room_number,
              homeroom_teacher_1_name: parsed.meta.homeroom_teacher_1_name,
              homeroom_teacher_2_name: parsed.meta.homeroom_teacher_2_name,
            },
            { onConflict: "academic_year_id,grade_level,room_number" }
          )
          .select("id")
          .single();

        if (roomErr || !roomRow) {
          throw new Error(
            `สร้าง/อัปเดตห้องเรียนไม่สำเร็จ: ${roomErr?.message || "ไม่พบข้อมูล"}`
          );
        }

        classroomId = roomRow.id;
        classroomLabel = `${parsed.meta.grade_level} ห้อง ${parsed.meta.room_number} (ปี ${parsed.meta.year_be})`;
      }

      report.targetClassroomLabel = classroomLabel;
      setProgress(15);

      // 2. Import Students
      if (options.students && parsed.students.length > 0) {
        setStatusText(
          `กำลังนำเข้ารายชื่อนักเรียน (${parsed.students.length} คน)...`
        );
        const studentPayloads = parsed.students.map((s) => ({
          classroom_id: classroomId,
          seat_no: s.seat_no,
          student_code: s.student_code,
          prefix: s.prefix,
          first_name: s.first_name,
          last_name: s.last_name,
          status: s.status,
        }));

        const { error: stuErr } = await supabase
          .from("students")
          .upsert(studentPayloads, { onConflict: "classroom_id,student_code" });

        if (stuErr) {
          report.students.failed = parsed.students.length;
          report.errors.push(`รายชื่อนักเรียน: ${stuErr.message}`);
        } else {
          report.students.success = parsed.students.length;
        }
      } else {
        report.students.skipped = parsed.students.length;
      }

      // Build student_code -> student.id map
      const { data: dbStudents } = await supabase
        .from("students")
        .select("id, student_code")
        .eq("classroom_id", classroomId);

      const studentIdByCode = new Map<string, string>();
      (dbStudents || []).forEach((s: { id: string; student_code: string }) => {
        studentIdByCode.set(s.student_code, s.id);
      });

      setProgress(30);

      // 3. Import Subjects & Indicators
      if (options.subjectsAndIndicators && parsed.subjects.length > 0) {
        setStatusText(
          `กำลังนำเข้ารายวิชา (${parsed.subjects.length} วิชา)...`
        );
        const subjectPayloads = parsed.subjects.map((sub) => ({
          classroom_id: classroomId,
          subject_code: sub.subject_code,
          subject_name: sub.subject_name,
          subject_type: sub.subject_type,
          hours_per_year: sub.hours_per_year,
          ratio_formative: sub.ratio_formative,
          ratio_summative: sub.ratio_summative,
          sort_order: sub.sort_order,
        }));

        const { error: subErr } = await supabase
          .from("subjects")
          .upsert(subjectPayloads, { onConflict: "classroom_id,subject_code" });

        if (subErr) {
          report.subjects.failed = parsed.subjects.length;
          report.errors.push(`รายวิชา: ${subErr.message}`);
        } else {
          report.subjects.success = parsed.subjects.length;
        }
      } else {
        report.subjects.skipped = parsed.subjects.length;
      }

      // Build subject_code -> subject.id map
      const { data: dbSubjects } = await supabase
        .from("subjects")
        .select("id, subject_code")
        .eq("classroom_id", classroomId);

      const subjectIdByCode = new Map<string, string>();
      (dbSubjects || []).forEach((s: { id: string; subject_code: string }) => {
        subjectIdByCode.set(s.subject_code, s.id);
      });

      setProgress(42);

      // Sync indicators per subject (match by subject_id + term + sort_order)
      const indicatorIdByKey = new Map<string, string>(); // `${subject_code}:${term}:${sort_order}` -> indicator.id

      if (options.subjectsAndIndicators) {
        for (let i = 0; i < parsed.subjects.length; i++) {
          const sub = parsed.subjects[i];
          const subjectId = subjectIdByCode.get(sub.subject_code);
          if (!subjectId || sub.indicators.length === 0) continue;

          setStatusText(
            `กำลังบันทึกตัวชี้วัดวิชา ${sub.subject_code} (${i + 1}/${parsed.subjects.length})...`
          );

          const { data: existingInds } = await supabase
            .from("indicators")
            .select("id, term, sort_order")
            .eq("subject_id", subjectId);

          const existingByTermOrder = new Map<string, string>();
          (existingInds || []).forEach(
            (row: { id: string; term: number; sort_order: number }) => {
              existingByTermOrder.set(`${row.term}:${row.sort_order}`, row.id);
            }
          );

          const toInsert: Array<{
            subject_id: string;
            term: 1 | 2;
            title: string;
            indicator_type: "ระหว่างทาง" | "ปลายทาง";
            max_score: number;
            sort_order: number;
          }> = [];

          for (const ind of sub.indicators) {
            const existId = existingByTermOrder.get(
              `${ind.term}:${ind.sort_order}`
            );
            if (existId) {
              const { error: updErr } = await supabase
                .from("indicators")
                .update({
                  title: ind.title,
                  max_score: ind.max_score,
                })
                .eq("id", existId);
              if (updErr) {
                report.indicators.failed++;
                report.errors.push(
                  `ตัวชี้วัด ${sub.subject_code} (${ind.title}): ${updErr.message}`
                );
              } else {
                report.indicators.success++;
                indicatorIdByKey.set(
                  `${sub.subject_code}:${ind.term}:${ind.sort_order}`,
                  existId
                );
              }
            } else {
              toInsert.push({
                subject_id: subjectId,
                term: ind.term,
                title: ind.title,
                indicator_type: ind.indicator_type,
                max_score: ind.max_score,
                sort_order: ind.sort_order,
              });
            }
          }

          if (toInsert.length > 0) {
            const { data: inserted, error: insErr } = await supabase
              .from("indicators")
              .insert(toInsert)
              .select("id, term, sort_order");

            if (insErr) {
              report.indicators.failed += toInsert.length;
              report.errors.push(
                `เพิ่มตัวชี้วัดวิชา ${sub.subject_code}: ${insErr.message}`
              );
            } else {
              (inserted || []).forEach(
                (row: { id: string; term: number; sort_order: number }) => {
                  report.indicators.success++;
                  indicatorIdByKey.set(
                    `${sub.subject_code}:${row.term}:${row.sort_order}`,
                    row.id
                  );
                }
              );
            }
          }
        }
      } else {
        report.indicators.skipped = parsed.stats.indicatorCount;
        // If user skipped subjects/indicators but wants scores, load existing indicator IDs
        if (options.scores && subjectIdByCode.size > 0) {
          const subjectIds = Array.from(subjectIdByCode.values());
          const codeBySubId = new Map<string, string>();
          subjectIdByCode.forEach((id, code) => codeBySubId.set(id, code));

          const { data: existingInds } = await supabase
            .from("indicators")
            .select("id, subject_id, term, sort_order")
            .in("subject_id", subjectIds);

          (existingInds || []).forEach(
            (row: {
              id: string;
              subject_id: string;
              term: number;
              sort_order: number;
            }) => {
              const code = codeBySubId.get(row.subject_id);
              if (code) {
                indicatorIdByKey.set(
                  `${code}:${row.term}:${row.sort_order}`,
                  row.id
                );
              }
            }
          );
        }
      }

      setProgress(62);

      // 4. Import Scores & Enrollments (Final exams + Overrides)
      if (options.scores) {
        const scoreRows: Array<{
          student_id: string;
          indicator_id: string;
          score: number | null;
          is_missing: boolean;
        }> = [];
        const enrollmentRows: Array<{
          student_id: string;
          subject_id: string;
          term1_final_score: number | null;
          term2_final_score: number | null;
          term1_final_missing: boolean;
          term2_final_missing: boolean;
          override_grade: string | null;
        }> = [];

        for (const sub of parsed.subjects) {
          const subjectId = subjectIdByCode.get(sub.subject_code);

          for (const sc of sub.scores) {
            const studentId = studentIdByCode.get(sc.student_code);
            const indicatorId = indicatorIdByKey.get(
              `${sub.subject_code}:${sc.term}:${sc.sort_order}`
            );
            if (!studentId || !indicatorId) {
              report.scores.skipped++;
              continue;
            }
            scoreRows.push({
              student_id: studentId,
              indicator_id: indicatorId,
              score: sc.score,
              is_missing: sc.is_missing,
            });
          }

          for (const en of sub.enrollments) {
            const studentId = studentIdByCode.get(en.student_code);
            if (!studentId || !subjectId) {
              report.enrollments.skipped++;
              continue;
            }
            enrollmentRows.push({
              student_id: studentId,
              subject_id: subjectId,
              term1_final_score: en.term1_final_score,
              term2_final_score: en.term2_final_score,
              term1_final_missing: en.term1_final_missing,
              term2_final_missing: en.term2_final_missing,
              override_grade: en.override_grade,
            });
          }
        }

        // Batch upsert student_scores
        const scoreChunks = chunkArray(scoreRows, 300);
        for (let i = 0; i < scoreChunks.length; i++) {
          setStatusText(
            `กำลังบันทึกคะแนนตัวชี้วัด ชุดที่ ${i + 1}/${scoreChunks.length} (${scoreRows.length} ช่อง)...`
          );
          const { error: scErr } = await supabase
            .from("student_scores")
            .upsert(scoreChunks[i], { onConflict: "student_id,indicator_id" });

          if (scErr) {
            report.scores.failed += scoreChunks[i].length;
            report.errors.push(`คะแนนตัวชี้วัด (ชุด ${i + 1}): ${scErr.message}`);
          } else {
            report.scores.success += scoreChunks[i].length;
          }
          setProgress(62 + Math.round(((i + 1) / Math.max(1, scoreChunks.length)) * 20));
        }

        // Batch upsert subject_enrollments
        const enrollChunks = chunkArray(enrollmentRows, 200);
        for (let i = 0; i < enrollChunks.length; i++) {
          setStatusText(
            `กำลังบันทึกคะแนนปลายภาคและเกรดพิเศษ (${enrollmentRows.length} รายการ)...`
          );
          const { error: enErr } = await supabase
            .from("subject_enrollments")
            .upsert(enrollChunks[i], { onConflict: "student_id,subject_id" });

          if (enErr) {
            report.enrollments.failed += enrollChunks[i].length;
            report.errors.push(`ปลายภาค/เกรดพิเศษ: ${enErr.message}`);
          } else {
            report.enrollments.success += enrollChunks[i].length;
          }
        }
      } else {
        report.scores.skipped = parsed.stats.scoreCellCount;
        report.enrollments.skipped = parsed.stats.enrollmentCount;
      }

      setProgress(88);

      // 5. Import 3 Assessments
      if (options.assessments && parsed.assessments.length > 0) {
        setStatusText(
          `กำลังบันทึกผลประเมิน 3 ด้าน (${parsed.assessments.length} คน)...`
        );
        const assessRows: Array<{
          student_id: string;
          characteristics: Record<string, number>;
          reading_writing: Record<string, number>;
          competencies: Record<string, { term1?: number; term2?: number }>;
        }> = [];

        for (const a of parsed.assessments) {
          const studentId = studentIdByCode.get(a.student_code);
          if (!studentId) {
            report.assessments.skipped++;
            continue;
          }
          assessRows.push({
            student_id: studentId,
            characteristics: a.characteristics,
            reading_writing: a.reading_writing,
            competencies: a.competencies,
          });
        }

        const assessChunks = chunkArray(assessRows, 100);
        for (const chunk of assessChunks) {
          const { error: assErr } = await supabase
            .from("student_assessments")
            .upsert(chunk, { onConflict: "student_id" });

          if (assErr) {
            report.assessments.failed += chunk.length;
            report.errors.push(`ผลประเมิน 3 ด้าน: ${assErr.message}`);
          } else {
            report.assessments.success += chunk.length;
          }
        }
      } else {
        report.assessments.skipped = parsed.stats.assessmentCount;
      }

      setProgress(96);
      setStatusText("กำลังอัปเดตบริบทห้องเรียน...");
      await refreshAcademicContext();
      if (classroomId) {
        setSelectedClassroomId(classroomId);
      }

      setProgress(100);
      setStatusText("นำเข้าข้อมูลเสร็จสมบูรณ์!");
      setResult(report);
    } catch (err: unknown) {
      report.errors.push(
        err instanceof Error ? err.message : "เกิดข้อผิดพลาดระหว่างนำเข้าข้อมูล"
      );
      setResult(report);
      setStatusText("นำเข้าข้อมูลสิ้นสุดพร้อมข้อผิดพลาด");
    } finally {
      setImporting(false);
    }
  };

  const resetWizard = () => {
    setStep(1);
    setParsed(null);
    setParseError(null);
    setResult(null);
    setProgress(0);
    setStatusText("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="glass-panel rounded-3xl p-6 border border-white/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold mb-1.5">
            <FileUp className="w-3.5 h-3.5" />
            <span>PP.5 Excel Importer (.xlsx)</span>
          </div>
          <h1 className="font-display font-bold text-xl sm:text-2xl text-slate-800">
            นำเข้าข้อมูลจากไฟล์ Excel ปพ.5 เดิม
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            อ่านไฟล์ฝั่ง Client ด้วย SheetJS ตรวจสอบความถูกต้องก่อน แล้วบันทึกแบบ Batch Upsert เข้า Supabase อัตโนมัติ
          </p>
        </div>

        {/* Stepper Indicator */}
        <div className="flex items-center gap-2 text-xs font-bold">
          {[
            { num: 1 as const, label: "1. อัปโหลดไฟล์" },
            { num: 2 as const, label: "2. ตรวจสอบข้อมูล" },
            { num: 3 as const, label: "3. นำเข้าข้อมูล" },
          ].map((item, idx) => {
            const active = step === item.num;
            const done = step > item.num;
            return (
              <React.Fragment key={item.num}>
                <div
                  className={`px-3 py-1.5 rounded-xl border transition-all ${
                    active
                      ? "bg-teal-600 text-white border-teal-600 shadow-sm"
                      : done
                        ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                        : "bg-white/70 text-slate-400 border-slate-200"
                  }`}
                >
                  {item.label}
                </div>
                {idx < 2 && <span className="text-slate-300">→</span>}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {parseError && (
        <div className="p-4 rounded-2xl border bg-red-50 border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{parseError}</span>
        </div>
      )}

      {/* STEP 1: Upload & Options */}
      {step === 1 && (
        <div className="glass-card rounded-3xl p-6 border border-white/80 space-y-6">
          {/* Template Download Banner */}
          <div className="rounded-2xl bg-gradient-to-br from-emerald-50/90 via-teal-50/70 to-white border border-emerald-200/80 p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-display font-bold text-sm sm:text-base text-slate-800">
                    ดาวน์โหลดไฟล์แม่แบบ Excel ปพ.5 (.xlsx) สำหรับกรอกข้อมูล
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    จัดตำแหน่งแถว/คอลัมน์ตรงกับระบบนำเข้า 100% พร้อมชีต{" "}
                    <span className="font-bold text-emerald-800">&quot;คู่มือการกรอก&quot;</span>{" "}
                    และสูตรเชื่อมรายชื่อนักเรียนอัตโนมัติทุกชีต ป้องกันการดึงข้อมูลผิดพลาด
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={downloadingTemplate !== null}
                  onClick={() => handleDownloadTemplate("classroom")}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold shadow-sm transition-all"
                >
                  {downloadingTemplate === "classroom" ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  <span>
                    ดาวน์โหลดแม่แบบ (ห้อง {formatShortClassroom(selectedClassroom)})
                  </span>
                </button>
                <button
                  type="button"
                  disabled={downloadingTemplate !== null}
                  onClick={() => handleDownloadTemplate("sample")}
                  className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white hover:bg-emerald-50 disabled:opacity-60 text-emerald-800 border border-emerald-200 text-xs font-bold transition-all"
                >
                  {downloadingTemplate === "sample" ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <BookOpen className="w-4 h-4" />
                  )}
                  <span>แม่แบบตัวอย่างเปล่า</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-slate-600">
              <span className="px-2.5 py-1 rounded-lg bg-white/80 border border-emerald-200/70 font-medium">
                1. ห้ามเปลี่ยนชื่อชีตหรือแทรก/ลบแถวหลัก
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-white/80 border border-emerald-200/70 font-medium">
                2. กรอกรายชื่อในชีต &quot;ข้อมูลนักเรียน&quot; แถว 8–52 (ต้องมีรหัสนักเรียน)
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-white/80 border border-emerald-200/70 font-medium">
                3. ชีตคะแนน: ใส่คะแนนเต็มในแถว 7 (&gt; 0) · ขาดส่งพิมพ์ &quot;ร&quot; หรือ -1
              </span>
            </div>
          </div>

          {/* Drag & Drop Box */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`cursor-pointer rounded-3xl border-2 border-dashed p-10 text-center transition-all ${
              dragging
                ? "border-teal-500 bg-teal-50/70"
                : "border-slate-300 hover:border-teal-400 bg-white/60 hover:bg-white/90"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={(e) => handleFileSelected(e.target.files?.[0])}
            />
            {parsing ? (
              <div className="space-y-3">
                <Loader2 className="w-10 h-10 animate-spin text-teal-600 mx-auto" />
                <div className="font-display font-bold text-slate-800">
                  กำลังอ่านและวิเคราะห์ไฟล์ Excel ปพ.5...
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-teal-600 to-emerald-500 text-white flex items-center justify-center mx-auto shadow-md">
                  <Upload className="w-7 h-7" />
                </div>
                <div>
                  <div className="font-display font-bold text-base text-slate-800">
                    ลากไฟล์ Excel ปพ.5 (.xlsx) มาวางที่นี่ หรือคลิกเพื่อเลือกไฟล์
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    รองรับชีต หน้าหลัก, ข้อมูลนักเรียน, ชีตคะแนน 18 วิชา, คุณลักษณะ, อ่านคิด และสมรรถนะ
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Import Options Checkboxes */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl bg-white/70 border border-slate-200/80 space-y-3">
              <div className="text-xs font-bold text-slate-800">
                เลือกส่วนข้อมูลที่ต้องการนำเข้า
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                {[
                  { key: "students" as const, label: "รายชื่อนักเรียน" },
                  {
                    key: "subjectsAndIndicators" as const,
                    label: "รายวิชาและตัวชี้วัด",
                  },
                  { key: "scores" as const, label: "คะแนนรายวิชา (ท.1/ท.2/ปลายภาค)" },
                  { key: "assessments" as const, label: "ผลประเมิน 3 ด้าน" },
                ].map((opt) => (
                  <label
                    key={opt.key}
                    className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 hover:bg-teal-50/60 border border-slate-200/70 cursor-pointer font-semibold text-slate-700"
                  >
                    <input
                      type="checkbox"
                      checked={options[opt.key]}
                      onChange={(e) =>
                        setOptions((prev) => ({
                          ...prev,
                          [opt.key]: e.target.checked,
                        }))
                      }
                      className="w-4 h-4 accent-teal-600 rounded"
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white/70 border border-slate-200/80 space-y-3">
              <div className="text-xs font-bold text-slate-800">
                ปลายทางห้องเรียนสำหรับนำเข้า
              </div>
              <div className="space-y-2 text-xs">
                <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 cursor-pointer">
                  <input
                    type="radio"
                    name="targetMode"
                    checked={targetMode === "excel"}
                    onChange={() => setTargetMode("excel")}
                    className="mt-0.5 accent-teal-600"
                  />
                  <div>
                    <div className="font-bold text-slate-800">
                      สร้าง / อัปเดตห้องเรียนอัตโนมัติตามชีต &quot;หน้าหลัก&quot;
                    </div>
                    <div className="text-[11px] text-slate-500">
                      อ่านปีการศึกษา ระดับชั้น และห้องจากไฟล์ Excel (แนะนำ)
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 cursor-pointer">
                  <input
                    type="radio"
                    name="targetMode"
                    checked={targetMode === "current"}
                    onChange={() => setTargetMode("current")}
                    className="mt-0.5 accent-teal-600"
                  />
                  <div>
                    <div className="font-bold text-slate-800">
                      นำเข้าลงห้องที่เลือกอยู่ปัจจุบัน:{" "}
                      <span className="text-teal-700">
                        ชั้น {formatShortClassroom(selectedClassroom)}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      ใช้สำหรับนำเข้าคะแนนลงห้องเรียนที่สร้างไว้แล้ว
                    </div>
                  </div>
                </label>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: Preview */}
      {step === 2 && parsed && (
        <div className="space-y-5">
          {/* Metadata & Stats Cards */}
          <div className="glass-card rounded-3xl p-5 border border-white/80 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-display font-bold text-sm sm:text-base text-slate-800">
                    {parsed.fileName}
                  </div>
                  <div className="text-xs text-slate-500">
                    {parsed.meta.school_name} · {parsed.meta.grade_level} ห้อง{" "}
                    {parsed.meta.room_number} · ปีการศึกษา {parsed.meta.year_be}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-4 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>เปลี่ยนไฟล์</span>
                </button>
                <button
                  type="button"
                  onClick={handleRunImport}
                  className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-teal-600 to-indigo-600 text-white text-xs sm:text-sm font-bold shadow-md hover:shadow-lg transition-all flex items-center gap-1.5"
                >
                  <span>ยืนยันนำเข้าสู่ Supabase</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-center">
              {[
                { label: "นักเรียน", value: parsed.stats.studentCount, unit: "คน", cls: "bg-teal-50 text-teal-800 border-teal-200" },
                { label: "รายวิชา", value: parsed.stats.subjectCount, unit: "วิชา", cls: "bg-sky-50 text-sky-800 border-sky-200" },
                { label: "ตัวชี้วัด", value: parsed.stats.indicatorCount, unit: "ช่อง", cls: "bg-indigo-50 text-indigo-800 border-indigo-200" },
                { label: "ช่องคะแนนเก็บ", value: parsed.stats.scoreCellCount, unit: "รายการ", cls: "bg-violet-50 text-violet-800 border-violet-200" },
                { label: "ปลายภาค/เกรดพิเศษ", value: parsed.stats.enrollmentCount, unit: "รายการ", cls: "bg-amber-50 text-amber-800 border-amber-200" },
                { label: "ประเมิน 3 ด้าน", value: parsed.stats.assessmentCount, unit: "คน", cls: "bg-emerald-50 text-emerald-800 border-emerald-200" },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className={`rounded-2xl p-3 border ${stat.cls}`}
                >
                  <div className="text-[11px] font-semibold opacity-80">
                    {stat.label}
                  </div>
                  <div className="font-display font-extrabold text-lg">
                    {stat.value.toLocaleString()}{" "}
                    <span className="text-[10px] font-bold">{stat.unit}</span>
                  </div>
                </div>
              ))}
            </div>

            {parsed.warnings.length > 0 && (
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>คำเตือนจากการอ่านไฟล์ ({parsed.warnings.length} รายการ)</span>
                </div>
                <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
                  {parsed.warnings.slice(0, 6).map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                  {parsed.warnings.length > 6 && (
                    <li>และอีก {parsed.warnings.length - 6} รายการ...</li>
                  )}
                </ul>
              </div>
            )}

            {/* Re-toggle import options right from Preview */}
            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
              <span className="font-bold text-slate-600">สิ่งที่จะนำเข้า:</span>
              {[
                { key: "students" as const, label: "รายชื่อนักเรียน" },
                { key: "subjectsAndIndicators" as const, label: "รายวิชาและตัวชี้วัด" },
                { key: "scores" as const, label: "คะแนนรายวิชา" },
                { key: "assessments" as const, label: "ผลประเมิน 3 ด้าน" },
              ].map((opt) => (
                <label
                  key={opt.key}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 cursor-pointer font-semibold text-slate-700"
                >
                  <input
                    type="checkbox"
                    checked={options[opt.key]}
                    onChange={(e) =>
                      setOptions((prev) => ({
                        ...prev,
                        [opt.key]: e.target.checked,
                      }))
                    }
                    className="accent-teal-600"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Preview Tables */}
          <div className="glass-card rounded-3xl p-5 border border-white/80 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setPreviewTab("students")}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold ${
                    previewTab === "students"
                      ? "bg-white text-teal-800 shadow-xs"
                      : "text-slate-500"
                  }`}
                >
                  ตัวอย่างรายชื่อนักเรียน ({parsed.students.length})
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTab("subjects")}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold ${
                    previewTab === "subjects"
                      ? "bg-white text-teal-800 shadow-xs"
                      : "text-slate-500"
                  }`}
                >
                  ตัวอย่างรายวิชาและตัวชี้วัด ({parsed.subjects.length})
                </button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white/80 max-h-[380px]">
              {previewTab === "students" ? (
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 font-bold text-slate-600 border-b border-slate-200 sticky top-0">
                    <tr>
                      <th className="py-2.5 px-3 text-center w-14">เลขที่</th>
                      <th className="py-2.5 px-3 w-28">เลขประจำตัว</th>
                      <th className="py-2.5 px-3">ชื่อ - นามสกุล</th>
                      <th className="py-2.5 px-3 text-center w-24">สถานะ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {parsed.students.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-slate-400">
                          ไม่พบข้อมูลนักเรียนในชีต ข้อมูลนักเรียน
                        </td>
                      </tr>
                    ) : (
                      parsed.students.map((s) => (
                        <tr key={s.student_code} className="hover:bg-slate-50/70">
                          <td className="py-2 px-3 text-center font-bold">
                            {s.seat_no}
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-600">
                            {s.student_code}
                          </td>
                          <td className="py-2 px-3 font-semibold text-slate-900">
                            {s.prefix}
                            {s.first_name} {s.last_name}
                          </td>
                          <td className="py-2 px-3 text-center">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                s.status === "active"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-slate-200 text-slate-600"
                              }`}
                            >
                              {s.status === "active"
                                ? "กำลังเรียน"
                                : s.status === "transferred"
                                  ? "ย้ายออก"
                                  : "ออกกลางคัน"}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 font-bold text-slate-600 border-b border-slate-200 sticky top-0">
                    <tr>
                      <th className="py-2.5 px-3 text-center w-12">ที่</th>
                      <th className="py-2.5 px-3 w-24">รหัสวิชา</th>
                      <th className="py-2.5 px-3">ชื่อรายวิชา</th>
                      <th className="py-2.5 px-3 text-center">ประเภท</th>
                      <th className="py-2.5 px-3 text-center">ชั่วโมง</th>
                      <th className="py-2.5 px-3 text-center">สัดส่วน</th>
                      <th className="py-2.5 px-3 text-center">ชีตคะแนน</th>
                      <th className="py-2.5 px-3 text-center">ตัวชี้วัด</th>
                      <th className="py-2.5 px-3 text-center">ช่องคะแนน</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {parsed.subjects.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-8 text-center text-slate-400">
                          ไม่พบข้อมูลรายวิชาในชีต หน้าหลัก (แถว 18–35)
                        </td>
                      </tr>
                    ) : (
                      parsed.subjects.map((sub, idx) => (
                        <tr key={sub.subject_code} className="hover:bg-slate-50/70">
                          <td className="py-2 px-3 text-center font-bold">
                            {idx + 1}
                          </td>
                          <td className="py-2 px-3 font-mono font-bold text-teal-800">
                            {sub.subject_code}
                          </td>
                          <td className="py-2 px-3 font-semibold text-slate-900">
                            {sub.subject_name}
                          </td>
                          <td className="py-2 px-3 text-center">
                            {sub.subject_type}
                          </td>
                          <td className="py-2 px-3 text-center">
                            {sub.hours_per_year}
                          </td>
                          <td className="py-2 px-3 text-center">
                            {sub.ratio_formative}:{sub.ratio_summative}
                          </td>
                          <td className="py-2 px-3 text-center">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                sub.sheetFound
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              {sub.sheetName}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-center font-bold">
                            {sub.indicators.length}
                          </td>
                          <td className="py-2 px-3 text-center font-bold text-indigo-700">
                            {sub.scores.length}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: Progress & Import Result */}
      {step === 3 && (
        <div className="glass-card rounded-3xl p-6 border border-white/80 space-y-6">
          {/* Progress Bar */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-slate-700 flex items-center gap-2">
                {importing ? (
                  <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                )}
                <span>{statusText}</span>
              </span>
              <span className="text-teal-700">{progress}%</span>
            </div>
            <div className="w-full h-3 rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-teal-500 via-sky-500 to-indigo-600 transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          {result && (
            <div className="space-y-5">
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold">ห้องเรียนปลายทาง:</span>{" "}
                  {result.targetClassroomLabel}
                </div>
                <div className="font-bold">
                  {result.errors.length === 0
                    ? "นำเข้าสำเร็จครบถ้วนโดยไม่มีข้อผิดพลาด"
                    : `พบข้อผิดพลาด ${result.errors.length} รายการ`}
                </div>
              </div>

              {/* Result Breakdown Table */}
              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white/80">
                <table className="w-full text-xs text-slate-700">
                  <thead className="bg-slate-50 font-bold text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-4 text-left">หมวดข้อมูล</th>
                      <th className="py-2.5 px-4 text-center text-emerald-700">
                        สำเร็จ
                      </th>
                      <th className="py-2.5 px-4 text-center text-slate-500">
                        ข้าม
                      </th>
                      <th className="py-2.5 px-4 text-center text-red-600">
                        ผิดพลาด
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {[
                      { label: "รายชื่อนักเรียน", data: result.students },
                      { label: "รายวิชา", data: result.subjects },
                      { label: "ตัวชี้วัด / ช่องคะแนนเก็บ", data: result.indicators },
                      { label: "คะแนนเก็บรายตัวชี้วัด", data: result.scores },
                      { label: "คะแนนปลายภาคและเกรดพิเศษ", data: result.enrollments },
                      { label: "ผลประเมิน 3 ด้าน", data: result.assessments },
                    ].map((row) => (
                      <tr key={row.label}>
                        <td className="py-2 px-4 font-semibold text-slate-800">
                          {row.label}
                        </td>
                        <td className="py-2 px-4 text-center font-bold text-emerald-700">
                          {row.data.success.toLocaleString()}
                        </td>
                        <td className="py-2 px-4 text-center text-slate-500">
                          {row.data.skipped.toLocaleString()}
                        </td>
                        <td className="py-2 px-4 text-center font-bold text-red-600">
                          {row.data.failed.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {result.errors.length > 0 && (
                <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs space-y-1">
                  <div className="font-bold">รายละเอียดข้อผิดพลาด:</div>
                  <ul className="list-disc pl-5 space-y-0.5">
                    {result.errors.map((e, i) => (
                      <li key={i}>{e}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Quick Action Shortcuts */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={resetWizard}
                  className="px-4 py-2.5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-bold flex items-center gap-1.5"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>นำเข้าไฟล์อื่นเพิ่ม</span>
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href="/students"
                    className="px-4 py-2.5 rounded-2xl bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 text-xs font-bold flex items-center gap-1.5"
                  >
                    <Users className="w-4 h-4" />
                    <span>รายชื่อนักเรียน</span>
                  </Link>
                  <Link
                    href="/scores"
                    className="px-4 py-2.5 rounded-2xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800 text-xs font-bold flex items-center gap-1.5"
                  >
                    <PenTool className="w-4 h-4" />
                    <span>กรอกคะแนน</span>
                  </Link>
                  <Link
                    href="/summary"
                    className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-teal-600 to-indigo-600 text-white text-xs font-bold shadow-md hover:shadow-lg flex items-center gap-1.5"
                  >
                    <BarChart3 className="w-4 h-4" />
                    <span>สรุปผลการเรียน</span>
                  </Link>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
