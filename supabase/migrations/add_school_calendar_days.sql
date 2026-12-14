-- ==============================================================================
-- Migration: School Calendar (ปฏิทินวันหยุดพิเศษ & วันเรียนชดเชย)
-- รันใน Supabase SQL Editor เพื่อเปิดใช้งานปฏิทินกลางของโรงเรียน (Schema: pp5)
-- ==============================================================================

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
