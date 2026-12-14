-- ==============================================================================
-- Migration: Enterprise Add-ons (Sets 1, 2, 3)
-- 1. Lock Grading Period (academic_years.is_grading_locked)
-- 2. Parent Portal Verification (students.birth_date + lookup_student_parent_report RPC)
-- 3. Remedial Records (remedial_records table for แก้ 0 / ร / มส / มผ)
-- 4. E-Signatures (e_signatures table for transparent PNG signatures)
-- ==============================================================================

-- 1. Lock Grading Period on academic_years
ALTER TABLE pp5.academic_years
  ADD COLUMN IF NOT EXISTS is_grading_locked BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS grading_locked_note TEXT NULL;

-- 2. Optional birth_date on students for Parent Portal verification
ALTER TABLE pp5.students
  ADD COLUMN IF NOT EXISTS birth_date DATE NULL;

-- 3. Remedial Records (บันทึกการซ่อมเสริม แก้ 0 / ร / มส / มผ)
CREATE TABLE IF NOT EXISTS pp5.remedial_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  classroom_id UUID NOT NULL REFERENCES pp5.classrooms(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES pp5.students(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES pp5.subjects(id) ON DELETE CASCADE,
  original_grade TEXT NOT NULL,
  new_grade TEXT NOT NULL,
  remedial_date DATE NOT NULL DEFAULT CURRENT_DATE,
  work_note TEXT NULL,
  recorded_by_name TEXT NOT NULL DEFAULT 'ครูผู้สอน',
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_remedial_classroom ON pp5.remedial_records(classroom_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_remedial_student ON pp5.remedial_records(student_id, created_at DESC);

ALTER TABLE pp5.remedial_records ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated access remedial_records" ON pp5.remedial_records;
CREATE POLICY "Authenticated access remedial_records" ON pp5.remedial_records
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- 4. E-Signatures (ลายเซ็นอิเล็กทรอนิกส์ PNG โปร่งใส)
CREATE TABLE IF NOT EXISTS pp5.e_signatures (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  signer_key TEXT NOT NULL UNIQUE, -- e.g. 'director', 'academic_head', 'classroom:<uuid>:teacher1'
  signer_name TEXT NOT NULL,
  role_label TEXT NOT NULL,
  image_data_url TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE pp5.e_signatures ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public view e_signatures" ON pp5.e_signatures;
CREATE POLICY "Public view e_signatures" ON pp5.e_signatures
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Authenticated manage e_signatures" ON pp5.e_signatures;
CREATE POLICY "Authenticated manage e_signatures" ON pp5.e_signatures
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- 5. Parent Portal Read-Only RPC (สแกน QR / กรอกเลขประจำตัว + วันเกิดหรือนามสกุล)
CREATE OR REPLACE FUNCTION pp5.lookup_student_parent_report(
  p_student_code TEXT,
  p_verify_token TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pp5
AS $$
DECLARE
  v_student RECORD;
  v_classroom RECORD;
  v_year RECORD;
  v_subjects JSONB;
  v_indicators JSONB;
  v_scores JSONB;
  v_enrollments JSONB;
  v_attendance JSONB;
  v_assessment JSONB;
  v_clean_code TEXT := TRIM(COALESCE(p_student_code, ''));
  v_clean_token TEXT := TRIM(COALESCE(p_verify_token, ''));
BEGIN
  IF v_clean_code = '' OR v_clean_token = '' THEN
    RETURN NULL;
  END IF;

  SELECT s.* INTO v_student
  FROM pp5.students s
  JOIN pp5.classrooms c ON c.id = s.classroom_id
  JOIN pp5.academic_years ay ON ay.id = c.academic_year_id
  WHERE TRIM(s.student_code) = v_clean_code
    AND (
      (s.birth_date IS NOT NULL AND s.birth_date::TEXT = v_clean_token)
      OR TRIM(s.last_name) = v_clean_token
    )
  ORDER BY ay.is_active DESC, ay.year_be DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_classroom FROM pp5.classrooms WHERE id = v_student.classroom_id;
  SELECT * INTO v_year FROM pp5.academic_years WHERE id = v_classroom.academic_year_id;

  SELECT COALESCE(jsonb_agg(sub ORDER BY sub.sort_order), '[]'::jsonb)
  INTO v_subjects
  FROM pp5.subjects sub
  WHERE sub.classroom_id = v_student.classroom_id;

  SELECT COALESCE(jsonb_agg(ind ORDER BY ind.sort_order), '[]'::jsonb)
  INTO v_indicators
  FROM pp5.indicators ind
  WHERE ind.subject_id IN (SELECT id FROM pp5.subjects WHERE classroom_id = v_student.classroom_id);

  SELECT COALESCE(jsonb_agg(sc), '[]'::jsonb)
  INTO v_scores
  FROM pp5.student_scores sc
  WHERE sc.student_id = v_student.id;

  SELECT COALESCE(jsonb_agg(en), '[]'::jsonb)
  INTO v_enrollments
  FROM pp5.subject_enrollments en
  WHERE en.student_id = v_student.id;

  SELECT COALESCE(jsonb_agg(att), '[]'::jsonb)
  INTO v_attendance
  FROM pp5.attendance_logs att
  WHERE att.student_id = v_student.id;

  SELECT to_jsonb(ass)
  INTO v_assessment
  FROM pp5.student_assessments ass
  WHERE ass.student_id = v_student.id
  LIMIT 1;

  RETURN jsonb_build_object(
    'academic_year', to_jsonb(v_year),
    'classroom', to_jsonb(v_classroom),
    'student', to_jsonb(v_student),
    'subjects', v_subjects,
    'indicators', v_indicators,
    'scores', v_scores,
    'enrollments', v_enrollments,
    'attendance_logs', v_attendance,
    'assessment', v_assessment
  );
END;
$$;

GRANT EXECUTE ON FUNCTION pp5.lookup_student_parent_report(TEXT, TEXT) TO anon, authenticated;
