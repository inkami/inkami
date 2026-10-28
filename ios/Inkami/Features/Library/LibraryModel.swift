import Foundation
import Observation

/// Library opened from a home row's "See All", sorted like that row.
struct LibraryRoute: Hashable {
    var sortField: SeriesSortField
    var sortOrder: SortOrder
    var filters: [String: String] = [:]
    var title: String?
}

@Observable
final class LibraryModel {
    private(set) var library: [Series] = []
    private(set) var libraryTotal = 0
    private(set) var isLoading = false
    private(set) var isLoadingMore = false
    private(set) var error: Error?
    private(set) var hasLoaded = false

    var sortField: SeriesSortField
    var sortOrder: SortOrder
    let filters: [String: String]

    private static let pageSize = 50

    init(
        sortField: SeriesSortField = .title,
        sortOrder: SortOrder = .asc,
        filters: [String: String] = [:]
    ) {
        self.sortField = sortField
        self.sortOrder = sortOrder
        self.filters = filters
    }

    var canLoadMore: Bool { library.count < libraryTotal }

    /// Loads the first page.
    func load(using client: APIClient) async {
        isLoading = true
        defer {
            isLoading = false
            hasLoaded = true
        }
        do {
            let page = try await fetchLibraryPage(client: client, offset: 0)
            library = page.items
            libraryTotal = page.total
            error = nil
        } catch {
            if !Task.isCancelled { self.error = error }
        }
    }

    func loadMoreIfNeeded(after series: Series, using client: APIClient) async {
        guard series.id == library.last?.id, canLoadMore, !isLoadingMore, !isLoading else { return }
        isLoadingMore = true
        defer { isLoadingMore = false }

        guard let page = try? await fetchLibraryPage(client: client, offset: library.count) else {
            return
        }
        let known = Set(library.map(\.id))
        library += page.items.filter { !known.contains($0.id) }
        libraryTotal = page.total
    }

    private func fetchLibraryPage(client: APIClient, offset: Int) async throws -> SeriesPage {
        try await client.get("series", query: [
            URLQueryItem(name: "sortBy", value: sortField.rawValue),
            URLQueryItem(name: "sortOrder", value: sortOrder.rawValue),
            URLQueryItem(name: "limit", value: String(Self.pageSize)),
            URLQueryItem(name: "offset", value: String(offset)),
        ] + filters.sorted { $0.key < $1.key }.map { URLQueryItem(name: $0.key, value: $0.value) })
    }
}
