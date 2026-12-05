// Must match `applicationNameForUserAgent` in ios/FuelWellApp/Sources/FuelWellWebView.swift.
export const IOS_SHELL_USER_AGENT_MARKER = "FuelWell-iOS-App";

export function isIOSShellUserAgent(userAgent?: string | null) {
  return Boolean(userAgent?.includes(IOS_SHELL_USER_AGENT_MARKER));
}
