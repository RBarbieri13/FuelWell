import { notFound } from "next/navigation";
import { WorkoutDetail } from "@/components/workouts/workout-detail";
import { getWorkoutById, workouts } from "@/lib/workout-library";

export function generateStaticParams() {
  return workouts.map((workout) => ({ id: workout.id }));
}

export default async function WorkoutDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!getWorkoutById(id)) {
    notFound();
  }
  return <WorkoutDetail id={id} />;
}
