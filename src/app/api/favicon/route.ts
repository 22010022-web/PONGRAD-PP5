import { NextResponse } from "next/server";

export const runtime = "nodejs";

const FALLBACK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs>
    <linearGradient id="bg" x1="0%" y1="100%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#0d9488"/>
      <stop offset="55%" stop-color="#0284c7"/>
      <stop offset="100%" stop-color="#4f46e5"/>
    </linearGradient>
  </defs>
  <rect width="64" height="64" rx="16" fill="url(#bg)"/>
  <text x="32" y="29" text-anchor="middle" fill="#ffffff" font-family="sans-serif" font-weight="800" font-size="16">ปพ.5</text>
  <text x="32" y="48" text-anchor="middle" fill="#fef3c7" font-family="sans-serif" font-weight="700" font-size="13">PR</text>
</svg>`;

export async function GET() {
  return new NextResponse(FALLBACK_SVG, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
