import SwiftUI

struct MacLibraryView: View {
    let route: LibraryRoute?

    @Environment(\.apiClient) private var client
    @State private var model: LibraryModel

    init(route: LibraryRoute?) {
        self.route = route
        _model = State(initialValue: LibraryModel(
            sortField: route?.sortField ?? .title,
            sortOrder: route?.sortOrder ?? .asc,
            filters: route?.filters ?? [:]
        ))
    }

    var body: some View {
        content
            .navigationTitle(route?.title ?? String(localized: "Library"))
            .navigationSubtitle(model.hasLoaded ? countText : "")
            .toolbar {
                ToolbarItem {
                    Menu {
                        Picker("Sort By", selection: $model.sortField) {
                            ForEach(SeriesSortField.allCases) { field in
                                Text(field.label).tag(field)
                            }
                        }
                        .pickerStyle(.inline)
                        Picker("Order", selection: $model.sortOrder) {
                            ForEach(SortOrder.allCases) { order in
                                Text(order.label).tag(order)
                            }
                        }
                        .pickerStyle(.inline)
                    } label: {
                        Label("Sort", systemImage: "arrow.up.arrow.down")
                    }
                }
                ToolbarItem {
                    Button("Refresh", systemImage: "arrow.clockwise") {
                        Task { await load() }
                    }
                    .keyboardShortcut("r")
                }
            }
            .task(id: "\(model.sortField.rawValue)-\(model.sortOrder.rawValue)") {
                await load()
            }
    }

    private var countText: String {
        model.libraryTotal == 1 ? String(localized: "1 series") : String(localized: "\(model.libraryTotal) series")
    }

    @ViewBuilder
    private var content: some View {
        if !model.hasLoaded && model.library.isEmpty {
            ProgressView()
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        } else if let error = model.error, model.library.isEmpty {
            ContentUnavailableView {
                Label("Couldn't load library", systemImage: "exclamationmark.triangle")
            } description: {
                Text(error.localizedDescription)
            } actions: {
                Button("Try Again") { Task { await load() } }
            }
        } else if model.library.isEmpty {
            ContentUnavailableView("No series", systemImage: "books.vertical")
        } else {
            MacSeriesGrid(series: model.library) { series in
                guard let client else { return }
                Task { await model.loadMoreIfNeeded(after: series, using: client) }
            }
        }
    }

    private func load() async {
        guard let client else { return }
        await model.load(using: client)
    }
}

struct MacReadingListView: View {
    @Environment(\.apiClient) private var client
    @State private var series: [Series] = []
    @State private var hasLoaded = false
    @State private var error: Error?

    var body: some View {
        content
            .navigationTitle("Reading List")
            .toolbar {
                ToolbarItem {
                    Button("Refresh", systemImage: "arrow.clockwise") {
                        Task { await load() }
                    }
                    .keyboardShortcut("r")
                }
            }
            .task { await load() }
    }

    @ViewBuilder
    private var content: some View {
        if !hasLoaded {
            ProgressView()
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        } else if let error, series.isEmpty {
            ContentUnavailableView {
                Label("Couldn't load reading list", systemImage: "exclamationmark.triangle")
            } description: {
                Text(error.localizedDescription)
            } actions: {
                Button("Try Again") { Task { await load() } }
            }
        } else if series.isEmpty {
            ContentUnavailableView(
                "Nothing saved yet",
                systemImage: "bookmark",
                description: Text("Series you add to your reading list show up here.")
            )
        } else {
            MacSeriesGrid(series: series)
        }
    }

    private func load() async {
        guard let client else { return }
        do {
            series = try await client.get("readinglists")
            error = nil
        } catch {
            if !Task.isCancelled { self.error = error }
        }
        hasLoaded = true
    }
}
