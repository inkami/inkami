import SwiftUI

struct SessionsSection: View {
    @Environment(\.apiClient) private var client

    @State private var sessions: [UserSession]?
    @State private var failed = false
    @State private var revoking: Set<Int> = []
    @State private var confirmRevokeOthers = false
    @State private var error: String?

    var body: some View {
        Section {
            if let sessions {
                ForEach(sessions) { session in
                    SessionRow(session: session)
                        .opacity(revoking.contains(session.id) ? 0.4 : 1)
                        .swipeActions(edge: .trailing) {
                            if !session.current {
                                Button("Revoke", role: .destructive) {
                                    Task { await revoke([session]) }
                                }
                            }
                        }
                }

                let others = sessions.filter { !$0.current }
                if !others.isEmpty {
                    Button("Revoke Other Sessions", role: .destructive) { confirmRevokeOthers = true }
                        .disabled(!revoking.isEmpty)
                        .confirmationDialog(
                            "Revoke \(others.count) other sessions?",
                            isPresented: $confirmRevokeOthers,
                            titleVisibility: .visible
                        ) {
                            Button("Revoke Sessions", role: .destructive) {
                                Task { await revoke(others) }
                            }
                        } message: {
                            Text("Those devices will be signed out.")
                        }
                }
            } else if failed {
                Label("Couldn't load sessions", systemImage: "exclamationmark.triangle")
                    .foregroundStyle(.secondary)
            } else {
                ProgressView().frame(maxWidth: .infinity)
            }
        } header: {
            Text("Sessions")
        } footer: {
            if sessions?.contains(where: { !$0.current }) == true {
                Text("Swipe left on a session to sign that device out.")
            }
        }
        .inkamiCardRows()
        .task { await load() }
        .alert(
            "Couldn't revoke session",
            isPresented: Binding(get: { error != nil }, set: { if !$0 { error = nil } })
        ) {
            Button("OK", role: .cancel) {}
        } message: {
            Text(error ?? "")
        }
    }

    private func load() async {
        guard let client else { return }
        do {
            let loaded: [UserSession] = try await client.get("sessions")
            // this device first, then newest first like the server sends them
            sessions = loaded.filter(\.current) + loaded.filter { !$0.current }
            failed = false
        } catch {
            if sessions == nil { failed = !Task.isCancelled }
        }
    }

    private func revoke(_ targets: [UserSession]) async {
        guard let client else { return }
        revoking.formUnion(targets.map(\.id))
        defer { revoking.subtract(targets.map(\.id)) }

        for session in targets {
            do {
                try await client.request("DELETE", "sessions/\(session.id)")
                withAnimation { sessions?.removeAll { $0.id == session.id } }
            } catch {
                self.error = error.localizedDescription
                return
            }
        }
    }
}

private struct SessionRow: View {
    let session: UserSession

    var body: some View {
        let device = SessionDevice(userAgent: session.userAgent)

        HStack(spacing: 14) {
            Image(systemName: device.systemImage)
                .font(.title3)
                .foregroundStyle(.secondary)
                .frame(width: 30)

            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 6) {
                    Text(device.title)
                        .font(.body.weight(.medium))
                        .lineLimit(1)
                    if session.current {
                        Text("This Device")
                            .font(.caption2.weight(.semibold))
                            .padding(.horizontal, 6)
                            .padding(.vertical, 2)
                            .foregroundStyle(.tint)
                            .background(.tint.opacity(0.15), in: .capsule)
                    }
                }
                Text(subtitle(device))
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .lineLimit(2)
            }
        }
        .padding(.vertical, 2)
    }

    private func subtitle(_ device: SessionDevice) -> String {
        var parts = [device.detail, session.ip].compactMap { $0 }.filter { !$0.isEmpty }
        if let issued = session.issuedDate {
            parts.append(String(localized: "Active \(issued.formatted(.relative(presentation: .named)))"))
        }
        return parts.joined(separator: " · ")
    }
}

struct UserSession: Decodable, Identifiable {
    let id: Int
    let userAgent: String
    let ip: String
    let issuedAt: String
    @FlexibleBool var current: Bool

    var issuedDate: Date? {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return formatter.date(from: issuedAt) ?? ISO8601DateFormatter().date(from: issuedAt)
    }
}

/// `current` is missing on servers from before it was added.
@propertyWrapper
struct FlexibleBool: Decodable {
    var wrappedValue: Bool

    init(wrappedValue: Bool) {
        self.wrappedValue = wrappedValue
    }

    init(from decoder: Decoder) throws {
        wrappedValue = (try? decoder.singleValueContainer().decode(Bool.self)) ?? false
    }
}

extension KeyedDecodingContainer {
    func decode(_ type: FlexibleBool.Type, forKey key: Key) throws -> FlexibleBool {
        try decodeIfPresent(type, forKey: key) ?? FlexibleBool(wrappedValue: false)
    }
}

struct SessionDevice {
    let title: String
    let detail: String?
    let systemImage: String

    init(userAgent: String) {
        if let app = Self.parseApp(userAgent) {
            title = [String(localized: "Inkami App"), app.device].compactMap { $0 }.joined(separator: ", ")
            detail = [app.version.map { "v\($0)" }, app.system ?? "iOS"].compactMap { $0 }.joined(separator: ", ")
            systemImage = switch app.device {
            case "iPad": "ipad"
            case "Mac": "macbook"
            case "Apple Vision": "visionpro"
            default: "iphone"
            }
            return
        }

        let os = Self.operatingSystem(userAgent)
        if let browser = Self.browser(userAgent) {
            title = browser
            detail = os
        } else {
            title = String(localized: "Unknown Device")
            detail = os ?? userAgent.split(separator: " ").first.map(String.init)
        }
        systemImage = switch os {
        case "iOS", "Android": "iphone"
        case "iPadOS": "ipad"
        default: "desktopcomputer"
        }
    }

    private static func parseApp(_ ua: String) -> (version: String?, device: String?, system: String?)? {
        if let match = ua.wholeMatch(of: /Inkami-iOS\/(\S+)(?: \(([^;)]+); ([^;)]+?)(?:; [^)]+)?\))?.*/) {
            return (String(match.1), match.2.map(String.init), match.3.map(String.init))
        }
        if ua.hasPrefix("Inkami/"), ua.contains("CFNetwork/") {
            return (nil, nil, nil)
        }
        return nil
    }

    private static func browser(_ ua: String) -> String? {
        if ua.contains("Edg/") { return "Edge" }
        if ua.contains("Firefox/") || ua.contains("FxiOS/") { return "Firefox" }
        if ua.contains("Chrome/") || ua.contains("CriOS/") { return "Chrome" }
        if ua.contains("Safari/") { return "Safari" }
        return nil
    }

    private static func operatingSystem(_ ua: String) -> String? {
        if ua.contains("iPad") { return "iPadOS" }
        if ua.contains("iPhone") { return "iOS" }
        if ua.contains("Android") { return "Android" }
        if ua.contains("Mac OS X") { return "macOS" }
        if ua.contains("Windows") { return "Windows" }
        if ua.contains("Linux") { return "Linux" }
        return nil
    }
}
