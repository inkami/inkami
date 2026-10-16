import Foundation
import Observation

/// Owns the current login. The server URL is kept in user defaults,
/// the refresh token in the keychain (see `APIClient`).
@Observable
final class SessionStore {
    private(set) var client: APIClient?
    private(set) var serverVersion: String?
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
        connection = .checking
        activate(APIClient(baseURL: url, refreshToken: refreshToken))
        Task { await checkConnection() }
    }

    func signIn(baseURL: URL, serverVersion: String?, tokens: AuthTokens) {
        UserDefaults.standard.set(baseURL.absoluteString, forKey: Self.serverURLKey)
        UserDefaults.standard.set(serverVersion, forKey: Self.serverVersionKey)
        self.serverVersion = serverVersion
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
            let info = try await APIClient.about(client.baseURL)
            if let version = info.version {
                serverVersion = version
                UserDefaults.standard.set(version, forKey: Self.serverVersionKey)
            }
            connection = .online
        } catch {
            connection = .unreachable(message: error.localizedDescription)
        }
    }

    func goOffline() {
        guard client != nil else { return }
        connection = .offline
    }

    private func activate(_ client: APIClient) {
        client.onSessionExpired = { [weak self] in
            self?.expiredMessage = APIError.sessionExpired.errorDescription
            self?.client = nil
        }
        self.client = client
    }
}
