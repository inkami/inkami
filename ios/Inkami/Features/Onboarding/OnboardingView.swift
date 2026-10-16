import SwiftUI

struct OnboardingView: View {
    @Environment(SessionStore.self) private var session

    @State private var address = ""
    @State private var isConnecting = false
    @State private var error: String?
    @State private var server: ConnectedServer?

    struct ConnectedServer: Hashable {
        let url: URL
        let version: String?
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

                if let expired = session.expiredMessage {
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
            }
            .inkamiBackground()
            .navigationDestination(item: $server) { server in
                LoginView(serverURL: server.url, serverVersion: server.version)
            }
        }
        .onAppear {
            if address.isEmpty, let last = session.lastServerURL {
                address = last
            }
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
                server = ConnectedServer(url: url, version: info.version)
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
