@testable import FuelWellApp
import Foundation
import XCTest

final class FuelWellShellRoutingTests: XCTestCase {
    private func makePolicy() throws -> FuelWellURLPolicy {
        FuelWellURLPolicy(
            appURL: try XCTUnwrap(URL(string: "https://fuelwellhealth.com/app/dashboard")),
            supabaseURL: try XCTUnwrap(URL(string: "https://project-ref.supabase.co"))
        )
    }

    func testOnlyStartURLOriginStaysInternal() throws {
        let policy = try makePolicy()

        XCTAssertEqual(
            policy.disposition(for: try url("https://fuelwellhealth.com/app/coach")),
            .allowInternal
        )
        XCTAssertEqual(
            policy.disposition(for: try url("https://fuelwell-website.fly.dev/app/dashboard")),
            .openExternal
        )
        XCTAssertEqual(
            policy.disposition(for: try url("https://project-ref.supabase.co/auth/v1/callback")),
            .openExternal
        )
    }

    func testUntrustedAndNonHTTPSDestinationsLeaveTheWebView() throws {
        let policy = try makePolicy()

        XCTAssertEqual(policy.disposition(for: try url("https://www.apple.com/")), .openExternal)
        XCTAssertEqual(policy.disposition(for: try url("about:blank")), .allowInternal)
        XCTAssertEqual(policy.disposition(for: try url("about:config")), .cancel)
        XCTAssertEqual(policy.disposition(for: try url("file:///tmp/fixture")), .cancel)
        XCTAssertEqual(policy.disposition(for: try url("fuelwell-test://app/second")), .cancel)
        XCTAssertEqual(policy.disposition(for: try url("mailto:support@fuelwell.app")), .openExternal)
    }

    func testCustomAuthCallbackReturnsToNativeCallbackRoute() throws {
        let policy = try makePolicy()
        let incoming = try url("fuelwell://auth/callback?code=abc123&next=%2Fapp%2Fcoach")
        let destination = try XCTUnwrap(policy.webDestination(for: incoming))

        XCTAssertEqual(destination.host, "fuelwellhealth.com")
        XCTAssertEqual(destination.path, "/native-auth/callback")
        XCTAssertEqual(queryValue("code", in: destination), "abc123")
        XCTAssertEqual(queryValue("next", in: destination), "/app/coach")
    }

    func testUniversalCallbackReturnsToTheStartURLOrigin() throws {
        let policy = try makePolicy()
        let incoming = try url("https://fuelwellhealth.com/callback?code=abc123&secret=drop")
        let destination = try XCTUnwrap(policy.webDestination(for: incoming))

        XCTAssertEqual(destination.host, "fuelwellhealth.com")
        XCTAssertEqual(destination.path, "/native-auth/callback")
        XCTAssertEqual(queryValue("code", in: destination), "abc123")
        XCTAssertNil(queryValue("secret", in: destination))
        XCTAssertNil(policy.webDestination(for: try url("https://fuelwell-website.fly.dev/callback?code=abc123")))
    }

    func testDeepLinkPathCannotEscapeTheBoundFuelWellOrigin() throws {
        let policy = try makePolicy()
        let safe = try XCTUnwrap(policy.webDestination(for: try url("fuelwell://open?path=%2Fapp%2Fworkouts")))
        XCTAssertEqual(safe.absoluteString, "https://fuelwellhealth.com/app/workouts")

        let unsafe = try XCTUnwrap(policy.webDestination(for: try url("fuelwell://open?path=%2F%2Fevil.example")))
        XCTAssertEqual(unsafe.absoluteString, "https://fuelwellhealth.com/app/dashboard")

        let backslash = try XCTUnwrap(policy.webDestination(for: try url("fuelwell://open?path=%2F%5Cevil.example")))
        XCTAssertEqual(backslash.absoluteString, "https://fuelwellhealth.com/app/dashboard")

        let nonApp = try XCTUnwrap(policy.webDestination(for: try url("fuelwell://open?path=%2Flogin")))
        XCTAssertEqual(nonApp.absoluteString, "https://fuelwellhealth.com/app/dashboard")
    }

    func testNativeOAuthRequestAcceptsOnlySupportedProvidersAndTrustedSupabaseAuthorization() throws {
        let policy = try makePolicy()
        let request = try FuelWellNativeOAuthRequest(
            messageBody: [
                "authorizationURL": "https://project-ref.supabase.co/auth/v1/authorize?provider=google&redirect_to=fuelwell%3A%2F%2Fauth%2Fcallback",
                "provider": "google",
                "next": "/app/dashboard",
            ],
            policy: policy
        )
        XCTAssertEqual(request.provider, "google")
        XCTAssertEqual(request.nextPath, "/app/dashboard")

        XCTAssertThrowsError(
            try FuelWellNativeOAuthRequest(
                messageBody: [
                    "authorizationURL": "https://evil.example/auth/v1/authorize?redirect_to=fuelwell%3A%2F%2Fauth%2Fcallback",
                    "provider": "google",
                ],
                policy: policy
            )
        ) { error in
            XCTAssertEqual(error as? FuelWellNativeOAuthRequestError, .untrustedAuthorizationURL)
        }

        XCTAssertThrowsError(
            try FuelWellNativeOAuthRequest(
                messageBody: [
                    "authorizationURL": "https://project-ref.supabase.co/auth/v1/authorize?redirect_to=fuelwell%3A%2F%2Fauth%2Fcallback",
                    "provider": "github",
                ],
                policy: policy
            )
        ) { error in
            XCTAssertEqual(error as? FuelWellNativeOAuthRequestError, .unsupportedProvider)
        }

        XCTAssertThrowsError(
            try FuelWellNativeOAuthRequest(
                messageBody: [
                    "authorizationURL": "https://attacker-project.supabase.co/auth/v1/authorize?redirect_to=fuelwell%3A%2F%2Fauth%2Fcallback",
                    "provider": "google",
                ],
                policy: policy
            )
        ) { error in
            XCTAssertEqual(error as? FuelWellNativeOAuthRequestError, .untrustedAuthorizationURL)
        }
    }

    func testOAuthBridgeRequiresTheExactStartURLMainFrameOrigin() throws {
        let policy = try makePolicy()

        XCTAssertTrue(
            policy.isTrustedBridgeOrigin(
                scheme: "https",
                host: "fuelwellhealth.com",
                port: 443
            )
        )
        XCTAssertFalse(
            policy.isTrustedBridgeOrigin(
                scheme: "https",
                host: "fuelwell-website.fly.dev",
                port: 443
            )
        )
        XCTAssertFalse(
            policy.isTrustedBridgeOrigin(
                scheme: "http",
                host: "fuelwellhealth.com",
                port: 80
            )
        )
    }

    private func url(_ value: String) throws -> URL {
        try XCTUnwrap(URL(string: value))
    }

    private func queryValue(_ name: String, in url: URL) -> String? {
        URLComponents(url: url, resolvingAgainstBaseURL: false)?
            .queryItems?
            .first(where: { $0.name == name })?
            .value
    }
}
