import showcaseData from "@/public/showcase/showcase.json";

export interface ShowcaseItem {
  id: string;
  title: string;
  category: string;
  image: string;
  original_title?: string;
  author: string;
  license: string;
  source_url: string;
}

export const SHOWCASE_ITEMS: ShowcaseItem[] = showcaseData as ShowcaseItem[];

export const SHOWCASE_CATEGORIES: string[] = Array.from(
  new Set(SHOWCASE_ITEMS.map((item) => item.category))
);

export function getShowcaseByCategory(category: string): ShowcaseItem[] {
  if (!category || category === "All") {
    return SHOWCASE_ITEMS;
  }
  return SHOWCASE_ITEMS.filter((item) => item.category === category);
}

export function getShowcaseById(id: string): ShowcaseItem | undefined {
  return SHOWCASE_ITEMS.find((item) => item.id === id);
}
