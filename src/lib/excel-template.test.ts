import test from "node:test";
import assert from "node:assert/strict";
import * as XLSX from "xlsx";
import { buildPP5TemplateWorkbook } from "./excel-template.ts";
import { parsePP5Workbook } from "./excel-parser.ts";

test("buildPP5TemplateWorkbook (sample mode) round-trips through parsePP5Workbook with zero warnings", () => {
  const wb = buildPP5TemplateWorkbook({
    mode: "sample",
    academicYear: {
      year_be: 2569,
      school_name: "โรงเรียนวัดโป่งแรด(ปคุณวิทยาคาร)",
      district_name: "สำนักงานเขตพื้นที่การศึกษาประถมศึกษาจันทบุรี เขต 1",
      address: "6 หมู่ 2 ตำบลพลับพลา อำเภอเมือง จังหวัดจันทบุรี",
      academic_head_name: "นางสาวชมพูนุท บุญอากาศ",
      director_name: "นางสาวอำพร คงเจริญ",
    },
    classroom: {
      grade_level: "ประถมศึกษาปีที่ 6",
      room_number: "1",
      homeroom_teacher_1_name: "นางสาวชมพูนุท บุญอากาศ",
      homeroom_teacher_2_name: "นางสาวจันทนิภา เขียวละลิ้ม",
    },
  });

  const arrayBuffer = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  const parsed = parsePP5Workbook(arrayBuffer, "template-sample.xlsx");

  assert.equal(parsed.warnings.length, 0, `Unexpected warnings: ${parsed.warnings.join("; ")}`);
  assert.equal(parsed.meta.year_be, 2569);
  assert.equal(parsed.meta.grade_level, "ประถมศึกษาปีที่ 6");
  assert.equal(parsed.meta.room_number, "1");
  assert.equal(parsed.meta.homeroom_teacher_1_name, "นางสาวชมพูนุท บุญอากาศ");
  assert.equal(parsed.meta.homeroom_teacher_2_name, "นางสาวจันทนิภา เขียวละลิ้ม");

  assert.equal(parsed.students.length, 2);
  assert.equal(parsed.students[0].student_code, "3001");
  assert.equal(parsed.students[1].student_code, "3002");

  assert.equal(parsed.subjects.length, 16);
  assert.equal(parsed.subjects[0].subject_code, "ท16101");
  assert.equal(parsed.subjects[0].indicators.length, 6);
  assert.equal(parsed.subjects[0].scores.length, 12); // 2 students * 6 indicators
  assert.equal(parsed.subjects[0].enrollments.length, 2);

  assert.equal(parsed.assessments.length, 2);
  assert.equal(parsed.assessments[0].characteristics["1"], 3);
  assert.equal(parsed.assessments[0].reading_writing["5"], 3);
  assert.equal(parsed.assessments[0].competencies.comp1.term1, 42);
  assert.equal(parsed.assessments[0].competencies.comp5.term2, 45);
});

test("buildPP5TemplateWorkbook (classroom mode) preserves custom students, subjects, and indicators", () => {
  const wb = buildPP5TemplateWorkbook({
    mode: "classroom",
    academicYear: { year_be: 2569 },
    classroom: { grade_level: "ประถมศึกษาปีที่ 3", room_number: "2" },
    students: [
      {
        seat_no: 1,
        student_code: "9901",
        prefix: "เด็กชาย",
        first_name: "ทดสอบ",
        last_name: "หนึ่ง",
        status: "active",
      },
      {
        seat_no: 2,
        student_code: "9902",
        prefix: "เด็กหญิง",
        first_name: "ทดสอบ",
        last_name: "ย้ายออก",
        status: "transferred",
      },
    ],
    subjects: [
      {
        subject_code: "ท13101",
        subject_name: "ภาษาไทย3",
        subject_type: "พื้นฐาน",
        hours_per_year: 160,
        ratio_formative: 70,
        ratio_summative: 30,
        indicators: [
          { term: 1, sort_order: 1, title: "ท 1.1 ป.3/1", max_score: 15 },
          { term: 1, sort_order: 2, title: "ท 1.1 ป.3/2", max_score: 20 },
          { term: 2, sort_order: 1, title: "ท 2.1 ป.3/1", max_score: 35 },
        ],
      },
    ],
  });

  const arrayBuffer = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  const parsed = parsePP5Workbook(arrayBuffer, "template-classroom.xlsx");

  assert.equal(parsed.warnings.length, 0);
  assert.equal(parsed.meta.grade_level, "ประถมศึกษาปีที่ 3");
  assert.equal(parsed.meta.room_number, "2");
  assert.equal(parsed.students.length, 2);
  assert.equal(parsed.students[1].status, "transferred");
  assert.equal(parsed.subjects.length, 1);
  assert.equal(parsed.subjects[0].indicators.length, 3);
  assert.equal(parsed.subjects[0].indicators[0].title, "ท 1.1 ป.3/1");
  assert.equal(parsed.subjects[0].indicators[0].max_score, 15);
  assert.equal(parsed.subjects[0].scores.length, 0);
  assert.equal(parsed.assessments.length, 0);
});

test("buildPP5TemplateWorkbook (backup mode) round-trips scores, missing flags, overrides, and 3-aspect assessments", () => {
  const wb = buildPP5TemplateWorkbook({
    mode: "backup",
    academicYear: { year_be: 2569 },
    classroom: { grade_level: "ประถมศึกษาปีที่ 6", room_number: "1" },
    students: [
      {
        seat_no: 1,
        student_code: "5001",
        prefix: "เด็กชาย",
        first_name: "สำรอง",
        last_name: "ข้อมูล",
        status: "active",
      },
    ],
    subjects: [
      {
        subject_code: "ท16101",
        subject_name: "ภาษาไทย6",
        subject_type: "พื้นฐาน",
        hours_per_year: 160,
        ratio_formative: 70,
        ratio_summative: 30,
        indicators: [
          { term: 1, sort_order: 1, title: "ท 1.1", max_score: 20 },
          { term: 2, sort_order: 1, title: "ท 2.1", max_score: 20 },
        ],
        scores: [
          { student_code: "5001", term: 1, sort_order: 1, score: 18, is_missing: false },
          { student_code: "5001", term: 2, sort_order: 1, score: null, is_missing: true },
        ],
        enrollments: [
          {
            student_code: "5001",
            term1_final_score: 14,
            term2_final_score: null,
            term2_final_missing: true,
            override_grade: "ร",
          },
        ],
      },
    ],
    assessments: [
      {
        student_code: "5001",
        characteristics: { "1": 3, "8": 2 },
        reading_writing: { "1": 3, "5": 2 },
        competencies: { comp1: { term1: 44, term2: 46 }, comp5: { term1: 40, term2: 41 } },
      },
    ],
  });

  const arrayBuffer = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  const parsed = parsePP5Workbook(arrayBuffer, "backup.xlsx");

  assert.equal(parsed.warnings.length, 0);
  assert.equal(parsed.subjects[0].scores.length, 2);
  assert.equal(parsed.subjects[0].scores[0].score, 18);
  assert.equal(parsed.subjects[0].scores[1].is_missing, true);
  assert.equal(parsed.subjects[0].enrollments[0].term1_final_score, 14);
  assert.equal(parsed.subjects[0].enrollments[0].term2_final_missing, true);
  assert.equal(parsed.subjects[0].enrollments[0].override_grade, "ร");

  assert.equal(parsed.assessments.length, 1);
  assert.equal(parsed.assessments[0].characteristics["1"], 3);
  assert.equal(parsed.assessments[0].characteristics["8"], 2);
  assert.equal(parsed.assessments[0].reading_writing["5"], 2);
  assert.equal(parsed.assessments[0].competencies.comp1.term2, 46);
  assert.equal(parsed.assessments[0].competencies.comp5.term1, 40);
});
