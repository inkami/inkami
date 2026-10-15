import SwiftUI

struct SettingsView: View {
    @Environment(SessionStore.self) private var session
    @Environment(\.apiClient) private var client

    @State private var user: CurrentUser?
    @State private var confirmLogout = false
    @State private var isLoggingOut = false

    var body: some View {
        NavigationStack {
            Form {
                Section("Account") {
                    LabeledContent("Username", value: user?.username ?? "–")
                    LabeledContent("Role", value: user.map { $0.isAdmin ? "Admin" : "User" } ?? "–")
                }
                .inkamiCardRows()

                Section("Server") {
                    LabeledContent("Address", value: client?.baseURL.absoluteString ?? "–")
                    if let version = session.serverVersion {
                        LabeledContent("Version", value: version)
                    }
                }
                .inkamiCardRows()

                Section {
                    Button("Log Out", role: .destructive) { confirmLogout = true }
                        .disabled(isLoggingOut)
                        .confirmationDialog(
                            "Log out of this server?",
                            isPresented: $confirmLogout,
                            titleVisibility: .visible
                        ) {
                            Button("Log Out", role: .destructive) {
                                isLoggingOut = true
                                Task { await session.signOut() }
                            }
                        }
                }
                .inkamiCardRows()
            }
            .inkamiBackground()
            .navigationTitle("Settings")
            .task {
                guard user == nil, let client else { return }
                user = try? await client.get("users/me")
            }
        }
    }
}
