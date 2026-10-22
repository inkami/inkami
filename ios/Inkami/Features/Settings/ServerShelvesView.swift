import SwiftUI

struct Shelf: Decodable, Identifiable {
    let id: Int
    let name: String
    let isDefault: Bool
    let folders: [Folder]

    struct Folder: Decodable, Identifiable {
        let id: Int
        let path: String
        let online: Bool
        let seriesCount: Int
    }
}

struct ServerShelvesView: View {
    @Environment(\.apiClient) private var client

    @State private var shelves: [Shelf]?
    @State private var loadError: Error?
    @State private var actionError: String?
    @State private var isChecking = false

    @State private var showsCreateShelf = false
    @State private var newShelfName = ""
    @State private var folderTarget: Shelf?
    @State private var newFolderPath = ""
    @State private var pendingDelete: PendingDelete?

    /// A shelf or folder waiting for the user to confirm its deletion.
    private struct PendingDelete: Identifiable {
        let title: String
        let path: String
        var id: String { path }
    }

    private struct ShelfBody: Encodable {
        let name: String
    }

    private struct DefaultBody: Encodable {
        let isDefault: Bool

        enum CodingKeys: String, CodingKey {
            case isDefault = "is_default"
        }
    }

    private struct FolderBody: Encodable {
        let path: String
    }

    var body: some View {
        content
            .inkamiBackground()
            .navigationTitle("Shelves")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .primaryAction) {
                    Menu("More", systemImage: "ellipsis") {
                        Button("Add Shelf", systemImage: "plus") {
                            newShelfName = ""
                            showsCreateShelf = true
                        }
                        Button("Check Folders", systemImage: "arrow.clockwise") { checkFolders() }
                            .disabled(isChecking)
                    }
                }
            }
            .task { await load() }
            .refreshable { await load() }
            .alert("Add Shelf", isPresented: $showsCreateShelf) {
                TextField("Name", text: $newShelfName)
                Button("Cancel", role: .cancel) {}
                Button("Add") { createShelf() }
                    .disabled(newShelfName.trimmingCharacters(in: .whitespaces).isEmpty)
            }
            .alert(
                "Add Folder",
                isPresented: Binding(get: { folderTarget != nil }, set: { if !$0 { folderTarget = nil } }),
                presenting: folderTarget
            ) { shelf in
                TextField("/library/series", text: $newFolderPath)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                Button("Cancel", role: .cancel) {}
                Button("Add") { addFolder(to: shelf) }
                    .disabled(newFolderPath.trimmingCharacters(in: .whitespaces).isEmpty)
            } message: { shelf in
                Text("Absolute path of a folder on the server to add to \(shelf.name).")
            }
            .alert(
                pendingDelete?.title ?? "",
                isPresented: Binding(get: { pendingDelete != nil }, set: { if !$0 { pendingDelete = nil } }),
                presenting: pendingDelete
            ) { pending in
                Button("Delete", role: .destructive) { delete(pending) }
            } message: { _ in
                Text("All series in it are removed from Inkami, including everyone's reading progress. The files on disk are not touched.")
            }
            .alert(
                "Something went wrong",
                isPresented: Binding(get: { actionError != nil }, set: { if !$0 { actionError = nil } })
            ) {
                Button("OK", role: .cancel) {}
            } message: {
                Text(actionError ?? "")
            }
    }

    @ViewBuilder
    private var content: some View {
        if let shelves {
            if shelves.isEmpty {
                ContentUnavailableView {
                    Label("No Shelves", systemImage: "books.vertical")
                } description: {
                    Text("Shelves group folders of your library. Users only see series from the shelves assigned to them.")
                } actions: {
                    Button("Add Shelf") {
                        newShelfName = ""
                        showsCreateShelf = true
                    }
                }
            } else {
                Form {
                    ForEach(shelves) { shelf in
                        shelfSection(shelf)
                    }
                    Section {
                    } footer: {
                        Text("Users only see series from the shelves assigned to them, admins see everything. Run a scan after adding folders.")
                    }
                }
            }
        } else if let loadError {
            ContentUnavailableView {
                Label("Couldn't load shelves", systemImage: "exclamationmark.triangle")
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

    private func shelfSection(_ shelf: Shelf) -> some View {
        Section {
            ForEach(shelf.folders) { folder in
                folderRow(folder)
                    .swipeActions(edge: .trailing) {
                        Button("Remove", role: .destructive) {
                            pendingDelete = PendingDelete(
                                title: String(localized: "Remove \(folder.path)?"),
                                path: "shelves/\(shelf.id)/folders/\(folder.id)"
                            )
                        }
                    }
            }

            Button("Add Folder", systemImage: "folder.badge.plus") {
                newFolderPath = ""
                folderTarget = shelf
            }

            Toggle("Default for New Users", isOn: Binding(
                get: { shelf.isDefault },
                set: { setDefault(shelf, $0) }
            ))

            Button("Delete Shelf", role: .destructive) {
                pendingDelete = PendingDelete(
                    title: String(localized: "Delete \(shelf.name)?"),
                    path: "shelves/\(shelf.id)"
                )
            }
        } header: {
            Text(shelf.name)
        }
        .inkamiCardRows()
    }

    private func folderRow(_ folder: Shelf.Folder) -> some View {
        HStack(spacing: 12) {
            Circle()
                .fill(folder.online ? Color.green : Color.red)
                .frame(width: 8, height: 8)
                .accessibilityLabel(folder.online ? "Online" : "Offline")
            VStack(alignment: .leading, spacing: 2) {
                Text(folder.path)
                    .font(.callout.monospaced())
                    .lineLimit(1)
                    .truncationMode(.head)
                Text(folder.online ? seriesCount(folder) : String(localized: "Offline · \(seriesCount(folder))"))
                    .font(.caption)
                    .foregroundStyle(folder.online ? Color.secondary : Color.red)
            }
        }
    }

    private func seriesCount(_ folder: Shelf.Folder) -> String {
        folder.seriesCount == 1 ? String(localized: "1 series") : String(localized: "\(folder.seriesCount) series")
    }

    // MARK: - Actions

    private func load() async {
        guard let client else { return }
        do {
            let list: [Shelf] = try await client.get("shelves")
            withAnimation { shelves = list }
            loadError = nil
        } catch {
            if shelves == nil, !Task.isCancelled { loadError = error }
        }
    }

    /// Runs an action against the API, reloads the shelves and reports errors.
    private func perform(_ action: @escaping (APIClient) async throws -> Void) {
        guard let client else { return }
        Task {
            do {
                try await action(client)
            } catch {
                actionError = error.localizedDescription
            }
            await load()
        }
    }

    private func createShelf() {
        let name = newShelfName.trimmingCharacters(in: .whitespaces)
        perform { try await $0.request("POST", "shelves", body: ShelfBody(name: name)) }
    }

    private func addFolder(to shelf: Shelf) {
        let path = newFolderPath.trimmingCharacters(in: .whitespaces)
        perform { try await $0.request("POST", "shelves/\(shelf.id)/folders", body: FolderBody(path: path)) }
    }

    private func setDefault(_ shelf: Shelf, _ isDefault: Bool) {
        perform { try await $0.request("PATCH", "shelves/\(shelf.id)", body: DefaultBody(isDefault: isDefault)) }
    }

    private func delete(_ pending: PendingDelete) {
        perform { try await $0.request("DELETE", pending.path) }
    }

    private func checkFolders() {
        isChecking = true
        perform {
            defer { isChecking = false }
            try await $0.request("POST", "shelves/check")
        }
    }
}
