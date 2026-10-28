import SwiftUI

extension Notification.Name {
    static let homeLayoutDidChange = Notification.Name("homeLayoutDidChange")
}

@Observable
final class HomeSettingsModel {
    /// Rows in order, with discover always last.
    var rows: [HomeRow] = []
    private(set) var hasLoaded = false
    private(set) var error: Error?
    var saveError: String?

    private var lastSave: Task<Void, Never>?

    var movableRows: [HomeRow] { rows.filter { $0.kind != .discover } }

    func load(using client: APIClient) async {
        do {
            let layout: HomeLayout = try await client.get("home/layout")
            rows = layout.rows
            error = nil
        } catch {
            if !Task.isCancelled { self.error = error }
        }
        hasLoaded = true
    }

    func save(using client: APIClient) {
        struct Body: Encodable { let rows: [HomeRowSetting] }
        let body = Body(rows: rows.map {
            HomeRowSetting(id: $0.id, enabled: $0.enabled, custom: $0.kind == .custom ? $0.custom : nil)
        })
        let previous = lastSave
        lastSave = Task {
            await previous?.value
            do {
                try await client.request("PUT", "home/layout", body: body)
                NotificationCenter.default.post(name: .homeLayoutDidChange, object: nil)
            } catch {
                saveError = error.localizedDescription
            }
        }
    }

    func addCustom(_ config: CustomRowConfig) {
        let id = "custom:\(UUID().uuidString.prefix(12).lowercased())"
        rows.insert(HomeRow(customId: id, config: config), at: 0)
    }

    func updateCustom(id: String, config: CustomRowConfig) {
        guard let index = rows.firstIndex(where: { $0.id == id }) else { return }
        rows[index].custom = config
    }

    func delete(at offsets: IndexSet) {
        // Discover is last and not part of the movable list, so indices line up.
        rows.remove(atOffsets: offsets)
    }

    func move(from source: IndexSet, to destination: Int) {
        // Discover is last and not part of the movable list, so indices line up.
        rows.move(fromOffsets: source, toOffset: destination)
    }
}

struct HomeSettingsView: View {
    @Environment(\.apiClient) private var client
    @State private var model = HomeSettingsModel()
    @State private var editing: EditedRow?

    private struct EditedRow: Identifiable {
        let rowId: String?
        let config: CustomRowConfig
        var id: String { rowId ?? "new" }
    }

    var body: some View {
        content
            .inkamiBackground()
            .navigationTitle("Home Screen")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                if model.hasLoaded, model.error == nil {
                    ToolbarItem(placement: .topBarTrailing) {
                        Button("Add Row", systemImage: "plus") {
                            editing = EditedRow(rowId: nil, config: CustomRowConfig())
                        }
                    }
                }
            }
            .sheet(item: $editing) { edited in
                CustomRowEditor(config: edited.config, isNew: edited.rowId == nil) { config in
                    if let id = edited.rowId {
                        model.updateCustom(id: id, config: config)
                    } else {
                        model.addCustom(config)
                    }
                    save()
                }
                .environment(\.apiClient, client)
            }
            .task {
                guard !model.hasLoaded, let client else { return }
                await model.load(using: client)
            }
            .alert(
                "Couldn't save setting",
                isPresented: Binding(
                    get: { model.saveError != nil },
                    set: { if !$0 { model.saveError = nil } }
                )
            ) {
                Button("OK", role: .cancel) {}
            } message: {
                Text(model.saveError ?? "")
            }
    }

    @ViewBuilder
    private var content: some View {
        if !model.hasLoaded {
            ProgressView()
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        } else if let error = model.error {
            ContentUnavailableView {
                Label("Couldn't load settings", systemImage: "wifi.exclamationmark")
            } description: {
                Text(error.localizedDescription)
            }
        } else {
            List {
                Section {
                    ForEach(model.movableRows) { row in
                        toggle(for: row)
                            .deleteDisabled(row.kind != .custom)
                    }
                    .onMove { source, destination in
                        model.move(from: source, to: destination)
                        save()
                    }
                    .onDelete { offsets in
                        model.delete(at: offsets)
                        save()
                    }
                } header: {
                    Text("Rows")
                } footer: {
                    Text("Applies to everyone on this server. Users only see rows for shelves and types they have access to. Drag to reorder, tap + to add your own row.")
                }
                .inkamiCardRows()

                if let discover = model.rows.first(where: { $0.kind == .discover }) {
                    Section {
                        toggle(for: discover)
                    } footer: {
                        Text(discover.detail)
                    }
                    .inkamiCardRows()
                }
            }
            .environment(\.editMode, .constant(.active))
        }
    }

    private func toggle(for row: HomeRow) -> some View {
        Toggle(isOn: Binding(
            get: { row.enabled },
            set: { enabled in
                guard let index = model.rows.firstIndex(where: { $0.id == row.id }) else { return }
                model.rows[index].enabled = enabled
                save()
            }
        )) {
            HStack(spacing: 12) {
                Image(systemName: row.kind.systemImage)
                    .foregroundStyle(.tint)
                    .frame(width: 24)
                VStack(alignment: .leading, spacing: 2) {
                    Text(row.title)
                    if row.kind != .discover {
                        Text(row.detail)
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }
                }
                if row.kind == .custom, let config = row.custom {
                    Spacer(minLength: 0)
                    Button("Edit Row", systemImage: "pencil") {
                        editing = EditedRow(rowId: row.id, config: config)
                    }
                    .labelStyle(.iconOnly)
                    .buttonStyle(.borderless)
                }
            }
        }
    }

    private func save() {
        guard let client else { return }
        model.save(using: client)
    }
}
