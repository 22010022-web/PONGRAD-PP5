import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  calculateTermMaxScores,
  calculateScaledFormativeScore,
  calculateTermResult,
  mapScoreToEightLevelGrade,
  resolveSubjectGrade,
  calculateSubjectGrade,
  calculateWeightedGPA,
  calculateAttendanceSummary,
  mapPercentToAssessmentLevel,
  calculateCharacteristicsAssessment,
  calculateReadingWritingAssessment,
  calculateCompetenciesAssessment,
  calculateCompetitionRanks,
  type GradingIndicatorInput,
} from "./grading.ts";

describe("PP.5 Core Grading Engine (lib/grading.ts)", () => {
  it("scales per-term max scores to 50 points accurately (70:30, 80:20, 90:10)", () => {
    assert.deepEqual(calculateTermMaxScores(70), {
      formativeMax: 35,
      summativeMax: 15,
    });
    assert.deepEqual(calculateTermMaxScores(80), {
      formativeMax: 40,
      summativeMax: 10,
    });
    assert.deepEqual(calculateTermMaxScores(90), {
      formativeMax: 45,
      summativeMax: 5,
    });
  });

  it("returns 0 formativeScore when sumIndicatorMax is 0 and rounds accurately otherwise", () => {
    assert.equal(calculateScaledFormativeScore(0, 0, 35), 0);
    // (30 / 40) * 35 = 26.25 -> 26
    assert.equal(calculateScaledFormativeScore(30, 40, 35), 26);
    // (31 / 40) * 35 = 27.125 -> 27
    assert.equal(calculateScaledFormativeScore(31, 40, 35), 27);
    // (35 / 40) * 35 = 30.625 -> 31
    assert.equal(calculateScaledFormativeScore(35, 40, 35), 31);
  });

  it("ignores is_missing = true (and -1 sentinel) without adding or subtracting points", () => {
    const indicators: GradingIndicatorInput[] = [
      { id: "ind1", term: 1, max_score: 10 },
      { id: "ind2", term: 1, max_score: 10 },
    ];

    const res = calculateTermResult({
      term: 1,
      ratioFormative: 80, // formativeMax = 40, summativeMax = 10
      indicators,
      scores: [
        { indicator_id: "ind1", score: 10, is_missing: false },
        { indicator_id: "ind2", score: -1, is_missing: true },
      ],
      finalScore: 8,
      finalMissing: false,
    });

    // ind1 = 10, ind2 skipped -> sumIndicatorScores = 10 / 20 -> (10/20)*40 = 20
    assert.equal(res.sumIndicatorScores, 10);
    assert.equal(res.sumIndicatorMax, 20);
    assert.equal(res.formativeScore, 20);
    assert.equal(res.finalScore, 8);
    assert.equal(res.termTotal, 28);
    assert.equal(res.hasMissing, true);
  });

  it("maps all 8 grade boundaries accurately to Excel PP.5 thresholds", () => {
    assert.equal(mapScoreToEightLevelGrade(0), "0");
    assert.equal(mapScoreToEightLevelGrade(49.49), "0");
    assert.equal(mapScoreToEightLevelGrade(49.5), "1");
    assert.equal(mapScoreToEightLevelGrade(54.49), "1");
    assert.equal(mapScoreToEightLevelGrade(54.5), "1.5");
    assert.equal(mapScoreToEightLevelGrade(59.49), "1.5");
    assert.equal(mapScoreToEightLevelGrade(59.5), "2");
    assert.equal(mapScoreToEightLevelGrade(64.49), "2");
    assert.equal(mapScoreToEightLevelGrade(64.5), "2.5");
    assert.equal(mapScoreToEightLevelGrade(69.49), "2.5");
    assert.equal(mapScoreToEightLevelGrade(69.5), "3");
    assert.equal(mapScoreToEightLevelGrade(74.49), "3");
    assert.equal(mapScoreToEightLevelGrade(74.5), "3.5");
    assert.equal(mapScoreToEightLevelGrade(79.49), "3.5");
    assert.equal(mapScoreToEightLevelGrade(79.5), "4");
    assert.equal(mapScoreToEightLevelGrade(100), "4");
  });

  it("enforces exact Precedence Order (1: status -> 2: override -> 3: missing -> 4: activity -> 5: 8-level)", () => {
    // 1. Transferred / Dropped student -> "-" even if override or missing exists
    assert.equal(
      resolveSubjectGrade({
        studentStatus: "transferred",
        overrideGrade: "มส",
        hasAnyMissing: true,
        subjectType: "พื้นฐาน",
        score: 90,
      }),
      "-"
    );
    assert.equal(
      resolveSubjectGrade({
        studentStatus: "dropped",
        overrideGrade: null,
        hasAnyMissing: false,
        subjectType: "กิจกรรม",
        score: 90,
      }),
      "-"
    );

    // 2. override_grade overrides missing ("ร") and score
    assert.equal(
      resolveSubjectGrade({
        studentStatus: "active",
        overrideGrade: "มส",
        hasAnyMissing: true,
        subjectType: "พื้นฐาน",
        score: 88,
      }),
      "มส"
    );
    assert.equal(
      resolveSubjectGrade({
        studentStatus: "active",
        overrideGrade: "ผ",
        hasAnyMissing: true,
        subjectType: "กิจกรรม",
        score: 20,
      }),
      "ผ"
    );

    // 3. Missing indicator or missing final -> "ร"
    assert.equal(
      resolveSubjectGrade({
        studentStatus: "active",
        overrideGrade: null,
        hasAnyMissing: true,
        subjectType: "พื้นฐาน",
        score: 85,
      }),
      "ร"
    );

    // 4. Activity subject -> >= 50 "ผ", < 50 "มผ"
    assert.equal(
      resolveSubjectGrade({
        studentStatus: "active",
        overrideGrade: null,
        hasAnyMissing: false,
        subjectType: "กิจกรรม",
        score: 50,
      }),
      "ผ"
    );
    assert.equal(
      resolveSubjectGrade({
        studentStatus: "active",
        overrideGrade: null,
        hasAnyMissing: false,
        subjectType: "กิจกรรม",
        score: 49,
      }),
      "มผ"
    );

    // 5. Basic / Additional subject -> 8-level grade
    assert.equal(
      resolveSubjectGrade({
        studentStatus: "active",
        overrideGrade: null,
        hasAnyMissing: false,
        subjectType: "พื้นฐาน",
        score: 75,
      }),
      "3.5"
    );
  });

  it("calculates full-year subject score (term1 + term2) and grade end-to-end", () => {
    const indicators: GradingIndicatorInput[] = [
      { id: "t1-1", term: 1, max_score: 20 },
      { id: "t1-2", term: 1, max_score: 15 },
      { id: "t2-1", term: 2, max_score: 35 },
    ];

    const result = calculateSubjectGrade({
      studentStatus: "active",
      subject: {
        subject_type: "พื้นฐาน",
        hours_per_year: 160,
        ratio_formative: 70,
        ratio_summative: 30,
      },
      indicators,
      scores: [
        { indicator_id: "t1-1", score: 18, is_missing: false },
        { indicator_id: "t1-2", score: 12, is_missing: false },
        { indicator_id: "t2-1", score: 28, is_missing: false },
      ],
      enrollment: {
        term1_final_score: 12,
        term2_final_score: 13,
        term1_final_missing: false,
        term2_final_missing: false,
        override_grade: null,
      },
    });

    // Term 1: (30/35)*35 = 30 + 12 = 42
    // Term 2: (28/35)*35 = 28 + 13 = 41
    // Year total: 83 -> Grade "4"
    assert.equal(result.term1.termTotal, 42);
    assert.equal(result.term2.termTotal, 41);
    assert.equal(result.yearTotal, 83);
    assert.equal(result.grade, "4");
    assert.equal(result.numericGrade, 4);
  });

  it("grades from the ROUNDED year total like Excel (79.5 -> 80 -> 4, 79.4 -> 79 -> 3.5)", () => {
    const indicators: GradingIndicatorInput[] = [
      { id: "a", term: 1, max_score: 35 },
      { id: "b", term: 2, max_score: 35 },
    ];
    const run = (t2Final: number) =>
      calculateSubjectGrade({
        studentStatus: "active",
        subject: { subject_type: "พื้นฐาน", hours_per_year: 80, ratio_formative: 70 },
        indicators,
        scores: [
          { indicator_id: "a", score: 30, is_missing: false },
          { indicator_id: "b", score: 30, is_missing: false },
        ],
        enrollment: {
          term1_final_score: 10,
          term2_final_score: t2Final,
          term1_final_missing: false,
          term2_final_missing: false,
          override_grade: null,
        },
      });
    // 30 + 10 + 30 + 9.5 = 79.5 -> 80 -> "4"
    const hi = run(9.5);
    assert.equal(hi.yearTotal, 80);
    assert.equal(hi.grade, "4");
    // 30 + 10 + 30 + 9.4 = 79.4 -> 79 -> "3.5"
    const lo = run(9.4);
    assert.equal(lo.yearTotal, 79);
    assert.equal(lo.grade, "3.5");
  });

  it("calculates weighted GPA by hours_per_year and excludes ผ/มผ/ร/มส/-", () => {
    const gpa = calculateWeightedGPA([
      { grade: "4", hours_per_year: 160 }, // 640
      { grade: "3.5", hours_per_year: 160 }, // 560
      { grade: "3", hours_per_year: 120 }, // 360
      { grade: "2.5", hours_per_year: 80 }, // 200
      { grade: "ผ", hours_per_year: 40 }, // excluded (activity)
      { grade: "มผ", hours_per_year: 40 }, // excluded (activity)
      { grade: "ร", hours_per_year: 40 }, // excluded
      { grade: "มส", hours_per_year: 40 }, // excluded
      { grade: "-", hours_per_year: 40 }, // excluded
    ]);

    // Sum(grade * hours) = 640 + 560 + 360 + 200 = 1760
    // Sum(hours) = 160 + 160 + 120 + 80 = 520
    // 1760 / 520 = 3.384615... -> 3.38
    assert.equal(gpa, 3.38);
    assert.equal(
      calculateWeightedGPA([
        { grade: "ผ", hours_per_year: 40 },
        { grade: "ร", hours_per_year: 80 },
      ]),
      0
    );
  });

  it("calculates yearly attendance summary and <80% MS risk alert", () => {
    const ok = calculateAttendanceSummary({
      term1Days: 100,
      term2Days: 100,
      sickCount: 5,
      leaveCount: 3,
      absentCount: 2,
    });
    assert.equal(ok.totalDays, 200);
    assert.equal(ok.attendedDays, 190);
    assert.equal(ok.percentage, 95);
    assert.equal(ok.isRiskMs, false);

    const risk = calculateAttendanceSummary({
      term1Days: 100,
      term2Days: 100,
      sickCount: 15,
      leaveCount: 10,
      absentCount: 16,
    });
    assert.equal(risk.attendedDays, 159);
    assert.equal(risk.percentage, 79.5);
    assert.equal(risk.isRiskMs, true);
  });

  it("maps 4-level assessment boundaries accurately and returns '-' for inactive students", () => {
    assert.equal(mapPercentToAssessmentLevel(0).code, "0");
    assert.equal(mapPercentToAssessmentLevel(49.49).code, "0");
    assert.equal(mapPercentToAssessmentLevel(49.5).code, "1");
    assert.equal(mapPercentToAssessmentLevel(64.49).code, "1");
    assert.equal(mapPercentToAssessmentLevel(64.5).code, "2");
    assert.equal(mapPercentToAssessmentLevel(79.49).code, "2");
    assert.equal(mapPercentToAssessmentLevel(79.5).code, "3");
    assert.equal(mapPercentToAssessmentLevel(100).code, "3");

    assert.equal(mapPercentToAssessmentLevel(95, "transferred").code, "-");
    assert.equal(mapPercentToAssessmentLevel(95, "dropped").code, "-");
  });

  it("calculates characteristics (8x3=24), reading/writing (3 sub-aspects + overall), and competencies (5x100)", () => {
    const ch = calculateCharacteristicsAssessment({
      c1: 3, c2: 3, c3: 3, c4: 3, c5: 2, c6: 2, c7: 2, c8: 2, // 20/24 = 83.33% -> 83 -> 3
    });
    assert.equal(ch.totalScore, 20);
    assert.equal(ch.percent, 83);
    assert.equal(ch.code, "3");

    const rw = calculateReadingWritingAssessment({
      r1: 3, r2: 3, // reading: 6/6 = 100% -> 3
      r3: 2, r4: 2, // thinking: 4/6 = 66.67% -> 67% -> 2
      r5: 1, // writing: 1/3 = 33.33% -> 33% -> 0
    });
    assert.equal(rw.reading.code, "3");
    assert.equal(rw.thinking.code, "2");
    assert.equal(rw.writing.code, "0");
    assert.equal(rw.totalScore, 11); // 11/15 = 73.33% -> 73% -> 2
    assert.equal(rw.overall.code, "2");

    const comp = calculateCompetenciesAssessment({
      comp1: { term1: 40, term2: 40 }, // 80
      comp2: { term1: 45, term2: 45 }, // 90
      comp3: { term1: 35, term2: 45 }, // 80
      comp4: { term1: 40, term2: 40 }, // 80
      comp5: { term1: 35, term2: 35 }, // 70
    }); // avg = 400 / 5 = 80 -> 3
    assert.equal(comp.aspectTotals.comp2, 90);
    assert.equal(comp.overall.percent, 80);
    assert.equal(comp.overall.code, "3");
  });

  it("computes competition ranking with ties and null handling", () => {
    const ranks = calculateCompetitionRanks([
      { id: "a", value: 3.85 },
      { id: "b", value: 4.0 },
      { id: "c", value: 3.85 },
      { id: "d", value: 3.2 },
      { id: "e", value: null },
    ]);
    assert.deepEqual(ranks, {
      b: 1,
      a: 2,
      c: 2,
      d: 4,
      e: null,
    });
  });
});
