import SwiftUI

struct OnboardingView: View {
    @Environment(SessionStore.self) private var session

    var onCancel: (() -> Void)?

    @State private var address = ""
    @State private var isConnecting = false
    @State private var error: String?
    @State private var server: ConnectedServer?

    struct ConnectedServer: Hashable {
        let url: URL
        let info: ServerInfo
        var username = ""
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    VStack(spacing: 12) {
                        Image("Logo")
                            .resizable()
                            .scaledToFit()
                            .frame(width: 88, height: 88)
                        Text("Welcome to Inkami")
                            .font(.title2.bold())
                        Text("Connect to your Inkami server to start reading.")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                            .multilineTextAlignment(.center)
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 8)
                    .listRowBackground(Color.clear)
                }

                if onCancel == nil, let expired = session.expiredMessage {
                    Section {
                        Label(expired, systemImage: "clock.badge.exclamationmark")
                            .foregroundStyle(.orange)
                    }
                    .inkamiCardRows()
                }

                Section {
                    TextField("inkami.example.com", text: $address)
                        .textContentType(.URL)
                        .keyboardType(.URL)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .submitLabel(.continue)
                        .onSubmit(connect)
                } header: {
                    Text("Server address")
                } footer: {
                    if let error {
                        Text(error).foregroundStyle(.red)
                    } else {
                        Text(verbatim: String(localized: "For example inkami.example.com or 192.168.1.10:3000"))
                    }
                }
                .inkamiCardRows()

                Section {
                    Button(action: connect) {
                        HStack {
                            Spacer()
                            if isConnecting {
                                ProgressView()
                            } else {
                                Text("Continue").bold()
                            }
                            Spacer()
                        }
                    }
                    .disabled(address.trimmingCharacters(in: .whitespaces).isEmpty || isConnecting)
                }
                .inkamiCardRows()

                if onCancel == nil, !session.profiles.isEmpty {
                    Section("Saved Profiles") {
                        ForEach(session.profiles) { profile in
                            Button {
                                Task { await session.switchTo(profile) }
                            } label: {
                                ProfileRow(profile: profile)
                            }
                            .foregroundStyle(.primary)
                        }
                    }
                    .inkamiCardRows()
                }
            }
            .inkamiBackground()
            .navigationDestination(item: $server) { server in
                LoginView(serverURL: server.url, server: server.info, username: server.username)
            }
            .toolbar {
                if let onCancel {
                    ToolbarItem(placement: .cancellationAction) {
                        Button("Cancel", action: onCancel)
                    }
                }
            }
        }
        .onAppear {
            if address.isEmpty, let last = session.lastServerURL {
                address = last
            }
        }
        .onChange(of: session.expiredProfile, initial: true) {
            // a profile that needs to log in again opens straight at its login screen
            guard onCancel == nil, let profile = session.expiredProfile else { return }
            address = profile.serverURL.absoluteString
            server = ConnectedServer(
                url: profile.serverURL,
                info: ServerInfo(
                    status: "ok",
                    version: profile.serverVersion,
                    name: profile.serverName,
                    logoVersion: profile.logoVersion
                ),
                username: profile.username
            )
        }
    }

    private func connect() {
        guard !isConnecting else { return }
        isConnecting = true
        error = nil

        Task {
            defer { isConnecting = false }
            do {
                let (url, info) = try await APIClient.discoverServer(address)
                server = ConnectedServer(url: url, info: info)
            } catch {
                self.error = error.localizedDescription
            }
        }
    }
}

#Preview {
    OnboardingView()
        .environment(SessionStore())
}
