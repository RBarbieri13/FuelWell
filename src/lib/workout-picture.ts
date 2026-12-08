import { resolveExercise } from "@/components/patterns/plates/plate-map";
import { POSES, type MovementSetting } from "@/components/patterns/plates/movement-art";
import { exercisePhotoUrl } from "@/lib/exercise-diagrams";
import { getWorkoutExercisePlan, type WorkoutFamily, type WorkoutLibraryItem } from "@/lib/workout-library";

/** The pose each family is known by (mock MOV-03): Push is a push-up, Cardio a ride. */
export const FAMILY_POSE: Record<WorkoutFamily, string> = {
  push: "push-up",
  pull: "pull-up top",
  squat: "goblet squat bottom",
  hinge: "romanian deadlift",
  core: "dead bug",
  full: "farmer carry",
  cardio: "ride",
  mobility: "low lunge reach",
  recovery: "easy walk",
};

export type WorkoutPicture =
  | { kind: "photo"; exercise: string; family: WorkoutFamily; setting: MovementSetting; pose: string }
  | { kind: "plate"; family: WorkoutFamily; setting: MovementSetting; pose: string };

const POSE_NAMES = new Set(Object.values(POSES).flatMap((poses) => poses.map((pose) => pose.name)));

const RIDE = /\b(ride|bike|cycl\w*|spin)\b/;
const RUN = /\b(run|running|jog|sprint\w*)\b/;
const ROW = /\b(row|rower|rowing|erg)\b/;
const WALK = /\bwalk\w*\b/;

function cardioPose(workout: WorkoutLibraryItem) {
  const title = workout.title.toLowerCase();
  if (RIDE.test(title)) return "ride";
  if (RUN.test(title)) return "running stride";
  if (ROW.test(title)) return "row finish";
  if (WALK.test(title)) return "easy walk";
  if (workout.templateId === "intervals") {
    return workout.setting === "gym" || workout.setting === "machine" ? "row finish" : "running stride";
  }
  return workout.setting === "gym" || workout.setting === "machine" ? "ride" : "easy walk";
}

/**
 * The exercise a strength card is pictured by: the first planned exercise
 * that belongs to the workout's own family, so a hinge day that opens with a
 * goblet squat is still pictured by its deadlift.
 */
export function leadExercise(workout: WorkoutLibraryItem) {
  const plan = getWorkoutExercisePlan(workout);
  return plan.find((exercise) => resolveExercise(exercise.name).family === workout.family)?.name;
}

/**
 * DECISIONS call 1: a real photo of the lead exercise when it has a checked
 * match, otherwise a drawn plate chosen from family, type and setting. Never
 * from a hash of the title.
 */
export function workoutPicture(workout: WorkoutLibraryItem): WorkoutPicture {
  const { family, setting } = workout;
  if (family === "cardio") return { kind: "plate", family, setting, pose: cardioPose(workout) };
  if (family === "recovery") {
    return { kind: "plate", family, setting, pose: WALK.test(workout.title.toLowerCase()) ? "easy walk" : "breathing rest" };
  }
  if (family === "mobility") return { kind: "plate", family, setting, pose: FAMILY_POSE.mobility };
  const lead = leadExercise(workout);
  const leadPose = lead ? resolveExercise(lead).pose : undefined;
  const pose = leadPose && POSE_NAMES.has(leadPose) ? leadPose : FAMILY_POSE[family];
  if (lead && exercisePhotoUrl(lead)) return { kind: "photo", exercise: lead, family, setting, pose };
  return { kind: "plate", family, setting, pose };
}
