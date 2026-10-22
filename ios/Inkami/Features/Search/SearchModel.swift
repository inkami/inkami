import Foundation
import Observation

@Observable
final class SearchModel {
    var query = ""
    private(set) var results: [Series] = []
    private(set) var total = 0
    private(set) var searchedQuery = ""
    private(set) var isSearching = false
    private(set) var isLoadingMore = false
    private(set) var error: Error?

    private static let pageSize = 50

    var trimmedQuery: String { query.trimmingCharacters(in: .whitespacesAndNewlines) }
    var canLoadMore: Bool { results.count < total }

    func search(using client: APIClient) async {
        let query = trimmedQuery
        guard !query.isEmpty else {
            results = []
            total = 0
            searchedQuery = ""
            error = nil
            return
        }

        try? await Task.sleep(for: .milliseconds(300))
        guard !Task.isCancelled else { return }

        isSearching = true
        defer { isSearching = false }

        do {
            let page = try await fetchPage(client: client, query: query, offset: 0)
            guard !Task.isCancelled else { return }
            results = page.items
            total = page.total
            searchedQuery = query
            error = nil
        } catch {
            if !Task.isCancelled { self.error = error }
        }
    }

    func loadMoreIfNeeded(after series: Series, using client: APIClient) async {
        guard series.id == results.last?.id, canLoadMore, !isLoadingMore, !isSearching else { return }
        isLoadingMore = true
        defer { isLoadingMore = false }

        let query = searchedQuery
        guard let page = try? await fetchPage(client: client, query: query, offset: results.count),
              query == searchedQuery
        else { return }

        let known = Set(results.map(\.id))
        results += page.items.filter { !known.contains($0.id) }
        total = page.total
    }

    private func fetchPage(client: APIClient, query: String, offset: Int) async throws -> SeriesPage {
        try await client.get("series/search", query: [
            URLQueryItem(name: "q", value: query),
            URLQueryItem(name: "limit", value: String(Self.pageSize)),
            URLQueryItem(name: "offset", value: String(offset)),
        ])
    }
}
