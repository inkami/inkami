import SwiftUI

struct MacHomeView: View {
    let model: HomeModel

    @Environment(\.apiClient) private var client
    @Environment(\.openWindow) private var openWindow
    @Environment(SessionStore.self) private var session

    var body: some View {
        content
            .navigationTitle(session.serverName ?? "Home")
            .toolbar {
                ToolbarItem {
                    Button("Refresh", systemImage: "arrow.clockwise") {
                        Task { await load() }
                    }
                    .keyboardShortcut("r")
                    .disabled(model.isLoading)
                }
            }
            .onAppear {
                // progress or the reading list may have changed
                guard model.hasLoaded, let client else { return }
                Task { await model.refreshShelves(using: client) }
            }
    }

    @ViewBuilder
    private var content: some View {
        if !model.hasLoaded {
            ProgressView()
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        } else if let error = model.error {
            ContentUnavailableView {
                Label("Couldn't load library", systemImage: "exclamationmark.triangle")
            } description: {
                Text(error.localizedDescription)
            } actions: {
                Button("Try Again") { Task { await load() } }
            }
        } else if model.libraryIsEmpty {
            ContentUnavailableView(
                "No series yet",
                systemImage: "books.vertical",
                description: Text("Add series to your server's library folder and run a scan.")
            )
        } else {
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 36) {
                    ForEach(model.enabledRows) { row in
                        rowView(row)
                    }
                }
                .padding(.vertical, MacLayout.margin)
            }
        }
    }

    @ViewBuilder
    private func rowView(_ row: HomeRow) -> some View {
        switch row.kind {
        case .continueReading:
            if !model.continueReading.isEmpty {
                MacShelf(title: row.title, systemImage: row.kind.systemImage) {
                    ForEach(model.continueReading) { item in
                        Button {
                            openWindow(value: ReaderWindowValue(
                                bookId: item.bookId,
                                savedPage: item.page,
                                totalPages: item.totalPages
                            ))
                        } label: {
                            MacContinueReadingCard(item: item)
                        }
                        .buttonStyle(MacCardButtonStyle())
                        .contextMenu {
                            NavigationLink("Go to Series", value: SeriesRoute(id: item.seriesId))
                        }
                    }
                }
            }
        case .readingList:
            if !model.readingList.isEmpty {
                seriesShelf(title: row.title, systemImage: row.kind.systemImage, series: model.readingList)
            }
        case .discover:
            discoverFeed
        case .featured:
            if let items = model.rowItems[row.id], !items.isEmpty {
                MacFeaturedHero(items: items)
                    .padding(.horizontal, MacLayout.margin)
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
                .controlSize(.small)
                .frame(maxWidth: .infinity)
                .onAppear {
                    guard let client else { return }
                    Task { await model.loadMoreDiscover(using: client) }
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
        MacShelf(title: title, systemImage: systemImage, seeAll: seeAll) {
            ForEach(series) { series in
                NavigationLink(value: SeriesRoute(series)) {
                    MacSeriesCard(series: series, subtitle: subtitle?(series))
                }
                .buttonStyle(MacCardButtonStyle())
            }
        }
    }

    private func load() async {
        guard let client else { return }
        await model.load(using: client)
    }
}

/// A wide banner cycling through a few series, over a blurred copy of the current cover.
struct MacFeaturedHero: View {
    let items: [HomeRowItem]

    @Environment(UserSettingsStore.self) private var settings
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var index = 0
    @State private var isHovered = false

    private var current: HomeRowItem { items[min(index, items.count - 1)] }

    var body: some View {
        NavigationLink(value: SeriesRoute(current.series)) {
            content
        }
        .buttonStyle(.plain)
        .background { backdrop }
        .clipShape(.rect(cornerRadius: 22))
        .overlay {
            RoundedRectangle(cornerRadius: 22)
                .strokeBorder(.primary.opacity(0.08), lineWidth: 1)
        }
        .overlay(alignment: .bottomTrailing) { pager }
        .onHover { isHovered = $0 }
        .animation(.easeInOut(duration: 0.45), value: index)
        .task(id: "\(index)-\(isHovered)") {
            guard items.count > 1, !reduceMotion, !isHovered else { return }
            try? await Task.sleep(for: .seconds(8))
            guard !Task.isCancelled else { return }
            step(1)
        }
    }

    private var blurred: Bool { settings.shouldBlur(current.series.contentRating) }

    private var content: some View {
        HStack(alignment: .bottom, spacing: 28) {
            MacCover(path: current.series.coverPath, blurred: blurred, cornerRadius: 10)
                .frame(width: 170)
                .id(current.id)
                .transition(.opacity)

            VStack(alignment: .leading, spacing: 8) {
                Label("Featured", systemImage: "star.fill")
                    .font(.caption.weight(.semibold))
                    .textCase(.uppercase)
                    .foregroundStyle(.secondary)
                Text(current.series.name)
                    .font(.largeTitle.bold())
                    .lineLimit(2)
                if let author = current.author, !author.isEmpty {
                    Text(author)
                        .font(.headline)
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                }
                if let description = current.description {
                    Text(description)
                        .foregroundStyle(.secondary)
                        .lineLimit(3)
                        .frame(maxWidth: 640, alignment: .leading)
                }
            }
            .id(current.id)
            .transition(.opacity)
            .padding(.bottom, items.count > 1 ? 30 : 4)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(28)
        .frame(minHeight: 300)
        .contentShape(.rect)
    }

    private var backdrop: some View {
        ZStack {
            Rectangle().fill(.background.secondary)
            RemoteImage(path: current.series.coverPath, blurred: blurred)
                .blur(radius: 60)
                .saturation(1.5)
                .opacity(0.55)
                .scaleEffect(1.4)
                .id(current.id)
                .transition(.opacity)
            LinearGradient(
                colors: [.clear, Color(nsColor: .windowBackgroundColor).opacity(0.65)],
                startPoint: .top,
                endPoint: .bottom
            )
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }

    @ViewBuilder
    private var pager: some View {
        if items.count > 1 {
            HStack(spacing: 12) {
                Button("Previous", systemImage: "chevron.left") { step(-1) }
                    .opacity(isHovered ? 1 : 0)
                HStack(spacing: 6) {
                    ForEach(items.indices, id: \.self) { i in
                        Capsule()
                            .fill(i == index ? AnyShapeStyle(.primary) : AnyShapeStyle(.tertiary))
                            .frame(width: i == index ? 18 : 6, height: 6)
                            .onTapGesture { index = i }
                    }
                }
                Button("Next", systemImage: "chevron.right") { step(1) }
                    .opacity(isHovered ? 1 : 0)
            }
            .labelStyle(.iconOnly)
            .buttonStyle(.borderless)
            .padding(.horizontal, 12)
            .padding(.vertical, 6)
            .glassEffect(in: .capsule)
            .padding(18)
        }
    }

    private func step(_ delta: Int) {
        guard items.count > 1 else { return }
        index = (index + delta + items.count) % items.count
    }
}
