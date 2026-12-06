import XCTest

@MainActor
// swiftlint:disable type_body_length
final class FuelWellCriticalPathUITests: XCTestCase {
    private let launchTimeout: TimeInterval = 45
    private let routeTimeout: TimeInterval = 20
    private let liveInferenceTimeout: TimeInterval = 90

    override func setUp() {
        super.setUp()
        continueAfterFailure = false
    }

    func testAppStoreCustomerScreenshots() {
        XCUIDevice.shared.orientation = .portrait

        let app = launchBoundRelease()
        defer { app.terminate() }

        let screenshots = [
            AppStoreScreenshot(name: "01-today", navLabel: "Home", destinationLabel: "Today"),
            AppStoreScreenshot(name: "02-log-meal", navLabel: "Log", destinationLabel: "Log a meal"),
            AppStoreScreenshot(name: "03-coach", navLabel: "Coach", destinationLabel: "Message Coach"),
            AppStoreScreenshot(name: "04-workouts", navLabel: "Move", destinationLabel: "Workouts"),
            AppStoreScreenshot(
                name: "05-grocery-list",
                navLabel: "Quick log",
                quickLogTile: "Add groceries",
                destinationLabel: "Groceries"
            ),
            AppStoreScreenshot(
                name: "06-daily-review",
                navLabel: "Quick log",
                quickLogTile: "Daily review",
                destinationLabel: "Daily review"
            ),
        ]

        for screenshot in screenshots {
            let destination = element(in: app, label: screenshot.destinationLabel)
            if !destination.exists {
                navigate(navLabel: screenshot.navLabel, quickLogTile: screenshot.quickLogTile, in: app)
            }
            XCTAssertTrue(
                destination.waitForExistence(timeout: routeTimeout),
                "\(screenshot.quickLogTile ?? screenshot.navLabel) did not reach \(screenshot.destinationLabel)."
            )
            captureAppStoreSnapshot(screenshot.name, in: app)
        }
    }

    func testBoundWebReleaseLaunchesDashboard() {
        let app = launchBoundRelease()
        defer { app.terminate() }

        XCTAssertTrue(app.webViews.firstMatch.exists, "FuelWell must launch its release-bound WKWebView.")
        XCTAssertTrue(element(in: app, label: "Home").exists, "The bound web release did not reach the dashboard.")
        assertNoLoadFailure(in: app)
        attachTestEvidence("bound-dashboard", in: app)
    }

    func testPrimaryRoutesNavigateWithoutDeadLinks() {
        let app = launchBoundRelease()
        defer { app.terminate() }

        let routes = [
            Route(navLabel: "Log", destinationLabel: "Log a meal"),
            Route(navLabel: "Coach", destinationLabel: "Message Coach"),
            Route(navLabel: "Move", destinationLabel: "Workouts"),
            Route(navLabel: "Quick log", quickLogTile: "Add groceries", destinationLabel: "Groceries"),
            Route(navLabel: "Quick log", quickLogTile: "Daily review", destinationLabel: "Daily review"),
            Route(navLabel: "Home", destinationLabel: "Today"),
        ]

        for route in routes {
            navigate(navLabel: route.navLabel, quickLogTile: route.quickLogTile, in: app)
            let routeName = route.quickLogTile ?? route.navLabel
            XCTAssertTrue(
                element(in: app, label: route.destinationLabel).waitForExistence(timeout: routeTimeout),
                "\(routeName) did not reach \(route.destinationLabel)."
            )
            assertNoLoadFailure(in: app)
            attachTestEvidence("route-\(routeName.lowercased().replacingOccurrences(of: " ", with: "-"))", in: app)
        }
    }

    func testCoachAnswersThroughTheBoundWKWebView() {
        let app = launchBoundRelease()
        defer { app.terminate() }

        tap(label: "Coach", in: app)

        let composer = element(in: app, label: "Message Coach")
        XCTAssertTrue(composer.waitForExistence(timeout: routeTimeout))
        // Earlier runs leave answers in today's chat; a new chat keeps the check to this run's answer.
        tap(label: "New chat", in: app)
        XCTAssertTrue(composer.waitForExistence(timeout: routeTimeout))
        XCTAssertTrue(element(in: app, label: "Send").exists)
        XCTAssertTrue(element(in: app, label: "Attach screenshot, menu, photo, or file").exists)

        composer.tap()
        composer.typeText("What is Neptune? Answer in one short sentence.")
        tap(label: "Send", in: app)

        // Bold text splits an answer into several text nodes, so each term is its own check.
        let factualAnswer = NSPredicate(
            format: "label CONTAINS[c] 'planet' OR label CONTAINS[c] 'ice giant' "
                + "OR label CONTAINS[c] 'solar system' OR label CONTAINS[c] 'eighth'"
        )
        XCTAssertTrue(
            app.staticTexts.matching(factualAnswer).firstMatch.waitForExistence(timeout: liveInferenceTimeout),
            "Coach did not return a factual live answer inside the bound WKWebView."
        )
        let answerNamesNeptune = NSPredicate(
            format: "label CONTAINS[c] 'Neptune' AND NOT (label BEGINSWITH[c] 'What is Neptune')"
        )
        XCTAssertTrue(
            app.staticTexts.matching(answerNamesNeptune).firstMatch.exists,
            "The Coach answer does not name Neptune."
        )
        let rejectedTexts = [
            "credit balance",
            "local fallback",
            "temporarily unavailable",
            "Something broke mid-thought"
        ]
        for rejectedText in rejectedTexts {
            let rejected = NSPredicate(format: "label CONTAINS[c] %@", rejectedText)
            XCTAssertFalse(
                app.staticTexts.matching(rejected).firstMatch.exists,
                "Coach displayed rejected fallback text: \(rejectedText)"
            )
        }
        assertNoLoadFailure(in: app)
        attachTestEvidence("coach-live-answer", in: app)
    }

    func testAccessibilityTextSizeKeepsPrimaryNavigationUsable() {
        let app = launchBoundRelease(
            additionalLaunchArguments: [
                "-UIPreferredContentSizeCategoryName",
                "UICTContentSizeCategoryAccessibilityExtraExtraExtraLarge",
            ]
        )
        defer { app.terminate() }

        for label in bottomNavigationLabels {
            let control = element(in: app, label: label)
            XCTAssertTrue(control.exists, "Missing \(label) at an accessibility text size.")
            XCTAssertTrue(control.isHittable, "\(label) is not usable at an accessibility text size.")
        }

        assertNoLoadFailure(in: app)
        attachTestEvidence("accessibility-text-primary-navigation", in: app)
    }

    func testNativeBackControlReturnsThroughWebHistory() {
        let app = launchShellFixture()
        defer { app.terminate() }

        tap(label: "Open internal test page", in: app)
        XCTAssertTrue(element(in: app, label: "Second screen").waitForExistence(timeout: routeTimeout))

        let back = element(in: app, label: "FuelWell Back")
        XCTAssertTrue(back.waitForExistence(timeout: routeTimeout), "Web history must expose a native Back control.")
        XCTAssertTrue(back.isHittable, "The native Back control must be accessible and tappable.")
        back.tap()

        XCTAssertTrue(element(in: app, label: "Shell test home").waitForExistence(timeout: routeTimeout))
        XCTAssertFalse(back.exists, "Back must disappear when no web history remains.")
        attachTestEvidence("shell-native-back", in: app)
    }

    func testExternalLinksAreRoutedOutsideTheFuelWellWebView() {
        let app = launchShellFixture()
        defer { app.terminate() }

        tap(label: "Open external test link", in: app)
        XCTAssertTrue(
            shellStatus(in: app, containing: "External link opened outside FuelWell")
                .waitForExistence(timeout: routeTimeout),
            "External HTTPS links must be intercepted instead of loading in FuelWell."
        )
        XCTAssertTrue(element(in: app, label: "Shell test home").exists)
        attachTestEvidence("shell-external-link", in: app)
    }

    func testDeepLinkCallbackReturnsIntoTheBoundWebSession() {
        let app = launchShellFixture()
        defer { app.terminate() }

        tap(label: "Open FuelWell deep link", in: app)
        XCTAssertTrue(
            element(in: app, label: "Deep link received").waitForExistence(timeout: routeTimeout),
            "FuelWell deep links must return to a trusted route in the existing WKWebView."
        )
        attachTestEvidence("shell-deep-link-handoff", in: app)
    }

    func testNativeOAuthRequestLeavesTheEmbeddedWebView() {
        let app = launchShellFixture()
        defer { app.terminate() }

        tap(label: "Start native Google sign in", in: app)
        XCTAssertTrue(
            shellStatus(in: app, containing: "Native OAuth requested for Google")
                .waitForExistence(timeout: routeTimeout),
            "OAuth must hand off to the native authentication session bridge."
        )
        XCTAssertTrue(element(in: app, label: "Shell test home").exists)
        attachTestEvidence("shell-native-oauth-handoff", in: app)
    }

    func testFileUploadControlOpensTheSystemPicker() {
        let app = launchShellFixture()
        defer { app.terminate() }

        tap(label: "Choose a file", in: app)
        XCTAssertTrue(
            app.buttons["Choose File"].waitForExistence(timeout: routeTimeout),
            "The WKWebView file input must expose the iOS file picker option."
        )
        XCTAssertTrue(app.buttons["Photo Library"].exists, "The upload control must retain photo-library access.")
        XCTAssertTrue(app.buttons["Take Photo or Video"].exists, "The upload control must retain camera access.")
        attachTestEvidence("shell-file-upload-picker", in: app)
    }

    func testDownloadUsesTheNativeDownloadPath() {
        let app = launchShellFixture()
        defer { app.terminate() }

        tap(label: "Download account export", in: app)
        XCTAssertTrue(
            shellStatus(in: app, containing: "Download")
                .waitForExistence(timeout: routeTimeout),
            "Download responses must enter WKDownload instead of rendering as a web page."
        )
        attachTestEvidence("shell-native-download", in: app)
    }

    func testCameraAndLocationPermissionPurposesAreConfigured() {
        let app = launchShellFixture()
        defer { app.terminate() }

        tap(label: "Inspect permission configuration", in: app)
        XCTAssertTrue(
            shellStatus(in: app, containing: "Camera and location permissions configured")
                .waitForExistence(timeout: routeTimeout),
            "The shipping app must declare camera and location purpose strings."
        )
        attachTestEvidence("shell-permission-purposes", in: app)
    }

    private func launchBoundRelease(additionalLaunchArguments: [String] = []) -> XCUIApplication {
        let app = XCUIApplication()
        setupSnapshot(app)
        app.launchArguments += ["--fuelwell-candidate-ui-test"]
        app.launchArguments += additionalLaunchArguments
        app.launch()

        XCTAssertTrue(
            app.webViews.firstMatch.waitForExistence(timeout: launchTimeout),
            launchFailureMessage(in: app)
        )
        authenticateIfNeeded(in: app)
        dismissKeyboardIntroductionIfNeeded(in: app)
        XCTAssertTrue(
            element(in: app, label: "Home").waitForExistence(timeout: launchTimeout),
            launchFailureMessage(in: app)
        )
        XCTAssertFalse(
            element(in: app, label: "Sample mode").exists,
            "The candidate opened in Sample mode, not a signed-in session. Check the deployment's preview setting."
        )
        assertNoLoadFailure(in: app)
        return app
    }

    private func launchShellFixture() -> XCUIApplication {
        let app = XCUIApplication()
        setupSnapshot(app)
        app.launchArguments += ["--fuelwell-shell-ui-test"]
        app.launch()

        XCTAssertTrue(
            app.webViews.firstMatch.waitForExistence(timeout: launchTimeout),
            "The deterministic WKWebView shell fixture did not launch."
        )
        XCTAssertTrue(
            element(in: app, label: "Shell test home").waitForExistence(timeout: launchTimeout),
            "The deterministic WKWebView shell fixture did not become ready."
        )
        return app
    }

    private func shellStatus(in app: XCUIApplication, containing text: String) -> XCUIElement {
        let predicate = NSPredicate(format: "label CONTAINS[c] %@ OR value CONTAINS[c] %@", text, text)
        return app.descendants(matching: .any).matching(predicate).firstMatch
    }

    private func authenticateIfNeeded(in app: XCUIApplication) {
        // The release check and the web app's first load can take a while; either screen may come first.
        let welcome = app.staticTexts["Welcome back"]
        let home = element(in: app, label: "Home")
        let deadline = Date().addingTimeInterval(launchTimeout)
        while !welcome.exists, !home.exists, Date() < deadline {
            _ = welcome.waitForExistence(timeout: 1)
        }
        guard welcome.exists else { return }

        guard
            let email = credential("FUELWELL_UI_TEST_EMAIL", fallback: "FUELWELL_CANDIDATE_EMAIL"),
            let password = credential("FUELWELL_UI_TEST_PASSWORD", fallback: "FUELWELL_CANDIDATE_PASSWORD")
        else {
            XCTFail("Candidate requires sign-in. Set FUELWELL_UI_TEST_EMAIL and FUELWELL_UI_TEST_PASSWORD.")
            return
        }

        let emailField = app.textFields["Email"]
        let passwordField = app.secureTextFields["Password"]
        XCTAssertTrue(emailField.waitForExistence(timeout: routeTimeout), "The sign-in form has no Email field.")
        XCTAssertTrue(passwordField.exists, "The sign-in form has no Password field.")
        emailField.tap()
        dismissKeyboardIntroductionIfNeeded(in: app)
        emailField.tap()
        emailField.typeText(email)
        passwordField.tap()
        // Return submits the form, which a Sign in button hidden under the keyboard cannot.
        passwordField.typeText(password + "\n")
    }

    // The scheme passes $(FUELWELL_UI_TEST_*) through unexpanded when the build has no such setting;
    // the script then provides FUELWELL_CANDIDATE_* through the TEST_RUNNER_ prefix.
    private func credential(_ name: String, fallback: String) -> String? {
        let environment = ProcessInfo.processInfo.environment
        for key in [name, fallback] {
            if let value = environment[key], !value.isEmpty, !value.hasPrefix("$(") { return value }
        }
        return nil
    }

    // The phone tab bar (SHL-02). Groceries and Review moved into the Quick log
    // sheet, so they are reached by navigate(navLabel:quickLogTile:in:).
    private let bottomNavigationLabels = ["Home", "Log", "Quick log", "Coach", "Move"]
    // FuelWellApp.swift's error card title, with its curly apostrophe.
    private let loadFailureTitle = "FuelWell couldn\u{2019}t open"
    private let quickLogSheetTitle = "What are you adding?"

    private func navigate(navLabel: String, quickLogTile: String?, in app: XCUIApplication) {
        tap(label: navLabel, in: app)
        guard let quickLogTile else { return }

        XCTAssertTrue(
            element(in: app, label: quickLogSheetTitle).waitForExistence(timeout: routeTimeout),
            "The Quick log sheet did not open."
        )
        // The sheet renders last in the document, so its tile is the last link
        // with that label; page content may repeat the words.
        let tiles = app.links.matching(NSPredicate(format: "label == %@", quickLogTile))
        XCTAssertTrue(
            tiles.firstMatch.waitForExistence(timeout: routeTimeout),
            "Missing Quick log tile: \(quickLogTile)"
        )
        let tile = tiles.element(boundBy: tiles.count - 1)
        // The sheet slides in, so the tile is not hittable until it settles.
        let hittable = XCTNSPredicateExpectation(predicate: NSPredicate(format: "hittable == true"), object: tile)
        XCTAssertEqual(
            XCTWaiter().wait(for: [hittable], timeout: routeTimeout),
            .completed,
            "Quick log tile is not tappable: \(quickLogTile)"
        )
        tile.tap()

        let sheetTitle = element(in: app, label: quickLogSheetTitle)
        let closed = expectation(for: NSPredicate(format: "exists == false"), evaluatedWith: sheetTitle)
        wait(for: [closed], timeout: routeTimeout)
    }

    private func tap(label: String, in app: XCUIApplication) {
        let target = element(in: app, label: label)
        XCTAssertTrue(target.waitForExistence(timeout: routeTimeout), "Missing navigation control: \(label)")

        if bottomNavigationLabels.contains(label) {
            dismissKeyboardIntroductionIfNeeded(in: app)
            // Concurrent WebKit screenshot runs can expose a visible link with a
            // transiently invalid accessibility activation point. Tap the center
            // of the semantic control's visible frame instead.
            let targetFrame = target.frame
            let appFrame = app.frame
            XCTAssertFalse(targetFrame.isEmpty, "Navigation control has no visible frame: \(label)")
            let x = (targetFrame.midX - appFrame.minX) / appFrame.width
            let y = (targetFrame.midY - appFrame.minY) / appFrame.height
            app.coordinate(withNormalizedOffset: CGVector(dx: x, dy: y)).tap()
            return
        }

        XCTAssertTrue(target.isHittable, "Navigation control is not tappable: \(label)")
        target.tap()
    }

    private func dismissKeyboardIntroductionIfNeeded(in app: XCUIApplication) {
        let continueButton = app.buttons["Continue"]
        guard continueButton.waitForExistence(timeout: 2) else { return }

        XCTAssertTrue(continueButton.isHittable, "The iOS keyboard introduction must be dismissible.")
        continueButton.tap()
        XCTAssertFalse(
            continueButton.waitForExistence(timeout: 3),
            "The iOS keyboard introduction obscured the candidate after dismissal."
        )
    }

    private func element(in app: XCUIApplication, label: String) -> XCUIElement {
        let predicate = NSPredicate(format: "label == %@ OR identifier == %@", label, label)
        return app.descendants(matching: .any).matching(predicate).firstMatch
    }

    private func assertNoLoadFailure(in app: XCUIApplication) {
        XCTAssertFalse(app.staticTexts[loadFailureTitle].exists, "FuelWell showed its load failure screen.")
        XCTAssertFalse(app.staticTexts["Internal Server Error"].exists)
        XCTAssertFalse(app.staticTexts["This site can't be reached"].exists)
    }

    private func launchFailureMessage(in app: XCUIApplication) -> String {
        if app.staticTexts[loadFailureTitle].exists {
            return "The native release-binding gate rejected or could not reach the candidate."
        }
        return "The release-bound WKWebView did not become ready."
    }

    private func captureAppStoreSnapshot(_ name: String, in app: XCUIApplication) {
        let excludedLabels = [
            "Welcome back",
            "Sign in",
            "Create your account",
            "Shell test home",
            "FuelWell could not load",
            loadFailureTitle,
            "Internal Server Error",
            "This site can't be reached",
            "Choose File",
            "Photo Library",
            "Take Photo or Video",
        ]

        for label in excludedLabels {
            XCTAssertFalse(
                element(in: app, label: label).exists,
                "App Store screenshot \(name) contains excluded UI: \(label)."
            )
        }
        assertNoLoadFailure(in: app)
        snapshot(name, timeWaitingForIdle: 0)
        attachTestEvidence(name, in: app)
    }

    private func attachTestEvidence(_ name: String, in app: XCUIApplication) {
        let attachment = XCTAttachment(screenshot: app.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }
}
// swiftlint:enable type_body_length

private struct Route {
    let navLabel: String
    var quickLogTile: String?
    let destinationLabel: String

    init(navLabel: String, quickLogTile: String? = nil, destinationLabel: String) {
        self.navLabel = navLabel
        self.quickLogTile = quickLogTile
        self.destinationLabel = destinationLabel
    }
}

private struct AppStoreScreenshot {
    let name: String
    let navLabel: String
    var quickLogTile: String?
    let destinationLabel: String

    init(name: String, navLabel: String, quickLogTile: String? = nil, destinationLabel: String) {
        self.name = name
        self.navLabel = navLabel
        self.quickLogTile = quickLogTile
        self.destinationLabel = destinationLabel
    }
}
