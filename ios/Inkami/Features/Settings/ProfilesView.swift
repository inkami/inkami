import SwiftUI

/// Lists the saved profiles to switch between, add to, or log out of.
struct ProfilesView: View {
    @Environment(SessionStore.self) private var session
    @Environment(\.dismiss) private var dismiss

    /// Shows a Done button, for presenting the list as a sheet.
    var isSheet = false

    @State private var isAdding = false
    @State private var profileToRemove: Profile?

    var body: some View {
        Form {
            Section {
                ForEach(session.profiles) { profile in
                    Button {
                        Task {
                            await session.switchTo(profile)
                            if isSheet { dismiss() }
                        }
                    } label: {
                        ProfileRow(profile: profile, isActive: profile.id == session.activeProfileID)
                    }
                    .foregroundStyle(.primary)
                    .swipeActions {
                        Button("Log Out", role: .destructive) { profileToRemove = profile }
                    }
                    .contextMenu {
                        Button("Log Out", systemImage: "rectangle.portrait.and.arrow.right", role: .destructive) {
                            profileToRemove = profile
                        }
                    }
                }
            } footer: {
                Text("Each profile is an account on an Inkami server. Swipe a profile to log out of it.")
            }
            .inkamiCardRows()

            Section {
                Button {
                    isAdding = true
                } label: {
                    Label("Add Profile", systemImage: "plus")
                }
            }
            .inkamiCardRows()
        }
        .inkamiBackground()
        .navigationTitle("Profiles")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if isSheet {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                }
            }
        }
        .sheet(isPresented: $isAdding) {
            OnboardingView(onCancel: { isAdding = false })
        }
        .confirmationDialog(
            "Log out of this profile?",
            isPresented: Binding(
                get: { profileToRemove != nil },
                set: { if !$0 { profileToRemove = nil } }
            ),
            titleVisibility: .visible,
            presenting: profileToRemove
        ) { profile in
            Button("Log Out", role: .destructive) {
                Task { await session.remove(profile) }
            }
        } message: { profile in
            Text("\(profile.username) on \(profile.serverName ?? profile.serverHost) will be removed from this device.")
        }
    }
}

struct ProfileRow: View {
    let profile: Profile
    var isActive = false

    var body: some View {
        HStack(spacing: 12) {
            ServerLogo(baseURL: profile.serverURL, logoVersion: profile.logoVersion)
                .frame(width: 36, height: 36)
            VStack(alignment: .leading, spacing: 2) {
                Text(profile.username)
                    .font(.body.weight(.medium))
                Group {
                    if profile.hasSession {
                        Text(profile.serverName.map { "\($0) ⋅ \(profile.serverHost)" } ?? profile.serverHost)
                    } else {
                        Text("Log in required")
                    }
                }
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .lineLimit(1)
            }
            Spacer()
            if isActive {
                Image(systemName: "checkmark")
                    .font(.body.weight(.semibold))
                    .foregroundStyle(.tint)
            }
        }
        .contentShape(Rectangle())
    }
}
