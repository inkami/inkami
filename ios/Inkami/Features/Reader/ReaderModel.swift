import Foundation
import Observation

@Observable
final class ReaderModel {
    private(set) var bookId: String
    private(set) var data: ReaderData?
    private(set) var error: Error?
    private(set) var startPage: Int

    var position: Int?
    var isZoomed = false
    var direction: ReadingDirection = .rtl {
        didSet {
            guard let seriesId = data?.series.id else { return }
            UserDefaults.standard.set(direction.rawValue, forKey: "readingDirection.\(seriesId)")
        }
    }

    let images = PageImageStore()

    private var lastSavedPage: Int?
    private var saveTask: Task<Void, Never>?
    #if os(iOS)
    private var downloads: DownloadStore { .shared }
    #endif

    var pageCount: Int { data?.book.totalPages ?? 0 }

    var currentPage: Int {
        min(max(position ?? startPage, 0), max(pageCount - 1, 0))
    }

    var isAtEnd: Bool { position == pageCount }

    init(launch: ReaderLaunch) {
        bookId = launch.bookId
        startPage = launch.startPage
    }

    func load(using client: APIClient?) async {
        do {
            let data = try await fetchReaderData(using: client)
            let stored = UserDefaults.standard.string(forKey: "readingDirection.\(data.series.id)")
            direction = ReadingDirection(rawValue: stored ?? data.series.readingDirection ?? "") ?? .rtl
            #if os(iOS)
            if let readingDirection = data.series.readingDirection {
                downloads.setReadingDirection(readingDirection, seriesId: data.series.id)
            }
            #endif
            startPage = min(startPage, max(data.book.totalPages - 1, 0))
            lastSavedPage = nil
            self.data = data
            position = startPage
            error = nil
            pageChanged(using: client)
        } catch {
            self.error = error
        }
    }

    private func fetchReaderData(using client: APIClient?) async throws -> ReaderData {
        #if !os(iOS)
        // Apple TV and Mac have no downloads
        guard let client else { throw ReaderError.notDownloaded }
        return try await client.get("books/\(bookId)/readerdata")
        #else
        let local = downloads.books[bookId]
        guard let client else {
            guard let local else { throw ReaderError.notDownloaded }
            return offlineData(local)
        }
        do {
            return try await client.get("books/\(bookId)/readerdata")
        } catch let error as URLError where local != nil && error.code != .cancelled {
            return offlineData(local!)
        }
        #endif
    }

    #if os(iOS)
    private func offlineData(_ book: DownloadedBook) -> ReaderData {
        let series = downloads.seriesList[book.seriesId]
        return ReaderData(
            book: .init(
                id: book.id,
                seriesId: book.seriesId,
                kind: book.kind,
                volumeNumber: book.volumeNumber,
                chapterStart: book.chapterStart,
                chapterEnd: book.chapterEnd,
                title: book.title,
                totalPages: book.pages.count
            ),
            series: .init(
                id: book.seriesId,
                title: series?.title ?? "",
                displayTitle: nil,
                readingDirection: series?.readingDirection
            ),
            nextBookId: downloads.nextDownloadedBook(after: book.id)?.id
        )
    }
    #endif

    func openNextBook(using client: APIClient?) async {
        guard let next = data?.nextBookId else { return }
        await saveProgress(using: client)
        bookId = next
        startPage = 0
        data = nil
        position = nil
        await load(using: client)
    }

    func pageChanged(using client: APIClient?) {
        guard pageCount > 0 else { return }
        let page = currentPage
        images.prefetch(
            bookId: bookId,
            pages: [page, page + 1, page + 2, page + 3, page - 1].filter { $0 >= 0 && $0 < pageCount },
            using: client
        )

        saveTask?.cancel()
        let isLastPage = page == pageCount - 1
        saveTask = Task {
            if !isLastPage {
                try? await Task.sleep(for: .seconds(2))
                guard !Task.isCancelled else { return }
            }
            await saveProgress(using: client)
        }
    }

    /// Saves current page as a 1-based page number
    func saveProgress(using client: APIClient?) async {
        guard pageCount > 0 else { return }
        let page = currentPage + 1
        guard page != lastSavedPage else { return }

        var synced = false
        if let client {
            do {
                try await client.request(
                    "PUT",
                    "reading/progress",
                    body: ProgressBody(bookId: bookId, page: page)
                )
                synced = true
            } catch {
                // retried on the next page change or when closing
            }
        }
        #if !os(iOS)
        let isDownloaded = false
        #else
        let isDownloaded = downloads.books[bookId] != nil
        if isDownloaded {
            downloads.recordProgress(bookId: bookId, page: page, pendingSync: !synced)
        }
        #endif
        if synced || isDownloaded { lastSavedPage = page }
    }
}

enum ReaderError: LocalizedError {
    case notDownloaded

    var errorDescription: String? {
        String(localized: "This book isn't downloaded.")
    }
}

private struct ProgressBody: Encodable {
    let bookId: String
    let page: Int
}
