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
        } else if let error = model.error, model.recentlyAdded.isEmpty {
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
                    if !model.continueReading.isEmpty {
                        continueReadingSection
                    }
                    if !model.readingList.isEmpty {
                        seriesRow(title: "Reading List", systemImage: "bookmark", series: model.readingList)
                    }
                    if !model.recentlyUpdated.isEmpty {
                        seriesRow(
                            title: "Recently Updated",
                            systemImage: "clock",
                            series: model.recentlyUpdated,
                            seeAll: LibraryRoute(sortField: .latestBook, sortOrder: .desc)
                        )
                    }
                    if !model.recentlyAdded.isEmpty {
                        seriesRow(
                            title: "Recently Added",
                            systemImage: "sparkles",
                            series: model.recentlyAdded,
                            seeAll: LibraryRoute(sortField: .createdAt, sortOrder: .desc)
                        )
                    }
                }
                .padding(.vertical)
            }
            .opacity(model.isLoading ? 0.6 : 1)
        }
    }

    // MARK: - Sections

    private var continueReadingSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionHeader(title: "Continue Reading", systemImage: "book")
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
        title: LocalizedStringKey,
        systemImage: String,
        series: [Series],
        seeAll: LibraryRoute? = nil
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
                            SeriesCard(series: series)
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
    let title: LocalizedStringKey
    let systemImage: String
    @ViewBuilder var accessory: Accessory

    init(title: LocalizedStringKey, systemImage: String, @ViewBuilder accessory: () -> Accessory = { EmptyView() }) {
        self.title = title
        self.systemImage = systemImage
        self.accessory = accessory()
    }

    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            Label(title, systemImage: systemImage)
                .font(.title2.bold())
                .labelStyle(.titleAndIcon)
            Spacer()
            accessory
        }
        .padding(.horizontal)
    }
}
