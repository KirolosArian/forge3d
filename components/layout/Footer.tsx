import Link from "next/link";

export function Footer() {
  return (
    <footer className="border-t border-white/[0.07] bg-[#0a0a0a] px-6 py-6 text-xs text-[#5c5c64]">
      <div className="mx-auto flex max-w-[1440px] flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <p>Forge3D &mdash; Image-to-3D Studio</p>
        <div className="flex flex-wrap items-center gap-5 text-[#8a8a93]">
          <Link href="/studio" className="transition hover:text-white">
            Studio
          </Link>
          <Link href="/explore" className="transition hover:text-white">
            Explore
          </Link>
          <Link href="/pricing" className="transition hover:text-white">
            Pricing
          </Link>
          <Link href="/docs" className="transition hover:text-white">
            Docs
          </Link>
          <Link
            href="/credits"
            className="underline decoration-white/20 underline-offset-4 transition hover:text-white"
          >
            Credits
          </Link>
        </div>
      </div>
    </footer>
  );
}
