@testable import FuelWellApp
import Foundation
import WebKit
import XCTest

final class ReleaseManifestTests: XCTestCase {
    private let manifestURLString = "https://fuelwellhealth.com/.well-known/fuelwell-release"

    override func tearDown() {
        ManifestURLProtocol.reset()
        super.tearDown()
    }

    func testBuildSettingsBindTheManifestToTheStartURLOrigin() throws {
        let binding = try ReleaseBinding(infoDictionary: settings())

        XCTAssertEqual(binding.startURL.absoluteString, "https://fuelwellhealth.com/app/dashboard")
        XCTAssertEqual(binding.manifestURL.absoluteString, manifestURLString)
        XCTAssertEqual(
            binding.expectedManifest,
            ReleaseManifest(schemaVersion: 2, provider: "fly", packageVersion: "2.0.0", flyAppName: "fuelwell-website")
        )
    }

    func testManifestURLKeepsAnExplicitStartURLPort() throws {
        var values = settings()
        values["FuelWellStartURL"] = "https://fuelwellhealth.com:8443/app/dashboard?tab=today#top"

        let binding = try ReleaseBinding(infoDictionary: values)
        XCTAssertEqual(
            binding.manifestURL.absoluteString,
            "https://fuelwellhealth.com:8443/.well-known/fuelwell-release"
        )
    }

    func testMissingBuildSettingFailsClosed() {
        var values = settings()
        values["FuelWellExpectedFlyAppName"] = nil

        XCTAssertThrowsError(try ReleaseBinding(infoDictionary: values)) { error in
            XCTAssertEqual(
                error as? ReleaseBindingError,
                .invalidConfiguration("Missing release setting: FuelWellExpectedFlyAppName.")
            )
        }
    }

    func testNonHTTPSOrCredentialedStartURLFailsClosed() {
        var values = settings()
        values["FuelWellStartURL"] = "http://fuelwellhealth.com/app/dashboard"
        XCTAssertThrowsError(try ReleaseBinding(infoDictionary: values))
        values["FuelWellStartURL"] = "https://operator@fuelwellhealth.com/app/dashboard"
        XCTAssertThrowsError(try ReleaseBinding(infoDictionary: values))
        values["FuelWellStartURL"] = "$(FUELWELL_START_URL)"
        XCTAssertThrowsError(try ReleaseBinding(infoDictionary: values))
    }

    func testMatchingManifestPassesWhateverItsGitSHA() async throws {
        let first = try await fetchError(body: liveManifest())
        XCTAssertNil(first)
        let second = try await fetchError(body: liveManifest(gitSha: String(repeating: "f", count: 40)))
        XCTAssertNil(second)

        let request = try XCTUnwrap(ManifestURLProtocol.requests.last)
        XCTAssertEqual(request.url?.absoluteString, manifestURLString)
        XCTAssertEqual(request.cachePolicy, .reloadIgnoringLocalAndRemoteCacheData)
    }

    func testEachVersionFieldMismatchFails() async throws {
        let cases: [String: (override: [String: Any], label: String)] = [
            "provider": (["provider": "vercel"], "provider"),
            "app name": (["flyAppName": "fuelwell-staging"], "Fly app name"),
            "package version": (["packageVersion": "2.0.1"], "package version"),
            "schema": (["schemaVersion": 1], "schema version"),
        ]
        for (name, testCase) in cases {
            let error = try await fetchError(body: liveManifest(overriding: testCase.override))
            XCTAssertEqual(error, .manifestMismatch([testCase.label]), name)
        }
    }

    func testEveryVersionMismatchIsReported() throws {
        let binding = try ReleaseBinding(infoDictionary: settings())
        let mismatched = ReleaseManifest(
            schemaVersion: 1,
            provider: "vercel",
            packageVersion: "9.9.9",
            flyAppName: "other-app"
        )

        XCTAssertThrowsError(try binding.validate(mismatched)) { error in
            XCTAssertEqual(
                error as? ReleaseBindingError,
                .manifestMismatch(["schema version", "provider", "Fly app name", "package version"])
            )
        }
    }

    func testNonOKResponseFailsClosed() async throws {
        let error = try await fetchError(statusCode: 503, body: liveManifest())
        XCTAssertEqual(error, .manifestUnavailable)
    }

    func testResponseFromAnotherURLFailsClosed() async throws {
        let redirected = try XCTUnwrap(URL(string: "https://fuelwell-website.fly.dev/.well-known/fuelwell-release"))
        let error = try await fetchError(responseURL: redirected, body: liveManifest())
        XCTAssertEqual(error, .manifestUnavailable)
    }

    func testUndecodableOrSchemaOneManifestFailsClosed() async throws {
        let garbage = try await fetchError(body: Data("not json".utf8))
        XCTAssertEqual(garbage, .invalidManifest)

        let schemaOne = try JSONSerialization.data(withJSONObject: [
            "schemaVersion": 1,
            "packageVersion": "2.0.0",
            "gitSha": String(repeating: "a", count: 40),
            "vercelDeploymentId": "dpl_candidate",
            "deploymentUrl": "https://fuelwell-a1b2c3.vercel.app",
            "environment": "production",
        ])
        let legacy = try await fetchError(body: schemaOne)
        XCTAssertEqual(legacy, .invalidManifest)
    }

    func testDisplayErrorUsesBoundedNetworkMessages() {
        XCTAssertEqual(
            FuelWellDisplayError.message(for: URLError(.notConnectedToInternet)),
            "FuelWell can’t connect right now. Check your internet connection and try again."
        )
        XCTAssertEqual(
            FuelWellDisplayError.message(for: URLError(.timedOut)),
            "FuelWell is taking longer than expected. Check your connection and try again."
        )
        XCTAssertEqual(
            FuelWellDisplayError.message(
                for: NSError(
                    domain: WKError.errorDomain,
                    code: WKError.webContentProcessTerminated.rawValue
                )
            ),
            "FuelWell is temporarily unavailable. Try again in a moment."
        )
    }

    func testDisplayErrorPreservesReleaseBindingGuidanceAndIgnoresCancellation() {
        let releaseError = ReleaseBindingError.manifestUnavailable

        XCTAssertEqual(
            FuelWellDisplayError.message(for: releaseError),
            releaseError.localizedDescription
        )
        XCTAssertTrue(FuelWellDisplayError.shouldIgnore(URLError(.cancelled)))
        XCTAssertFalse(FuelWellDisplayError.shouldIgnore(URLError(.timedOut)))
    }

    private func settings() -> [String: Any] {
        [
            "FuelWellStartURL": "https://fuelwellhealth.com/app/dashboard",
            "FuelWellExpectedPackageVersion": "2.0.0",
            "FuelWellExpectedFlyAppName": "fuelwell-website",
            "FuelWellReleaseSchemaVersion": "2"
        ]
    }

    private func liveManifest(
        gitSha: String = "0123456789abcdef0123456789abcdef01234567",
        overriding overrides: [String: Any] = [:]
    ) throws -> Data {
        var manifest: [String: Any] = [
            "schemaVersion": 2,
            "provider": "fly",
            "packageVersion": "2.0.0",
            "gitSha": gitSha,
            "flyAppName": "fuelwell-website",
            "flyImageRef": "registry.fly.io/fuelwell-website:deployment-01ABCDEFGHJKMNPQRSTVWXYZ01",
            "appUrl": "https://fuelwell-website.fly.dev",
        ]
        manifest.merge(overrides) { _, override in override }
        return try JSONSerialization.data(withJSONObject: manifest)
    }

    private func fetchError(
        statusCode: Int = 200,
        responseURL: URL? = nil,
        body: Data
    ) async throws -> ReleaseBindingError? {
        let binding = try ReleaseBinding(infoDictionary: settings())
        ManifestURLProtocol.stub(statusCode: statusCode, responseURL: responseURL, body: body)
        let configuration = URLSessionConfiguration.ephemeral
        configuration.protocolClasses = [ManifestURLProtocol.self]
        let session = URLSession(configuration: configuration)
        defer { session.invalidateAndCancel() }

        do {
            try await binding.fetchAndValidate(using: session)
            return nil
        } catch {
            return try XCTUnwrap(error as? ReleaseBindingError)
        }
    }
}

private final class ManifestURLProtocol: URLProtocol, @unchecked Sendable {
    nonisolated(unsafe) private static var statusCode = 200
    nonisolated(unsafe) private static var responseURL: URL?
    nonisolated(unsafe) private static var body = Data()
    nonisolated(unsafe) static var requests: [URLRequest] = []

    static func stub(statusCode: Int, responseURL: URL?, body: Data) {
        self.statusCode = statusCode
        self.responseURL = responseURL
        self.body = body
    }

    static func reset() {
        stub(statusCode: 200, responseURL: nil, body: Data())
        requests = []
    }

    override static func canInit(with request: URLRequest) -> Bool {
        true
    }

    override static func canonicalRequest(for request: URLRequest) -> URLRequest {
        request
    }

    override func startLoading() {
        Self.requests.append(self.request)
        guard
            let url = Self.responseURL ?? self.request.url,
            let response = HTTPURLResponse(
                url: url,
                statusCode: Self.statusCode,
                httpVersion: nil,
                headerFields: ["Content-Type": "application/json"]
            )
        else {
            self.client?.urlProtocol(self, didFailWithError: URLError(.badURL))
            return
        }

        self.client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        self.client?.urlProtocol(self, didLoad: Self.body)
        self.client?.urlProtocolDidFinishLoading(self)
    }

    override func stopLoading() {}
}
