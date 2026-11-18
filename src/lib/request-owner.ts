// An optional precondition binds browser writes to the account that opened the
// form. Authorization always uses the independently verified session.
export const EXPECTED_OWNER_HEADER = "x-fuelwell-expected-owner";

export function rejectChangedOwner(request: Request, verifiedOwner: string): Response | null {
  const expected = request.headers.get(EXPECTED_OWNER_HEADER);
  if (expected === null || expected === verifiedOwner) return null;
  return Response.json({ error: "Your account changed. Refresh before trying again." }, { status: 409 });
}
