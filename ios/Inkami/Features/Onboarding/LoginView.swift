import SwiftUI

struct LoginView: View {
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

    @FocusState private var focus: Field?

    enum Field { case username, password, code }

    init(serverURL: URL, server: ServerInfo, username: String = "") {
        self.serverURL = serverURL
        self.server = server
        _username = State(initialValue: username)
    }

    var body: some View {
        Form {
            serverHeader

            Group {
                if requiresTOTP {
                    totpSection
                } else {
                    credentialsSection
                }

                submitSection
            }
            .inkamiCardRows()
        }
        .inkamiBackground()
        .navigationTitle(requiresTOTP ? "Two-Factor Authentication" : "Log In")
        .navigationBarTitleDisplayMode(.inline)
        .onAppear { focus = username.isEmpty ? .username : .password }
        .animation(.default, value: requiresTOTP)
    }

    private var serverHeader: some View {
        Section {
            VStack(spacing: 8) {
                ServerLogo(baseURL: serverURL, logoVersion: server.logoVersion)
                    .frame(width: 72, height: 72)
                Text(server.name ?? "Inkami")
                    .font(.title2.bold())
                    .multilineTextAlignment(.center)
                Text(serverURL.host() ?? serverURL.absoluteString)
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            }
            .frame(maxWidth: .infinity)
            .listRowBackground(Color.clear)
        }
    }

    private var submitSection: some View {
        Section {
            Button(action: submit) {
                HStack {
                    Spacer()
                    if isLoading {
                        ProgressView()
                    } else {
                        Text(requiresTOTP ? "Verify" : "Log In").bold()
                    }
                    Spacer()
                }
            }
            .disabled(!canSubmit || isLoading)
        } footer: {
            if let error {
                Text(error).foregroundStyle(.red)
            }
        }
    }

    private var credentialsSection: some View {
        Section("Account") {
            TextField("Username", text: $username)
                .textContentType(.username)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .focused($focus, equals: .username)
                .submitLabel(.next)
                .onSubmit { focus = .password }
            SecureField("Password", text: $password)
                .textContentType(.password)
                .focused($focus, equals: .password)
                .submitLabel(.go)
                .onSubmit(submit)
        }
    }

    @ViewBuilder
    private var totpSection: some View {
        Section {
            if useBackupCode {
                TextField("XXXX-XXXX", text: $backupCode)
                    .textInputAutocapitalization(.characters)
                    .autocorrectionDisabled()
                    .font(.body.monospaced())
                    .focused($focus, equals: .code)
                    .submitLabel(.go)
                    .onSubmit(submit)
            } else {
                TextField("123456", text: $totpCode)
                    .textContentType(.oneTimeCode)
                    .keyboardType(.numberPad)
                    .font(.title2.monospacedDigit())
                    .focused($focus, equals: .code)
                    .onChange(of: totpCode) { _, newValue in
                        let digits = String(newValue.filter(\.isNumber).prefix(6))
                        if digits != newValue { totpCode = digits }
                        if digits.count == 6 { submit() }
                    }
            }
        } header: {
            Text(useBackupCode ? "Backup code" : "Authentication code")
        } footer: {
            Text(useBackupCode
                ? "Enter one of the backup codes you saved when enabling 2FA. Each code works once."
                : "Enter the 6-digit code from your authenticator app.")
        }

        Section {
            Button(useBackupCode ? "Use authenticator code" : "Use a backup code") {
                useBackupCode.toggle()
                error = nil
                focus = .code
            }
        }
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
                    focus = .code
                }
            } catch {
                self.error = error.localizedDescription
                if requiresTOTP { totpCode = "" }
            }
        }
    }
}

#Preview {
    NavigationStack {
        LoginView(
            serverURL: URL(string: "https://inkami.example.com")!,
            server: ServerInfo(status: "ok", version: "1.0.0", name: "Inkami", logoVersion: nil)
        )
    }
    .environment(SessionStore())
}
