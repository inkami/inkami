import SwiftUI

struct SeriesDetailView: View {
    let route: SeriesRoute

    @Environment(\.apiClient) private var client
    @Environment(DownloadStore.self) private var downloads
    @Environment(UserSettingsStore.self) private var settings
    @State private var model: SeriesDetailModel
    @State private var coverRevealed = false
    @State private var descriptionExpanded = false
    @State private var showsNavigationTitle = false
    @State private var readerLaunch: ReaderLaunch?

    private let heroHeight: CGFloat = 520

    init(route: SeriesRoute) {
        self.route = route
        _model = State(initialValue: SeriesDetailModel(seriesId: route.id))
    }

    var body: some View {
        content
            .inkamiBackground()
            .navigationTitle(showsNavigationTitle ? (model.series?.name ?? "") : "")
            .navigationBarTitleDisplayMode(.inline)
            .task {
                guard let client, model.series == nil else { return }
                await model.load(using: client)
            }
            .refreshable {
                guard let client else { return }
                await model.load(using: client)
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
            .toolbar {
                if model.series != nil, !model.books.isEmpty {
                    ToolbarItem(placement: .topBarTrailing) { downloadMenu }
                }
            }
            .fullScreenCover(item: $readerLaunch, onDismiss: {
                guard let client else { return }
                Task { await model.load(using: client) }
            }) { launch in
                ReaderView(launch: launch)
                    .environment(\.apiClient, client)
            }
    }

    @ViewBuilder
    private var content: some View {
        if let series = model.series {
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    header(series)
                    HStack(spacing: 10) {
                        readButton
                        readingListButton
                    }
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.horizontal)
                    if let tags = series.tags, !tags.isEmpty {
                        tagList(tags)
                    }
                    if let description = series.description, !description.isEmpty {
                        descriptionView(description)
                    }
                    bookList
                }
                .padding(.bottom)
            }
            .ignoresSafeArea(edges: .top)
            .onScrollGeometryChange(for: Bool.self) { geometry in
                geometry.contentOffset.y + geometry.contentInsets.top > heroHeight - 120
            } action: { _, pastHero in
                withAnimation(.easeOut(duration: 0.2)) { showsNavigationTitle = pastHero }
            }
        } else if let error = model.error {
            ContentUnavailableView {
                Label("Couldn't load series", systemImage: "exclamationmark.triangle")
            } description: {
                Text(error.localizedDescription)
            } actions: {
                Button("Try Again") {
                    guard let client else { return }
                    Task { await model.load(using: client) }
                }
                .buttonStyle(.borderedProminent)
            }
        } else {
            ProgressView()
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
    }

    // MARK: - Header

    private func header(_ series: SeriesDetail) -> some View {
        VStack(spacing: 0) {
            Color.clear
                .frame(maxWidth: .infinity)
                .frame(height: heroHeight)
                .overlay {
                    RemoteImage(path: series.coverPath)
                        .blur(radius: coverBlurred(series) ? 40 : 0, opaque: true)
                }
                .clipped()
                .overlay {
                    if coverBlurred(series) {
                        Button("Show Cover", systemImage: "eye.slash") {
                            withAnimation { coverRevealed = true }
                        }
                        .glassButtonStyle()
                        .offset(y: -40)
                    }
                }
                .mask {
                    LinearGradient(
                        stops: [
                            .init(color: .black, location: 0),
                            .init(color: .black, location: 0.4),
                            .init(color: .clear, location: 0.85),
                        ],
                        startPoint: .top,
                        endPoint: .bottom
                    )
                }

            info(series)
                .padding(.top, -110)
        }
    }

    private func coverBlurred(_ series: SeriesDetail) -> Bool {
        settings.shouldBlur(series.contentRating) && !coverRevealed
    }

    private func info(_ series: SeriesDetail) -> some View {
        VStack(spacing: 6) {
            Text(series.name)
                .font(.title.bold())
                .multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)

            if let alt = series.altTitle, !alt.isEmpty {
                Text(alt)
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
                    .lineLimit(2)
            }

            if let byline = byline(series) {
                Text(byline)
                    .font(.subheadline.weight(.medium))
                    .foregroundStyle(.secondary)
            }

            HStack(spacing: 6) {
                if let type = series.type {
                    Badge(text: type.label)
                }
                if let status = series.status, status != "unknown" {
                    Badge(text: status.capitalized)
                }
                if let rating = series.contentRating {
                    Badge(text: rating.capitalized, systemImage: ratingIcon(rating), tint: ratingColor(rating))
                }
                Badge(text: series.countText)
            }
            .padding(.top, 6)
        }
        .frame(maxWidth: .infinity)
        .padding(.horizontal)
        .shadow(color: Color.appBackground, radius: 6)
        .shadow(color: Color.appBackground, radius: 12)
    }

    private func byline(_ series: SeriesDetail) -> String? {
        let names = [series.author, series.artist]
            .compactMap { $0?.trimmingCharacters(in: .whitespaces) }
            .filter { !$0.isEmpty }
        let unique = names.reduce(into: [String]()) { if !$0.contains($1) { $0.append($1) } }
        return unique.isEmpty ? nil : unique.joined(separator: " · ")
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
                HStack(spacing: 8) {
                    Image(systemName: "play.fill")
                        .font(.subheadline)
                    VStack(alignment: .leading, spacing: 0) {
                        Text(next.isContinuing ? "Continue Reading" : "Start Reading")
                            .font(.subheadline.weight(.semibold))
                        if let detail = readDetail(next) {
                            Text(detail)
                                .font(.caption2)
                                .opacity(0.85)
                        }
                    }
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .padding(.vertical, 6)
            }
            .prominentGlassButtonStyle()
            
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
            Image(systemName: model.isInReadingList ? "bookmark.fill" : "bookmark")
                .frame(width: 36)
                .frame(maxHeight: .infinity)
                .contentTransition(.symbolEffect(.replace))
        }
        .glassButtonStyle()
        .disabled(model.isUpdatingReadingList)
        .accessibilityLabel(model.isInReadingList ? "Remove from Reading List" : "Add to Reading List")
    }

    private func tagList(_ tags: [Tag]) -> some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 6) {
                ForEach(sortedTags(tags)) { tag in
                    Badge(text: tag.name, tint: tagColor(tag.color))
                }
            }
            .padding(.horizontal)
        }
    }

    private func descriptionView(_ text: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(text)
                .font(.subheadline)
                .lineLimit(descriptionExpanded ? nil : 4)
            Button(descriptionExpanded ? "Less" : "More") {
                withAnimation { descriptionExpanded.toggle() }
            }
            .font(.subheadline.weight(.semibold))
        }
        .padding(.horizontal)
    }

    // MARK: - Books

    private var bookList: some View {
        VStack(alignment: .leading, spacing: 10) {
            if model.books.isEmpty {
                Text("No chapters")
                    .foregroundStyle(.secondary)
                    .padding(.horizontal)
            } else if let groups = model.bookGroups {
                LazyVStack(alignment: .leading, spacing: 18) {
                    ForEach(groups) { group in
                        VStack(alignment: .leading, spacing: 8) {
                            groupHeader(group)
                            bookCard(group.books)
                        }
                    }
                }
            } else {
                bookCard(model.books)
            }

            if model.isLoadingMoreBooks {
                ProgressView().frame(maxWidth: .infinity).padding()
            }
        }
    }

    private func groupHeader(_ group: BookGroup) -> some View {
        let readCount = group.books.filter(\.isRead).count
        return HStack(alignment: .firstTextBaseline) {
            Text(group.title)
                .font(.headline)
            Spacer()
            if readCount == group.books.count {
                Label("Read", systemImage: "checkmark.circle.fill")
                    .labelStyle(.iconOnly)
                    .foregroundStyle(.tint)
            } else if group.books.count > 1 {
                Text("\(readCount) of \(group.books.count) read")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            }
        }
        .padding(.horizontal)
    }

    private func bookCard(_ books: [Book]) -> some View {
        LazyVStack(spacing: 0) {
            ForEach(books) { book in
                Button {
                    readerLaunch = ReaderLaunch(
                        bookId: book.id,
                        savedPage: book.page,
                        totalPages: book.totalPages
                    )
                } label: {
                    BookRow(book: book, downloadState: downloads.state(of: book.id))
                }
                .buttonStyle(.plain)
                    .contextMenu {
                        downloadActions(book)
                        if book.isRead {
                            Button("Mark as Unread", systemImage: "circle") {
                                setRead(false, book)
                            }
                        } else {
                            Button("Mark as Read", systemImage: "checkmark.circle") {
                                setRead(true, book)
                            }
                        }
                    }
                    .task {
                        guard let client else { return }
                        await model.loadMoreBooksIfNeeded(after: book, using: client)
                    }
                if book.id != books.last?.id {
                    Divider().padding(.leading)
                }
            }
        }
        .background(Color.cardBackground, in: .rect(cornerRadius: 14))
        .padding(.horizontal)
    }

    // MARK: - Downloads

    @ViewBuilder
    private func downloadActions(_ book: Book) -> some View {
        switch downloads.state(of: book.id) {
        case .none:
            Button("Download", systemImage: "arrow.down.circle") { download([book]) }
        case .queued, .downloading:
            Button("Cancel Download", systemImage: "xmark.circle", role: .destructive) {
                downloads.remove(book.id)
            }
        case .failed:
            Button("Retry Download", systemImage: "arrow.clockwise") { downloads.retry(book.id) }
            Button("Cancel Download", systemImage: "xmark.circle", role: .destructive) {
                downloads.remove(book.id)
            }
        case .downloaded:
            Button("Remove Download", systemImage: "trash", role: .destructive) {
                downloads.remove(book.id)
            }
        }
    }

    private var downloadMenu: some View {
        Menu {
            Button("Download Unread", systemImage: "arrow.down.circle") {
                downloadAll(unreadOnly: true)
            }
            Button("Download All", systemImage: "arrow.down.circle.dotted") {
                downloadAll(unreadOnly: false)
            }
            if !downloads.downloadedBooks(of: model.seriesId).isEmpty
                || downloads.queue.contains(where: { $0.seriesId == model.seriesId }) {
                Button("Remove Downloads", systemImage: "trash", role: .destructive) {
                    downloads.removeSeries(model.seriesId)
                }
            }
        } label: {
            Label("Downloads", systemImage: "arrow.down.circle")
        }
    }

    private func download(_ books: [Book]) {
        guard let client, let series = model.series else { return }
        downloads.download(books, of: series, using: client)
    }

    private func downloadAll(unreadOnly: Bool) {
        guard let client else { return }
        Task {
            await model.loadAllBooks(using: client)
            download(unreadOnly ? model.books.filter { !$0.isRead } : model.books)
        }
    }

    private func setRead(_ read: Bool, _ book: Book) {
        guard let client else { return }
        Task { await model.setRead(read, book: book, using: client) }
    }

    // MARK: - Helpers

    private func ratingIcon(_ rating: String) -> String {
        switch rating {
        case "suggestive": "moon.fill"
        case "erotica": "flame.fill"
        case "pornographic": "exclamationmark.octagon.fill"
        default: "face.smiling"
        }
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

private struct BookRow: View {
    let book: Book
    var downloadState: BookDownloadState = .none

    var body: some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 3) {
                Text(book.displayTitle)
                    .font(.body.weight(.medium))
                    .foregroundStyle(book.isRead ? .secondary : .primary)
                    .lineLimit(1)
                Text(subtitle)
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
            Spacer()
            DownloadStateIcon(state: downloadState)
                .font(.subheadline)
            if book.isRead {
                Image(systemName: "checkmark.circle.fill")
                    .foregroundStyle(.tint)
            } else if book.page > 0 {
                ProgressView(value: book.progress)
                    .frame(width: 44)
            }
        }
        .padding(.horizontal)
        .padding(.vertical, 12)
        .contentShape(.rect)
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

private struct Badge: View {
    let text: String
    var systemImage: String?
    var tint: Color = .secondary

    @Environment(\.colorScheme) private var colorScheme

    var body: some View {
        HStack(spacing: 4) {
            if let systemImage {
                Image(systemName: systemImage)
                    .imageScale(.small)
            }
            Text(text)
        }
        .font(.caption.weight(.medium))
        .padding(.horizontal, 8)
        .padding(.vertical, 4)
        .foregroundStyle(foreground)
        .background(tint.opacity(colorScheme == .dark ? 0.15 : 0.2), in: .capsule)
    }

    private var foreground: Color {
        if tint == .secondary { return .primary }
        // light tints like yellow are unreadable on the light background as-is
        return colorScheme == .dark ? tint : tint.mix(with: .black, by: 0.45)
    }
}
