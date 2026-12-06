export interface StepperBounds {
  min?: number;
  max?: number;
  step?: number;
}

function decimals(n: number) {
  const text = String(n);
  const dot = text.indexOf(".");
  return dot === -1 ? 0 : text.length - dot - 1;
}

/** Clamps to the bounds and rounds to the step's precision, so 0.1 + 0.2 reads 0.3. */
export function clampStep(value: number, { min = -Infinity, max = Infinity, step = 1 }: StepperBounds) {
  const places = decimals(step);
  const rounded = Number(value.toFixed(places));
  return Math.min(max, Math.max(min, rounded));
}

/** The next value for a key press, or null when the key does nothing. */
export function stepForKey(key: string, value: number, bounds: StepperBounds): number | null {
  const step = bounds.step ?? 1;
  switch (key) {
    case "ArrowUp":
    case "ArrowRight":
      return clampStep(value + step, bounds);
    case "ArrowDown":
    case "ArrowLeft":
      return clampStep(value - step, bounds);
    case "PageUp":
      return clampStep(value + step * 10, bounds);
    case "PageDown":
      return clampStep(value - step * 10, bounds);
    case "Home":
      return bounds.min !== undefined && Number.isFinite(bounds.min) ? bounds.min : null;
    case "End":
      return bounds.max !== undefined && Number.isFinite(bounds.max) ? bounds.max : null;
    default:
      return null;
  }
}

/** Formats with the step's precision: step 0.5 shows 1.5 and 2.0 as "2". */
export function formatStep(value: number, step = 1) {
  const places = decimals(step);
  return Number(value.toFixed(places)).toLocaleString(undefined, { maximumFractionDigits: places });
}

/** A typed value clamped to the bounds, or null when the text is not a number. Not snapped to the step, so an exact figure stays exact. */
export function parseTyped(text: string, bounds: StepperBounds): number | null {
  const value = Number(text.trim().replace(",", "."));
  if (!text.trim() || !Number.isFinite(value)) return null;
  return clampStep(value, { ...bounds, step: bounds.step && Number.isInteger(bounds.step) ? 1 : bounds.step });
}
