import SwiftUI

struct CustomRowEditor: View {
    let isNew: Bool
    let onSave: (CustomRowConfig) -> Void

    @Environment(\.apiClient) private var client
    @Environment(\.dismiss) private var dismiss
    @State private var config: CustomRowConfig
    @State private var shelves: [Shelf] = []

    private static let types: [SeriesType] = [.manga, .manhwa, .manhua, .novel, .oel, .other]
    private static let statuses: [(String, LocalizedStringKey)] = [
        ("ongoing", "Ongoing"), ("completed", "Completed"), ("hiatus", "Hiatus"),
        ("cancelled", "Cancelled"), ("upcoming", "Upcoming"), ("unknown", "Unknown"),
    ]
    private static let ratings: [(String, LocalizedStringKey)] = [
        ("safe", "Safe"), ("suggestive", "Suggestive"), ("erotica", "Erotica"),
        ("pornographic", "Pornographic"),
    ]

    init(config: CustomRowConfig, isNew: Bool, onSave: @escaping (CustomRowConfig) -> Void) {
        _config = State(initialValue: config)
        self.isNew = isNew
        self.onSave = onSave
    }

    private var trimmedTitle: String { config.title.trimmingCharacters(in: .whitespaces) }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("Title", text: $config.title, prompt: Text("e.g. Isekai picks"))
                } header: {
                    Text("Title")
                }
                .inkamiCardRows()

                Section {
                    NavigationLink {
                        TagPicker(selection: Binding(
                            get: { config.tags ?? [] },
                            set: { config.tags = $0.isEmpty ? nil : $0 }
                        ))
                    } label: {
                        LabeledContent("Tags") {
                            Text(config.tags?.joined(separator: ", ") ?? String(localized: "Any"))
                                .lineLimit(1)
                        }
                    }
                    picker("Type", selection: $config.type) {
                        ForEach(Self.types, id: \.self) { type in
                            Text(type.label).tag(Optional(type.rawValue))
                        }
                    }
                    picker("Status", selection: $config.status) {
                        ForEach(Self.statuses, id: \.0) { value, label in
                            Text(label).tag(Optional(value))
                        }
                    }
                    picker("Content Rating", selection: $config.contentRating) {
                        ForEach(Self.ratings, id: \.0) { value, label in
                            Text(label).tag(Optional(value))
                        }
                    }
                    Picker("Shelf", selection: $config.shelfId) {
                        Text("Any").tag(Int?.none)
                        ForEach(shelves) { shelf in
                            Text(shelf.name).tag(Optional(shelf.id))
                        }
                    }
                    TextField("Author", text: optionalText($config.author))
                    TextField("Language", text: optionalText($config.language))
                    Toggle("Only Unread Series", isOn: Binding(
                        get: { config.unreadOnly ?? false },
                        set: { config.unreadOnly = $0 ? true : nil }
                    ))
                } header: {
                    Text("Filters")
                } footer: {
                    Text("Series match if they have any of the tags. “Only unread” hides series the viewer has started.")
                }
                .inkamiCardRows()

                Section("Sorting") {
                    Picker("Sort By", selection: $config.sortBy) {
                        ForEach(CustomRowSort.allCases) { sort in
                            Text(sort.label).tag(sort)
                        }
                    }
                    if config.sortBy != .random {
                        Picker("Order", selection: $config.sortOrder) {
                            ForEach(SortOrder.allCases) { order in
                                Text(order.label).tag(order)
                            }
                        }
                    }
                    Stepper(value: Binding(
                        get: { config.limit ?? 20 },
                        set: { config.limit = $0 == 20 ? nil : $0 }
                    ), in: 1...CustomRowConfig.maxLimit) {
                        LabeledContent("Series Shown", value: "\(config.limit ?? 20)")
                    }
                }
                .inkamiCardRows()
            }
            .inkamiBackground()
            .navigationTitle(isNew ? "New Row" : "Edit Row")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        var saved = config
                        saved.title = trimmedTitle
                        onSave(saved)
                        dismiss()
                    }
                    .disabled(trimmedTitle.isEmpty)
                }
            }
            .task {
                guard shelves.isEmpty, let client else { return }
                shelves = (try? await client.get("shelves")) ?? []
            }
        }
    }

    /// A picker over optional string values, with "Any" for no filter.
    private func picker<Content: View>(
        _ title: LocalizedStringKey,
        selection: Binding<String?>,
        @ViewBuilder content: () -> Content
    ) -> some View {
        Picker(title, selection: selection) {
            Text("Any").tag(String?.none)
            content()
        }
    }

    /// Edits an optional string as text, leaving it nil while empty.
    private func optionalText(_ value: Binding<String?>) -> Binding<String> {
        Binding(
            get: { value.wrappedValue ?? "" },
            set: { value.wrappedValue = $0.isEmpty ? nil : $0 }
        )
    }
}

private struct TagPicker: View {
    @Binding var selection: [String]

    @Environment(\.apiClient) private var client
    @State private var tags: [Tag]?
    @State private var query = ""

    private var filtered: [Tag] {
        let all = (tags ?? []).sorted { $0.name.localizedCaseInsensitiveCompare($1.name) == .orderedAscending }
        guard !query.isEmpty else { return all }
        return all.filter { $0.name.localizedCaseInsensitiveContains(query) }
    }

    var body: some View {
        List {
            if tags == nil {
                ProgressView()
                    .frame(maxWidth: .infinity)
            } else if filtered.isEmpty {
                ContentUnavailableView.search(text: query)
            }
            ForEach(filtered) { tag in
                let selected = selection.contains { $0.caseInsensitiveCompare(tag.name) == .orderedSame }
                Button {
                    if selected {
                        selection.removeAll { $0.caseInsensitiveCompare(tag.name) == .orderedSame }
                    } else {
                        selection.append(tag.name)
                    }
                } label: {
                    HStack {
                        Text(tag.name)
                        Spacer()
                        if selected {
                            Image(systemName: "checkmark")
                                .foregroundStyle(.tint)
                        }
                    }
                    .contentShape(.rect)
                }
                .buttonStyle(.plain)
            }
        }
        .inkamiBackground()
        .searchable(text: $query)
        .navigationTitle("Tags")
        .navigationBarTitleDisplayMode(.inline)
        .task {
            guard tags == nil, let client else { return }
            tags = (try? await client.get("tags")) ?? []
        }
    }
}
