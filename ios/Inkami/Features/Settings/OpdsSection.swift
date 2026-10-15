import SwiftUI
import UIKit

struct OpdsSection: View {
    let username: String

    @Environment(\.apiClient) private var client

    @State private var password: String?
    @State private var loaded = false
    @State private var failed = false
    @State private var revealed = false
    @State private var confirmReset = false
    @State private var isResetting = false
    @State private var copied: CopiedField?

    private enum CopiedField { case url, username, password }

    private struct PasswordResponse: Decodable {
        let opdsPassword: String?
    }

    var body: some View {
        Section {
            if let feedURL {
                row("Feed URL", value: feedURL, field: .url) {
                    Text(feedURL)
                        .lineLimit(1)
                        .truncationMode(.middle)
                }
            }
            row("Username", value: username, field: .username) {
                Text(username)
            }
            passwordRow

            Button("Reset Password", role: .destructive) { confirmReset = true }
                .disabled(!loaded || isResetting)
                .confirmationDialog(
                    "Reset OPDS password?",
                    isPresented: $confirmReset,
                    titleVisibility: .visible
                ) {
                    Button("Reset Password", role: .destructive) { reset() }
                } message: {
                    Text("A new random password is generated. Reader apps using the old one need to be updated.")
                }
        } header: {
            Text("OPDS")
        } footer: {
            Text("Use these to connect OPDS reader apps to your library. [Learn more](https://inkami.org/docs/opds)")
        }
        .inkamiCardRows()
        .task { await load() }
    }

    @ViewBuilder
    private var passwordRow: some View {
        if let password {
            row("Password", value: password, field: .password) {
                Text(revealed ? password : String(repeating: "•", count: 12))
                    .font(.body.monospaced())
                    .lineLimit(1)
                    .truncationMode(.middle)
                    .contentTransition(.opacity)
            } accessory: {
                Button {
                    withAnimation { revealed.toggle() }
                } label: {
                    Image(systemName: revealed ? "eye.slash" : "eye")
                }
                .accessibilityLabel(revealed ? "Hide Password" : "Show Password")
            }
        } else if loaded {
            LabeledContent("Password", value: String(localized: "Not set"))
        } else if failed {
            Label("Couldn't load OPDS password", systemImage: "exclamationmark.triangle")
                .foregroundStyle(.secondary)
        } else {
            LabeledContent("Password") { ProgressView() }
        }
    }

    private func row<Value: View, Accessory: View>(
        _ title: LocalizedStringKey,
        value: String,
        field: CopiedField,
        @ViewBuilder content: () -> Value,
        @ViewBuilder accessory: () -> Accessory = { EmptyView() }
    ) -> some View {
        LabeledContent(title) {
            HStack(spacing: 14) {
                content()
                    .foregroundStyle(.secondary)
                accessory()
                Button {
                    copy(value, field: field)
                } label: {
                    Image(systemName: copied == field ? "checkmark" : "doc.on.doc")
                        .contentTransition(.symbolEffect(.replace))
                }
                .accessibilityLabel("Copy \(Text(title))")
            }
            .buttonStyle(.borderless)
        }
    }

    private var feedURL: String? {
        client?.baseURL.appending(path: "opds/v1.2").absoluteString
    }

    private func copy(_ value: String, field: CopiedField) {
        UIPasteboard.general.string = value
        withAnimation { copied = field }
        Task {
            try? await Task.sleep(for: .seconds(1.5))
            if copied == field { withAnimation { copied = nil } }
        }
    }

    private func load() async {
        guard !loaded, let client else { return }
        do {
            let response: PasswordResponse = try await client.get("users/me/opds-password")
            password = response.opdsPassword
            loaded = true
            failed = false
        } catch {
            failed = !Task.isCancelled
        }
    }

    private func reset() {
        guard let client else { return }
        isResetting = true
        Task {
            defer { isResetting = false }
            if let data = try? await client.request("POST", "users/me/opds-password/reset"),
               let response = try? APIClient.decoder.decode(PasswordResponse.self, from: data) {
                password = response.opdsPassword
                withAnimation { revealed = true }
            }
        }
    }
}
