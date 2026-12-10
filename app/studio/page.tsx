import { Suspense } from "react";
import { SHOWCASE_ITEMS } from "@/lib/showcase";
import { StudioWorkspace } from "@/components/studio/StudioWorkspace";

export default function StudioPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-6 pt-28 pb-16 text-sm text-[#9ba3b4]">
          Loading Studio workspace...
        </div>
      }
    >
      <StudioWorkspace examples={SHOWCASE_ITEMS} />
    </Suspense>
  );
}
