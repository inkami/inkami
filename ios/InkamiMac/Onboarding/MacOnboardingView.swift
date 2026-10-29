import SwiftUI

struct MacOnboardingView: View {
    var body: some View {
        MacSignInFlow()
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background {
                ZStack {
                    Color(nsColor: .windowBackgroundColor)
                    RadialGradient(
                        colors: [Color.accentColor.opacity(0.25), .clear],
                        center: .top,
                        startRadius: 0,
                        endRadius: 700
                    )
                }
                .ignoresSafeArea()
            }
    }
}

struct MacSignInFlow: View {
    var onSignedIn: () -> Void = {}

    @Environment(SessionStore.self) private var session

    @State private var address = ""
    @State private var server: (url: URL, info: ServerInfo)?
    @State private var isConnecting = false
    @State private var error: String?

    var body: some View {
        Group {
            if let server {
                MacLoginForm(serverURL: server.url, server: server.info, onSignedIn: onSignedIn) {
                    withAnimation(.snappy) { self.server = nil }
                }
                .transition(.push(from: .trailing))
            } else {
                serverForm
                    .transition(.push(from: .leading))
            }
        }
        .frame(width: 380)
        .padding(32)
        .glassEffect(in: .rect(cornerRadius: 26))
        .onAppear {
            if address.isEmpty {
                address = session.expiredProfile?.serverURL.absoluteString ?? session.lastServerURL ?? ""
            }
        }
    }

    private var serverForm: some View {
        VStack(spacing: 18) {
            Image("Logo")
                .resizable()
                .scaledToFit()
                .frame(width: 88, height: 88)
            VStack(spacing: 4) {
                Text("Welcome to Inkami")
                    .font(.title.bold())
                Text("Connect to your Inkami server to start reading.")
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
            }

            if let expired = session.expiredMessage {
                Label(expired, systemImage: "clock.badge.exclamationmark")
                    .foregroundStyle(.orange)
                    .font(.callout)
            }

            VStack(alignment: .leading, spacing: 6) {
                TextField("Server address", text: $address, prompt: Text(verbatim: "inkami.example.com"))
                    .textContentType(.URL)
                    .autocorrectionDisabled()
                    .onSubmit(connect)
                if let error {
                    Text(error)
                        .font(.caption)
                        .foregroundStyle(.red)
                } else {
                    Text(verbatim: String(localized: "For example inkami.example.com or 192.168.1.10:3000"))
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }
            .textFieldStyle(.roundedBorder)
            .controlSize(.large)

            MacSubmitButton(title: "Continue", isLoading: isConnecting, action: connect)
                .disabled(address.trimmingCharacters(in: .whitespaces).isEmpty || isConnecting)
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
                withAnimation(.snappy) { server = (url, info) }
            } catch {
                self.error = error.localizedDescription
            }
        }
    }
}

private struct MacLoginForm: View {
    let serverURL: URL
    let server: ServerInfo
    let onSignedIn: () -> Void
    let onBack: () -> Void

    @Environment(SessionStore.self) private var session

    @State private var username = ""
    @State private var password = ""
    @State private var requiresTOTP = false
    @State private var totpCode = ""
    @State private var useBackupCode = false
    @State private var backupCode = ""
    @State private var isLoading = false
    @State private var error: String?

    var body: some View {
        VStack(spacing: 18) {
            ServerLogo(baseURL: serverURL, logoVersion: server.logoVersion)
                .frame(width: 80, height: 80)
            VStack(spacing: 4) {
                Text(server.name ?? "Inkami")
                    .font(.title.bold())
                Text(serverURL.host() ?? serverURL.absoluteString)
                    .foregroundStyle(.secondary)
            }

            VStack(spacing: 10) {
                if requiresTOTP {
                    Text(useBackupCode
                        ? "Enter one of the backup codes you saved when enabling 2FA. Each code works once."
                        : "Enter the 6-digit code from your authenticator app.")
                        .font(.callout)
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.center)
                    if useBackupCode {
                        TextField("Backup code", text: $backupCode)
                            .autocorrectionDisabled()
                            .onSubmit(submit)
                    } else {
                        TextField("Authentication code", text: $totpCode)
                            .textContentType(.oneTimeCode)
                            .onChange(of: totpCode) { _, newValue in
                                let digits = String(newValue.filter(\.isNumber).prefix(6))
                                if digits != newValue { totpCode = digits }
                            }
                            .onSubmit(submit)
                    }
                } else {
                    TextField("Username", text: $username)
                        .textContentType(.username)
                        .autocorrectionDisabled()
                    SecureField("Password", text: $password)
                        .textContentType(.password)
                        .onSubmit(submit)
                }
                if let error {
                    Text(error)
                        .font(.caption)
                        .foregroundStyle(.red)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
            }
            .textFieldStyle(.roundedBorder)
            .controlSize(.large)

            MacSubmitButton(title: requiresTOTP ? "Verify" : "Log In", isLoading: isLoading, action: submit)
                .disabled(!canSubmit || isLoading)

            HStack {
                Button("Back", systemImage: "chevron.left", action: onBack)
                Spacer()
                if requiresTOTP {
                    Button(useBackupCode ? "Use authenticator code" : "Use a backup code") {
                        useBackupCode.toggle()
                        error = nil
                    }
                }
            }
            .buttonStyle(.link)
            .font(.callout)
        }
        .animation(.snappy, value: requiresTOTP)
    }

    private var canSubmit: Bool {
        if requiresTOTP {
            return useBackupCode ? !backupCode.isEmpty : totpCode.count == 6
        }
        return !username.isEmpty && !password.isEmpty
    }

    private func submit() {
        guard canSubmit, !isLoading else { return }
        isLoading = true
        error = nil

        Task {
            defer { isLoading = false }
            do {
                let result = try await APIClient.login(
                    baseURL: serverURL,
                    username: username,
                    password: password,
                    totpToken: requiresTOTP && !useBackupCode ? totpCode : nil,
                    backupCode: requiresTOTP && useBackupCode ? backupCode : nil
                )
                switch result {
                case .success(let tokens):
                    session.signIn(baseURL: serverURL, server: server, username: username, tokens: tokens)
                    onSignedIn()
                case .requiresTOTP:
                    requiresTOTP = true
                }
            } catch {
                self.error = error.localizedDescription
                if requiresTOTP { totpCode = "" }
            }
        }
    }
}

private struct MacSubmitButton: View {
    let title: LocalizedStringKey
    let isLoading: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            ZStack {
                Text(title).fontWeight(.semibold).opacity(isLoading ? 0 : 1)
                if isLoading { ProgressView().controlSize(.small) }
            }
            .frame(maxWidth: .infinity)
        }
        .buttonStyle(.glassProminent)
        .controlSize(.extraLarge)
        .keyboardShortcut(.defaultAction)
    }
}

struct MacServerUnreachableView: View {
    let message: String

    @Environment(SessionStore.self) private var session

    var body: some View {
        ContentUnavailableView {
            Label("Can't reach \(session.serverName ?? session.activeProfile?.serverHost ?? "server")", systemImage: "wifi.exclamationmark")
        } description: {
            Text(message)
        } actions: {
            Button("Try Again") {
                Task { await session.checkConnection() }
            }
            .buttonStyle(.glassProminent)
            .keyboardShortcut(.defaultAction)
            if session.profiles.count > 1 {
                Menu("Switch Account") {
                    ForEach(session.profiles.filter { $0.id != session.activeProfileID }) { profile in
                        Button("\(profile.username) – \(profile.serverName ?? profile.serverHost)") {
                            Task { await session.switchTo(profile) }
                        }
                    }
                }
                .fixedSize()
            }
            Button("Sign Out", role: .destructive) {
                Task { await session.signOut() }
            }
        }
    }
}
