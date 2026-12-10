import { notFound } from "next/navigation";
import { getShowcaseById, SHOWCASE_ITEMS } from "@/lib/showcase";
import { ModelDetailView } from "@/components/models/ModelDetailView";

export function generateStaticParams() {
  return SHOWCASE_ITEMS.map((item) => ({ id: item.id }));
}

export default async function ModelDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const model = getShowcaseById(id);

  if (!model) {
    notFound();
  }

  const related = SHOWCASE_ITEMS.filter(
    (item) => item.category === model.category && item.id !== model.id
  ).slice(0, 6);

  return <ModelDetailView model={model} related={related} />;
}
