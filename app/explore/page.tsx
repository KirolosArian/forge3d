import { SHOWCASE_CATEGORIES, SHOWCASE_ITEMS } from "@/lib/showcase";
import { ExploreGallery } from "@/components/explore/ExploreGallery";

export default function ExplorePage() {
  return (
    <ExploreGallery items={SHOWCASE_ITEMS} categories={SHOWCASE_CATEGORIES} />
  );
}
