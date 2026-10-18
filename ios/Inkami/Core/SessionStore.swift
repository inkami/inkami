import Foundation
import Observation

/// Owns the current login. The server URL is kept in user defaults,
/// the refresh token in the keychain (see `APIClient`).
@Observable
final class SessionStore {
    private(set) var client: APIClient?
    private(set) var serverVersion: String?
    private(set) var serverName: String?
    private(set) var logoVersion: Int?
    private(set) var connection: Connection = .online
    /// Set when the session ended without the user logging out, shown on the login screen.
    var expiredMessage: String?

    enum Connection: Equatable {
        case checking
        case online
        case unreachable(message: String)
        case offline
    }

    private static let serverURLKey = "serverURL"
    private static let serverVersionKey = "serverVersion"
    private static let serverNameKey = "serverName"
    private static let logoVersionKey = "logoVersion"

    /// The last server the user connected to, used to prefill the server screen.
    var lastServerURL: String? {
        UserDefaults.standard.string(forKey: Self.serverURLKey)
    }

    init() {
        guard let urlString = UserDefaults.standard.string(forKey: Self.serverURLKey),
              let url = URL(string: urlString),
              let refreshToken = Keychain.get(APIClient.refreshTokenKey)
        else { return }

        serverVersion = UserDefaults.standard.string(forKey: Self.serverVersionKey)
        serverName = UserDefaults.standard.string(forKey: Self.serverNameKey)
        logoVersion = UserDefaults.standard.object(forKey: Self.logoVersionKey) as? Int
        connection = .checking
        activate(APIClient(baseURL: url, refreshToken: refreshToken))
        Task { await checkConnection() }
    }

    func signIn(baseURL: URL, server: ServerInfo, tokens: AuthTokens) {
        UserDefaults.standard.set(baseURL.absoluteString, forKey: Self.serverURLKey)
        apply(server)
        expiredMessage = nil
        connection = .online
        activate(APIClient(baseURL: baseURL, tokens: tokens))
    }

    func signOut() async {
        let isReachable = connection == .online
        await client?.logout(revoke: isReachable)
        client = nil
        connection = .online
    }

    func checkConnection() async {
        guard let client else { return }
        connection = .checking
        do {
            apply(try await APIClient.about(client.baseURL))
            connection = .online
        } catch {
            connection = .unreachable(message: error.localizedDescription)
        }
    }

    func goOffline() {
        guard client != nil else { return }
        connection = .offline
    }

    /// Called after an admin renames the server.
    func setServerName(_ name: String) {
        serverName = name
        UserDefaults.standard.set(name, forKey: Self.serverNameKey)
    }

    /// Called after an admin uploads or resets the logo.
    func setLogoVersion(_ version: Int?) {
        logoVersion = version
        UserDefaults.standard.set(version, forKey: Self.logoVersionKey)
    }

    private func apply(_ info: ServerInfo) {
        serverVersion = info.version
        UserDefaults.standard.set(info.version, forKey: Self.serverVersionKey)
        serverName = info.name
        UserDefaults.standard.set(info.name, forKey: Self.serverNameKey)
        setLogoVersion(info.logoVersion)
    }

    private func activate(_ client: APIClient) {
        client.onSessionExpired = { [weak self] in
            self?.expiredMessage = APIError.sessionExpired.errorDescription
            self?.client = nil
        }
        self.client = client
    }
}
