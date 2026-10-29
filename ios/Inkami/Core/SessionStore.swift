import Foundation
import Observation

/// A saved login: one account on one server. Profiles are kept in user defaults,
/// each profile's refresh token in the keychain (see `APIClient`).
struct Profile: Codable, Identifiable, Hashable {
    let id: UUID
    var serverURL: URL
    var username: String
    var userId: Int?
    var serverName: String?
    var serverVersion: String?
    var logoVersion: Int?

    var refreshTokenKey: String { "refreshToken.\(id.uuidString)" }

    var hasSession: Bool { Keychain.get(refreshTokenKey) != nil }

    var serverHost: String { serverURL.host() ?? serverURL.absoluteString }
}

/// Owns the saved profiles and the login of the active one.
@Observable
final class SessionStore {
    private(set) var client: APIClient?
    private(set) var profiles: [Profile] = []
    private(set) var activeProfileID: UUID?
    private(set) var connection: Connection = .online
    var expiredMessage: String?
    private(set) var expiredProfile: Profile?

    enum Connection: Equatable {
        case checking
        case online
        case unreachable(message: String)
        case offline
    }

    private static let profilesKey = "profiles"
    private static let activeProfileKey = "activeProfileID"
    private static let lastServerURLKey = "serverURL"

    var activeProfile: Profile? {
        profiles.first { $0.id == activeProfileID }
    }

    var serverName: String? { activeProfile?.serverName }
    var serverVersion: String? { activeProfile?.serverVersion }
    var logoVersion: Int? { activeProfile?.logoVersion }

    /// The last server the user connected to, used to prefill the server screen.
    var lastServerURL: String? {
        UserDefaults.standard.string(forKey: Self.lastServerURLKey)
    }

    init() {
        loadProfiles()

        guard let profile = activeProfile,
              let refreshToken = Keychain.get(profile.refreshTokenKey)
        else { return }

        connection = .checking
        activate(APIClient(baseURL: profile.serverURL, refreshToken: refreshToken, tokenKey: profile.refreshTokenKey), for: profile)
        Task { await checkConnection() }
    }

    func signIn(baseURL: URL, server: ServerInfo, username: String, tokens: AuthTokens) {
        UserDefaults.standard.set(baseURL.absoluteString, forKey: Self.lastServerURLKey)

        var profile = profiles.first {
            $0.serverURL == baseURL && $0.username.caseInsensitiveCompare(username) == .orderedSame
        } ?? Profile(id: UUID(), serverURL: baseURL, username: username)
        profile.apply(server)
        upsert(profile)

        expiredMessage = nil
        expiredProfile = nil
        connection = .online
        let client = APIClient(baseURL: baseURL, tokens: tokens, tokenKey: profile.refreshTokenKey)
        activate(client, for: profile)
        Task { await refreshUser(using: client, profileID: profile.id) }
    }

    /// Switches to another saved profile. Profiles without a session are opened at the login screen.
    func switchTo(_ profile: Profile) async {
        guard profile.id != activeProfileID || client == nil else { return }

        guard let refreshToken = Keychain.get(profile.refreshTokenKey) else {
            client = nil
            activeProfileID = nil
            saveProfiles()
            expiredProfile = profile
            expiredMessage = nil
            return
        }

        expiredMessage = nil
        expiredProfile = nil
        connection = .checking
        activate(
            APIClient(baseURL: profile.serverURL, refreshToken: refreshToken, tokenKey: profile.refreshTokenKey),
            for: profile
        )
        await checkConnection()
    }

    func signOut() async {
        guard let profile = activeProfile else {
            client = nil
            return
        }
        await remove(profile)
    }

    func remove(_ profile: Profile) async {
        if profile.id == activeProfileID, let client {
            await client.logout(revoke: connection == .online)
            self.client = nil
            activeProfileID = nil
            connection = .online
        } else if let refreshToken = Keychain.get(profile.refreshTokenKey) {
            await APIClient(baseURL: profile.serverURL, refreshToken: refreshToken, tokenKey: profile.refreshTokenKey)
                .logout()
        }
        Keychain.set(nil, for: profile.refreshTokenKey)
        profiles.removeAll { $0.id == profile.id }
        if expiredProfile?.id == profile.id { expiredProfile = nil }
        saveProfiles()
    }

    func checkConnection() async {
        guard let client else { return }
        connection = .checking
        do {
            let info = try await APIClient.about(client.baseURL)
            guard client === self.client else { return }
            updateActive { $0.apply(info) }
            connection = .online
        } catch {
            guard client === self.client else { return }
            connection = .unreachable(message: error.localizedDescription)
        }
    }

    func goOffline() {
        guard client != nil else { return }
        connection = .offline
    }

    /// Called after an admin renames the server.
    func setServerName(_ name: String) {
        updateActive { $0.serverName = name }
    }

    /// Called after an admin uploads or resets the logo.
    func setLogoVersion(_ version: Int?) {
        updateActive { $0.logoVersion = version }
    }

    // MARK: - Private

    private func activate(_ client: APIClient, for profile: Profile) {
        client.onSessionExpired = { [weak self, weak client] in
            guard let self, let client, client === self.client else { return }
            self.expiredMessage = APIError.sessionExpired.errorDescription
            self.expiredProfile = self.activeProfile
            self.client = nil
            self.activeProfileID = nil
            self.saveProfiles()
        }
        self.client = client
        activeProfileID = profile.id
        saveProfiles()
    }

    private func refreshUser(using client: APIClient, profileID: UUID) async {
        guard let user: CurrentUser = try? await client.get("users/me"),
              let index = profiles.firstIndex(where: { $0.id == profileID })
        else { return }
        profiles[index].username = user.username
        profiles[index].userId = user.id
        saveProfiles()
    }

    private func updateActive(_ update: (inout Profile) -> Void) {
        guard let index = profiles.firstIndex(where: { $0.id == activeProfileID }) else { return }
        update(&profiles[index])
        saveProfiles()
    }

    private func upsert(_ profile: Profile) {
        if let index = profiles.firstIndex(where: { $0.id == profile.id }) {
            profiles[index] = profile
        } else {
            profiles.append(profile)
        }
    }

    private func loadProfiles() {
        let defaults = UserDefaults.standard
        if let data = defaults.data(forKey: Self.profilesKey),
           let saved = try? JSONDecoder().decode([Profile].self, from: data) {
            profiles = saved
        }
        activeProfileID = defaults.string(forKey: Self.activeProfileKey).flatMap(UUID.init)
    }

    private func saveProfiles() {
        let defaults = UserDefaults.standard
        defaults.set(try? JSONEncoder().encode(profiles), forKey: Self.profilesKey)
        defaults.set(activeProfileID?.uuidString, forKey: Self.activeProfileKey)
    }
}

private extension Profile {
    mutating func apply(_ info: ServerInfo) {
        serverVersion = info.version
        serverName = info.name
        logoVersion = info.logoVersion
    }
}
