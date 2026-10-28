import SwiftUI

struct TVSeriesDetailView: View {
    let route: SeriesRoute

    @Environment(\.apiClient) private var client
    @Environment(UserSettingsStore.self) private var settings
    @State private var model: SeriesDetailModel
    @State private var readerLaunch: ReaderLaunch?
    @State private var showsDescription = false

    init(route: SeriesRoute) {
        self.route = route
        _model = State(initialValue: SeriesDetailModel(seriesId: route.id))
    }

    var body: some View {
        content
            .background { backdrop }
            .task {
                guard model.series == nil else { return }
                await load()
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
            .fullScreenCover(item: $readerLaunch, onDismiss: {
                Task { await load() }
            }) { launch in
                TVReaderView(launch: launch)
                    .environment(\.apiClient, client)
            }
    }

    @ViewBuilder
    private var content: some View {
        if let series = model.series {
            ScrollView {
                VStack(alignment: .leading, spacing: 70) {
                    header(series)
                    bookList
                }
                .padding(.bottom, 60)
            }
            .scrollClipDisabled()
            .sheet(isPresented: $showsDescription) {
                ScrollView {
                    VStack(alignment: .leading, spacing: 24) {
                        Text(series.name).font(.title2.bold())
                        Text(series.description ?? "")
                    }
                    .frame(maxWidth: 1100, alignment: .leading)
                    // long text only scrolls when it can take focus
                    .focusable()
                }
            }
        } else if let error = model.error {
            TVLoadErrorView(title: "Couldn't load series", error: error) {
                Task { await load() }
            }
        } else {
            ProgressView()
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
    }

    private var backdrop: some View {
        ZStack {
            Color.appBackground
            if let series = model.series {
                RemoteImage(path: series.coverPath, blurred: settings.shouldBlur(series.contentRating))
                    .blur(radius: 90)
                    .saturation(1.3)
                    .opacity(0.4)
                    .transition(.opacity)
            }
        }
        .ignoresSafeArea()
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }

    // MARK: - Header

    private func header(_ series: SeriesDetail) -> some View {
        HStack(alignment: .top, spacing: 70) {
            TVCover(path: series.coverPath, blurred: settings.shouldBlur(series.contentRating))
                .frame(width: 380)

            VStack(alignment: .leading, spacing: 18) {
                Text(series.name)
                    .font(.title2.bold())
                    .lineLimit(3)

                if let alt = series.altTitle, !alt.isEmpty {
                    Text(alt)
                        .font(.callout)
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                }

                if let byline = byline(series) {
                    Text(byline)
                        .font(.callout.weight(.medium))
                        .foregroundStyle(.secondary)
                }

                HStack(spacing: 12) {
                    if let type = series.type {
                        TVBadge(text: type.label)
                    }
                    if let status = series.status, status != "unknown" {
                        TVBadge(text: status.capitalized)
                    }
                    if let rating = series.contentRating {
                        TVBadge(text: rating.capitalized, tint: ratingColor(rating))
                    }
                    TVBadge(text: series.countText)
                }

                if let tags = series.tags, !tags.isEmpty {
                    Text(sortedTags(tags).map(\.name).joined(separator: " · "))
                        .font(.caption)
                        .foregroundStyle(.secondary)
                        .lineLimit(2)
                }

                HStack(spacing: 30) {
                    readButton
                    readingListButton
                }
                .padding(.vertical, 10)

                if let description = series.description, !description.isEmpty {
                    Button {
                        showsDescription = true
                    } label: {
                        Text(description)
                            .font(.callout)
                            .lineLimit(4)
                            .multilineTextAlignment(.leading)
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .buttonStyle(.plain)
                }

            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .focusSection()
    }

    @ViewBuilder
    private var readButton: some View {
        if let next = model.nextBook {
            Button {
                readerLaunch = ReaderLaunch(
                    bookId: next.nextBookId,
                    savedPage: next.page,
                    totalPages: next.totalPages
                )
            } label: {
                HStack(spacing: 14) {
                    Image(systemName: "play.fill")
                    VStack(alignment: .leading, spacing: 0) {
                        Text(next.isContinuing ? "Continue Reading" : "Start Reading")
                            .fontWeight(.semibold)
                        if let detail = readDetail(next) {
                            Text(detail)
                                .font(.caption2)
                                .opacity(0.8)
                        }
                    }
                }
            }
            .buttonStyle(.borderedProminent)
        }
    }

    private func readDetail(_ next: NextBook) -> String? {
        let book = next.title.flatMap { $0.isEmpty ? nil : $0 } ?? next.label
        if let page = next.page, page > 0, let total = next.totalPages, total > 0 {
            return book + " · " + String(localized: "Page \(page) of \(total)")
        }
        return book
    }

    private var readingListButton: some View {
        Button {
            guard let client else { return }
            Task { await model.toggleReadingList(using: client) }
        } label: {
            Label(
                model.isInReadingList ? "In Reading List" : "Reading List",
                systemImage: model.isInReadingList ? "bookmark.fill" : "bookmark"
            )
        }
        .disabled(model.isUpdatingReadingList)
    }

    // MARK: - Books

    @ViewBuilder
    private var bookList: some View {
        if model.books.isEmpty {
            Text("No chapters")
                .foregroundStyle(.secondary)
        } else {
            LazyVStack(alignment: .leading, spacing: 50) {
                ForEach(model.bookGroups ?? [BookGroup(section: .chapters, books: model.books)]) { group in
                    VStack(alignment: .leading, spacing: 24) {
                        if model.bookGroups != nil {
                            groupHeader(group)
                        }
                        bookGrid(group.books)
                    }
                    .focusSection()
                }
                if model.isLoadingMoreBooks {
                    ProgressView().frame(maxWidth: .infinity)
                }
            }
        }
    }

    private func groupHeader(_ group: BookGroup) -> some View {
        let readCount = group.books.filter(\.isRead).count
        return HStack(alignment: .firstTextBaseline, spacing: 20) {
            Text(group.title)
                .font(.headline)
            if readCount == group.books.count {
                Image(systemName: "checkmark.circle.fill")
                    .foregroundStyle(.tint)
                    .accessibilityLabel("Read")
            } else if group.books.count > 1 {
                Text("\(readCount) of \(group.books.count) read")
                    .font(.callout)
                    .foregroundStyle(.secondary)
            }
        }
    }

    private func bookGrid(_ books: [Book]) -> some View {
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 40), count: 3), spacing: 40) {
            ForEach(books) { book in
                Button {
                    readerLaunch = ReaderLaunch(
                        bookId: book.id,
                        savedPage: book.page,
                        totalPages: book.totalPages
                    )
                } label: {
                    TVBookTile(book: book)
                }
                .contextMenu {
                    if book.isRead {
                        Button("Mark as Unread", systemImage: "circle") { setRead(false, book) }
                    } else {
                        Button("Mark as Read", systemImage: "checkmark.circle") { setRead(true, book) }
                    }
                }
                .task {
                    guard let client else { return }
                    await model.loadMoreBooksIfNeeded(after: book, using: client)
                }
            }
        }
    }

    // MARK: - Helpers

    private func load() async {
        guard let client else { return }
        await model.load(using: client)
    }

    private func setRead(_ read: Bool, _ book: Book) {
        guard let client else { return }
        Task { await model.setRead(read, book: book, using: client) }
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
}

private struct TVBookTile: View {
    let book: Book

    @Environment(\.isFocused) private var isFocused

    var body: some View {
        HStack(spacing: 20) {
            VStack(alignment: .leading, spacing: 4) {
                Text(book.displayTitle)
                    .font(.callout.weight(.medium))
                    .lineLimit(1)
                Text(subtitle)
                    .font(.caption2)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
            }
            Spacer(minLength: 0)
            if book.isRead {
                Image(systemName: "checkmark.circle.fill")
                    .foregroundStyle(isFocused ? AnyShapeStyle(.primary) : AnyShapeStyle(.tint))
            } else if book.page > 0 {
                ProgressView(value: book.progress)
                    .frame(width: 70)
            }
        }
        .opacity(book.isRead && !isFocused ? 0.7 : 1)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.vertical, 6)
    }

    private var subtitle: String {
        var parts: [String] = []
        // A real title hides the numbers, so show them below it.
        if let title = book.title, !title.isEmpty { parts.append(book.label) }
        if book.totalPages > 0 {
            if book.page > 0, !book.isRead {
                parts.append(String(localized: "Page \(book.page) of \(book.totalPages)"))
            } else {
                parts.append(String(localized: "\(book.totalPages) pages"))
            }
        }
        return parts.joined(separator: " · ")
    }
}

private struct TVBadge: View {
    let text: String
    var tint: Color = .secondary

    var body: some View {
        Text(text)
            .font(.caption2.weight(.semibold))
            .padding(.horizontal, 16)
            .padding(.vertical, 6)
            .foregroundStyle(tint == .secondary ? .primary : tint)
            .background(tint.opacity(0.2), in: .capsule)
    }
}
