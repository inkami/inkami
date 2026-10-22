import SwiftUI

struct DownloadsView: View {
    let serverURL: URL

    @Environment(DownloadStore.self) private var downloads
    @State private var confirmRemoveAll = false

    var body: some View {
        let seriesList = downloads.downloadedSeries(on: serverURL)
        let queue = downloads.queue.filter { $0.serverURL == serverURL.absoluteString }

        Group {
            if seriesList.isEmpty && queue.isEmpty {
                ContentUnavailableView {
                    Label("No Downloads", systemImage: "arrow.down.circle")
                } description: {
                    Text("Download chapters or volumes from a series' page to read them without a connection.")
                }
            } else {
                List {
                    if !queue.isEmpty {
                        Section("Downloading") {
                            ForEach(queue) { book in
                                QueueRow(book: book)
                            }
                        }
                        .inkamiCardRows()
                    }

                    if !seriesList.isEmpty {
                        Section {
                            ForEach(seriesList) { series in
                                NavigationLink {
                                    DownloadedSeriesView(series: series)
                                } label: {
                                    DownloadedSeriesRow(series: series)
                                }
                            }
                            .onDelete { offsets in
                                offsets.map { seriesList[$0].id }.forEach(downloads.removeSeries)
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
            if !seriesList.isEmpty || !queue.isEmpty {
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

private struct DownloadedSeriesRow: View {
    let series: DownloadedSeries

    @Environment(DownloadStore.self) private var downloads
    @Environment(UserSettingsStore.self) private var settings

    var body: some View {
        let books = downloads.downloadedBooks(of: series.id)
        let bytes = books.reduce(Int64(0)) { $0 + $1.bytes }

        HStack(spacing: 12) {
            LocalCover(seriesId: series.id, blurred: settings.shouldBlur(series.contentRating))
                .frame(width: 44, height: 66)
            VStack(alignment: .leading, spacing: 3) {
                Text(series.title)
                    .font(.body.weight(.medium))
                    .lineLimit(2)
                Text("\(books.count) downloaded · \(bytes.formatted(.byteCount(style: .file)))")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
        }
        .padding(.vertical, 2)
    }
}

private struct QueueRow: View {
    let book: DownloadedBook

    @Environment(DownloadStore.self) private var downloads

    var body: some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 3) {
                Text(book.displayTitle)
                    .font(.body.weight(.medium))
                    .lineLimit(1)
                Text(downloads.seriesList[book.seriesId]?.title ?? "")
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
                if case .failed(let message) = downloads.state(of: book.id) {
                    Text(message)
                        .font(.caption)
                        .foregroundStyle(.red)
                }
            }
            Spacer()
            DownloadStateIcon(state: downloads.state(of: book.id))
        }
        .contentShape(.rect)
        .onTapGesture {
            if case .failed = downloads.state(of: book.id) { downloads.retry(book.id) }
        }
        .swipeActions {
            Button("Cancel", systemImage: "xmark", role: .destructive) {
                downloads.remove(book.id)
            }
        }
    }
}

/// Books of one downloaded series, readable without the server.
struct DownloadedSeriesView: View {
    let series: DownloadedSeries

    @Environment(\.apiClient) private var client
    @Environment(DownloadStore.self) private var downloads
    @State private var readerLaunch: ReaderLaunch?

    var body: some View {
        let books = downloads.downloadedBooks(of: series.id)

        List {
            Section {
                ForEach(books) { book in
                    Button {
                        readerLaunch = ReaderLaunch(
                            bookId: book.id,
                            savedPage: book.page,
                            totalPages: book.pages.count
                        )
                    } label: {
                        DownloadedBookRow(book: book)
                    }
                    .buttonStyle(.plain)
                }
                .onDelete { offsets in
                    offsets.map { books[$0].id }.forEach(downloads.remove)
                }
            }
            .inkamiCardRows()
        }
        .inkamiBackground()
        .navigationTitle(series.title)
        .navigationBarTitleDisplayMode(.inline)
        .overlay {
            if books.isEmpty {
                ContentUnavailableView("No Downloads", systemImage: "arrow.down.circle")
            }
        }
        .fullScreenCover(item: $readerLaunch) { launch in
            ReaderView(launch: launch)
                .environment(\.apiClient, client)
        }
    }
}

private struct DownloadedBookRow: View {
    let book: DownloadedBook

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
            if book.isRead {
                Image(systemName: "checkmark.circle.fill")
                    .foregroundStyle(.tint)
            } else if let page = book.page, page > 0 {
                ProgressView(value: Double(page), total: Double(max(book.pages.count, 1)))
                    .frame(width: 44)
            }
        }
        .contentShape(.rect)
    }

    private var subtitle: String {
        var parts: [String] = []
        // A real title hides the numbers, so show them below it.
        if let title = book.title, !title.isEmpty { parts.append(book.label) }
        if let page = book.page, page > 0, !book.isRead {
            parts.append(String(localized: "Page \(page) of \(book.pages.count)"))
        } else {
            parts.append(String(localized: "\(book.pages.count) pages"))
        }
        parts.append(book.bytes.formatted(.byteCount(style: .file)))
        return parts.joined(separator: " · ")
    }
}

/// Trailing indicator for a book's download.
struct DownloadStateIcon: View {
    let state: BookDownloadState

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

/// A downloaded series' cover, read from disk.
struct LocalCover: View {
    let seriesId: String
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
        .task(id: seriesId) {
            let url = downloads.coverURL(seriesId: seriesId)
            image = await Task.detached {
                (try? Data(contentsOf: url)).flatMap(UIImage.init(data:))?.preparingForDisplay()
            }.value
        }
    }
}
