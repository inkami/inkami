import SwiftUI

struct HomeView: View {
    @Environment(\.apiClient) private var client
    @Environment(SessionStore.self) private var session
    @State private var model = HomeModel()
    @State private var readerLaunch: ReaderLaunch?
    @State private var path = NavigationPath()

    var body: some View {
        NavigationStack(path: $path) {
            content
                .inkamiBackground()
                .navigationTitle(session.serverName ?? "Inkami")
                .refreshable { await load() }
                .task {
                    if !model.hasLoaded { await load() }
                }
                .onAppear {
                    // progress or the reading list may have changed
                    guard model.hasLoaded, let client else { return }
                    Task { await model.refreshShelves(using: client) }
                }
                .onReceive(NotificationCenter.default.publisher(for: .homeLayoutDidChange)) { _ in
                    guard model.hasLoaded, let client else { return }
                    Task { await model.refreshLayout(using: client) }
                }
                .navigationDestination(for: SeriesRoute.self) { SeriesDetailView(route: $0) }
                .navigationDestination(for: LibraryRoute.self) { LibraryView(route: $0) }
        }
        .fullScreenCover(item: $readerLaunch, onDismiss: {
            guard let client else { return }
            Task { await model.refreshShelves(using: client) }
        }) { launch in
            ReaderView(launch: launch)
                .environment(\.apiClient, client)
        }
    }

    @ViewBuilder
    private var content: some View {
        if !model.hasLoaded {
            ProgressView("Loading library…")
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        } else if let error = model.error {
            ContentUnavailableView {
                Label("Couldn't load library", systemImage: "wifi.exclamationmark")
            } description: {
                Text(error.localizedDescription)
            } actions: {
                Button("Try Again") { Task { await load() } }
                    .buttonStyle(.borderedProminent)
            }
        } else if model.libraryIsEmpty {
            LibraryEmptyView()
        } else {
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 28) {
                    ForEach(model.enabledRows) { row in
                        rowView(row)
                    }

                    if model.canCustomize {
                        NavigationLink {
                            HomeSettingsView()
                        } label: {
                            Label("Customize Home", systemImage: "slider.horizontal.3")
                                .font(.subheadline)
                        }
                        .frame(maxWidth: .infinity)
                        .foregroundStyle(.secondary)
                    }
                }
                .padding(.vertical)
            }
            .opacity(model.isLoading ? 0.6 : 1)
        }
    }

    @ViewBuilder
    private func rowView(_ row: HomeRow) -> some View {
        switch row.kind {
        case .continueReading:
            if !model.continueReading.isEmpty {
                continueReadingSection(row)
            }
        case .readingList:
            if !model.readingList.isEmpty {
                seriesRow(title: row.title, systemImage: row.kind.systemImage, series: model.readingList)
            }
        case .discover:
            discoverFeed
        case .featured:
            if let items = model.rowItems[row.id], !items.isEmpty {
                FeaturedBanner(items: items, hero: row.id == model.enabledRows.first?.id)
            }
        case .topTags:
            ForEach(model.topTagGroups) { group in
                seriesRow(
                    title: group.title,
                    systemImage: row.kind.systemImage,
                    series: group.items,
                    seeAll: group.libraryRoute
                )
            }
        case .unknown:
            EmptyView()
        default:
            if let items = model.rowItems[row.id], !items.isEmpty {
                seriesRow(
                    title: row.title,
                    systemImage: row.kind.systemImage,
                    series: items.map(\.series),
                    seeAll: row.libraryRoute,
                    subtitle: row.kind == .newForYou ? { series in
                        let count = items.first { $0.id == series.id }?.newBookCount ?? 0
                        return String(localized: "\(count) new")
                    } : nil
                )
            }
        }
    }

    @ViewBuilder
    private var discoverFeed: some View {
        ForEach(model.discover) { group in
            seriesRow(
                title: String(localized: "Because you read \(group.source.name)"),
                systemImage: HomeRowKind.discover.systemImage,
                series: group.series
            )
        }
        if model.discoverNextOffset != nil {
            ProgressView()
                .frame(maxWidth: .infinity)
                .padding()
                .onAppear {
                    guard let client else { return }
                    Task { await model.loadMoreDiscover(using: client) }
                }
        }
    }

    // MARK: - Sections

    private func continueReadingSection(_ row: HomeRow) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionHeader(title: row.title, systemImage: row.kind.systemImage)
            ScrollView(.horizontal, showsIndicators: false) {
                LazyHStack(alignment: .top, spacing: 14) {
                    ForEach(model.continueReading) { item in
                        Button {
                            readerLaunch = ReaderLaunch(
                                bookId: item.bookId,
                                savedPage: item.page,
                                totalPages: item.totalPages
                            )
                        } label: {
                            ContinueReadingCard(item: item)
                        }
                        .buttonStyle(.plain)
                        .contextMenu {
                            Button("Go to Series", systemImage: "book") {
                                path.append(SeriesRoute(id: item.seriesId))
                            }
                        }
                        .frame(width: 120)
                    }
                }
                .padding(.horizontal)
            }
        }
    }

    private func seriesRow(
        title: String,
        systemImage: String,
        series: [Series],
        seeAll: LibraryRoute? = nil,
        subtitle: ((Series) -> String)? = nil
    ) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionHeader(title: title, systemImage: systemImage) {
                if let seeAll {
                    NavigationLink("See All", value: seeAll)
                        .font(.subheadline)
                }
            }
            ScrollView(.horizontal, showsIndicators: false) {
                LazyHStack(alignment: .top, spacing: 14) {
                    ForEach(series) { series in
                        NavigationLink(value: SeriesRoute(series)) {
                            SeriesCard(series: series, subtitle: subtitle?(series))
                        }
                        .buttonStyle(.plain)
                        .frame(width: 120)
                    }
                }
                .padding(.horizontal)
            }
        }
    }

    private func load() async {
        guard let client else { return }
        await model.load(using: client)
    }
}

private struct SectionHeader<Accessory: View>: View {
    let title: String
    let systemImage: String
    @ViewBuilder var accessory: Accessory

    init(title: String, systemImage: String, @ViewBuilder accessory: () -> Accessory = { EmptyView() }) {
        self.title = title
        self.systemImage = systemImage
        self.accessory = accessory()
    }

    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            Label(title, systemImage: systemImage)
                .font(.title2.bold())
                .labelStyle(.titleAndIcon)
                .lineLimit(2)
            Spacer()
            accessory
        }
        .padding(.horizontal)
    }
}
