import Foundation
import Observation

@Observable
final class UserSettingsStore {
    static let shared = UserSettingsStore()

    private(set) var blurPornographicCovers: Bool
    var saveError: String?

    private static let blurKey = "blurPornographicCovers"

    private struct Settings: Decodable {
        let blurPornographicCovers: Bool?
    }

    private struct SettingBody<Value: Encodable>: Encodable {
        let value: Value
    }

    private init() {
        blurPornographicCovers = UserDefaults.standard.bool(forKey: Self.blurKey)
    }

    /// Whether a cover with this content rating should be blurred.
    func shouldBlur(_ contentRating: String?) -> Bool {
        blurPornographicCovers && contentRating == "pornographic"
    }

    func load(using client: APIClient) async {
        guard let settings: Settings = try? await client.get("usersettings") else { return }
        apply(blur: settings.blurPornographicCovers ?? false)
    }

    func setBlurPornographicCovers(_ value: Bool, using client: APIClient) async {
        let previous = blurPornographicCovers
        apply(blur: value)
        do {
            try await client.request(
                "PUT", "usersettings/blurPornographicCovers", body: SettingBody(value: value)
            )
        } catch {
            apply(blur: previous)
            saveError = error.localizedDescription
        }
    }

    private func apply(blur: Bool) {
        blurPornographicCovers = blur
        UserDefaults.standard.set(blur, forKey: Self.blurKey)
    }
}
