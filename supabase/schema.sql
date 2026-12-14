-- ==============================================================================
-- ระบบบันทึกผลการเรียน ปพ.5 ออนไลน์ ระดับประถมศึกษา (ป.1 - ป.6)
-- โรงเรียนวัดโป่งแรด(ปคุณวิทยาคาร) สพป.จันทบุรี เขต 1
-- File: supabase/schema.sql
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- ------------------------------------------------------------------------------
-- แยก Schema ชื่อ pp5 เพื่อใช้ Supabase Project ร่วมกับ PONGRAD-PLAN ได้โดยไม่ชนกับ public.*
-- หลังรันไฟล์นี้ ให้เปิด Exposed schemas เพิ่ม "pp5" ใน Supabase Dashboard:
-- Project Settings -> API -> Exposed schemas -> เพิ่ม pp5 แล้วกด Save
-- ------------------------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS pp5;
GRANT USAGE ON SCHEMA pp5 TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA pp5 GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA pp5 GRANT ALL ON ROUTINES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA pp5 GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 0. ตารางทำเนียบครูและบุคลากรระดับประถมศึกษา (ป.1-ป.6 + ผู้บริหาร)
-- สำหรับอ้างอิงรายชื่อครูจริงในการผูกบัญชีเข้าใช้งานและเลือกครูประจำชั้น/ครูผู้สอน
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pp5.teachers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  short_name TEXT NOT NULL,
  default_role TEXT NOT NULL CHECK (default_role IN ('admin', 'director', 'academic_head', 'teacher')) DEFAULT 'teacher',
  grade_level TEXT NOT NULL,
  default_subject TEXT,
  display_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ------------------------------------------------------------------------------
-- 1. profiles: ข้อมูลผู้ใช้งานและสิทธิ์ (อ้างอิง auth.users)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pp5.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'director', 'academic_head', 'teacher')) DEFAULT 'teacher',
  email TEXT,
  teacher_id UUID REFERENCES pp5.teachers(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ------------------------------------------------------------------------------
-- 2. academic_years: ข้อมูลปีการศึกษาและข้อมูลพื้นฐานโรงเรียน
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pp5.academic_years (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  year_be INT NOT NULL UNIQUE,
  school_name TEXT NOT NULL,
  district_name TEXT NOT NULL,
  address TEXT NOT NULL,
  director_name TEXT NOT NULL,
  academic_head_name TEXT NOT NULL,
  term1_days INT NOT NULL DEFAULT 100 CHECK (term1_days > 0),
  term2_days INT NOT NULL DEFAULT 100 CHECK (term2_days > 0),
  is_active BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ------------------------------------------------------------------------------
-- 3. classrooms: ข้อมูลห้องเรียน (รองรับ ป.1-ป.6 ไม่จำกัดจำนวนห้อง)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pp5.classrooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  academic_year_id UUID NOT NULL REFERENCES pp5.academic_years(id) ON DELETE CASCADE,
  grade_level TEXT NOT NULL,
  room_number TEXT NOT NULL DEFAULT '1',
  homeroom_teacher_1_name TEXT,
  homeroom_teacher_2_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  UNIQUE (academic_year_id, grade_level, room_number)
);

-- ------------------------------------------------------------------------------
-- 4. students: ข้อมูลนักเรียน (คำนวณเพศอัตโนมัติด้วย GENERATED ALWAYS AS STORED)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pp5.students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  classroom_id UUID NOT NULL REFERENCES pp5.classrooms(id) ON DELETE CASCADE,
  seat_no INT NOT NULL,
  student_code TEXT NOT NULL,
  prefix TEXT NOT NULL CHECK (prefix IN ('เด็กชาย', 'เด็กหญิง', 'นาย', 'นางสาว')),
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  gender TEXT GENERATED ALWAYS AS (
    CASE
      WHEN prefix IN ('เด็กชาย', 'นาย') THEN 'ชาย'
      ELSE 'หญิง'
    END
  ) STORED,
  status TEXT NOT NULL CHECK (status IN ('active', 'transferred', 'dropped')) DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  UNIQUE (classroom_id, student_code)
);

CREATE INDEX IF NOT EXISTS idx_students_classroom_seat ON pp5.students(classroom_id, seat_no);

-- ------------------------------------------------------------------------------
-- 5. subjects: ข้อมูลรายวิชาประจำห้องเรียน
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pp5.subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  classroom_id UUID NOT NULL REFERENCES pp5.classrooms(id) ON DELETE CASCADE,
  subject_code TEXT NOT NULL,
  subject_name TEXT NOT NULL,
  subject_type TEXT NOT NULL CHECK (subject_type IN ('พื้นฐาน', 'เพิ่มเติม', 'กิจกรรม')),
  hours_per_year INT NOT NULL DEFAULT 40 CHECK (hours_per_year >= 0),
  ratio_formative INT NOT NULL DEFAULT 70 CHECK (ratio_formative >= 0 AND ratio_formative <= 100),
  ratio_summative INT NOT NULL DEFAULT 30 CHECK (ratio_summative >= 0 AND ratio_summative <= 100),
  teacher_id UUID NULL REFERENCES pp5.profiles(id) ON DELETE SET NULL,
  teacher_name TEXT NULL,
  sort_order INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  UNIQUE (classroom_id, subject_code)
);

CREATE INDEX IF NOT EXISTS idx_subjects_classroom_sort ON pp5.subjects(classroom_id, sort_order);

-- ------------------------------------------------------------------------------
-- 6. indicators: ตัวชี้วัด / ช่องคะแนนเก็บรายภาคเรียน
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pp5.indicators (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id UUID NOT NULL REFERENCES pp5.subjects(id) ON DELETE CASCADE,
  term INT NOT NULL CHECK (term IN (1, 2)),
  title TEXT NOT NULL,
  indicator_type TEXT NOT NULL CHECK (indicator_type IN ('ระหว่างทาง', 'ปลายทาง')),
  max_score NUMERIC(6,2) NOT NULL DEFAULT 10 CHECK (max_score > 0),
  sort_order INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_indicators_subject_term ON pp5.indicators(subject_id, term, sort_order);

-- ------------------------------------------------------------------------------
-- 7. student_scores: คะแนนเก็บรายตัวชี้วัดของนักเรียน
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pp5.student_scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES pp5.students(id) ON DELETE CASCADE,
  indicator_id UUID NOT NULL REFERENCES pp5.indicators(id) ON DELETE CASCADE,
  score NUMERIC(6,2) NULL,
  is_missing BOOLEAN NOT NULL DEFAULT false, -- แทนค่า -1 ใน Excel เพื่อติด ร
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  UNIQUE (student_id, indicator_id)
);

-- ------------------------------------------------------------------------------
-- 8. subject_enrollments: คะแนนสอบปลายภาค 1/2 และผลการเรียนพิเศษ (ร, มส, ผ, มผ)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pp5.subject_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES pp5.students(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES pp5.subjects(id) ON DELETE CASCADE,
  term1_final_score NUMERIC(6,2) NULL,
  term2_final_score NUMERIC(6,2) NULL,
  term1_final_missing BOOLEAN NOT NULL DEFAULT false,
  term2_final_missing BOOLEAN NOT NULL DEFAULT false,
  override_grade TEXT NULL CHECK (override_grade IS NULL OR override_grade IN ('ร', 'มส', 'ผ', 'มผ')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  UNIQUE (student_id, subject_id)
);

-- ------------------------------------------------------------------------------
-- 9. attendance_logs: บันทึกเวลาเรียนรายวัน (ป = ป่วย, ล = ลา, ข = ขาด)
-- (วันเรียนปกติที่ไม่พบใน log นับเป็นมาเรียนตามจำนวนวันเรียนเต็มของภาคเรียน)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pp5.attendance_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES pp5.students(id) ON DELETE CASCADE,
  term INT NOT NULL CHECK (term IN (1, 2)),
  log_date DATE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('ป', 'ล', 'ข')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  UNIQUE (student_id, log_date)
);

CREATE INDEX IF NOT EXISTS idx_attendance_student_term ON pp5.attendance_logs(student_id, term);

-- ------------------------------------------------------------------------------
-- 10. student_assessments: การประเมิน 3 ด้าน (คุณลักษณะ 8 ข้อ, อ่านคิดเขียน 5 ข้อ, สมรรถนะ 5 ด้าน)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pp5.student_assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL UNIQUE REFERENCES pp5.students(id) ON DELETE CASCADE,
  characteristics JSONB NOT NULL DEFAULT '{}'::jsonb, -- 8 ข้อ เต็มข้อละ 3
  reading_writing JSONB NOT NULL DEFAULT '{}'::jsonb, -- 5 ข้อ เต็มข้อละ 3
  competencies JSONB NOT NULL DEFAULT '{}'::jsonb,    -- 5 ด้าน แยก term1/term2 เต็มด้านละ 100
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ==============================================================================
-- Triggers: Auto-Confirm Email & Auto-Create Profile (เหมือนระบบ PONGRAD-PLAN)
-- ==============================================================================

CREATE OR REPLACE FUNCTION pp5.auto_confirm_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = auth, pp5
AS $$
BEGIN
  IF NEW.email_confirmed_at IS NULL THEN
    NEW.email_confirmed_at := timezone('utc'::text, now());
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS pp5_on_auth_user_auto_confirm ON auth.users;
CREATE TRIGGER pp5_on_auth_user_auto_confirm
  BEFORE INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION pp5.auto_confirm_user();

CREATE OR REPLACE FUNCTION pp5.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pp5
AS $$
DECLARE
  v_teacher_id UUID := NULL;
  v_role TEXT := 'teacher';
  v_full_name TEXT;
BEGIN
  v_full_name := COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''), NEW.email, 'ผู้ใช้งาน');

  IF (NEW.raw_user_meta_data->>'teacher_id') IS NOT NULL
     AND (NEW.raw_user_meta_data->>'teacher_id') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    v_teacher_id := (NEW.raw_user_meta_data->>'teacher_id')::UUID;
  ELSE
    SELECT id INTO v_teacher_id FROM pp5.teachers WHERE name = (NEW.raw_user_meta_data->>'teacher_name') LIMIT 1;
  END IF;

  IF v_teacher_id IS NOT NULL THEN
    SELECT default_role, name INTO v_role, v_full_name
    FROM pp5.teachers
    WHERE id = v_teacher_id;
  ELSIF (NEW.raw_user_meta_data->>'role') IN ('admin', 'director', 'academic_head', 'teacher') THEN
    v_role := NEW.raw_user_meta_data->>'role';
  END IF;

  INSERT INTO pp5.profiles (id, full_name, role, email, teacher_id)
  VALUES (NEW.id, v_full_name, COALESCE(v_role, 'teacher'), NEW.email, v_teacher_id)
  ON CONFLICT (id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    email = COALESCE(EXCLUDED.email, pp5.profiles.email),
    teacher_id = COALESCE(EXCLUDED.teacher_id, pp5.profiles.teacher_id);

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS pp5_on_auth_user_created ON auth.users;
CREATE TRIGGER pp5_on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION pp5.handle_new_user();

-- Function รีเซ็ตรหัสผ่านด่วนสำหรับครูในโรงเรียน
CREATE OR REPLACE FUNCTION pp5.reset_teacher_password(
  p_email TEXT,
  p_teacher_id UUID,
  p_new_password TEXT
)
RETURNS BOOLEAN AS $$
DECLARE
  v_user_id UUID;
BEGIN
  IF char_length(p_new_password) < 6 THEN
    RAISE EXCEPTION 'รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร';
  END IF;

  SELECT u.id INTO v_user_id
  FROM auth.users u
  LEFT JOIN pp5.profiles p ON p.id = u.id
  WHERE lower(u.email) = lower(trim(p_email))
    AND (
      p.teacher_id = p_teacher_id
      OR (u.raw_user_meta_data->>'teacher_id') = p_teacher_id::text
    )
  LIMIT 1;

  IF v_user_id IS NULL THEN
    RETURN FALSE;
  END IF;

  UPDATE auth.users
  SET encrypted_password = extensions.crypt(p_new_password, extensions.gen_salt('bf')),
      email_confirmed_at = COALESCE(email_confirmed_at, NOW()),
      updated_at = NOW()
  WHERE id = v_user_id;

  RETURN TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION pp5.reset_teacher_password(TEXT, UUID, TEXT) TO anon, authenticated;

-- ==============================================================================
-- Row Level Security (RLS) Policies
-- ==============================================================================

ALTER TABLE pp5.teachers ENABLE ROW LEVEL SECURITY;
ALTER TABLE pp5.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE pp5.academic_years ENABLE ROW LEVEL SECURITY;
ALTER TABLE pp5.classrooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE pp5.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE pp5.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE pp5.indicators ENABLE ROW LEVEL SECURITY;
ALTER TABLE pp5.student_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE pp5.subject_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE pp5.attendance_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE pp5.student_assessments ENABLE ROW LEVEL SECURITY;

-- Public read on teachers, profiles (for signup check), and academic_years (for header branding)
DROP POLICY IF EXISTS "Public view teachers" ON pp5.teachers;
CREATE POLICY "Public view teachers" ON pp5.teachers FOR SELECT USING (true);

DROP POLICY IF EXISTS "Authenticated manage teachers" ON pp5.teachers;
CREATE POLICY "Authenticated manage teachers" ON pp5.teachers
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public view profiles" ON pp5.profiles;
CREATE POLICY "Public view profiles" ON pp5.profiles FOR SELECT USING (true);

DROP POLICY IF EXISTS "Users update own or admin profile" ON pp5.profiles;
CREATE POLICY "Users update own or admin profile" ON pp5.profiles
  FOR ALL TO authenticated
  USING (
    auth.uid() = id OR
    EXISTS (SELECT 1 FROM pp5.profiles p WHERE p.id = auth.uid() AND p.role IN ('admin', 'director', 'academic_head'))
  )
  WITH CHECK (
    auth.uid() = id OR
    EXISTS (SELECT 1 FROM pp5.profiles p WHERE p.id = auth.uid() AND p.role IN ('admin', 'director', 'academic_head'))
  );

DROP POLICY IF EXISTS "Public view academic_years" ON pp5.academic_years;
CREATE POLICY "Public view academic_years" ON pp5.academic_years FOR SELECT USING (true);

DROP POLICY IF EXISTS "Authenticated manage academic_years" ON pp5.academic_years;
CREATE POLICY "Authenticated manage academic_years" ON pp5.academic_years
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated access classrooms" ON pp5.classrooms;
CREATE POLICY "Authenticated access classrooms" ON pp5.classrooms
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public view classrooms" ON pp5.classrooms;
CREATE POLICY "Public view classrooms" ON pp5.classrooms FOR SELECT USING (true);

DROP POLICY IF EXISTS "Authenticated access students" ON pp5.students;
CREATE POLICY "Authenticated access students" ON pp5.students
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated access subjects" ON pp5.subjects;
CREATE POLICY "Authenticated access subjects" ON pp5.subjects
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public view subjects" ON pp5.subjects;
CREATE POLICY "Public view subjects" ON pp5.subjects FOR SELECT USING (true);

DROP POLICY IF EXISTS "Authenticated access indicators" ON pp5.indicators;
CREATE POLICY "Authenticated access indicators" ON pp5.indicators
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated access student_scores" ON pp5.student_scores;
CREATE POLICY "Authenticated access student_scores" ON pp5.student_scores
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated access subject_enrollments" ON pp5.subject_enrollments;
CREATE POLICY "Authenticated access subject_enrollments" ON pp5.subject_enrollments
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated access attendance_logs" ON pp5.attendance_logs;
CREATE POLICY "Authenticated access attendance_logs" ON pp5.attendance_logs
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated access student_assessments" ON pp5.student_assessments;
CREATE POLICY "Authenticated access student_assessments" ON pp5.student_assessments
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 11. score_audit_logs: ประวัติการแก้ไขคะแนนอัตโนมัติ (Audit Log)
-- บันทึกอัตโนมัติผ่าน PostgreSQL Trigger ทุกครั้งที่มีการเพิ่ม/แก้ไข/ลบคะแนน
-- ห้ามแก้ไขหรือลบประวัติย้อนหลัง (Append-only via SECURITY DEFINER triggers)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pp5.score_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  classroom_id UUID NULL REFERENCES pp5.classrooms(id) ON DELETE SET NULL,
  student_id UUID NULL REFERENCES pp5.students(id) ON DELETE SET NULL,
  student_name TEXT NOT NULL DEFAULT '-',
  subject_id UUID NULL REFERENCES pp5.subjects(id) ON DELETE SET NULL,
  subject_label TEXT NOT NULL DEFAULT '-',
  indicator_id UUID NULL REFERENCES pp5.indicators(id) ON DELETE SET NULL,
  field_label TEXT NOT NULL,
  action_type TEXT NOT NULL CHECK (action_type IN ('INSERT', 'UPDATE', 'DELETE')),
  old_value TEXT NULL,
  new_value TEXT NULL,
  actor_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL DEFAULT 'ระบบ / ไม่ระบุผู้แก้ไข',
  actor_role TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON pp5.score_audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_classroom ON pp5.score_audit_logs(classroom_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_student ON pp5.score_audit_logs(student_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_subject ON pp5.score_audit_logs(subject_id, created_at DESC);

ALTER TABLE pp5.score_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated view score_audit_logs" ON pp5.score_audit_logs;
CREATE POLICY "Authenticated view score_audit_logs" ON pp5.score_audit_logs
  FOR SELECT TO authenticated USING (true);

-- Trigger Function: บันทึกประวัติเมื่อมีการเปลี่ยนแปลง student_scores
CREATE OR REPLACE FUNCTION pp5.log_student_score_audit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pp5
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_actor_name TEXT := 'ระบบ / ไม่ระบุผู้แก้ไข';
  v_actor_role TEXT := NULL;
  v_student_id UUID;
  v_indicator_id UUID;
  v_classroom_id UUID;
  v_student_name TEXT := '-';
  v_subject_id UUID;
  v_subject_label TEXT := '-';
  v_field_label TEXT := 'คะแนนเก็บ';
  v_old_val TEXT := NULL;
  v_new_val TEXT := NULL;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.score IS NOT DISTINCT FROM NEW.score
       AND OLD.is_missing IS NOT DISTINCT FROM NEW.is_missing THEN
      RETURN NEW;
    END IF;
  END IF;

  IF v_uid IS NOT NULL THEN
    SELECT COALESCE(NULLIF(TRIM(full_name), ''), email, 'ผู้ใช้งาน'), role
    INTO v_actor_name, v_actor_role
    FROM pp5.profiles
    WHERE id = v_uid
    LIMIT 1;
  END IF;

  v_student_id := COALESCE(NEW.student_id, OLD.student_id);
  v_indicator_id := COALESCE(NEW.indicator_id, OLD.indicator_id);

  SELECT classroom_id, CONCAT(prefix, first_name, ' ', last_name)
  INTO v_classroom_id, v_student_name
  FROM pp5.students
  WHERE id = v_student_id
  LIMIT 1;

  SELECT i.subject_id,
         CONCAT(s.subject_code, ' ', s.subject_name),
         CONCAT(i.title, ' (ท.', i.term, ')')
  INTO v_subject_id, v_subject_label, v_field_label
  FROM pp5.indicators i
  JOIN pp5.subjects s ON s.id = i.subject_id
  WHERE i.id = v_indicator_id
  LIMIT 1;

  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    v_old_val := CASE
      WHEN OLD.is_missing THEN 'ร (ขาดส่ง)'
      WHEN OLD.score IS NOT NULL THEN TRIM(TRAILING '.' FROM TRIM(TRAILING '0' FROM OLD.score::TEXT))
      ELSE NULL
    END;
  END IF;

  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    v_new_val := CASE
      WHEN NEW.is_missing THEN 'ร (ขาดส่ง)'
      WHEN NEW.score IS NOT NULL THEN TRIM(TRAILING '.' FROM TRIM(TRAILING '0' FROM NEW.score::TEXT))
      ELSE NULL
    END;
  END IF;

  IF TG_OP = 'INSERT' AND v_new_val IS NULL THEN
    RETURN NEW;
  END IF;

  INSERT INTO pp5.score_audit_logs (
    classroom_id, student_id, student_name,
    subject_id, subject_label, indicator_id, field_label,
    action_type, old_value, new_value,
    actor_id, actor_name, actor_role
  ) VALUES (
    v_classroom_id, v_student_id, COALESCE(v_student_name, '-'),
    v_subject_id, COALESCE(v_subject_label, '-'), v_indicator_id, COALESCE(v_field_label, 'คะแนนเก็บ'),
    TG_OP, v_old_val, v_new_val,
    v_uid, COALESCE(v_actor_name, 'ระบบ / ไม่ระบุผู้แก้ไข'), v_actor_role
  );

  RETURN COALESCE(NEW, OLD);
EXCEPTION WHEN OTHERS THEN
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_student_scores ON pp5.student_scores;
CREATE TRIGGER trg_audit_student_scores
  AFTER INSERT OR UPDATE OR DELETE ON pp5.student_scores
  FOR EACH ROW EXECUTE FUNCTION pp5.log_student_score_audit();

-- Trigger Function: บันทึกประวัติเมื่อมีการเปลี่ยนแปลงคะแนนปลายภาค/เกรดพิเศษ (subject_enrollments)
CREATE OR REPLACE FUNCTION pp5.log_subject_enrollment_audit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pp5
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_actor_name TEXT := 'ระบบ / ไม่ระบุผู้แก้ไข';
  v_actor_role TEXT := NULL;
  v_student_id UUID;
  v_subject_id UUID;
  v_classroom_id UUID;
  v_student_name TEXT := '-';
  v_subject_label TEXT := '-';
  v_old_f1 TEXT := NULL;
  v_new_f1 TEXT := NULL;
  v_old_f2 TEXT := NULL;
  v_new_f2 TEXT := NULL;
  v_old_ov TEXT := NULL;
  v_new_ov TEXT := NULL;
BEGIN
  IF v_uid IS NOT NULL THEN
    SELECT COALESCE(NULLIF(TRIM(full_name), ''), email, 'ผู้ใช้งาน'), role
    INTO v_actor_name, v_actor_role
    FROM pp5.profiles
    WHERE id = v_uid
    LIMIT 1;
  END IF;

  v_student_id := COALESCE(NEW.student_id, OLD.student_id);
  v_subject_id := COALESCE(NEW.subject_id, OLD.subject_id);

  SELECT classroom_id, CONCAT(prefix, first_name, ' ', last_name)
  INTO v_classroom_id, v_student_name
  FROM pp5.students
  WHERE id = v_student_id
  LIMIT 1;

  SELECT CONCAT(subject_code, ' ', subject_name)
  INTO v_subject_label
  FROM pp5.subjects
  WHERE id = v_subject_id
  LIMIT 1;

  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    v_old_f1 := CASE WHEN OLD.term1_final_missing THEN 'ร (ขาดสอบ)' WHEN OLD.term1_final_score IS NOT NULL THEN TRIM(TRAILING '.' FROM TRIM(TRAILING '0' FROM OLD.term1_final_score::TEXT)) ELSE NULL END;
    v_old_f2 := CASE WHEN OLD.term2_final_missing THEN 'ร (ขาดสอบ)' WHEN OLD.term2_final_score IS NOT NULL THEN TRIM(TRAILING '.' FROM TRIM(TRAILING '0' FROM OLD.term2_final_score::TEXT)) ELSE NULL END;
    v_old_ov := OLD.override_grade;
  END IF;

  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    v_new_f1 := CASE WHEN NEW.term1_final_missing THEN 'ร (ขาดสอบ)' WHEN NEW.term1_final_score IS NOT NULL THEN TRIM(TRAILING '.' FROM TRIM(TRAILING '0' FROM NEW.term1_final_score::TEXT)) ELSE NULL END;
    v_new_f2 := CASE WHEN NEW.term2_final_missing THEN 'ร (ขาดสอบ)' WHEN NEW.term2_final_score IS NOT NULL THEN TRIM(TRAILING '.' FROM TRIM(TRAILING '0' FROM NEW.term2_final_score::TEXT)) ELSE NULL END;
    v_new_ov := NEW.override_grade;
  END IF;

  IF v_old_f1 IS DISTINCT FROM v_new_f1 THEN
    INSERT INTO pp5.score_audit_logs (
      classroom_id, student_id, student_name, subject_id, subject_label, field_label,
      action_type, old_value, new_value, actor_id, actor_name, actor_role
    ) VALUES (
      v_classroom_id, v_student_id, COALESCE(v_student_name, '-'), v_subject_id, COALESCE(v_subject_label, '-'), 'สอบปลายภาค 1',
      TG_OP, v_old_f1, v_new_f1, v_uid, COALESCE(v_actor_name, 'ระบบ / ไม่ระบุผู้แก้ไข'), v_actor_role
    );
  END IF;

  IF v_old_f2 IS DISTINCT FROM v_new_f2 THEN
    INSERT INTO pp5.score_audit_logs (
      classroom_id, student_id, student_name, subject_id, subject_label, field_label,
      action_type, old_value, new_value, actor_id, actor_name, actor_role
    ) VALUES (
      v_classroom_id, v_student_id, COALESCE(v_student_name, '-'), v_subject_id, COALESCE(v_subject_label, '-'), 'สอบปลายภาค 2',
      TG_OP, v_old_f2, v_new_f2, v_uid, COALESCE(v_actor_name, 'ระบบ / ไม่ระบุผู้แก้ไข'), v_actor_role
    );
  END IF;

  IF v_old_ov IS DISTINCT FROM v_new_ov THEN
    INSERT INTO pp5.score_audit_logs (
      classroom_id, student_id, student_name, subject_id, subject_label, field_label,
      action_type, old_value, new_value, actor_id, actor_name, actor_role
    ) VALUES (
      v_classroom_id, v_student_id, COALESCE(v_student_name, '-'), v_subject_id, COALESCE(v_subject_label, '-'), 'เกรดพิเศษ (ร/มส/ผ/มผ)',
      TG_OP, v_old_ov, v_new_ov, v_uid, COALESCE(v_actor_name, 'ระบบ / ไม่ระบุผู้แก้ไข'), v_actor_role
    );
  END IF;

  RETURN COALESCE(NEW, OLD);
EXCEPTION WHEN OTHERS THEN
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_subject_enrollments ON pp5.subject_enrollments;
CREATE TRIGGER trg_audit_subject_enrollments
  AFTER INSERT OR UPDATE OR DELETE ON pp5.subject_enrollments
  FOR EACH ROW EXECUTE FUNCTION pp5.log_subject_enrollment_audit();


-- ------------------------------------------------------------------------------
-- 12. Enterprise Add-ons: Lock Grading Period, Remedial Records, E-Signatures, Parent Portal RPC
-- ------------------------------------------------------------------------------
ALTER TABLE pp5.academic_years
  ADD COLUMN IF NOT EXISTS is_grading_locked BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS grading_locked_note TEXT NULL;

ALTER TABLE pp5.students
  ADD COLUMN IF NOT EXISTS birth_date DATE NULL;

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

CREATE TABLE IF NOT EXISTS pp5.e_signatures (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  signer_key TEXT NOT NULL UNIQUE,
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


-- Ensure all tables, routines, and sequences in schema pp5 are accessible via PostgREST API (enforced by RLS)
GRANT USAGE ON SCHEMA pp5 TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA pp5 TO anon, authenticated, service_role;
GRANT ALL ON ALL ROUTINES IN SCHEMA pp5 TO anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA pp5 TO anon, authenticated, service_role;


-- ------------------------------------------------------------------------------
-- 13. school_calendar_days: ปฏิทินวันหยุดพิเศษ / วันเรียนชดเชย / วันกิจกรรม
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pp5.school_calendar_days (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  academic_year_id UUID NOT NULL REFERENCES pp5.academic_years(id) ON DELETE CASCADE,
  event_date DATE NOT NULL,
  day_type TEXT NOT NULL CHECK (day_type IN ('holiday', 'makeup', 'activity')),
  title TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  UNIQUE (academic_year_id, event_date)
);

CREATE INDEX IF NOT EXISTS idx_calendar_year_date ON pp5.school_calendar_days(academic_year_id, event_date);

ALTER TABLE pp5.school_calendar_days ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public view school_calendar_days" ON pp5.school_calendar_days;
CREATE POLICY "Public view school_calendar_days" ON pp5.school_calendar_days
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Authenticated manage school_calendar_days" ON pp5.school_calendar_days;
CREATE POLICY "Authenticated manage school_calendar_days" ON pp5.school_calendar_days
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

GRANT ALL ON pp5.school_calendar_days TO anon, authenticated, service_role;
