import SwiftUI

/// Asks for the server address, then for the account.
struct TVOnboardingView: View {
    @Environment(SessionStore.self) private var session

    @State private var address = ""
    @State private var isConnecting = false
    @State private var error: String?
    @State private var server: ConnectedServer?

    struct ConnectedServer: Hashable {
        let url: URL
        let info: ServerInfo
    }

    var body: some View {
        NavigationStack {
            TVFormPage {
                Image("Logo")
                    .resizable()
                    .scaledToFit()
                    .frame(width: 180, height: 180)
                Text("Welcome to Inkami")
                    .font(.title2.bold())
                Text("Connect to your Inkami server to start reading.")
                    .foregroundStyle(.secondary)
            } fields: {
                if let expired = session.expiredMessage {
                    Label(expired, systemImage: "clock.badge.exclamationmark")
                        .foregroundStyle(.orange)
                }

                TextField("Server address, e.g. inkami.example.com", text: $address)
                    .textContentType(.URL)
                    .keyboardType(.URL)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .onSubmit(connect)

                TVSubmitButton(title: "Continue", isLoading: isConnecting, action: connect)
                    .disabled(address.trimmingCharacters(in: .whitespaces).isEmpty || isConnecting)

                if let error {
                    Text(error).foregroundStyle(.red)
                } else {
                    Text(verbatim: String(localized: "For example inkami.example.com or 192.168.1.10:3000"))
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }
            .navigationDestination(item: $server) { server in
                TVLoginView(serverURL: server.url, server: server.info)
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
                server = ConnectedServer(url: url, info: info)
            } catch {
                self.error = error.localizedDescription
            }
        }
    }
}

struct TVLoginView: View {
    let serverURL: URL
    let server: ServerInfo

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
        TVFormPage {
            ServerLogo(baseURL: serverURL, logoVersion: server.logoVersion)
                .frame(width: 160, height: 160)
            Text(server.name ?? "Inkami")
                .font(.title2.bold())
            Text(serverURL.host() ?? serverURL.absoluteString)
                .foregroundStyle(.secondary)
        } fields: {
            if requiresTOTP {
                Text(useBackupCode
                    ? "Enter one of the backup codes you saved when enabling 2FA. Each code works once."
                    : "Enter the 6-digit code from your authenticator app.")
                    .foregroundStyle(.secondary)
                if useBackupCode {
                    TextField("Backup code", text: $backupCode)
                        .textInputAutocapitalization(.characters)
                        .autocorrectionDisabled()
                        .onSubmit(submit)
                } else {
                    TextField("Authentication code", text: $totpCode)
                        .textContentType(.oneTimeCode)
                        .keyboardType(.numberPad)
                        .onChange(of: totpCode) { _, newValue in
                            let digits = String(newValue.filter(\.isNumber).prefix(6))
                            if digits != newValue { totpCode = digits }
                        }
                        .onSubmit(submit)
                }
            } else {
                TextField("Username", text: $username)
                    .textContentType(.username)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                SecureField("Password", text: $password)
                    .textContentType(.password)
                    .onSubmit(submit)
            }

            TVSubmitButton(title: requiresTOTP ? "Verify" : "Log In", isLoading: isLoading, action: submit)
                .disabled(!canSubmit || isLoading)

            if requiresTOTP {
                Button(useBackupCode ? "Use authenticator code" : "Use a backup code") {
                    useBackupCode.toggle()
                    error = nil
                }
            }

            if let error {
                Text(error).foregroundStyle(.red)
            }
        }
        .animation(.default, value: requiresTOTP)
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

private struct TVFormPage<Header: View, Fields: View>: View {
    @ViewBuilder var header: Header
    @ViewBuilder var fields: Fields

    var body: some View {
        HStack(spacing: 120) {
            VStack(spacing: 20) {
                header
            }
            .multilineTextAlignment(.center)
            .frame(maxWidth: .infinity)

            VStack(alignment: .leading, spacing: 30) {
                fields
            }
            .frame(width: 760)
            .focusSection()
        }
        .padding(.horizontal, 40)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color.appBackground.ignoresSafeArea())
    }
}

private struct TVSubmitButton: View {
    let title: LocalizedStringKey
    let isLoading: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            ZStack {
                Text(title).bold().opacity(isLoading ? 0 : 1)
                if isLoading { ProgressView() }
            }
            .frame(maxWidth: .infinity)
        }
        .buttonStyle(.borderedProminent)
    }
}
