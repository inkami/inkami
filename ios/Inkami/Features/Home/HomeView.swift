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
                .toolbar { sortMenu }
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
        } else if let error = model.error, model.library.isEmpty {
            ContentUnavailableView {
                Label("Couldn't load library", systemImage: "wifi.exclamationmark")
            } description: {
                Text(error.localizedDescription)
            } actions: {
                Button("Try Again") { Task { await load() } }
                    .buttonStyle(.borderedProminent)
            }
        } else {
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 28) {
                    if !model.continueReading.isEmpty {
                        continueReadingSection
                    }
                    if !model.readingList.isEmpty {
                        readingListSection
                    }
                    librarySection
                }
                .padding(.vertical)
            }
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

    private var readingListSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionHeader(title: "Reading List", systemImage: "bookmark")
            ScrollView(.horizontal, showsIndicators: false) {
                LazyHStack(alignment: .top, spacing: 14) {
                    ForEach(model.readingList) { series in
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

    private var librarySection: some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionHeader(title: "Library", systemImage: "books.vertical") {
                if model.libraryTotal > 0 {
                    Text("\(model.libraryTotal)")
                        .font(.subheadline.monospacedDigit())
                        .foregroundStyle(.secondary)
                }
            }

            if model.library.isEmpty {
                ContentUnavailableView(
                    "No series yet",
                    systemImage: "books.vertical",
                    description: Text("Add series to your server's library folder and run a scan.")
                )
            } else {
                SeriesGrid(seriesList: model.library) { series in
                    guard let client else { return }
                    await model.loadMoreIfNeeded(after: series, using: client)
                }

                if model.isLoadingMore {
                    ProgressView()
                        .frame(maxWidth: .infinity)
                        .padding()
                }
            }
        }
        .opacity(model.isLoading && model.hasLoaded ? 0.6 : 1)
    }

    // MARK: - Toolbar

    private var sortMenu: some ToolbarContent {
        ToolbarItem(placement: .topBarTrailing) {
            Menu {
                Picker("Sort by", selection: $model.sortField) {
                    ForEach(SeriesSortField.allCases) { field in
                        Text(field.label).tag(field)
                    }
                }
                Picker("Order", selection: $model.sortOrder) {
                    ForEach(SortOrder.allCases) { order in
                        Text(order.label).tag(order)
                    }
                }
            } label: {
                Label("Sort", systemImage: "arrow.up.arrow.down")
            }
            .onChange(of: model.sortField) { reloadLibrary() }
            .onChange(of: model.sortOrder) { reloadLibrary() }
        }
    }

    private func load() async {
        guard let client else { return }
        await model.load(using: client)
    }

    private func reloadLibrary() {
        guard let client else { return }
        Task { await model.reloadLibrary(using: client) }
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
