import Foundation
import Observation

@Observable
final class HomeModel {
    private(set) var rows: [HomeRow] = []
    private(set) var canCustomize = false
    private(set) var rowItems: [String: [HomeRowItem]] = [:]
    private(set) var topTagGroups: [HomeRowGroup] = []
    private(set) var continueReading: [ContinueReadingItem] = []
    private(set) var readingList: [Series] = []
    private(set) var discover: [DiscoverGroup] = []
    private(set) var discoverNextOffset: Int? = 0
    private(set) var isLoadingDiscover = false
    private(set) var libraryIsEmpty = false
    private(set) var isLoading = false
    private(set) var error: Error?
    private(set) var hasLoaded = false

    var enabledRows: [HomeRow] { rows.filter(\.enabled) }

    private var discoverEnabled: Bool { enabledRows.contains { $0.kind == .discover } }

    func load(using client: APIClient) async {
        isLoading = true
        defer {
            isLoading = false
            hasLoaded = true
        }

        do {
            let layout: HomeLayout = try await client.get("home/layout")
            let library: SeriesPage = try await client.get("series", query: [
                URLQueryItem(name: "limit", value: "1"),
            ])
            rows = layout.rows
            canCustomize = layout.editable ?? false
            libraryIsEmpty = library.total == 0
            error = nil
        } catch {
            if !Task.isCancelled { self.error = error }
            return
        }

        discover = []
        discoverNextOffset = 0
        async let rowsTask: Void = loadSeriesRows(enabledRows, using: client)
        async let shelvesTask: Void = refreshShelves(using: client)
        async let discoverTask: Void = loadMoreDiscover(using: client)
        _ = await (rowsTask, shelvesTask, discoverTask)
    }

    func refreshLayout(using client: APIClient) async {
        guard let layout: HomeLayout = try? await client.get("home/layout") else { return }
        let previous = Dictionary(uniqueKeysWithValues: enabledRows.map { ($0.id, $0) })
        let hadDiscover = discoverEnabled
        rows = layout.rows
        canCustomize = layout.editable ?? false
        await loadSeriesRows(enabledRows.filter { previous[$0.id] != $0 }, using: client)
        if discoverEnabled, !hadDiscover {
            discover = []
            discoverNextOffset = 0
            await loadMoreDiscover(using: client)
        }
    }

    func refreshShelves(using client: APIClient) async {
        async let continueTask: [ContinueReadingItem] = client.get("reading/continueReading")
        async let readingListTask: [Series] = client.get("readinglists")
        async let newForYouTask: Void = loadSeriesRows(
            enabledRows.filter { $0.kind == .newForYou }, using: client
        )
        if let items = try? await continueTask { continueReading = items }
        if let items = try? await readingListTask { readingList = items }
        await newForYouTask
    }

    func loadMoreDiscover(using client: APIClient) async {
        guard discoverEnabled, !isLoadingDiscover else { return }
        isLoadingDiscover = true
        defer { isLoadingDiscover = false }

        while let offset = discoverNextOffset {
            guard let page: DiscoverPage = try? await client.get("home/discover", query: [
                URLQueryItem(name: "offset", value: String(offset)),
            ]) else { return }
            let known = Set(discover.map(\.id))
            discover += page.items.filter { !known.contains($0.id) }
            discoverNextOffset = page.nextOffset
            if !page.items.isEmpty { return }
        }
    }

    private func loadSeriesRows(_ rows: [HomeRow], using client: APIClient) async {
        if rows.contains(where: { $0.kind == .topTags }),
           let data: HomeRowGroups = try? await client.get("home/rows/top_tags") {
            topTagGroups = data.groups.filter { !$0.items.isEmpty }
        }
        let seriesRows = rows.filter {
            ![.continueReading, .readingList, .topTags, .discover, .unknown].contains($0.kind)
        }
        await withTaskGroup(of: (String, [HomeRowItem]?).self) { group in
            for row in seriesRows {
                group.addTask {
                    let data: HomeRowData? = try? await client.get("home/rows/\(row.id)")
                    return (row.id, data?.items)
                }
            }
            for await (id, items) in group {
                if let items { rowItems[id] = items }
            }
        }
    }
}
