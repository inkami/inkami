import Foundation
import Observation

/// Owns the current login. The server URL is kept in user defaults,
/// the refresh token in the keychain (see `APIClient`).
@Observable
final class SessionStore {
    private(set) var client: APIClient?
    private(set) var serverVersion: String?
    /// Set when the session ended without the user logging out, shown on the login screen.
    var expiredMessage: String?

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
        activate(APIClient(baseURL: url, refreshToken: refreshToken))
    }

    func signIn(baseURL: URL, serverVersion: String?, tokens: AuthTokens) {
        UserDefaults.standard.set(baseURL.absoluteString, forKey: Self.serverURLKey)
        UserDefaults.standard.set(serverVersion, forKey: Self.serverVersionKey)
        self.serverVersion = serverVersion
        expiredMessage = nil
        activate(APIClient(baseURL: baseURL, tokens: tokens))
    }

    func signOut() async {
        await client?.logout()
        client = nil
    }

    private func activate(_ client: APIClient) {
        client.onSessionExpired = { [weak self] in
            self?.expiredMessage = APIError.sessionExpired.errorDescription
            self?.client = nil
        }
        self.client = client
    }
}
