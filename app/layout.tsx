import type { Metadata } from "next";
import "./globals.css";
import { MotionProvider } from "@/components/providers/MotionProvider";
import { CinematicBackdrop } from "@/components/effects/CinematicBackdrop";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { Footer } from "@/components/layout/Footer";

export const metadata: Metadata = {
  title: "Forge3D — Single Image to 3D Model Platform",
  description:
    "Turn a single image into an interactive, downloadable 3D model in GLB, OBJ, or STL format.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#0a0a0a] font-sans text-[#f5f5f7] antialiased">
        <CinematicBackdrop />
        <MotionProvider>
          <AppSidebar />
          <div className="relative z-10 flex min-h-screen flex-col pb-20 lg:pl-[260px] lg:pb-0">
            <main className="flex-1">{children}</main>
            <Footer />
          </div>
        </MotionProvider>
      </body>
    </html>
  );
}
