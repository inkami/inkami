import Foundation
import Observation
import UIKit

nonisolated struct DownloadedBook: Codable, Identifiable, Hashable, BookLabelled {
    let id: String
    let seriesId: String
    let serverURL: String
    let kind: BookKind
    let volumeNumber: Double?
    let chapterStart: Double?
    let chapterEnd: Double?
    /// The server's position of the book within its series.
    let sortKey: Double?
    let title: String?
    /// Page file names in reading order, empty until the download finished.
    var pages: [String] = []
    var bytes: Int64 = 0
    var downloadedAt: Date?
    /// Last read page, 1-based like the server's progress.
    var page: Int?

    var displayTitle: String {
        if let title, !title.isEmpty { return title }
        return label
    }

    var isRead: Bool { !pages.isEmpty && (page ?? 0) >= pages.count }

    /// Same order as the server's book list.
    static func readingOrder(_ lhs: Self, _ rhs: Self) -> Bool {
        let l = lhs.sortKey ?? .infinity
        let r = rhs.sortKey ?? .infinity
        return l != r ? l < r : lhs.id < rhs.id
    }
}

nonisolated struct DownloadedSeries: Codable, Identifiable, Hashable {
    let id: String
    let serverURL: String
    var title: String
    var readingDirection: String?
    var contentRating: String?
}

/// What the book list shows for a book.
enum BookDownloadState: Equatable {
    case none
    case queued
    /// `progress` is nil until the size is known.
    case downloading(progress: Double?)
    case failed(message: String)
    case downloaded
}

/// Downloads books for offline reading and keeps track of them.
@Observable
final class DownloadStore {
    static let shared = DownloadStore()

    private(set) var seriesList: [String: DownloadedSeries] = [:]
    /// Finished downloads by book id
    private(set) var books: [String: DownloadedBook] = [:]
    private(set) var queue: [DownloadedBook] = []
    private var progress: [String: Double] = [:]
    private var failures: [String: String] = [:]
    private var pendingProgress: [String: Int] = [:]

    /// Books with a URLSession task (or one being created)
    private var running: Set<String> = []
    @ObservationIgnored private var retried: Set<String> = []
    @ObservationIgnored private var client: APIClient?
    @ObservationIgnored private var session: URLSession!
    @ObservationIgnored private let sessionDelegate = DownloadSessionDelegate()
    @ObservationIgnored var backgroundCompletionHandler: (() -> Void)?

    private static let maxConcurrent = 3
    private static let sessionIdentifier = "\(Bundle.main.bundleIdentifier ?? "org.inkami.app").downloads"

    nonisolated static let root: URL = {
        var url = URL.applicationSupportDirectory.appending(path: "Downloads", directoryHint: .isDirectory)
        try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
        // everything here can be downloaded again
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try? url.setResourceValues(values)
        return url
    }()

    nonisolated private static var indexURL: URL { root.appending(path: "index.json") }
    nonisolated private static var stagingURL: URL { root.appending(path: ".staging", directoryHint: .isDirectory) }

    private init() {
        load()

        sessionDelegate.onEvent = { [weak self] event in
            Task { @MainActor in self?.handle(event) }
        }
        let config = URLSessionConfiguration.background(withIdentifier: Self.sessionIdentifier)
        config.sessionSendsLaunchEvents = true
        config.httpAdditionalHeaders = ["User-Agent": APIClient.userAgent]
        config.httpMaximumConnectionsPerHost = Self.maxConcurrent
        session = URLSession(configuration: config, delegate: sessionDelegate, delegateQueue: nil)

        // reattach to downloads that kept running while the app wasn't
        session.getAllTasks { tasks in
            let ids = tasks.filter { $0.state == .running || $0.state == .suspended }.compactMap(\.taskDescription)
            Task { @MainActor in
                self.running.formUnion(ids.filter { id in self.queue.contains { $0.id == id } })
                self.startNext()
            }
        }
    }

    // MARK: - Queries

    func state(of bookId: String) -> BookDownloadState {
        if books[bookId] != nil { return .downloaded }
        guard queue.contains(where: { $0.id == bookId }) else { return .none }
        if let message = failures[bookId] { return .failed(message: message) }
        if running.contains(bookId) { return .downloading(progress: progress[bookId]) }
        return .queued
    }

    func downloadedSeries(on serverURL: URL) -> [DownloadedSeries] {
        let server = serverURL.absoluteString
        let ids = Set(books.values.filter { $0.serverURL == server }.map(\.seriesId))
        return ids.compactMap { seriesList[$0] }
            .sorted { $0.title.localizedStandardCompare($1.title) == .orderedAscending }
    }

    func downloadedBooks(of seriesId: String) -> [DownloadedBook] {
        books.values.filter { $0.seriesId == seriesId }.sorted(by: DownloadedBook.readingOrder)
    }

    func nextDownloadedBook(after bookId: String) -> DownloadedBook? {
        guard let book = books[bookId] else { return nil }
        let siblings = downloadedBooks(of: book.seriesId)
        guard let index = siblings.firstIndex(where: { $0.id == bookId }) else { return nil }
        return siblings.dropFirst(index + 1).first
    }

    func pageURL(bookId: String, index: Int) -> URL? {
        guard let book = books[bookId], book.pages.indices.contains(index) else { return nil }
        return Self.root.appending(path: bookId).appending(path: book.pages[index])
    }

    func coverURL(seriesId: String) -> URL {
        Self.root.appending(path: "covers").appending(path: seriesId)
    }

    var totalBytes: Int64 { books.values.reduce(0) { $0 + $1.bytes } }

    // MARK: - Downloading

    /// Called whenever the app has a working connection; resumes the queue and syncs progress.
    func attach(_ client: APIClient?) {
        self.client = client
        guard let client else { return }
        startNext()
        Task { await syncProgress(using: client) }
    }

    func download(_ books: [Book], of series: SeriesDetail, using client: APIClient) {
        let server = client.baseURL.absoluteString
        let new = books.filter { state(of: $0.id) == .none }
        guard !new.isEmpty else { return }

        seriesList[series.id] = DownloadedSeries(
            id: series.id,
            serverURL: server,
            title: series.name,
            readingDirection: seriesList[series.id]?.readingDirection,
            contentRating: series.contentRating
        )
        queue += new.map { book in
            DownloadedBook(
                id: book.id,
                seriesId: series.id,
                serverURL: server,
                kind: book.kind,
                volumeNumber: book.volumeNumber,
                chapterStart: book.chapterStart,
                chapterEnd: book.chapterEnd,
                sortKey: book.sortKey,
                title: book.title,
                page: book.page
            )
        }
        save()

        self.client = client
        startNext()
        Task { await saveCover(series, using: client) }
    }

    func retry(_ bookId: String) {
        failures[bookId] = nil
        retried.remove(bookId)
        startNext()
    }

    /// Cancels a queued download or deletes a finished one.
    func remove(_ bookId: String) {
        if queue.contains(where: { $0.id == bookId }) {
            queue.removeAll { $0.id == bookId }
            running.remove(bookId)
            progress[bookId] = nil
            failures[bookId] = nil
            session.getAllTasks { tasks in
                tasks.filter { $0.taskDescription == bookId }.forEach { $0.cancel() }
            }
        }
        if let book = books.removeValue(forKey: bookId) {
            try? FileManager.default.removeItem(at: Self.root.appending(path: book.id))
        }
        pendingProgress[bookId] = nil
        removeOrphanedSeries()
        save()
        startNext()
    }

    func removeSeries(_ seriesId: String) {
        let ids = queue.filter { $0.seriesId == seriesId }.map(\.id)
            + books.values.filter { $0.seriesId == seriesId }.map(\.id)
        ids.forEach(remove)
    }

    func removeAll() {
        (queue.map(\.id) + books.keys).forEach(remove)
    }

    private func startNext() {
        guard let client else { return }
        let server = client.baseURL.absoluteString
        for item in queue where running.count < Self.maxConcurrent {
            guard item.serverURL == server, !running.contains(item.id), failures[item.id] == nil else { continue }
            running.insert(item.id)
            Task { await start(item, using: client) }
        }
    }

    private func start(_ item: DownloadedBook, using client: APIClient) async {
        do {
            let request = try await client.authorizedRequest("books/\(item.id)/pages-archive")
            guard running.contains(item.id) else { return }
            let task = session.downloadTask(with: request)
            task.taskDescription = item.id
            task.resume()
        } catch {
            running.remove(item.id)
            failures[item.id] = error.localizedDescription
        }
    }

    private func handle(_ event: DownloadSessionDelegate.Event) {
        switch event {
        case .progress(let id, let fraction):
            if running.contains(id) { progress[id] = fraction }

        case .received(let id, let file):
            finish(id, archive: file)

        case .rejected(let id, let status, let message):
            running.remove(id)
            progress[id] = nil
            // the token may have expired while the task waited for a connection
            if status == 401, !retried.contains(id) {
                retried.insert(id)
            } else if queue.contains(where: { $0.id == id }) {
                failures[id] = message ?? HTTPURLResponse.localizedString(forStatusCode: status).capitalized
            }
            startNext()

        case .failed(let id, let message):
            running.remove(id)
            progress[id] = nil
            if queue.contains(where: { $0.id == id }) { failures[id] = message }
            startNext()

        case .finishedBackgroundEvents:
            backgroundCompletionHandler?()
            backgroundCompletionHandler = nil
        }
    }

    private func finish(_ id: String, archive: URL) {
        guard let item = queue.first(where: { $0.id == id }) else {
            try? FileManager.default.removeItem(at: archive)
            return
        }
        let directory = Self.root.appending(path: id, directoryHint: .isDirectory)

        Task {
            let result = await Task.detached(priority: .utility) { () -> Result<([String], Int64), Error> in
                defer { try? FileManager.default.removeItem(at: archive) }
                do {
                    try? FileManager.default.removeItem(at: directory)
                    let pages = try ZipExtractor.extract(archive, to: directory)
                    let bytes = pages.reduce(Int64(0)) { sum, name in
                        let size = try? directory.appending(path: name).resourceValues(forKeys: [.fileSizeKey]).fileSize
                        return sum + Int64(size ?? 0)
                    }
                    return .success((pages, bytes))
                } catch {
                    try? FileManager.default.removeItem(at: directory)
                    return .failure(error)
                }
            }.value

            running.remove(id)
            progress[id] = nil
            guard queue.contains(where: { $0.id == id }) else {
                try? FileManager.default.removeItem(at: directory)
                startNext()
                return
            }

            switch result {
            case .success(let (pages, bytes)) where !pages.isEmpty:
                var book = item
                book.pages = pages
                book.bytes = bytes
                book.downloadedAt = .now
                queue.removeAll { $0.id == id }
                books[id] = book
                retried.remove(id)
                save()
            case .success:
                failures[id] = String(localized: "The book has no pages.")
            case .failure(let error):
                failures[id] = error.localizedDescription
            }
            startNext()
        }
    }

    private func saveCover(_ series: SeriesDetail, using client: APIClient) async {
        guard let data = try? await client.data(series.coverPath) else { return }
        let url = coverURL(seriesId: series.id)
        try? FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        try? data.write(to: url)
    }

    private func removeOrphanedSeries() {
        let used = Set(queue.map(\.seriesId) + books.values.map(\.seriesId))
        for id in seriesList.keys where !used.contains(id) {
            seriesList[id] = nil
            try? FileManager.default.removeItem(at: coverURL(seriesId: id))
        }
    }

    // MARK: - Reading progress

    /// Remembers the page for offline reading, and for the server if it couldn't be reached.
    func recordProgress(bookId: String, page: Int, pendingSync: Bool) {
        if books[bookId] != nil { books[bookId]?.page = page }
        if pendingSync { pendingProgress[bookId] = page }
        save()
    }

    func setReadingDirection(_ direction: String, seriesId: String) {
        guard seriesList[seriesId] != nil, seriesList[seriesId]?.readingDirection != direction else { return }
        seriesList[seriesId]?.readingDirection = direction
        save()
    }

    private func syncProgress(using client: APIClient) async {
        for (bookId, page) in pendingProgress {
            do {
                try await client.request(
                    "PUT",
                    "reading/progress",
                    body: ProgressBody(bookId: bookId, page: page)
                )
                if pendingProgress[bookId] == page { pendingProgress[bookId] = nil }
            } catch {
                break
            }
        }
        save()
    }

    // MARK: - Persistence

    private struct Index: Codable {
        var series: [String: DownloadedSeries] = [:]
        var books: [String: DownloadedBook] = [:]
        var queue: [DownloadedBook] = []
        var pendingProgress: [String: Int] = [:]
    }

    private func load() {
        guard let data = try? Data(contentsOf: Self.indexURL) else { return }
        guard let index = try? JSONDecoder().decode(Index.self, from: data) else {
            // An index from an older app version; its downloads can't be used, so free the space.
            let files = try? FileManager.default.contentsOfDirectory(at: Self.root, includingPropertiesForKeys: nil)
            files?.forEach { try? FileManager.default.removeItem(at: $0) }
            return
        }
        seriesList = index.series
        books = index.books
        queue = index.queue
        pendingProgress = index.pendingProgress
    }

    private func save() {
        let index = Index(series: seriesList, books: books, queue: queue, pendingProgress: pendingProgress)
        guard let data = try? JSONEncoder().encode(index) else { return }
        try? data.write(to: Self.indexURL, options: .atomic)
    }

    nonisolated static func stagingFile(for bookId: String) -> URL {
        try? FileManager.default.createDirectory(at: stagingURL, withIntermediateDirectories: true)
        return stagingURL.appending(path: "\(bookId)-\(UUID().uuidString).zip")
    }
}

private struct ProgressBody: Encodable {
    let bookId: String
    let page: Int
}

/// Receives URLSession callbacks on its own queue and forwards them as events.
private nonisolated final class DownloadSessionDelegate: NSObject, URLSessionDownloadDelegate, @unchecked Sendable {
    enum Event: Sendable {
        case progress(id: String, fraction: Double?)
        case received(id: String, file: URL)
        case rejected(id: String, status: Int, message: String?)
        case failed(id: String, message: String)
        case finishedBackgroundEvents
    }

    var onEvent: (@Sendable (Event) -> Void)?

    func urlSession(
        _ session: URLSession,
        downloadTask: URLSessionDownloadTask,
        didWriteData bytesWritten: Int64,
        totalBytesWritten: Int64,
        totalBytesExpectedToWrite: Int64
    ) {
        guard let id = downloadTask.taskDescription else { return }
        var expected = totalBytesExpectedToWrite
        if expected <= 0,
           let header = (downloadTask.response as? HTTPURLResponse)?.value(forHTTPHeaderField: "X-Uncompressed-Size"),
           let size = Int64(header) {
            expected = size
        }
        let fraction = expected > 0 ? min(Double(totalBytesWritten) / Double(expected), 0.99) : nil
        onEvent?(.progress(id: id, fraction: fraction))
    }

    func urlSession(_ session: URLSession, downloadTask: URLSessionDownloadTask, didFinishDownloadingTo location: URL) {
        guard let id = downloadTask.taskDescription else { return }
        let status = (downloadTask.response as? HTTPURLResponse)?.statusCode ?? 0

        guard (200 ..< 300).contains(status) else {
            let body = try? Data(contentsOf: location)
            let message = body.flatMap { try? JSONDecoder().decode(ServerErrorBody.self, from: $0) }?.error
            onEvent?(.rejected(id: id, status: status, message: message))
            return
        }
        // the file is deleted as soon as this method returns
        let file = DownloadStore.stagingFile(for: id)
        do {
            try FileManager.default.moveItem(at: location, to: file)
            onEvent?(.received(id: id, file: file))
        } catch {
            onEvent?(.failed(id: id, message: error.localizedDescription))
        }
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        guard let error, let id = task.taskDescription else { return }
        if (error as? URLError)?.code == .cancelled { return }
        onEvent?(.failed(id: id, message: error.localizedDescription))
    }

    func urlSessionDidFinishEvents(forBackgroundURLSession session: URLSession) {
        onEvent?(.finishedBackgroundEvents)
    }
}
