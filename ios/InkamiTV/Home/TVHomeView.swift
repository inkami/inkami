import SwiftUI

struct TVHomeView: View {
    @Environment(\.apiClient) private var client
    @Environment(SessionStore.self) private var session
    @State private var model = HomeModel()
    @State private var readerLaunch: ReaderLaunch?
    @State private var path = NavigationPath()

    var body: some View {
        NavigationStack(path: $path) {
            content
                .inkamiBackground()
                .task {
                    if !model.hasLoaded { await load() }
                }
                .onAppear {
                    // progress or the reading list may have changed
                    guard model.hasLoaded, let client else { return }
                    Task { await model.refreshShelves(using: client) }
                }
                .tvSeriesDestinations()
        }
        .fullScreenCover(item: $readerLaunch, onDismiss: {
            guard let client else { return }
            Task { await model.refreshShelves(using: client) }
        }) { launch in
            TVReaderView(launch: launch)
                .environment(\.apiClient, client)
        }
    }

    @ViewBuilder
    private var content: some View {
        if !model.hasLoaded {
            ProgressView("Loading library…")
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        } else if let error = model.error {
            TVLoadErrorView(title: "Couldn't load library", error: error) {
                Task { await load() }
            }
        } else if model.libraryIsEmpty {
            TVLibraryEmptyView()
        } else {
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 56) {
                    if model.enabledRows.first?.kind != .featured {
                        Text(session.serverName ?? "Inkami")
                            .font(.title2.bold())
                    }
                    ForEach(model.enabledRows) { row in
                        rowView(row)
                    }
                }
                .padding(.bottom, 60)
            }
            .scrollClipDisabled()
        }
    }

    @ViewBuilder
    private func rowView(_ row: HomeRow) -> some View {
        switch row.kind {
        case .continueReading:
            if !model.continueReading.isEmpty {
                continueReadingShelf(row)
            }
        case .readingList:
            if !model.readingList.isEmpty {
                seriesShelf(title: row.title, systemImage: row.kind.systemImage, series: model.readingList)
            }
        case .discover:
            discoverFeed
        case .featured:
            if let items = model.rowItems[row.id], !items.isEmpty {
                TVFeaturedHero(items: items)
            }
        case .topTags:
            ForEach(model.topTagGroups) { group in
                seriesShelf(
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
                seriesShelf(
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
            seriesShelf(
                title: String(localized: "Because you read \(group.source.name)"),
                systemImage: HomeRowKind.discover.systemImage,
                series: group.series
            )
        }
        if model.discoverNextOffset != nil {
            ProgressView()
                .frame(maxWidth: .infinity)
                .onAppear {
                    guard let client else { return }
                    Task { await model.loadMoreDiscover(using: client) }
                }
        }
    }

    private func continueReadingShelf(_ row: HomeRow) -> some View {
        TVShelf(title: row.title, systemImage: row.kind.systemImage) {
            ForEach(model.continueReading) { item in
                Button {
                    readerLaunch = ReaderLaunch(
                        bookId: item.bookId,
                        savedPage: item.page,
                        totalPages: item.totalPages
                    )
                } label: {
                    TVContinueReadingCard(item: item)
                }
                .buttonStyle(TVPosterButtonStyle())
                .contextMenu {
                    Button("Go to Series", systemImage: "book") {
                        path.append(SeriesRoute(id: item.seriesId))
                    }
                }
                .frame(width: tvPosterWidth)
            }
        }
    }

    private func seriesShelf(
        title: String,
        systemImage: String,
        series: [Series],
        seeAll: LibraryRoute? = nil,
        subtitle: ((Series) -> String)? = nil
    ) -> some View {
        TVShelf(title: title, systemImage: systemImage) {
            ForEach(series) { series in
                NavigationLink(value: SeriesRoute(series)) {
                    TVSeriesCard(series: series, subtitle: subtitle?(series))
                }
                .buttonStyle(TVPosterButtonStyle())
                .frame(width: tvPosterWidth)
            }
            if let seeAll {
                NavigationLink(value: seeAll) {
                    TVSeeAllCard()
                }
                .buttonStyle(TVPosterButtonStyle())
                .frame(width: tvPosterWidth)
            }
        }
    }

    private func load() async {
        guard let client else { return }
        await model.load(using: client)
    }
}

struct TVFeaturedHero: View {
    let items: [HomeRowItem]

    @Environment(UserSettingsStore.self) private var settings
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var index = 0
    @FocusState private var isFocused: Bool

    private var current: HomeRowItem { items[min(index, items.count - 1)] }

    var body: some View {
        NavigationLink(value: SeriesRoute(current.series)) {
            content
        }
        .buttonStyle(TVPosterButtonStyle())
        .focused($isFocused)
        .onMoveCommand { direction in
            switch direction {
            case .left: step(-1)
            case .right: step(1)
            default: break
            }
        }
        .padding(.top, 20)
        .background(alignment: .bottom) { backdrop }
        .animation(.easeInOut(duration: 0.5), value: index)
        .task(id: index) {
            guard items.count > 1, !reduceMotion else { return }
            try? await Task.sleep(for: .seconds(9))
            guard !Task.isCancelled else { return }
            step(1)
        }
    }

    private var content: some View {
        HStack(alignment: .bottom, spacing: 56) {
            TVCover(path: current.series.coverPath, blurred: settings.shouldBlur(current.series.contentRating))
                .frame(width: 300)

            VStack(alignment: .leading, spacing: 14) {
                Label("Featured", systemImage: "star")
                    .font(.caption.weight(.semibold))
                    .textCase(.uppercase)
                    .foregroundStyle(.secondary)
                Text(current.series.name)
                    .font(.title2.bold())
                    .lineLimit(2)
                if let author = current.author, !author.isEmpty {
                    Text(author)
                        .font(.callout)
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                }
                if let description = current.description {
                    Text(description)
                        .font(.callout)
                        .foregroundStyle(.secondary)
                        .lineLimit(4)
                        .frame(maxWidth: 1000, alignment: .leading)
                }
                if items.count > 1 {
                    HStack(spacing: 10) {
                        ForEach(items.indices, id: \.self) { i in
                            Capsule()
                                .fill(i == index ? AnyShapeStyle(.primary) : AnyShapeStyle(.tertiary))
                                .frame(width: i == index ? 28 : 10, height: 10)
                        }
                        if isFocused {
                            Text("Swipe left or right for more")
                                .font(.caption2)
                                .foregroundStyle(.secondary)
                                .padding(.leading, 12)
                        }
                    }
                    .padding(.top, 8)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.bottom, 20)
        }
        .foregroundStyle(.primary)
        .contentShape(.rect)
    }

    /// The current cover, blurred, reaching past the screen edges and fading into the page.
    private var backdrop: some View {
        RemoteImage(path: current.series.coverPath, blurred: settings.shouldBlur(current.series.contentRating))
            .frame(width: 2400, height: 1100)
            .blur(radius: 80)
            .saturation(1.4)
            .opacity(0.55)
            .mask(LinearGradient(stops: [
                .init(color: .black, location: 0),
                .init(color: .black, location: 0.6),
                .init(color: .clear, location: 1),
            ], startPoint: .top, endPoint: .bottom))
            .offset(y: 200)
            .allowsHitTesting(false)
            .accessibilityHidden(true)
    }

    private func step(_ delta: Int) {
        guard items.count > 1 else { return }
        index = (index + delta + items.count) % items.count
    }
}

struct TVLibraryEmptyView: View {
    var body: some View {
        ContentUnavailableView(
            "No series yet",
            systemImage: "books.vertical",
            description: Text("Add series to your server's library folder and run a scan.")
        )
    }
}
