/**
 * Email check shared by login and signup. Each message names the one thing
 * that is missing, so the fix is obvious from the field.
 */
export function emailProblem(value: string): string | null {
  const email = value.trim();
  if (!email) return "Enter your email address.";
  if (/\s/.test(email)) return "Remove the space from your email address.";
  const at = email.indexOf("@");
  if (at < 1 || at !== email.lastIndexOf("@")) return "Add the part before and after the @, like alex@example.com.";
  const domain = email.slice(at + 1);
  if (!domain) return "Add the part after the @, like example.com.";
  const dot = domain.lastIndexOf(".");
  if (dot < 1 || dot === domain.length - 1) return "Add the part after the dot, like example.com.";
  return null;
}

export const PASSWORD_MIN_LENGTH = 8;

export interface PasswordRule {
  id: "length" | "number" | "case";
  label: string;
  met: boolean;
  /** Extra words after the label while unmet, e.g. "1 to go". */
  progress?: string;
}

/**
 * The live checklist under the signup password (SHL-12). Only length is
 * required to submit; the number and case rules raise the strength meter.
 */
export function passwordRules(password: string): PasswordRule[] {
  const toGo = Math.max(PASSWORD_MIN_LENGTH - password.length, 0);
  return [
    {
      id: "length",
      label: `${PASSWORD_MIN_LENGTH} or more characters`,
      met: toGo === 0,
      progress: toGo > 0 && password.length > 0 ? `${toGo} to go` : undefined,
    },
    { id: "number", label: "A number", met: /\d/.test(password) },
    { id: "case", label: "Upper and lower case", met: /[A-Z]/.test(password) && /[a-z]/.test(password) },
  ];
}

/** 0 for empty, else 1 to 4. Same scoring the signup meter always used. */
export function passwordStrength(password: string): { level: number; label: string } {
  if (password.length === 0) return { level: 0, label: "" };
  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;
  if (score <= 1) return { level: 1, label: "Weak" };
  if (score <= 2) return { level: 2, label: "Fair" };
  if (score <= 3) return { level: 3, label: "Good" };
  return { level: 4, label: "Strong" };
}
