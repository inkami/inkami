import SwiftUI
import UIKit

struct ApiKey: Decodable, Identifiable {
    let id: Int
    let name: String
    let createdAt: String

    var createdDate: Date? { Date(serverString: createdAt) }
}

struct ApiKeysView: View {
    @Environment(\.apiClient) private var client

    @State private var keys: [ApiKey]?
    @State private var loadError: Error?
    @State private var showsCreate = false
    @State private var newName = ""
    @State private var isCreating = false
    @State private var createdKey: CreatedKey?
    @State private var keyToRevoke: ApiKey?
    @State private var actionError: String?

    struct CreatedKey: Identifiable {
        let name: String
        let key: String
        var id: String { key }
    }

    private struct CreateResponse: Decodable {
        let apiKey: String
    }

    var body: some View {
        content
            .inkamiBackground()
            .navigationTitle("API Keys")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .primaryAction) {
                    Button("Create API Key", systemImage: "plus") {
                        newName = ""
                        showsCreate = true
                    }
                    .disabled(isCreating)
                }
            }
            .task { await load() }
            .refreshable { await load() }
            .alert("Create API Key", isPresented: $showsCreate) {
                TextField("Name", text: $newName)
                Button("Cancel", role: .cancel) {}
                Button("Create") { create() }
                    .disabled(!isValidName)
            } message: {
                Text("An API key allows full access to your account. Keep it secret!")
            }
            .alert(
                "Revoke \(keyToRevoke?.name ?? "")?",
                isPresented: Binding(get: { keyToRevoke != nil }, set: { if !$0 { keyToRevoke = nil } }),
                presenting: keyToRevoke
            ) { key in
                Button("Revoke", role: .destructive) { revoke(key) }
            } message: { _ in
                Text("Apps and scripts using this key will stop working.")
            }
            .alert(
                "Something went wrong",
                isPresented: Binding(get: { actionError != nil }, set: { if !$0 { actionError = nil } })
            ) {
                Button("OK", role: .cancel) {}
            } message: {
                Text(actionError ?? "")
            }
            .sheet(item: $createdKey) { created in
                NewApiKeySheet(created: created)
            }
    }

    @ViewBuilder
    private var content: some View {
        if let keys {
            if keys.isEmpty {
                ContentUnavailableView {
                    Label("No API Keys", systemImage: "key")
                } description: {
                    Text("API keys let scripts and other apps access your library.")
                } actions: {
                    Button("Create API Key") {
                        newName = ""
                        showsCreate = true
                    }
                    .prominentGlassButtonStyle()
                }
            } else {
                Form {
                    Section {
                        ForEach(keys) { key in
                            VStack(alignment: .leading, spacing: 2) {
                                Text(key.name)
                                if let created = key.createdDate {
                                    Text("Created \(created.formatted(date: .abbreviated, time: .omitted))")
                                        .font(.caption)
                                        .foregroundStyle(.secondary)
                                }
                            }
                            .swipeActions(edge: .trailing) {
                                Button("Revoke", role: .destructive) { keyToRevoke = key }
                            }
                        }
                    } footer: {
                        Text("Swipe left on a key to revoke it. Send a key in the X‑API‑Key header.")
                    }
                    .inkamiCardRows()
                }
            }
        } else if let loadError {
            ContentUnavailableView {
                Label("Couldn't load API keys", systemImage: "exclamationmark.triangle")
            } description: {
                Text(loadError.localizedDescription)
            } actions: {
                Button("Try Again") { Task { await load() } }
            }
        } else {
            ProgressView()
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
    }

    private var isValidName: Bool {
        let name = newName.trimmingCharacters(in: .whitespaces)
        return !name.isEmpty && !name.contains("/") && !name.contains("?")
    }

    private func load() async {
        guard let client else { return }
        do {
            keys = try await client.get("apikeys/me")
            loadError = nil
        } catch {
            if keys == nil, !Task.isCancelled { loadError = error }
        }
    }

    private func create() {
        guard let client, isValidName else { return }
        let name = newName.trimmingCharacters(in: .whitespaces)
        isCreating = true
        Task {
            defer { isCreating = false }
            do {
                let data = try await client.request("POST", "apikeys/\(name)")
                let response = try APIClient.decoder.decode(CreateResponse.self, from: data)
                createdKey = CreatedKey(name: name, key: response.apiKey)
                await load()
            } catch {
                actionError = error.localizedDescription
            }
        }
    }

    private func revoke(_ key: ApiKey) {
        guard let client else { return }
        Task {
            do {
                try await client.request("DELETE", "apikeys/\(key.id)")
                withAnimation { keys?.removeAll { $0.id == key.id } }
            } catch {
                actionError = error.localizedDescription
            }
        }
    }
}

private struct NewApiKeySheet: View {
    let created: ApiKeysView.CreatedKey

    @Environment(\.dismiss) private var dismiss
    @State private var copied = false

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Text(created.key)
                        .font(.body.monospaced())
                        .textSelection(.enabled)

                    Button {
                        UIPasteboard.general.string = created.key
                        withAnimation { copied = true }
                    } label: {
                        Label(copied ? "Copied" : "Copy Key", systemImage: copied ? "checkmark" : "doc.on.doc")
                            .contentTransition(.symbolEffect(.replace))
                    }
                } header: {
                    Text(created.name)
                } footer: {
                    Text("Copy the key now, it won't be shown again. Send it in the X‑API‑Key header.")
                }
                .inkamiCardRows()
            }
            .inkamiBackground()
            .navigationTitle("Your New API Key")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                }
            }
        }
        .presentationDetents([.medium])
        .interactiveDismissDisabled(!copied)
    }
}
