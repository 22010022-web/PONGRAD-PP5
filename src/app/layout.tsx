import type { Metadata } from "next";
import { Sarabun, Prompt } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/context/auth-context";
import AppShell from "@/components/app-shell";

const sarabun = Sarabun({
  weight: ["300", "400", "500", "600", "700"],
  subsets: ["thai", "latin"],
  variable: "--font-sarabun",
});

const prompt = Prompt({
  weight: ["400", "500", "600", "700"],
  subsets: ["thai", "latin"],
  variable: "--font-prompt",
});

export const metadata: Metadata = {
  title: "ระบบบันทึกผลการเรียน ปพ.5 ออนไลน์ - รร.วัดโป่งแรด(ปคุณวิทยาคาร)",
  description:
    "ระบบบันทึกผลการเรียน ปพ.5 ออนไลน์ ระดับประถมศึกษา (ป.1-ป.6) โรงเรียนวัดโป่งแรด(ปคุณวิทยาคาร) สพป.จันทบุรี เขต 1",
  icons: {
    icon: "/api/favicon",
    shortcut: "/api/favicon",
    apple: "/api/favicon",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th" className={`${sarabun.variable} ${prompt.variable}`}>
      <body className="font-sans antialiased min-h-screen">
        <AuthProvider>
          <AppShell>{children}</AppShell>
        </AuthProvider>
      </body>
    </html>
  );
}
