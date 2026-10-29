import SwiftUI

enum SidebarItem: Hashable {
    case home
    case library
    case readingList
    case row(HomeRow)
}

struct MacMainView: View {
    @Environment(\.apiClient) private var client
    @Environment(LibraryEvents.self) private var events

    @State private var home = HomeModel()
    @State private var selection: SidebarItem? = .home
    @State private var path = NavigationPath()
    @State private var search = SearchModel()
    @State private var columnVisibility = NavigationSplitViewVisibility.all

    var body: some View {
        NavigationSplitView(columnVisibility: $columnVisibility) {
            MacSidebar(home: home, selection: $selection)
                .navigationSplitViewColumnWidth(min: 200, ideal: 230, max: 320)
        } detail: {
            NavigationStack(path: $path) {
                detailRoot
                    .macSeriesDestinations()
            }
        }
        .searchable(text: $search.query, placement: .toolbar, prompt: "Search series")
        .task(id: search.query) {
            guard let client else { return }
            if !search.trimmedQuery.isEmpty { path = NavigationPath() }
            await search.search(using: client)
        }
        .task {
            guard !home.hasLoaded, let client else { return }
            await home.load(using: client)
        }
        .onChange(of: selection) {
            path = NavigationPath()
            search.query = ""
        }
        .onChange(of: events.progressRevision) {
            guard let client else { return }
            Task { await home.refreshShelves(using: client) }
        }
    }

    @ViewBuilder
    private var detailRoot: some View {
        if !search.trimmedQuery.isEmpty {
            MacSearchResultsView(model: search)
        } else {
            switch selection ?? .home {
            case .home:
                MacHomeView(model: home)
            case .library:
                MacLibraryView(route: nil)
                    .id("library")
            case .readingList:
                MacReadingListView()
            case .row(let row):
                if let route = row.libraryRoute {
                    MacLibraryView(route: route)
                        .id(row.id)
                } else {
                    MacLibraryView(route: nil)
                }
            }
        }
    }
}

extension View {
    func macSeriesDestinations() -> some View {
        navigationDestination(for: SeriesRoute.self) { MacSeriesDetailView(route: $0) }
            .navigationDestination(for: LibraryRoute.self) { MacLibraryView(route: $0) }
    }
}

// MARK: - Sidebar

private struct MacSidebar: View {
    let home: HomeModel
    @Binding var selection: SidebarItem?

    private var shelves: [HomeRow] {
        home.rows.filter { $0.kind == .shelf && $0.libraryRoute != nil }
    }

    private var types: [HomeRow] {
        home.rows.filter { $0.kind == .type && $0.libraryRoute != nil }
    }

    var body: some View {
        List(selection: $selection) {
            Section {
                Label("Home", systemImage: "house").tag(SidebarItem.home)
                Label("Library", systemImage: "books.vertical").tag(SidebarItem.library)
                Label("Reading List", systemImage: "bookmark").tag(SidebarItem.readingList)
            }

            if !shelves.isEmpty {
                Section("Shelves") {
                    ForEach(shelves) { row in
                        Label(row.title, systemImage: "square.stack").tag(SidebarItem.row(row))
                    }
                }
            }

            if !types.isEmpty {
                Section("Types") {
                    ForEach(types) { row in
                        Label(row.title, systemImage: typeIcon(row.type)).tag(SidebarItem.row(row))
                    }
                }
            }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            MacAccountSwitcher()
                .padding(10)
        }
    }

    private func typeIcon(_ type: SeriesType?) -> String {
        switch type {
        case .manga: "book.closed"
        case .manhwa, .manhua: "rectangle.portrait.arrowtriangle.2.outward"
        case .novel: "text.book.closed"
        case .oel: "globe"
        default: "square.on.circle"
        }
    }
}

/// The signed-in account at the bottom of the sidebar, with a menu to switch profiles.
private struct MacAccountSwitcher: View {
    @Environment(SessionStore.self) private var session
    @Environment(\.openSettings) private var openSettings

    var body: some View {
        if let profile = session.activeProfile {
            Menu {
                Section("Accounts") {
                    ForEach(session.profiles) { other in
                        Button {
                            Task { await session.switchTo(other) }
                        } label: {
                            if other.id == profile.id {
                                Label("\(other.username) – \(other.serverName ?? other.serverHost)", systemImage: "checkmark")
                            } else {
                                Text("\(other.username) – \(other.serverName ?? other.serverHost)")
                            }
                        }
                    }
                }
                Divider()
                Button("Manage Accounts…") { openSettings() }
                Button("Sign Out", role: .destructive) {
                    Task { await session.signOut() }
                }
            } label: {
                HStack(spacing: 10) {
                    ServerLogo(baseURL: profile.serverURL, logoVersion: profile.logoVersion)
                        .frame(width: 28, height: 28)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(profile.serverName ?? "Inkami")
                            .font(.callout.weight(.semibold))
                            .lineLimit(1)
                        Text(profile.username)
                            .font(.caption)
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                    }
                    Spacer(minLength: 0)
                    Image(systemName: "chevron.up.chevron.down")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
                .padding(8)
                .contentShape(.rect)
            }
            .menuStyle(.button)
            .buttonStyle(.plain)
            .menuIndicator(.hidden)
            .glassEffect(.regular.interactive(), in: .rect(cornerRadius: 12))
        }
    }
}

// MARK: - Search

struct MacSearchResultsView: View {
    let model: SearchModel

    @Environment(\.apiClient) private var client

    var body: some View {
        Group {
            if model.results.isEmpty {
                if model.isSearching || model.searchedQuery != model.trimmedQuery {
                    ProgressView()
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                } else if let error = model.error {
                    ContentUnavailableView(
                        "Couldn't search",
                        systemImage: "exclamationmark.triangle",
                        description: Text(error.localizedDescription)
                    )
                } else {
                    ContentUnavailableView.search(text: model.searchedQuery)
                }
            } else {
                MacSeriesGrid(series: model.results) { series in
                    guard let client else { return }
                    Task { await model.loadMoreIfNeeded(after: series, using: client) }
                }
            }
        }
        .navigationTitle("Search")
        .navigationSubtitle(model.total > 0 ? String(localized: "\(model.total) results") : "")
    }
}
