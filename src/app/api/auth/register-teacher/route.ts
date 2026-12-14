import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createAdminSupabase } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const cleanEmail = String(body?.email || "").trim().toLowerCase();
    const password = String(body?.password || "");
    const teacherId = String(body?.teacherId || "").trim();

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return NextResponse.json(
        { error: "กรุณากรอกรูปแบบอีเมลให้ถูกต้อง" },
        { status: 400 }
      );
    }
    if (password.length < 6) {
      return NextResponse.json(
        { error: "รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร" },
        { status: 400 }
      );
    }
    if (!teacherId) {
      return NextResponse.json(
        { error: "กรุณาเลือกชื่อครูในระบบ" },
        { status: 400 }
      );
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey) {
      return NextResponse.json(
        { error: "ยังไม่ได้ตั้งค่า Supabase บนเซิร์ฟเวอร์" },
        { status: 500 }
      );
    }

    const adminClient = createAdminSupabase();
    const reader =
      adminClient ||
      createClient(url, anonKey, {
        db: { schema: "pp5" },
        auth: { persistSession: false, autoRefreshToken: false },
      });

    const { data: teacherRow, error: teacherErr } = await reader
      .from("teachers")
      .select("id, name, default_role, is_active")
      .eq("id", teacherId)
      .maybeSingle();

    if (teacherErr) {
      return NextResponse.json(
        { error: teacherErr.message || "ตรวจสอบรายชื่อครูไม่สำเร็จ" },
        { status: 500 }
      );
    }
    if (!teacherRow) {
      return NextResponse.json(
        { error: "ไม่พบรายชื่อครูท่านนี้ในระบบ" },
        { status: 404 }
      );
    }
    if (!teacherRow.is_active) {
      return NextResponse.json(
        { error: "รายชื่อครูท่านนี้ถูกปิดใช้งานในระบบแล้ว" },
        { status: 403 }
      );
    }

    const { data: existingBound } = await reader
      .from("profiles")
      .select("id")
      .eq("teacher_id", teacherId)
      .limit(1);

    if (existingBound && existingBound.length > 0) {
      return NextResponse.json(
        {
          error: `รายชื่อ "${teacherRow.name}" มีอีเมลลงทะเบียนใช้งานแล้ว (จำกัด 1 อีเมล ต่อ 1 ชื่อ) หากลืมรหัสผ่านกรุณาใช้เมนู 'ลืมรหัสผ่าน?'`,
        },
        { status: 409 }
      );
    }

    const { data: existingEmail } = await reader
      .from("profiles")
      .select("id")
      .ilike("email", cleanEmail)
      .limit(1);

    if (existingEmail && existingEmail.length > 0) {
      return NextResponse.json(
        {
          error: `อีเมล "${cleanEmail}" ถูกลงทะเบียนไว้ในระบบแล้ว กรุณาเข้าสู่ระบบหรือกด 'ลืมรหัสผ่าน?'`,
        },
        { status: 409 }
      );
    }

    if (!adminClient) {
      return NextResponse.json({
        fallbackClientSignUp: true,
        teacherName: teacherRow.name,
        role: teacherRow.default_role || "teacher",
      });
    }

    const { data: created, error: createErr } =
      await adminClient.auth.admin.createUser({
        email: cleanEmail,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: teacherRow.name,
          role: teacherRow.default_role || "teacher",
          teacher_id: teacherRow.id,
          teacher_name: teacherRow.name,
        },
      });

    if (createErr || !created.user) {
      return NextResponse.json(
        { error: createErr?.message || "ลงทะเบียนผู้ใช้ไม่สำเร็จ" },
        { status: 400 }
      );
    }

    const { error: upsertErr } = await adminClient.from("profiles").upsert(
      {
        id: created.user.id,
        email: cleanEmail,
        full_name: teacherRow.name,
        role: teacherRow.default_role || "teacher",
        teacher_id: teacherRow.id,
      },
      { onConflict: "id" }
    );

    if (upsertErr) {
      await adminClient.auth.admin.deleteUser(created.user.id).catch(() => {});
      return NextResponse.json(
        { error: upsertErr.message || "ผูกบัญชีกับรายชื่อครูไม่สำเร็จ" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      teacherName: teacherRow.name,
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการลงทะเบียน";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
