import SwiftUI

struct SettingsView: View {
    @Environment(SessionStore.self) private var session
    @Environment(\.apiClient) private var client
    @Environment(UserSettingsStore.self) private var settings

    @State private var user: CurrentUser?
    @State private var confirmLogout = false
    @State private var isLoggingOut = false

    var body: some View {
        NavigationStack {
            Form {
                Section("Account") {
                    if let user = user {
                        HStack(spacing: 10) {
                            RemoteImage(path: "users/\(user.id)/profile-picture")
                                .clipShape(Circle())
                                .frame(width: 48, height: 48)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(user.username)
                                    .font(.headline)
                                Text("\(user.isAdmin ? "Admin" : "User") ⋅ \(session.client?.baseURL.absoluteString ?? "-")")
                                    .font(.subheadline)
                                    .foregroundStyle(.secondary)
                            }
                        }
                    } else {
                        Text("Not logged in")
                    }
                }
                .inkamiCardRows()

                Section {
                    Toggle(isOn: Binding(
                        get: { settings.blurPornographicCovers },
                        set: { value in
                            guard let client else { return }
                            Task { await settings.setBlurPornographicCovers(value, using: client) }
                        }
                    )) {
                        Label("Blur Pornographic Covers", systemImage: "eye.slash")
                    }
                } footer: {
                    Text("Blur the covers of mangas rated pornographic throughout the library.")
                }
                .inkamiCardRows()

                if let user {
                    OpdsSection(username: user.username)
                }

                if let url = session.client?.baseURL {
                    Section {
                        NavigationLink {
                            DownloadsView(serverURL: url)
                        } label: {
                            Label("Downloads", systemImage: "arrow.down.circle")
                        }
                    }
                    .inkamiCardRows()
                }

                Section {
                    NavigationLink {
                        ApiKeysView()
                    } label: {
                        Label("API Keys", systemImage: "key")
                    }
                }
                .inkamiCardRows()

                SessionsSection()

                if user?.isAdmin == true {
                    Section("Server") {
                        NavigationLink {
                            ServerGeneralSettingsView()
                        } label: {
                            Label("General", systemImage: "gearshape")
                        }
                        NavigationLink {
                            ServerScansView()
                        } label: {
                            Label("Scans", systemImage: "dot.radiowaves.left.and.right")
                        }
                        NavigationLink {
                            ServerShelvesView()
                        } label: {
                            Label("Shelves", systemImage: "books.vertical")
                        }
                        NavigationLink {
                            ServerUsersView()
                        } label: {
                            Label("Users", systemImage: "person.2")
                        }
                    }
                    .inkamiCardRows()
                }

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
            .alert(
                "Couldn't save setting",
                isPresented: Binding(
                    get: { settings.saveError != nil },
                    set: { if !$0 { settings.saveError = nil } }
                )
            ) {
                Button("OK", role: .cancel) {}
            } message: {
                Text(settings.saveError ?? "")
            }
            .task {
                guard user == nil, let client else { return }
                user = try? await client.get("users/me")
            }
        }
    }
}
