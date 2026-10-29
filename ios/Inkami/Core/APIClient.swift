import Foundation
import SwiftUI

/// Talks to one Inkami server on behalf of a logged-in user.
///
/// Access tokens are kept in memory and refreshed on demand with the refresh token,
/// which is persisted in the keychain. Concurrent requests share a single refresh.
final class APIClient {
    let baseURL: URL
    let tokenKey: String

    /// Called when the refresh token was rejected and the user has to log in again.
    var onSessionExpired: (() -> Void)?

    private var accessToken: String?
    private var accessTokenExpiry: Date = .distantPast
    private var refreshToken: String? {
        didSet { Keychain.set(refreshToken, for: tokenKey) }
    }
    private var refreshTask: Task<Void, Error>?

    static let session: URLSession = {
        let config = URLSessionConfiguration.default
        config.urlCache = URLCache(
            memoryCapacity: 50 * 1024 * 1024,
            diskCapacity: 500 * 1024 * 1024
        )
        config.timeoutIntervalForRequest = 30
        config.httpAdditionalHeaders = ["User-Agent": userAgent]
        return URLSession(configuration: config)
    }()

    /// Shown in the web dashboard's sessions, e.g. `Inkami-iOS/0.1.0 (iPhone; iOS 27.0; iPhone18,1)`.
    /// The iPad app also runs on Macs and Apple Vision, which report their own platform,
    /// the Apple TV app sends e.g. `(Apple TV; tvOS 27.0; AppleTV14,1)` and the Mac app
    /// `(Mac; macOS 26.6; Mac16,1)`.
    static let userAgent: String = {
        let version = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "0"
        let (device, system, model) = platform
        return "Inkami-iOS/\(version) (\(device); \(system); \(model))"
    }()

    private static var platform: (device: String, system: String, model: String) {
        let processInfo = ProcessInfo.processInfo
        let hostVersion = {
            let v = processInfo.operatingSystemVersion
            return v.patchVersion > 0
                ? "\(v.majorVersion).\(v.minorVersion).\(v.patchVersion)"
                : "\(v.majorVersion).\(v.minorVersion)"
        }()

        #if os(iOS)
        if processInfo.isiOSAppOnMac {
            return ("Mac", "macOS \(hostVersion)", "Mac")
        }
        if #available(iOS 26.1, *), processInfo.isiOSAppOnVision {
            return ("Apple Vision", "visionOS \(hostVersion)", "RealityDevice")
        }
        #endif

        #if os(macOS)
        var size = 0
        sysctlbyname("hw.model", nil, &size, nil, 0)
        var model = [CChar](repeating: 0, count: max(size, 1))
        sysctlbyname("hw.model", &model, &size, nil, 0)
        let modelName = String(decoding: model.prefix { $0 != 0 }.map { UInt8(bitPattern: $0) }, as: UTF8.self)
        return ("Mac", "macOS \(hostVersion)", modelName.isEmpty ? "Mac" : modelName)
        #else
        var systemInfo = utsname()
        uname(&systemInfo)
        let machine = withUnsafeBytes(of: &systemInfo.machine) { bytes in
            String(decoding: bytes.prefix { $0 != 0 }, as: UTF8.self)
        }
        // systemName is "iPadOS" on iPad and "tvOS" on Apple TV
        let device = UIDevice.current
        return (device.model, "\(device.systemName) \(device.systemVersion)", machine)
        #endif
    }

    static let decoder: JSONDecoder = {
        let decoder = JSONDecoder()
        decoder.keyDecodingStrategy = .convertFromSnakeCase
        return decoder
    }()

    init(baseURL: URL, tokens: AuthTokens, tokenKey: String) {
        self.baseURL = baseURL
        self.tokenKey = tokenKey
        apply(tokens)
    }

    /// Restores a session from a stored refresh token. The access token is fetched lazily.
    init(baseURL: URL, refreshToken: String, tokenKey: String) {
        self.baseURL = baseURL
        self.tokenKey = tokenKey
        self.refreshToken = refreshToken
    }

    // MARK: - Requests

    func get<T: Decodable>(_ path: String, query: [URLQueryItem] = []) async throws -> T {
        let data = try await data(path, query: query)
        do {
            return try Self.decoder.decode(T.self, from: data)
        } catch {
            throw APIError.invalidResponse
        }
    }

    /// Performs an authenticated GET and returns the raw body, e.g. for images.
    func data(_ path: String, query: [URLQueryItem] = []) async throws -> Data {
        let url = try Self.url(baseURL, path, query: query)
        var request = URLRequest(url: url)
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        return try await send(request)
    }

    @discardableResult
    func request(_ method: String, _ path: String) async throws -> Data {
        var request = URLRequest(url: try Self.url(baseURL, path))
        request.httpMethod = method
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        return try await send(request)
    }

    @discardableResult
    func request<Body: Encodable>(_ method: String, _ path: String, body: Body) async throws -> Data {
        var request = URLRequest(url: try Self.url(baseURL, path))
        request.httpMethod = method
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONEncoder().encode(body)
        return try await send(request)
    }

    /// Sends a single file as `multipart/form-data`, e.g. a profile picture.
    @discardableResult
    func upload(
        _ path: String,
        method: String = "POST",
        field: String,
        fileName: String,
        mimeType: String,
        data fileData: Data
    ) async throws -> Data {
        let boundary = "Boundary-\(UUID().uuidString)"
        var body = Data()
        body.append(Data("--\(boundary)\r\n".utf8))
        body.append(Data("Content-Disposition: form-data; name=\"\(field)\"; filename=\"\(fileName)\"\r\n".utf8))
        body.append(Data("Content-Type: \(mimeType)\r\n\r\n".utf8))
        body.append(fileData)
        body.append(Data("\r\n--\(boundary)--\r\n".utf8))

        var request = URLRequest(url: try Self.url(baseURL, path))
        request.httpMethod = method
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.setValue("multipart/form-data; boundary=\(boundary)", forHTTPHeaderField: "Content-Type")
        request.httpBody = body
        return try await send(request)
    }

    /// Revokes the refresh token on the server. Errors are ignored, the local session is
    /// discarded either way. Pass `revoke: false` when the server can't be reached.
    func logout(revoke: Bool = true) async {
        refreshTask?.cancel()
        if revoke, let refreshToken {
            _ = try? await Self.postJSON(
                baseURL, "auth/logout", body: ["refreshToken": refreshToken]
            )
        }
        accessToken = nil
        refreshToken = nil
    }

    /// A GET request with a fresh access token, for transfers that don't go through `send`,
    /// e.g. background downloads.
    func authorizedRequest(_ path: String) async throws -> URLRequest {
        try await authorize(URLRequest(url: try Self.url(baseURL, path)))
    }

    private func authorize(_ request: URLRequest) async throws -> URLRequest {
        if accessToken == nil || accessTokenExpiry <= .now {
            try await refreshTokens()
        }
        var request = request
        if let accessToken {
            request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        }
        return request
    }

    private func send(_ request: URLRequest, isRetry: Bool = false) async throws -> Data {
        let request = try await authorize(request)

        let (data, response) = try await Self.session.data(for: request)
        guard let http = response as? HTTPURLResponse else { throw APIError.invalidResponse }

        if http.statusCode == 401 && !isRetry {
            accessToken = nil
            return try await send(request, isRetry: true)
        }
        guard (200..<300).contains(http.statusCode) else {
            throw Self.error(from: data, status: http.statusCode)
        }
        return data
    }

    // MARK: - Token refresh

    private func refreshTokens() async throws {
        if let refreshTask {
            return try await refreshTask.value
        }

        let task = Task { [baseURL, refreshToken] in
            guard let refreshToken else { throw APIError.sessionExpired }
            let (data, status) = try await Self.postJSON(
                baseURL, "auth/refresh", body: ["refreshToken": refreshToken]
            )
            if status == 401 { throw APIError.sessionExpired }
            guard (200..<300).contains(status) else {
                throw Self.error(from: data, status: status)
            }
            guard let tokens = try? Self.decoder.decode(AuthTokens.self, from: data) else {
                throw APIError.invalidResponse
            }
            apply(tokens)
        }
        refreshTask = task
        defer { refreshTask = nil }

        do {
            try await task.value
        } catch APIError.sessionExpired {
            accessToken = nil
            refreshToken = nil
            onSessionExpired?()
            throw APIError.sessionExpired
        }
    }

    private func apply(_ tokens: AuthTokens) {
        accessToken = tokens.accessToken
        // refresh a little early so requests don't race the expiry
        accessTokenExpiry = .now.addingTimeInterval(TimeInterval(max(tokens.expiresIn - 30, 0)))
        refreshToken = tokens.refreshToken
    }

    // MARK: - Unauthenticated endpoints

    /// Finds the Inkami server behind user input like `series.example.com` or `192.168.1.5:3000`.
    /// Without a scheme, HTTPS is tried first, then HTTP.
    static func discoverServer(_ input: String) async throws -> (URL, ServerInfo) {
        var trimmed = input.trimmingCharacters(in: .whitespacesAndNewlines)
        while trimmed.hasSuffix("/") { trimmed.removeLast() }
        guard !trimmed.isEmpty else { throw APIError.invalidURL }

        let candidates = trimmed.contains("://")
            ? [trimmed]
            : ["https://\(trimmed)", "http://\(trimmed)"]

        var lastError: Error = APIError.notAnInkamiServer
        for candidate in candidates {
            guard let url = URL(string: candidate), url.host() != nil else {
                throw APIError.invalidURL
            }
            do {
                return (url, try await about(url))
            } catch {
                lastError = error
            }
        }
        throw lastError
    }

    /// Checks that an Inkami server answers at `baseURL`.
    static func about(_ baseURL: URL) async throws -> ServerInfo {
        var request = URLRequest(url: try Self.url(baseURL, "about"))
        request.timeoutInterval = 8
        request.cachePolicy = .reloadIgnoringLocalCacheData
        let (data, response) = try await session.data(for: request)
        guard (response as? HTTPURLResponse)?.statusCode == 200,
              let info = try? decoder.decode(ServerInfo.self, from: data),
              info.status == "ok"
        else { throw APIError.notAnInkamiServer }
        return info
    }

    static func logoURL(_ baseURL: URL, version: Int) throws -> URL {
        try url(baseURL, "logo", query: [URLQueryItem(name: "v", value: String(version))])
    }

    enum LoginResult {
        case success(AuthTokens)
        case requiresTOTP
    }

    static func login(
        baseURL: URL,
        username: String,
        password: String,
        totpToken: String? = nil,
        backupCode: String? = nil
    ) async throws -> LoginResult {
        var body = ["username": username, "password": password, "client": "app"]
        if let totpToken { body["totpToken"] = totpToken }
        if let backupCode { body["backupCode"] = backupCode }

        let (data, status) = try await postJSON(baseURL, "auth/login", body: body)

        if status == 422,
           let errorBody = try? decoder.decode(ServerErrorBody.self, from: data),
           errorBody.requiresTOTP == true {
            return .requiresTOTP
        }
        guard (200..<300).contains(status) else {
            throw error(from: data, status: status)
        }
        guard let tokens = try? decoder.decode(AuthTokens.self, from: data) else {
            throw APIError.invalidResponse
        }
        return .success(tokens)
    }

    // MARK: - Helpers

    private static func url(_ baseURL: URL, _ path: String, query: [URLQueryItem] = []) throws -> URL {
        // `path` may contain its own query string, e.g. "series/abc/cover?v=2"
        guard var components = URLComponents(
            url: baseURL.appending(path: "api/v1"),
            resolvingAgainstBaseURL: false
        ) else { throw APIError.invalidURL }

        let parts = path.split(separator: "?", maxSplits: 1)
        components.path += "/" + parts[0]
        var items = parts.count > 1 ? URLComponents(string: "?" + parts[1])?.queryItems ?? [] : []
        items += query
        components.queryItems = items.isEmpty ? nil : items

        guard let url = components.url else { throw APIError.invalidURL }
        return url
    }

    private static func postJSON(
        _ baseURL: URL,
        _ path: String,
        body: [String: String]
    ) async throws -> (Data, Int) {
        var request = URLRequest(url: try url(baseURL, path))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.httpBody = try JSONEncoder().encode(body)
        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse else { throw APIError.invalidResponse }
        return (data, http.statusCode)
    }

    private static func error(from data: Data, status: Int) -> APIError {
        let message = (try? decoder.decode(ServerErrorBody.self, from: data))?.error
        return .http(status: status, message: message)
    }
}

extension EnvironmentValues {
    @Entry var apiClient: APIClient?
}
