-- ==============================================================================
-- Migration: Score Audit Log (ประวัติการแก้ไขคะแนนอัตโนมัติ)
-- สามารถนำไปรันใน Supabase SQL Editor ได้ทันทีโดยไม่กระทบข้อมูลเดิม
-- ==============================================================================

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
