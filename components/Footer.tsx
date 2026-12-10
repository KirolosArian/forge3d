"use client";

import Link from "next/link";
import { SpatialSurface } from "./SpatialPrimitives";

export default function Footer() {
  return (
    <footer className="relative z-10 px-4 pb-8 pt-12 sm:px-6">
      <div className="mx-auto max-w-[1560px]">
        <SpatialSurface tiltStrength={2} className="rounded-3xl p-6 sm:p-9">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-4 z-layer-1">
            <div>
              <div className="text-base font-bold text-white">
                Forge<span className="text-[#f5b963]">3D</span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#94a3b8]">
                Turn any image or text description into a clean, textured,
                downloadable 3D model in seconds. Built for game developers,
                designers, and 3D printing.
              </p>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-white">
                Create
              </h3>
              <ul className="mt-3 space-y-2 text-xs text-[#94a3b8]">
                <li>
                  <Link href="/studio?mode=image" className="hover:text-white">
                    Image to 3D
                  </Link>
                </li>
                <li>
                  <Link href="/studio?mode=text" className="hover:text-white">
                    Text to 3D
                  </Link>
                </li>
                <li>
                  <Link
                    href="/studio?mode=retexture"
                    className="hover:text-white"
                  >
                    AI Texturing
                  </Link>
                </li>
                <li>
                  <Link href="/explore" className="hover:text-white">
                    Explore Community Models
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-white">
                Platform
              </h3>
              <ul className="mt-3 space-y-2 text-xs text-[#94a3b8]">
                <li>
                  <Link href="/assets" className="hover:text-white">
                    My Models
                  </Link>
                </li>
                <li>
                  <Link href="/pricing" className="hover:text-white">
                    Pricing &amp; Credits
                  </Link>
                </li>
                <li>
                  <Link href="/account" className="hover:text-white">
                    Account &amp; Billing
                  </Link>
                </li>
                <li>
                  <Link href="/docs" className="hover:text-white">
                    API &amp; Documentation
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-white">
                Export Formats
              </h3>
              <p className="mt-3 text-xs leading-relaxed text-[#94a3b8]">
                Download clean GLB, OBJ, and STL files ready for Blender, Unreal
                Engine 5, Unity, Maya, and 3D printing slicers.
              </p>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-5 text-[11px] text-[#94a3b8]">
            <span>© {new Date().getFullYear()} Forge3D. All rights reserved.</span>
            <span>Powered by Modal GPU Inference &amp; Next.js on Vercel</span>
          </div>
        </SpatialSurface>
      </div>
    </footer>
  );
}
