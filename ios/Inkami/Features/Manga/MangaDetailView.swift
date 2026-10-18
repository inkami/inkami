import SwiftUI

struct MangaDetailView: View {
    let route: MangaRoute

    @Environment(\.apiClient) private var client
    @Environment(DownloadStore.self) private var downloads
    @Environment(UserSettingsStore.self) private var settings
    @State private var model: MangaDetailModel
    @State private var coverRevealed = false
    @State private var descriptionExpanded = false
    @State private var showsNavigationTitle = false
    @State private var readerLaunch: ReaderLaunch?

    private let heroHeight: CGFloat = 520

    init(route: MangaRoute) {
        self.route = route
        _model = State(initialValue: MangaDetailModel(mangaId: route.id))
    }

    var body: some View {
        content
            .inkamiBackground()
            .navigationTitle(showsNavigationTitle ? (model.manga?.name ?? "") : "")
            .navigationBarTitleDisplayMode(.inline)
            .task {
                guard let client, model.manga == nil else { return }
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
                if model.manga != nil, !model.chapters.isEmpty {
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
        if let manga = model.manga {
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    header(manga)
                    HStack(spacing: 10) {
                        readButton
                        readingListButton
                    }
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.horizontal)
                    if let tags = manga.tags, !tags.isEmpty {
                        tagList(tags)
                    }
                    if let description = manga.description, !description.isEmpty {
                        descriptionView(description)
                    }
                    chapterList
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
                Label("Couldn't load manga", systemImage: "exclamationmark.triangle")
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

    private func header(_ manga: MangaDetail) -> some View {
        VStack(spacing: 0) {
            Color.clear
                .frame(maxWidth: .infinity)
                .frame(height: heroHeight)
                .overlay {
                    RemoteImage(path: manga.coverPath)
                        .blur(radius: coverBlurred(manga) ? 40 : 0, opaque: true)
                }
                .clipped()
                .overlay {
                    if coverBlurred(manga) {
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

            info(manga)
                .padding(.top, -110)
        }
    }

    private func coverBlurred(_ manga: MangaDetail) -> Bool {
        settings.shouldBlur(manga.contentRating) && !coverRevealed
    }

    private func info(_ manga: MangaDetail) -> some View {
        VStack(spacing: 6) {
            Text(manga.name)
                .font(.title.bold())
                .multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)

            if let alt = manga.altTitle, !alt.isEmpty {
                Text(alt)
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
                    .lineLimit(2)
            }

            if let byline = byline(manga) {
                Text(byline)
                    .font(.subheadline.weight(.medium))
                    .foregroundStyle(.secondary)
            }

            HStack(spacing: 6) {
                if let status = manga.status, status != "unknown" {
                    Badge(text: status.capitalized)
                }
                if let rating = manga.contentRating {
                    Badge(text: rating.capitalized, systemImage: ratingIcon(rating), tint: ratingColor(rating))
                }
                Badge(text: chapterCountText(manga.chapterCount))
            }
            .padding(.top, 6)
        }
        .frame(maxWidth: .infinity)
        .padding(.horizontal)
        .shadow(color: Color.appBackground, radius: 6)
        .shadow(color: Color.appBackground, radius: 12)
    }

    private func byline(_ manga: MangaDetail) -> String? {
        let names = [manga.author, manga.artist]
            .compactMap { $0?.trimmingCharacters(in: .whitespaces) }
            .filter { !$0.isEmpty }
        let unique = names.reduce(into: [String]()) { if !$0.contains($1) { $0.append($1) } }
        return unique.isEmpty ? nil : unique.joined(separator: " · ")
    }
    
    @ViewBuilder
    private var readButton: some View {
        if let next = model.nextChapter {
            Button {
                readerLaunch = ReaderLaunch(
                    chapterId: next.nextChapterId,
                    savedPage: next.currentPage,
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

    private func readDetail(_ next: NextChapter) -> String? {
        guard let number = next.chapterNumber else { return nil }
        let chapter = String(localized: "Chapter \(number.formatted())")
        if let page = next.currentPage, page > 0, let total = next.totalPages, total > 0 {
            return chapter + " · " + String(localized: "Page \(page) of \(total)")
        }
        return chapter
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

    // MARK: - Chapters

    private var chapterList: some View {
        VStack(alignment: .leading, spacing: 10) {
            if model.chapters.isEmpty {
                Text("No chapters")
                    .foregroundStyle(.secondary)
                    .padding(.horizontal)
            } else if let groups = model.volumeGroups {
                LazyVStack(alignment: .leading, spacing: 18) {
                    ForEach(groups) { group in
                        VStack(alignment: .leading, spacing: 8) {
                            volumeHeader(group)
                            chapterCard(group.chapters)
                        }
                    }
                }
            } else {
                chapterCard(model.chapters)
            }

            if model.isLoadingMoreChapters {
                ProgressView().frame(maxWidth: .infinity).padding()
            }
        }
    }

    private func volumeHeader(_ group: VolumeGroup) -> some View {
        let readCount = group.chapters.filter(\.isRead).count
        return HStack(alignment: .firstTextBaseline) {
            Text(group.volume.map { String(localized: "Volume \($0.formatted())") } ?? String(localized: "No Volume"))
                .font(.headline)
            Spacer()
            if readCount == group.chapters.count {
                Label("Read", systemImage: "checkmark.circle.fill")
                    .labelStyle(.iconOnly)
                    .foregroundStyle(.tint)
            } else {
                Text(chapterCountText(group.chapters.count))
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            }
        }
        .padding(.horizontal)
    }

    private func chapterCard(_ chapters: [Chapter]) -> some View {
        LazyVStack(spacing: 0) {
            ForEach(chapters) { chapter in
                Button {
                    readerLaunch = ReaderLaunch(
                        chapterId: chapter.id,
                        savedPage: chapter.currentPage,
                        totalPages: chapter.totalPages
                    )
                } label: {
                    ChapterRow(chapter: chapter, downloadState: downloads.state(of: chapter.id))
                }
                .buttonStyle(.plain)
                    .contextMenu {
                        downloadActions(chapter)
                        if chapter.isRead {
                            Button("Mark as Unread", systemImage: "circle") {
                                setRead(false, chapter)
                            }
                        } else {
                            Button("Mark as Read", systemImage: "checkmark.circle") {
                                setRead(true, chapter)
                            }
                        }
                    }
                    .task {
                        guard let client else { return }
                        await model.loadMoreChaptersIfNeeded(after: chapter, using: client)
                    }
                if chapter.id != chapters.last?.id {
                    Divider().padding(.leading)
                }
            }
        }
        .background(Color.cardBackground, in: .rect(cornerRadius: 14))
        .padding(.horizontal)
    }

    // MARK: - Downloads

    @ViewBuilder
    private func downloadActions(_ chapter: Chapter) -> some View {
        switch downloads.state(of: chapter.id) {
        case .none:
            Button("Download", systemImage: "arrow.down.circle") { download([chapter]) }
        case .queued, .downloading:
            Button("Cancel Download", systemImage: "xmark.circle", role: .destructive) {
                downloads.remove(chapter.id)
            }
        case .failed:
            Button("Retry Download", systemImage: "arrow.clockwise") { downloads.retry(chapter.id) }
            Button("Cancel Download", systemImage: "xmark.circle", role: .destructive) {
                downloads.remove(chapter.id)
            }
        case .downloaded:
            Button("Remove Download", systemImage: "trash", role: .destructive) {
                downloads.remove(chapter.id)
            }
        }
    }

    private var downloadMenu: some View {
        Menu {
            Button("Download Unread Chapters", systemImage: "arrow.down.circle") {
                downloadAll(unreadOnly: true)
            }
            Button("Download All Chapters", systemImage: "arrow.down.circle.dotted") {
                downloadAll(unreadOnly: false)
            }
            if !downloads.downloadedChapters(of: model.mangaId).isEmpty
                || downloads.queue.contains(where: { $0.mangaId == model.mangaId }) {
                Button("Remove Downloads", systemImage: "trash", role: .destructive) {
                    downloads.removeManga(model.mangaId)
                }
            }
        } label: {
            Label("Downloads", systemImage: "arrow.down.circle")
        }
    }

    private func download(_ chapters: [Chapter]) {
        guard let client, let manga = model.manga else { return }
        downloads.download(chapters, of: manga, using: client)
    }

    private func downloadAll(unreadOnly: Bool) {
        guard let client else { return }
        Task {
            await model.loadAllChapters(using: client)
            download(unreadOnly ? model.chapters.filter { !$0.isRead } : model.chapters)
        }
    }

    private func setRead(_ read: Bool, _ chapter: Chapter) {
        guard let client else { return }
        Task { await model.setRead(read, chapter: chapter, using: client) }
    }

    // MARK: - Helpers

    private func chapterCountText(_ count: Int) -> String {
        switch count {
        case 0: String(localized: "No chapters")
        case 1: String(localized: "1 chapter")
        default: String(localized: "\(count) chapters")
        }
    }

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

private struct ChapterRow: View {
    let chapter: Chapter
    var downloadState: ChapterDownloadState = .none

    var body: some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 3) {
                Text(title)
                    .font(.body.weight(.medium))
                    .foregroundStyle(chapter.isRead ? .secondary : .primary)
                    .lineLimit(1)
                Text(subtitle)
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
            Spacer()
            DownloadStateIcon(state: downloadState)
                .font(.subheadline)
            if chapter.isRead {
                Image(systemName: "checkmark.circle.fill")
                    .foregroundStyle(.tint)
            } else if chapter.currentPage > 0 {
                ProgressView(value: chapter.progress)
                    .frame(width: 44)
            }
        }
        .padding(.horizontal)
        .padding(.vertical, 12)
        .contentShape(.rect)
    }

    private var title: String {
        if let title = chapter.title, !title.isEmpty { return title }
        if let number = chapter.chapterNumber { return String(localized: "Chapter \(number.formatted())") }
        return String(localized: "Untitled chapter")
    }

    private var subtitle: String {
        var parts: [String] = []
        let titleHasNumbers = chapter.title?.range(
            of: #"(vol|ch|chapter)\.?\s*\d"#,
            options: [.regularExpression, .caseInsensitive]
        ) != nil
        if !titleHasNumbers {
            if let volume = chapter.volumeNumber { parts.append(String(localized: "Vol. \(volume.formatted())")) }
            if let number = chapter.chapterNumber, chapter.title?.isEmpty == false {
                parts.append(String(localized: "Ch. \(number.formatted())"))
            }
        }
        if chapter.totalPages > 0 {
            if chapter.currentPage > 0, !chapter.isRead {
                parts.append(String(localized: "Page \(chapter.currentPage) of \(chapter.totalPages)"))
            } else {
                parts.append(String(localized: "\(chapter.totalPages) pages"))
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
