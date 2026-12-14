import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";

export const runtime = "nodejs";

export async function GET() {
  try {
    const schemaPath = path.join(process.cwd(), "supabase", "schema.sql");
    const seedPath = path.join(process.cwd(), "supabase", "seed.sql");

    const [schemaSql, seedSql] = await Promise.all([
      fs.readFile(schemaPath, "utf-8"),
      fs.readFile(seedPath, "utf-8"),
    ]);

    return NextResponse.json({
      sql: `${schemaSql}\n\n${seedSql}`,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "อ่านไฟล์ SQL ไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
