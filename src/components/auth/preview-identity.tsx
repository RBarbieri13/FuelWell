"use client";

import { createContext, useContext, type ReactNode } from "react";

const SessionScope = createContext<string | null>(null);

export function PreviewIdentityProvider({ scope, children }: { scope: string | null; children: ReactNode }) {
  return <SessionScope.Provider value={scope}>{children}</SessionScope.Provider>;
}

export function usePreviewIdentity() {
  return useContext(SessionScope) === "preview";
}

export function useSessionOwner() {
  const scope = useContext(SessionScope);
  return scope === "preview" ? null : scope;
}
