import { Tag } from "@/components/ui/badge";

/** Seeded sample meals carry this id prefix; a new preview user and a member never have one. */
export function isSampleMeal(meal: { id: string }) {
  return meal.id.startsWith("sample-");
}

/** The one Sample chip, on every screen that shows sample items (cohesion audit #15). */
export function SampleTag() {
  return (
    <Tag variant="warning" size="sm">
      Sample
    </Tag>
  );
}
