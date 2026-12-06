import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { Geist } from "next/font/google";
import { cn } from "@/lib/utils";

const geist = Geist({subsets:['latin'],variable:'--font-sans'});

export const metadata: Metadata = {
  title: "LawyerGrow",
  description: "律师获客 AI 工作台：阶段 1 MVP 项目骨架与本地环境验证。",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN" className={cn("font-sans antialiased", geist.variable)}>
      <body className="min-h-screen bg-background text-foreground">{children}</body>
    </html>
  );
}
