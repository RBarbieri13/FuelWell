import { notFound } from "next/navigation";

// Unmatched /app URLs would otherwise reach the root 404, outside the app
// shell. Throwing here renders src/app/app/not-found.tsx inside it (SHL-13).
export default function MissingAppPage() {
  notFound();
}
