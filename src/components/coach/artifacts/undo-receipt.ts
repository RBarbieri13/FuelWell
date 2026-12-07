/** How the receipt after an Undo reads, from the label the server recorded for the action. */
export function describeUndo(label: string): { title: string; detail: string; struck: boolean } {
  const unquote = (s: string) => s.trim().replace(/^"(.*)"$/, "$1");
  let match = label.match(/^Deleted workout (.+)$/);
  if (match) return { title: "Workout restored", detail: `${unquote(match[1])} is back on today`, struck: false };
  match = label.match(/^Logged workout (.+)$/);
  if (match) return { title: "Workout removed", detail: unquote(match[1]), struck: true };
  match = label.match(/^Deleted (.+)$/);
  if (match) return { title: "Meal restored", detail: `${unquote(match[1])} is back on today`, struck: false };
  match = label.match(/^Edited (.+)$/);
  if (match) return { title: "Edit undone", detail: `${unquote(match[1])} has its old numbers again`, struck: false };
  match = label.match(/^Added (.+) ingredients to grocery list$/);
  if (match) return { title: "Groceries removed", detail: `${unquote(match[1])} ingredients`, struck: true };
  match = label.match(/^Added (.+) to grocery list$/);
  if (match) return { title: "Grocery removed", detail: unquote(match[1]), struck: true };
  match = label.match(/^Toggled (.+) on grocery list$/);
  if (match) return { title: "Grocery tick undone", detail: unquote(match[1]), struck: false };
  match = label.match(/^Logged (.+)$/);
  if (match) return { title: "Meal removed", detail: unquote(match[1]), struck: true };
  return { title: "Undone", detail: label || "last action", struck: true };
}
