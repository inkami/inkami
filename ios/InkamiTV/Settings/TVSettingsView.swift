import SwiftUI

struct TVSettingsView: View {
    @Environment(SessionStore.self) private var session
    @Environment(\.apiClient) private var client
    @Environment(UserSettingsStore.self) private var settings

    @State private var user: CurrentUser?
    @State private var confirmLogout = false
    @State private var isLoggingOut = false

    var body: some View {
        NavigationStack {
            HStack(alignment: .top, spacing: 100) {
                accountSummary
                    .frame(width: 520)

                List {
                    Section {
                        Toggle(isOn: Binding(
                            get: { settings.blurPornographicCovers },
                            set: { value in
                                guard let client else { return }
                                Task { await settings.setBlurPornographicCovers(value, using: client) }
                            }
                        )) {
                            Label("Blur Pornographic Covers", systemImage: "eye.slash")
                                .labelStyle(SpacedLabelStyle())
                        }
                    } header: {
                        Text("Library")
                    } footer: {
                        Text("Blur the covers of series rated pornographic throughout the library.")
                    }

                    Section {
                        LabeledContent("Server", value: session.serverName ?? "Inkami")
                        if let url = session.client?.baseURL {
                            LabeledContent("Address", value: url.absoluteString)
                        }
                        if let version = session.serverVersion {
                            LabeledContent("Version", value: version)
                        }
                    } header: {
                        Text("Server")
                    } footer: {
                        Text("Manage the server, users and the home screen in the web dashboard or the iPhone and iPad app.")
                    }

                    Section {
                        Button("Log Out", role: .destructive) { confirmLogout = true }
                            .disabled(isLoggingOut)
                    }
                }
            }
            .scrollClipDisabled()
            .padding(.horizontal, 40)
            .background(Color.appBackground.ignoresSafeArea())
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

    private var accountSummary: some View {
        VStack(spacing: 24) {
            if let user {
                RemoteImage(path: "users/\(user.id)/profile-picture", placeholder: "person.fill")
                    .clipShape(Circle())
                    .frame(width: 260, height: 260)
                VStack(spacing: 6) {
                    Text(user.username)
                        .font(.title3.weight(.semibold))
                    Text(user.isAdmin ? "Admin" : "User")
                        .foregroundStyle(.secondary)
                }
            } else {
                ProgressView()
                    .frame(width: 260, height: 260)
            }
        }
        .frame(maxHeight: .infinity, alignment: .center)
    }
}

struct SpacedLabelStyle: LabelStyle {
    var spacing: CGFloat = 20
    
    func makeBody(configuration: Configuration) -> some View {
        HStack(spacing: spacing) {
            configuration.icon
            configuration.title
        }
    }
}
