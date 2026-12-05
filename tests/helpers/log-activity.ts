import { expect, type Locator } from "@playwright/test";

/** Pick an activity and set its minutes in the Log activity card (MOV-09). */
export async function fillActivity(planner: Locator, activity: string, minutes: number) {
  const tile = planner.getByRole("group", { name: "Activity type" }).getByRole("button", { name: activity, exact: true });
  if (await tile.count()) {
    await tile.click();
  } else {
    await planner.getByRole("group", { name: "Activity type" }).getByRole("button", { name: /^\d+ more$/ }).click();
    await planner.getByRole("group", { name: "More activities" }).getByRole("button", { name: activity, exact: true }).click();
  }

  await planner.getByRole("button", { name: "30 min", exact: true }).click();
  const step = planner.getByRole("button", { name: minutes >= 30 ? "Increase Minutes" : "Decrease Minutes" });
  for (let count = 0; count < Math.abs(minutes - 30); count += 1) await step.click();
  await expect(planner.getByRole("spinbutton", { name: "Minutes" })).toHaveAttribute("aria-valuenow", `${minutes}`);
  return planner.getByRole("button", { name: /^Add / });
}
