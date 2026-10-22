import Foundation
import Observation

@Observable
final class HomeModel {
    private(set) var continueReading: [ContinueReadingItem] = []
    private(set) var readingList: [Series] = []
    private(set) var library: [Series] = []
    private(set) var libraryTotal = 0
    private(set) var isLoading = false
    private(set) var isLoadingMore = false
    private(set) var error: Error?
    private(set) var hasLoaded = false

    var sortField: SeriesSortField = .title
    var sortOrder: SortOrder = .asc

    private static let pageSize = 50

    var canLoadMore: Bool { library.count < libraryTotal }

    /// Loads all sections. Continue reading and the reading list are optional,
    /// so their failures don't hide the library.
    func load(using client: APIClient) async {
        isLoading = true
        defer {
            isLoading = false
            hasLoaded = true
        }

        async let continueTask: [ContinueReadingItem] = client.get("reading/continueReading")
        async let readingListTask: [Series] = client.get("readinglists")
        async let libraryTask: SeriesPage = fetchLibraryPage(client: client, offset: 0)

        do {
            let page = try await libraryTask
            library = page.items
            libraryTotal = page.total
            error = nil
        } catch {
            if !Task.isCancelled { self.error = error }
        }
        continueReading = (try? await continueTask) ?? []
        readingList = (try? await readingListTask) ?? []
    }

    func refreshShelves(using client: APIClient) async {
        async let continueTask: [ContinueReadingItem] = client.get("reading/continueReading")
        async let readingListTask: [Series] = client.get("readinglists")
        if let items = try? await continueTask { continueReading = items }
        if let items = try? await readingListTask { readingList = items }
    }

    /// Reloads only the library, e.g. after changing the sort order.
    func reloadLibrary(using client: APIClient) async {
        isLoading = true
        defer { isLoading = false }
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
        ])
    }
}
