// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { push, refresh, createClient, savePassword } = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
  createClient: vi.fn(),
  savePassword: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh, replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));
vi.mock("next/image", () => ({
  default: ({ alt }: { alt: string }) => <span role="img" aria-label={alt} />,
}));
vi.mock("@/lib/supabase/client", () => ({ createClient }));
vi.mock("@/components/auth/preview-identity", () => ({ usePreviewIdentity: () => false }));
vi.mock("@/app/app/update-password/actions", () => ({ savePassword }));

import LoginPage from "@/app/(auth)/login/page";
import SignupPage from "@/app/(auth)/signup/page";
import ForgotPasswordPage from "@/app/(auth)/forgot-password/page";
import { PasswordForm } from "@/app/app/update-password/password-form";
import { AUTH_FAILURE } from "@/components/auth/auth-request";
import { SignupForm, signupFieldErrors } from "@/components/signup-form";

const MISSING_ENV = "@supabase/ssr: Your project's URL and API key are required to create a Supabase client!";
const offline = () => Object.assign(new Error("Failed to fetch"), { name: "AuthRetryableFetchError", status: 0 });

function fillLogin() {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "member@example.com" } });
  fireEvent.change(screen.getByLabelText("Password", { selector: "input" }), { target: { value: "right-pass-1" } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
}

function expectRoseAlert(text: string) {
  const alert = screen.getAllByRole("alert").find((node) => node.textContent?.includes(text));
  expect(alert, text).toBeTruthy();
  expect(alert!.className).toMatch(/text-rose-700/);
}

beforeEach(() => {
  vi.resetAllMocks();
});

afterEach(() => {
  cleanup();
});

describe("re-audit B1: sign-in failure path", () => {
  it("a Supabase client that cannot be created shows the rose message, keeps the fields and re-enables Sign in", async () => {
    createClient.mockImplementation(() => {
      throw new Error(MISSING_ENV);
    });
    render(<LoginPage />);
    fillLogin();
    await waitFor(() => expectRoseAlert(AUTH_FAILURE.signIn));
    expect(screen.queryByText(MISSING_ENV)).toBeNull();
    expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe("member@example.com");
    expect((screen.getByLabelText("Password", { selector: "input" }) as HTMLInputElement).value).toBe("right-pass-1");
    expect((screen.getByRole("button", { name: "Sign in" }) as HTMLButtonElement).disabled).toBe(false);
    expect(push).not.toHaveBeenCalled();
  });

  it("a request that never reaches Supabase shows the same message, not the browser's fetch text", async () => {
    const signInWithPassword = vi.fn().mockResolvedValue({ data: {}, error: offline() });
    createClient.mockReturnValue({ auth: { signInWithPassword } });
    render(<LoginPage />);
    fillLogin();
    await waitFor(() => expectRoseAlert(AUTH_FAILURE.signIn));
    expect(screen.queryByText("Failed to fetch")).toBeNull();
    expect(push).not.toHaveBeenCalled();
  });

  it("a rejected request shows the message too", async () => {
    createClient.mockReturnValue({ auth: { signInWithPassword: vi.fn().mockRejectedValue(new TypeError("Load failed")) } });
    render(<LoginPage />);
    fillLogin();
    await waitFor(() => expectRoseAlert(AUTH_FAILURE.signIn));
  });

  it("wrong credentials still read on the password field", async () => {
    const error = Object.assign(new Error("Invalid login credentials"), { name: "AuthApiError", status: 400 });
    createClient.mockReturnValue({ auth: { signInWithPassword: vi.fn().mockResolvedValue({ data: {}, error }) } });
    render(<LoginPage />);
    fillLogin();
    await waitFor(() => expectRoseAlert("Invalid login credentials"));
    expect(screen.getByLabelText("Password", { selector: "input" }).getAttribute("aria-invalid")).toBe("true");
  });

  it("success is unchanged: one sign-in call, then the dashboard", async () => {
    const signInWithPassword = vi.fn().mockResolvedValue({ data: { session: {} }, error: null });
    createClient.mockReturnValue({ auth: { signInWithPassword } });
    render(<LoginPage />);
    fillLogin();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/app/dashboard"));
    expect(signInWithPassword).toHaveBeenCalledTimes(1);
    expect(signInWithPassword).toHaveBeenCalledWith({ email: "member@example.com", password: "right-pass-1" });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(screen.queryAllByRole("alert").filter((node) => node.textContent)).toHaveLength(0);
  });
});

describe("re-audit B1: sign-up, forgot password and update password failure paths", () => {
  it("sign-up shows the rose message when the client cannot be created", async () => {
    createClient.mockImplementation(() => {
      throw new Error(MISSING_ENV);
    });
    render(<SignupPage />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "new@example.com" } });
    fireEvent.change(screen.getByLabelText("Password", { selector: "input" }), { target: { value: "long-enough-1" } });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    await waitFor(() => expectRoseAlert(AUTH_FAILURE.signUp));
    expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe("new@example.com");
    expect((screen.getByRole("button", { name: "Create account" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("forgot password shows the rose message when the request fails", async () => {
    createClient.mockReturnValue({ auth: { resetPasswordForEmail: vi.fn().mockResolvedValue({ data: {}, error: offline() }) } });
    render(<ForgotPasswordPage />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "member@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));
    await waitFor(() => expectRoseAlert(AUTH_FAILURE.reset));
    expect((screen.getByRole("button", { name: "Send reset link" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("update password shows the rose message when the save cannot reach the server", async () => {
    savePassword.mockRejectedValue(new TypeError("Failed to fetch"));
    render(<PasswordForm owner="user-a" />);
    fireEvent.change(screen.getByLabelText("New password", { selector: "input" }), { target: { value: "long-enough-1" } });
    fireEvent.click(screen.getByRole("button", { name: "Save password" }));
    await waitFor(() => expectRoseAlert(AUTH_FAILURE.password));
    expect((screen.getByRole("button", { name: "Save password" }) as HTMLButtonElement).disabled).toBe(false);
  });
});

describe("re-audit B19: forgot password empty submit", () => {
  it("shows the rose field error and sends nothing", async () => {
    render(<ForgotPasswordPage />);
    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));
    await waitFor(() => expectRoseAlert("Enter your email address."));
    expect(screen.getByLabelText("Email").getAttribute("aria-invalid")).toBe("true");
    expect(createClient).not.toHaveBeenCalled();
  });
});

describe("re-audit B19: Founders 100 signup empty submit", () => {
  it("names each empty field", () => {
    expect(signupFieldErrors({ firstName: " ", lastName: "", email: "" })).toEqual({
      firstName: "Enter your first name.",
      lastName: "Enter your last name.",
      email: "Enter your email address.",
    });
    expect(signupFieldErrors({ firstName: "Ada", lastName: "Lee", email: "ada@" })).toEqual({ email: "Enter an email like alex@example.com." });
    expect(signupFieldErrors({ firstName: "Ada", lastName: "Lee", email: "ada@example.com" })).toEqual({});
  });

  it("shows rose field errors, focuses the first and posts nothing", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    render(<SignupForm source="founders-100" submitLabel="Claim My Spot" />);
    fireEvent.click(screen.getByRole("button", { name: "Claim My Spot" }));
    await waitFor(() => expectRoseAlert("Enter your first name."));
    expectRoseAlert("Enter your last name.");
    expectRoseAlert("Enter your email address.");
    expect(document.activeElement?.id).toBe("firstName");
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
