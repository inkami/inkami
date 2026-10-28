import SwiftUI

struct TVLibraryView: View {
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
            .task {
                if !model.hasLoaded { await load() }
            }
            .onChange(of: model.sortField) { reload() }
            .onChange(of: model.sortOrder) { reload() }
    }

    @ViewBuilder
    private var content: some View {
        if !model.hasLoaded {
            ProgressView("Loading library…")
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        } else if let error = model.error, model.library.isEmpty {
            TVLoadErrorView(title: "Couldn't load library", error: error, retry: reload)
        } else if model.library.isEmpty {
            TVLibraryEmptyView()
        } else {
            ScrollView {
                VStack(alignment: .leading, spacing: 40) {
                    header
                    TVSeriesGrid(seriesList: model.library) { series in
                        guard let client else { return }
                        await model.loadMoreIfNeeded(after: series, using: client)
                    }
                    if model.isLoadingMore {
                        ProgressView()
                            .frame(maxWidth: .infinity)
                    }
                }
                .padding(.bottom, 60)
            }
            .scrollClipDisabled()
            .opacity(model.isLoading ? 0.6 : 1)
        }
    }

    private var header: some View {
        HStack(alignment: .firstTextBaseline) {
            VStack(alignment: .leading, spacing: 4) {
                Text(title ?? String(localized: "Library"))
                    .font(.title2.bold())
                Text(model.libraryTotal == 1 ? "1 series" : "\(model.libraryTotal) series")
                    .font(.callout)
                    .foregroundStyle(.secondary)
            }
            Spacer()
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
                Label(model.sortField.label, systemImage: "arrow.up.arrow.down")
            }
        }
        .focusSection()
    }

    private func load() async {
        guard let client else { return }
        await model.load(using: client)
    }

    private func reload() {
        Task { await load() }
    }
}
