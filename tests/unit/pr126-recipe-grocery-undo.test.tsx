// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

// Saving a grocery list replaces any id that is not in stored form, so Undo after "add ingredients"
// only finds its rows when they were given a stored-form id up front. This drives the real store.
vi.stubGlobal(
  "fetch",
  vi.fn(async () => new Response(JSON.stringify({ signedIn: false, items: [] }), { status: 200, headers: { "content-type": "application/json" } })),
);

const store = await import("@/lib/use-grocery-list");
const { RECIPES } = await import("@/lib/recipes-data");
const { useRecipeActions } = await import("@/components/recipes/use-recipe-actions");

const settle = async () => {
  await act(async () => {
    for (let i = 0; i < 30; i += 1) await Promise.resolve();
  });
};

async function addThenUndo() {
  const recipe = RECIPES[0];
  let actions!: ReturnType<typeof useRecipeActions>;
  function Harness() {
    actions = useRecipeActions();
    return <>{actions.toasts}</>;
  }
  render(<Harness />);
  const before = store.getGrocerySnapshot().items.length;
  let result!: Awaited<ReturnType<typeof actions.addIngredients>>;
  await act(async () => {
    result = await actions.addIngredients(recipe, recipe.servings);
  });
  expect(result).toMatchObject({ ok: true });
  expect(result.added).toBeGreaterThan(0);
  expect(store.getGrocerySnapshot().items.length).toBe(before + (result.added ?? 0));

  fireEvent.click(screen.getByRole("button", { name: /undo/i }));
  await settle();
}

afterEach(cleanup);

describe("Undo after adding a recipe's ingredients to Groceries", () => {
  it("takes the added ingredients off the sample list, whose own ids are replaced by the first save", async () => {
    await store.initializeGroceryList();
    const seeded = store.getGrocerySnapshot().items.map((item) => item.name.toLocaleLowerCase()).sort();
    expect(seeded.length).toBeGreaterThan(0);

    await addThenUndo();

    expect(store.getGrocerySnapshot().items.map((item) => item.name.toLocaleLowerCase()).sort()).toEqual(seeded);
  });

  it("takes them off a list the member built and keeps what was there", async () => {
    const kept = { id: "11111111-1111-4111-8111-111111111111", name: "Dish soap", amount: "1", category: "Pantry" as const, source: "Manual", checked: false };
    expect(await store.setGroceryItems([kept])).toMatchObject({ ok: true });

    await addThenUndo();

    const after = store.getGrocerySnapshot().items;
    expect(after.map((item) => item.id)).toEqual([kept.id]);
  });
});
