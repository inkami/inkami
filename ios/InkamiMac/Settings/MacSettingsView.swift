import SwiftUI

struct MacSettingsView: View {
    var body: some View {
        TabView {
            Tab("General", systemImage: "gearshape") {
                MacGeneralSettings()
            }
            Tab("Accounts", systemImage: "person.crop.circle") {
                MacAccountsSettings()
            }
        }
        .frame(width: 520)
    }
}

private struct MacGeneralSettings: View {
    @Environment(SessionStore.self) private var session
    @Environment(UserSettingsStore.self) private var settings

    var body: some View {
        Form {
            Section("Library") {
                Toggle("Blur pornographic covers", isOn: Binding(
                    get: { settings.blurPornographicCovers },
                    set: { value in
                        guard let client = session.client else { return }
                        Task { await settings.setBlurPornographicCovers(value, using: client) }
                    }
                ))
                .disabled(session.client == nil)
            }
        }
        .formStyle(.grouped)
        .scrollDisabled(true)
        .frame(height: 120)
    }
}

private struct MacAccountsSettings: View {
    @Environment(SessionStore.self) private var session
    @State private var selection: Profile.ID?
    @State private var isAddingAccount = false

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            List(selection: $selection) {
                ForEach(session.profiles) { profile in
                    HStack(spacing: 12) {
                        ServerLogo(baseURL: profile.serverURL, logoVersion: profile.logoVersion)
                            .frame(width: 32, height: 32)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(profile.username)
                                .font(.headline)
                            Text(profile.serverName.map { "\($0) · \(profile.serverHost)" } ?? profile.serverHost)
                                .font(.caption)
                                .foregroundStyle(.secondary)
                        }
                        Spacer()
                        if profile.id == session.activeProfileID {
                            MacBadge(text: String(localized: "Active"), tint: .accentColor)
                        } else if !profile.hasSession {
                            MacBadge(text: String(localized: "Signed out"), tint: .orange)
                        }
                    }
                    .padding(.vertical, 4)
                    .tag(profile.id)
                    .contextMenu { menu(for: profile) }
                }
            }
            .listStyle(.bordered)
            .alternatingRowBackgrounds()
            .frame(height: 220)
            .overlay {
                if session.profiles.isEmpty {
                    Text("No accounts yet").foregroundStyle(.secondary)
                }
            }

            HStack(spacing: 8) {
                Button("Add Account…", systemImage: "plus") { isAddingAccount = true }
                Spacer()
                if let profile = selectedProfile {
                    if profile.id != session.activeProfileID {
                        Button("Switch to Account") {
                            Task { await session.switchTo(profile) }
                        }
                    }
                    Button("Remove", role: .destructive) {
                        Task { await session.remove(profile) }
                    }
                }
            }
            .padding(.top, 12)
        }
        .padding(20)
        .sheet(isPresented: $isAddingAccount) {
            VStack(spacing: 0) {
                MacSignInFlow { isAddingAccount = false }
                    .padding(24)
                Button("Cancel") { isAddingAccount = false }
                    .keyboardShortcut(.cancelAction)
                    .padding(.bottom, 20)
            }
        }
    }

    private var selectedProfile: Profile? {
        session.profiles.first { $0.id == selection }
    }

    @ViewBuilder
    private func menu(for profile: Profile) -> some View {
        if profile.id != session.activeProfileID {
            Button("Switch to Account") {
                Task { await session.switchTo(profile) }
            }
        }
        Button("Remove", role: .destructive) {
            Task { await session.remove(profile) }
        }
    }
}
