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
                Section {
                    accountHeader
                    NavigationLink {
                        ProfilesView()
                    } label: {
                        Label(
                            session.profiles.count > 1 ? "Switch Profile" : "Profiles",
                            systemImage: "person.2.badge.gearshape"
                        )
                    }
                }
                .inkamiCardRows()

                Section {
                    if let url = session.client?.baseURL {
                        NavigationLink {
                            DownloadsView(serverURL: url)
                        } label: {
                            Label("Downloads", systemImage: "arrow.down.circle")
                        }
                    }
                    Toggle(isOn: Binding(
                        get: { settings.blurPornographicCovers },
                        set: { value in
                            guard let client else { return }
                            Task { await settings.setBlurPornographicCovers(value, using: client) }
                        }
                    )) {
                        Label("Blur Pornographic Covers", systemImage: "eye.slash")
                    }
                } header: {
                    Text("Library")
                } footer: {
                    Text("Blur the covers of series rated pornographic throughout the library.")
                }
                .inkamiCardRows()

                Section("Account") {
                    if let user {
                        NavigationLink {
                            settingsPage("OPDS") { OpdsSection(username: user.username) }
                        } label: {
                            Label("OPDS", systemImage: "dot.radiowaves.up.forward")
                        }
                    }
                    NavigationLink {
                        ApiKeysView()
                    } label: {
                        Label("API Keys", systemImage: "key")
                    }
                    NavigationLink {
                        settingsPage("Sessions") { SessionsSection() }
                    } label: {
                        Label("Sessions", systemImage: "iphone.and.arrow.forward")
                    }
                }
                .inkamiCardRows()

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
                            HomeSettingsView()
                        } label: {
                            Label("Home Screen", systemImage: "house")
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
                        .frame(maxWidth: .infinity)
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

    @ViewBuilder
    private var accountHeader: some View {
        if let user {
            HStack(spacing: 14) {
                RemoteImage(path: "users/\(user.id)/profile-picture", placeholder: "person.fill")
                    .clipShape(Circle())
                    .frame(width: 56, height: 56)
                VStack(alignment: .leading, spacing: 2) {
                    Text(user.username)
                        .font(.title3.weight(.semibold))
                    Text("\(user.isAdmin ? "Admin" : "User") ⋅ \(session.serverName ?? "Inkami")")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                }
            }
            .padding(.vertical, 4)
        } else {
            HStack {
                Spacer()
                ProgressView()
                Spacer()
            }
            .frame(minHeight: 64)
        }
    }

    private func settingsPage<Content: View>(
        _ title: LocalizedStringKey,
        @ViewBuilder content: () -> Content
    ) -> some View {
        Form { content() }
            .inkamiBackground()
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
    }
}
