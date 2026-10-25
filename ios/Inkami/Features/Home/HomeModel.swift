import Foundation
import Observation

@Observable
final class HomeModel {
    private(set) var continueReading: [ContinueReadingItem] = []
    private(set) var readingList: [Series] = []
    private(set) var recentlyUpdated: [Series] = []
    private(set) var recentlyAdded: [Series] = []
    private(set) var libraryIsEmpty = false
    private(set) var isLoading = false
    private(set) var error: Error?
    private(set) var hasLoaded = false

    private static let rowSize = 20

    func load(using client: APIClient) async {
        isLoading = true
        defer {
            isLoading = false
            hasLoaded = true
        }

        async let addedTask = fetchRow(client: client, sortBy: .createdAt)
        async let updatedTask = fetchRow(client: client, sortBy: .latestBook, newBooksOnly: true)
        async let shelvesTask: Void = refreshShelves(using: client)

        do {
            let page = try await addedTask
            recentlyAdded = page.items
            libraryIsEmpty = page.total == 0
            error = nil
        } catch {
            if !Task.isCancelled { self.error = error }
        }
        recentlyUpdated = (try? await updatedTask)?.items ?? []
        await shelvesTask
    }

    /// Refreshes the rows that change while reading.
    func refreshShelves(using client: APIClient) async {
        async let continueTask: [ContinueReadingItem] = client.get("reading/continueReading")
        async let readingListTask: [Series] = client.get("readinglists")
        if let items = try? await continueTask { continueReading = items }
        if let items = try? await readingListTask { readingList = items }
    }

    private func fetchRow(
        client: APIClient,
        sortBy: SeriesSortField,
        newBooksOnly: Bool = false
    ) async throws -> SeriesPage {
        var query = [
            URLQueryItem(name: "sortBy", value: sortBy.rawValue),
            URLQueryItem(name: "sortOrder", value: SortOrder.desc.rawValue),
            URLQueryItem(name: "limit", value: String(Self.rowSize)),
        ]
        if newBooksOnly {
            query.append(URLQueryItem(name: "new_books", value: "true"))
        }
        return try await client.get("series", query: query)
    }
}
