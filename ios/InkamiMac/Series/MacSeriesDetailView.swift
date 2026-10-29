import SwiftUI

struct MacSeriesDetailView: View {
    let route: SeriesRoute

    @Environment(\.apiClient) private var client
    @Environment(\.openWindow) private var openWindow
    @Environment(LibraryEvents.self) private var events
    @Environment(UserSettingsStore.self) private var settings
    @State private var model: SeriesDetailModel
    @State private var showsFullDescription = false

    init(route: SeriesRoute) {
        self.route = route
        _model = State(initialValue: SeriesDetailModel(seriesId: route.id))
    }

    var body: some View {
        content
            .navigationTitle(model.series?.name ?? route.preview?.name ?? "")
            .toolbar {
                ToolbarItem {
                    readingListButton
                }
            }
            .task {
                guard model.series == nil else { return }
                await load()
            }
            .onChange(of: events.progressRevision) {
                Task { await load() }
            }
            .alert(
                "Something went wrong",
                isPresented: Binding(
                    get: { model.actionError != nil },
                    set: { if !$0 { model.clearActionError() } }
                )
            ) {
                Button("OK", role: .cancel) {}
            } message: {
                Text(model.actionError ?? "")
            }
    }

    @ViewBuilder
    private var content: some View {
        if let series = model.series {
            ScrollView {
                VStack(alignment: .leading, spacing: 32) {
                    header(series)
                    books
                }
                .padding(.bottom, MacLayout.margin)
            }
        } else if let error = model.error {
            ContentUnavailableView {
                Label("Couldn't load series", systemImage: "exclamationmark.triangle")
            } description: {
                Text(error.localizedDescription)
            } actions: {
                Button("Try Again") { Task { await load() } }
            }
        } else {
            ProgressView()
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
    }

    // MARK: - Header

    private func header(_ series: SeriesDetail) -> some View {
        let blurred = settings.shouldBlur(series.contentRating)
        return HStack(alignment: .top, spacing: 28) {
            MacCover(path: series.coverPath, blurred: blurred, cornerRadius: 10)
                .frame(width: 210)

            VStack(alignment: .leading, spacing: 10) {
                Text(series.name)
                    .font(.largeTitle.bold())
                    .lineLimit(3)
                    .textSelection(.enabled)

                if let alt = series.altTitle, !alt.isEmpty {
                    Text(alt)
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                }

                if let byline = byline(series) {
                    Text(byline)
                        .font(.headline)
                        .foregroundStyle(.secondary)
                }

                HStack(spacing: 6) {
                    if let type = series.type {
                        MacBadge(text: type.label)
                    }
                    if let status = series.status, status != "unknown" {
                        MacBadge(text: status.capitalized)
                    }
                    if let rating = series.contentRating, rating != "safe" {
                        MacBadge(text: rating.capitalized, tint: ratingColor(rating))
                    }
                    Text(series.countText)
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }

                HStack(spacing: 10) {
                    readButton
                }
                .padding(.vertical, 6)

                if let description = series.description, !description.isEmpty {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(description)
                            .lineLimit(showsFullDescription ? nil : 4)
                            .textSelection(.enabled)
                            .frame(maxWidth: 720, alignment: .leading)
                        Button(showsFullDescription ? "Less" : "More") {
                            withAnimation(.snappy) { showsFullDescription.toggle() }
                        }
                        .buttonStyle(.link)
                    }
                }

                if let tags = series.tags, !tags.isEmpty {
                    FlowLayout(spacing: 6) {
                        ForEach(sortedTags(tags)) { tag in
                            NavigationLink(value: LibraryRoute(
                                sortField: .title,
                                sortOrder: .asc,
                                filters: ["tags": tag.name],
                                title: tag.name
                            )) {
                                MacBadge(text: tag.name, tint: tagColor(tag.color))
                            }
                            .buttonStyle(.plain)
                        }
                    }
                    .frame(maxWidth: 720, alignment: .leading)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(MacLayout.margin)
        .padding(.top, 8)
        .background(alignment: .top) {
            RemoteImage(path: series.coverPath, blurred: blurred)
                .blur(radius: 70)
                .saturation(1.4)
                .opacity(0.4)
                .frame(height: 420)
                .mask(LinearGradient(colors: [.black, .clear], startPoint: .top, endPoint: .bottom))
                .backgroundExtensionEffect()
                .allowsHitTesting(false)
                .accessibilityHidden(true)
        }
    }

    @ViewBuilder
    private var readButton: some View {
        if let next = model.nextBook {
            Button {
                openWindow(value: ReaderWindowValue(
                    bookId: next.nextBookId,
                    savedPage: next.page,
                    totalPages: next.totalPages
                ))
            } label: {
                HStack(spacing: 8) {
                    Image(systemName: "play.fill")
                    VStack(alignment: .leading, spacing: 0) {
                        Text(next.isContinuing ? "Continue Reading" : "Start Reading")
                            .fontWeight(.semibold)
                        if let detail = readDetail(next) {
                            Text(detail)
                                .font(.caption)
                                .opacity(0.85)
                        }
                    }
                }
                .padding(.horizontal, 6)
                .padding(.vertical, 2)
            }
            .buttonStyle(.glassProminent)
            .controlSize(.large)
            .keyboardShortcut(.defaultAction)
        }
    }

    private var readingListButton: some View {
        Button {
            guard let client else { return }
            Task { await model.toggleReadingList(using: client) }
        } label: {
            Label(
                model.isInReadingList ? "Remove from Reading List" : "Add to Reading List",
                systemImage: model.isInReadingList ? "bookmark.fill" : "bookmark"
            )
        }
        .help(model.isInReadingList ? "Remove from Reading List" : "Add to Reading List")
        .disabled(model.series == nil || model.isUpdatingReadingList)
    }

    // MARK: - Books

    @ViewBuilder
    private var books: some View {
        if let groups = model.bookGroups {
            ForEach(groups) { group in
                bookSection(title: group.title, books: group.books)
            }
        } else if !model.books.isEmpty {
            bookSection(title: String(localized: "Books"), books: model.books)
        }
    }

    private func bookSection(title: String, books: [Book]) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(title)
                .font(.title3.weight(.semibold))
            LazyVGrid(columns: MacLayout.gridColumns, alignment: .leading, spacing: 22) {
                ForEach(books) { book in
                    Button {
                        open(book)
                    } label: {
                        MacBookCard(book: book, blurred: settings.shouldBlur(model.series?.contentRating))
                    }
                    .buttonStyle(MacCardButtonStyle())
                    .contextMenu { bookMenu(book) }
                    .onAppear {
                        guard let client else { return }
                        Task { await model.loadMoreBooksIfNeeded(after: book, using: client) }
                    }
                }
            }
        }
        .padding(.horizontal, MacLayout.margin)
    }

    @ViewBuilder
    private func bookMenu(_ book: Book) -> some View {
        Button("Read", systemImage: "book") { open(book) }
        if book.page > 0, !book.isRead {
            Button("Read from Beginning", systemImage: "backward.end") {
                openWindow(value: ReaderWindowValue(bookId: book.id, savedPage: 0, totalPages: book.totalPages))
            }
        }
        Divider()
        if book.isRead || book.page > 0 {
            Button("Mark as Unread", systemImage: "circle") {
                guard let client else { return }
                Task { await model.setRead(false, book: book, using: client) }
            }
        }
        if !book.isRead {
            Button("Mark as Read", systemImage: "checkmark.circle") {
                guard let client else { return }
                Task { await model.setRead(true, book: book, using: client) }
            }
        }
    }

    // MARK: - Helpers

    private func open(_ book: Book) {
        openWindow(value: ReaderWindowValue(bookId: book.id, savedPage: book.page, totalPages: book.totalPages))
    }

    private func load() async {
        guard let client else { return }
        await model.load(using: client)
    }

    private func readDetail(_ next: NextBook) -> String? {
        let book = next.title.flatMap { $0.isEmpty ? nil : $0 } ?? next.label
        if let page = next.page, page > 0, let total = next.totalPages, total > 0 {
            return book + " · " + String(localized: "Page \(page) of \(total)")
        }
        return book
    }

    private func byline(_ series: SeriesDetail) -> String? {
        let names = [series.author, series.artist]
            .compactMap { $0?.trimmingCharacters(in: .whitespaces) }
            .filter { !$0.isEmpty }
        let unique = names.reduce(into: [String]()) { if !$0.contains($1) { $0.append($1) } }
        return unique.isEmpty ? nil : unique.joined(separator: " · ")
    }

    private func ratingColor(_ rating: String) -> Color {
        switch rating {
        case "suggestive": .yellow
        case "erotica": .orange
        case "pornographic": .pink
        default: .green
        }
    }

    private func sortedTags(_ tags: [Tag]) -> [Tag] {
        func priority(_ color: String?) -> Int {
            switch color {
            case "red": 0
            case "yellow": 1
            case "normal": 2
            default: 3
            }
        }
        return tags.sorted {
            let (lhs, rhs) = (priority($0.color), priority($1.color))
            return lhs != rhs ? lhs < rhs : $0.name.localizedCaseInsensitiveCompare($1.name) == .orderedAscending
        }
    }

    private func tagColor(_ color: String?) -> Color {
        switch color {
        case "yellow": .yellow
        case "red": .red
        default: .secondary
        }
    }
}

/// Lays out views in rows, wrapping to the next row when one is full.
struct FlowLayout: Layout {
    var spacing: CGFloat = 8

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let rows = arrange(subviews, width: proposal.width ?? .infinity)
        let width = rows.map { $0.width }.max() ?? 0
        let height = rows.map(\.height).reduce(0, +) + spacing * CGFloat(max(rows.count - 1, 0))
        return CGSize(width: width, height: height)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var y = bounds.minY
        for row in arrange(subviews, width: bounds.width) {
            var x = bounds.minX
            for index in row.indices {
                let size = subviews[index].sizeThatFits(.unspecified)
                subviews[index].place(at: CGPoint(x: x, y: y), proposal: ProposedViewSize(size))
                x += size.width + spacing
            }
            y += row.height + spacing
        }
    }

    private struct Row {
        var indices: [Int] = []
        var width: CGFloat = 0
        var height: CGFloat = 0
    }

    private func arrange(_ subviews: Subviews, width: CGFloat) -> [Row] {
        var rows: [Row] = [Row()]
        for index in subviews.indices {
            let size = subviews[index].sizeThatFits(.unspecified)
            let extra = rows[rows.count - 1].indices.isEmpty ? size.width : size.width + spacing
            if rows[rows.count - 1].width + extra > width, !rows[rows.count - 1].indices.isEmpty {
                rows.append(Row())
            }
            let isFirst = rows[rows.count - 1].indices.isEmpty
            rows[rows.count - 1].indices.append(index)
            rows[rows.count - 1].width += isFirst ? size.width : size.width + spacing
            rows[rows.count - 1].height = max(rows[rows.count - 1].height, size.height)
        }
        return rows
    }
}
