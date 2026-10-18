import SwiftUI

struct DownloadsView: View {
    let serverURL: URL

    @Environment(DownloadStore.self) private var downloads
    @State private var confirmRemoveAll = false

    var body: some View {
        let mangas = downloads.downloadedMangas(on: serverURL)
        let queue = downloads.queue.filter { $0.serverURL == serverURL.absoluteString }

        Group {
            if mangas.isEmpty && queue.isEmpty {
                ContentUnavailableView {
                    Label("No Downloads", systemImage: "arrow.down.circle")
                } description: {
                    Text("Download chapters from a manga's page to read them without a connection.")
                }
            } else {
                List {
                    if !queue.isEmpty {
                        Section("Downloading") {
                            ForEach(queue) { chapter in
                                QueueRow(chapter: chapter)
                            }
                        }
                        .inkamiCardRows()
                    }

                    if !mangas.isEmpty {
                        Section {
                            ForEach(mangas) { manga in
                                NavigationLink {
                                    DownloadedMangaView(manga: manga)
                                } label: {
                                    DownloadedMangaRow(manga: manga)
                                }
                            }
                            .onDelete { offsets in
                                offsets.map { mangas[$0].id }.forEach(downloads.removeManga)
                            }
                        } footer: {
                            Text("\(downloads.totalBytes.formatted(.byteCount(style: .file))) used on this device")
                        }
                        .inkamiCardRows()
                    }
                }
            }
        }
        .inkamiBackground()
        .navigationTitle("Downloads")
        .toolbar {
            if !mangas.isEmpty || !queue.isEmpty {
                ToolbarItem(placement: .topBarTrailing) {
                    Menu {
                        Button("Remove All Downloads", systemImage: "trash", role: .destructive) {
                            confirmRemoveAll = true
                        }
                    } label: {
                        Label("More", systemImage: "ellipsis")
                    }
                    .confirmationDialog(
                        "Remove all downloads?",
                        isPresented: $confirmRemoveAll,
                        titleVisibility: .visible
                    ) {
                        Button("Remove All", role: .destructive) { downloads.removeAll() }
                    }
                }
            }
        }
    }
}

private struct DownloadedMangaRow: View {
    let manga: DownloadedManga

    @Environment(DownloadStore.self) private var downloads
    @Environment(UserSettingsStore.self) private var settings

    var body: some View {
        let chapters = downloads.downloadedChapters(of: manga.id)
        let bytes = chapters.reduce(Int64(0)) { $0 + $1.bytes }

        HStack(spacing: 12) {
            LocalCover(mangaId: manga.id, blurred: settings.shouldBlur(manga.contentRating))
                .frame(width: 44, height: 66)
            VStack(alignment: .leading, spacing: 3) {
                Text(manga.title)
                    .font(.body.weight(.medium))
                    .lineLimit(2)
                Text("\(chapters.count) chapters · \(bytes.formatted(.byteCount(style: .file)))")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
        }
        .padding(.vertical, 2)
    }
}

private struct QueueRow: View {
    let chapter: DownloadedChapter

    @Environment(DownloadStore.self) private var downloads

    var body: some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 3) {
                Text(chapter.displayTitle)
                    .font(.body.weight(.medium))
                    .lineLimit(1)
                Text(downloads.mangas[chapter.mangaId]?.title ?? "")
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
                if case .failed(let message) = downloads.state(of: chapter.id) {
                    Text(message)
                        .font(.caption)
                        .foregroundStyle(.red)
                }
            }
            Spacer()
            DownloadStateIcon(state: downloads.state(of: chapter.id))
        }
        .contentShape(.rect)
        .onTapGesture {
            if case .failed = downloads.state(of: chapter.id) { downloads.retry(chapter.id) }
        }
        .swipeActions {
            Button("Cancel", systemImage: "xmark", role: .destructive) {
                downloads.remove(chapter.id)
            }
        }
    }
}

/// Chapters of one downloaded manga, readable without the server.
struct DownloadedMangaView: View {
    let manga: DownloadedManga

    @Environment(\.apiClient) private var client
    @Environment(DownloadStore.self) private var downloads
    @State private var readerLaunch: ReaderLaunch?

    var body: some View {
        let chapters = downloads.downloadedChapters(of: manga.id)

        List {
            Section {
                ForEach(chapters) { chapter in
                    Button {
                        readerLaunch = ReaderLaunch(
                            chapterId: chapter.id,
                            savedPage: chapter.currentPage,
                            totalPages: chapter.pages.count
                        )
                    } label: {
                        DownloadedChapterRow(chapter: chapter)
                    }
                    .buttonStyle(.plain)
                }
                .onDelete { offsets in
                    offsets.map { chapters[$0].id }.forEach(downloads.remove)
                }
            }
            .inkamiCardRows()
        }
        .inkamiBackground()
        .navigationTitle(manga.title)
        .navigationBarTitleDisplayMode(.inline)
        .overlay {
            if chapters.isEmpty {
                ContentUnavailableView("No Downloads", systemImage: "arrow.down.circle")
            }
        }
        .fullScreenCover(item: $readerLaunch) { launch in
            ReaderView(launch: launch)
                .environment(\.apiClient, client)
        }
    }
}

private struct DownloadedChapterRow: View {
    let chapter: DownloadedChapter

    var body: some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 3) {
                Text(chapter.displayTitle)
                    .font(.body.weight(.medium))
                    .foregroundStyle(chapter.isRead ? .secondary : .primary)
                    .lineLimit(1)
                Text(subtitle)
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
            Spacer()
            if chapter.isRead {
                Image(systemName: "checkmark.circle.fill")
                    .foregroundStyle(.tint)
            } else if let page = chapter.currentPage, page > 0 {
                ProgressView(value: Double(page), total: Double(max(chapter.pages.count, 1)))
                    .frame(width: 44)
            }
        }
        .contentShape(.rect)
    }

    private var subtitle: String {
        var parts: [String] = []
        let titleHasNumbers = chapter.title?.range(
            of: #"(vol|ch|chapter)\.?\s*\d"#,
            options: [.regularExpression, .caseInsensitive]
        ) != nil
        if !titleHasNumbers, let volume = chapter.volumeNumber {
            parts.append(String(localized: "Vol. \(volume.formatted())"))
        }
        if let page = chapter.currentPage, page > 0, !chapter.isRead {
            parts.append(String(localized: "Page \(page) of \(chapter.pages.count)"))
        } else {
            parts.append(String(localized: "\(chapter.pages.count) pages"))
        }
        parts.append(chapter.bytes.formatted(.byteCount(style: .file)))
        return parts.joined(separator: " · ")
    }
}

/// Trailing indicator for a chapter's download.
struct DownloadStateIcon: View {
    let state: ChapterDownloadState

    var body: some View {
        switch state {
        case .none:
            EmptyView()
        case .queued:
            Image(systemName: "clock")
                .foregroundStyle(.secondary)
                .accessibilityLabel("Waiting to download")
        case .downloading(let progress):
            Group {
                if let progress {
                    ProgressView(value: progress)
                } else {
                    ProgressView()
                }
            }
            .progressViewStyle(.circular)
            .controlSize(.small)
            .accessibilityLabel("Downloading")
        case .failed:
            Image(systemName: "exclamationmark.arrow.circlepath")
                .foregroundStyle(.red)
                .accessibilityLabel("Download failed")
        case .downloaded:
            Image(systemName: "arrow.down.circle.fill")
                .foregroundStyle(.secondary)
                .accessibilityLabel("Downloaded")
        }
    }
}

/// A downloaded manga's cover, read from disk.
struct LocalCover: View {
    let mangaId: String
    var blurred = false

    @Environment(DownloadStore.self) private var downloads
    @State private var image: UIImage?

    var body: some View {
        ZStack {
            Rectangle().fill(Color.muted)
            if let image {
                Image(uiImage: image)
                    .resizable()
                    .scaledToFill()
                    .blurredCover(blurred, radius: 8)
            } else {
                Image(systemName: "book.closed")
                    .foregroundStyle(.secondary)
            }
        }
        .clipShape(.rect(cornerRadius: 6))
        .task(id: mangaId) {
            let url = downloads.coverURL(mangaId: mangaId)
            image = await Task.detached {
                (try? Data(contentsOf: url)).flatMap(UIImage.init(data:))?.preparingForDisplay()
            }.value
        }
    }
}
