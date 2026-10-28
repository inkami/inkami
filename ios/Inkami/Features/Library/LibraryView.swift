import SwiftUI

struct LibraryTab: View {
    var body: some View {
        NavigationStack {
            LibraryView()
                .navigationDestination(for: SeriesRoute.self) { SeriesDetailView(route: $0) }
        }
    }
}

struct LibraryView: View {
    @Environment(\.apiClient) private var client
    @State private var model: LibraryModel
    private let title: String?

    init(route: LibraryRoute? = nil) {
        _model = State(initialValue: LibraryModel(
            sortField: route?.sortField ?? .title,
            sortOrder: route?.sortOrder ?? .asc,
            filters: route?.filters ?? [:]
        ))
        title = route?.title
    }

    var body: some View {
        content
            .inkamiBackground()
            .navigationTitle(title ?? String(localized: "Library"))
            .toolbar { sortMenu }
            .refreshable { await load() }
            .task {
                if !model.hasLoaded { await load() }
            }
    }

    @ViewBuilder
    private var content: some View {
        if !model.hasLoaded {
            ProgressView("Loading library…")
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        } else if let error = model.error, model.library.isEmpty {
            ContentUnavailableView {
                Label("Couldn't load library", systemImage: "wifi.exclamationmark")
            } description: {
                Text(error.localizedDescription)
            } actions: {
                Button("Try Again") { Task { await load() } }
                    .buttonStyle(.borderedProminent)
            }
        } else if model.library.isEmpty {
            LibraryEmptyView()
        } else {
            ScrollView {
                VStack(spacing: 12) {
                    SeriesGrid(seriesList: model.library) { series in
                        guard let client else { return }
                        await model.loadMoreIfNeeded(after: series, using: client)
                    }

                    if model.isLoadingMore {
                        ProgressView()
                            .frame(maxWidth: .infinity)
                            .padding()
                    }
                }
                .padding(.vertical)
            }
            .opacity(model.isLoading ? 0.6 : 1)
        }
    }

    private var sortMenu: some ToolbarContent {
        ToolbarItem(placement: .topBarTrailing) {
            Menu {
                Picker("Sort by", selection: $model.sortField) {
                    ForEach(SeriesSortField.allCases) { field in
                        Text(field.label).tag(field)
                    }
                }
                Picker("Order", selection: $model.sortOrder) {
                    ForEach(SortOrder.allCases) { order in
                        Text(order.label).tag(order)
                    }
                }
            } label: {
                Label("Sort", systemImage: "arrow.up.arrow.down")
            }
            .onChange(of: model.sortField) { reload() }
            .onChange(of: model.sortOrder) { reload() }
        }
    }

    private func load() async {
        guard let client else { return }
        await model.load(using: client)
    }

    private func reload() {
        Task { await load() }
    }
}

struct LibraryEmptyView: View {
    var body: some View {
        ContentUnavailableView(
            "No series yet",
            systemImage: "books.vertical",
            description: Text("Add series to your server's library folder and run a scan.")
        )
    }
}
