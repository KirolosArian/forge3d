import { SHOWCASE_CATEGORIES, SHOWCASE_ITEMS } from "@/lib/showcase";
import { HomeWallPanel } from "@/components/home/HomeWallPanel";
import { HomeBrowseSection } from "@/components/home/HomeBrowseSection";

export default function HomePage() {
  return (
    <div className="mx-auto max-w-[1440px] px-4 py-4 sm:px-6 sm:py-6">
      <HomeWallPanel items={SHOWCASE_ITEMS} />
      <HomeBrowseSection items={SHOWCASE_ITEMS} categories={SHOWCASE_CATEGORIES} />
    </div>
  );
}
