# ระบบบันทึกผลการเรียน ปพ.5 ออนไลน์ (ระดับประถมศึกษา ป.1–ป.6)
**โรงเรียนวัดโป่งแรด(ปคุณวิทยาคาร)** · สำนักงานเขตพื้นที่การศึกษาประถมศึกษาจันทบุรี เขต 1

พัฒนาด้วย **Next.js 15 (App Router, TypeScript)**, **Tailwind CSS (Glassmorphism Emerald-Sapphire Theme)** และ **Supabase (`@supabase/ssr`, PostgreSQL + Auth)** พร้อม Deploy บน **Vercel**

## โครงสร้างไฟล์ฐานข้อมูล
- `supabase/schema.sql` — โครงสร้างตาราง PostgreSQL ครบทั้ง 10 ตารางหลัก (`profiles`, `academic_years`, `classrooms`, `students` พร้อม Generated Column คำนวณเพศอัตโนมัติ, `subjects`, `indicators`, `student_scores`, `subject_enrollments`, `attendance_logs`, `student_assessments`), ตารางทำเนียบครู `teachers` (เฉพาะระดับประถมศึกษา ป.1–ป.6 และผู้บริหาร), Trigger Auto-Confirm อีเมล และ Row Level Security (RLS)
- `supabase/seed.sql` — ข้อมูลเริ่มต้นปีการศึกษา 2569 ของโรงเรียนวัดโป่งแรด(ปคุณวิทยาคาร), รายชื่อผู้บริหารและครูประจำชั้น ป.1–ป.6, นักเรียนตัวอย่าง ป.6/1 และรายวิชาจริงครบทั้ง 16 วิชา

## วิธีติดตั้งและใช้งาน
1. ติดตั้งแพ็กเกจ:
   ```bash
   npm install
   ```
2. คัดลอกไฟล์ `.env.example` เป็น `.env.local` และใส่ค่าจาก Supabase Project:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
   SUPABASE_SERVICE_ROLE_KEY=your-service-role-key # (Optional)
   ```
3. **ตั้งค่าฐานข้อมูล Supabase (แยก Schema `pp5` — ใช้ร่วมกับโปรเจกต์ `PONGRAD-PLAN` ได้โดยไม่ชนกัน):**
   - รันไฟล์ `supabase/schema.sql` ใน **Supabase SQL Editor** (สร้าง Schema `pp5` + ตารางทั้งหมด + Triggers + RLS)
   - รันไฟล์ `supabase/seed.sql` (ข้อมูลเริ่มต้นปีการศึกษา 2569 และรายวิชา 16 วิชา)
   - เข้า Supabase Dashboard → **Project Settings → API → Exposed schemas** แล้วเพิ่ม **`pp5`** (เช่น `public, graphql_public, pp5`) แล้วกด **Save**
   *(หรือกดปุ่ม **"1. คัดลอก SQL (Schema + Seed)"** บนแถบแจ้งเตือนด้านบนของหน้าเว็บ แล้วนำไปวางใน Supabase SQL Editor ได้ในคลิกเดียว)*
4. เริ่มรันเซิร์ฟเวอร์พัฒนา:
   ```bash
   npm run dev
   ```
