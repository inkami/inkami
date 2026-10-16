import Foundation
import Observation

@Observable
final class ReaderModel {
    private(set) var chapterId: String
    private(set) var data: ReaderData?
    private(set) var error: Error?
    private(set) var startPage: Int

    var position: Int?
    var isZoomed = false
    var direction: ReadingDirection = .rtl {
        didSet {
            guard let mangaId = data?.manga.id else { return }
            UserDefaults.standard.set(direction.rawValue, forKey: "readingDirection.\(mangaId)")
        }
    }

    let images = PageImageStore()

    private var lastSavedPage: Int?
    private var saveTask: Task<Void, Never>?

    var pageCount: Int { data?.chapter.totalPages ?? 0 }

    var currentPage: Int {
        min(max(position ?? startPage, 0), max(pageCount - 1, 0))
    }

    var isAtEnd: Bool { position == pageCount }

    init(launch: ReaderLaunch) {
        chapterId = launch.chapterId
        startPage = launch.startPage
    }

    func load(using client: APIClient) async {
        do {
            let data: ReaderData = try await client.get("chapters/\(chapterId)/readerdata")
            let stored = UserDefaults.standard.string(forKey: "readingDirection.\(data.manga.id)")
            direction = ReadingDirection(rawValue: stored ?? data.manga.readingDirection ?? "") ?? .rtl
            startPage = min(startPage, max(data.chapter.totalPages - 1, 0))
            lastSavedPage = nil
            self.data = data
            position = startPage
            error = nil
            pageChanged(using: client)
        } catch {
            self.error = error
        }
    }

    func openNextChapter(using client: APIClient) async {
        guard let next = data?.nextChapterId else { return }
        await saveProgress(using: client)
        chapterId = next
        startPage = 0
        data = nil
        position = nil
        await load(using: client)
    }

    func pageChanged(using client: APIClient) {
        guard pageCount > 0 else { return }
        let page = currentPage
        images.prefetch(
            chapterId: chapterId,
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
    func saveProgress(using client: APIClient) async {
        guard pageCount > 0 else { return }
        let page = currentPage + 1
        guard page != lastSavedPage else { return }
        do {
            try await client.request(
                "PUT",
                "reading/chapterProgress",
                body: ProgressBody(chapterId: chapterId, currentPage: page)
            )
            lastSavedPage = page
        } catch {
            // retried on the next page change or when closing
        }
    }
}

private struct ProgressBody: Encodable {
    let chapterId: String
    let currentPage: Int
}
