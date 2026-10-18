import Foundation
import Observation
import UIKit

nonisolated struct DownloadedChapter: Codable, Identifiable, Hashable {
    let id: String
    let mangaId: String
    let serverURL: String
    let volumeNumber: Double?
    let chapterNumber: Double?
    let title: String?
    /// Page file names in reading order, empty until the download finished.
    var pages: [String] = []
    var bytes: Int64 = 0
    var downloadedAt: Date?
    /// Last read page, 1-based like the server's progress.
    var currentPage: Int?

    var displayTitle: String {
        if let title, !title.isEmpty { return title }
        if let chapterNumber { return String(localized: "Chapter \(chapterNumber.formatted())") }
        return String(localized: "Untitled chapter")
    }

    var isRead: Bool { !pages.isEmpty && (currentPage ?? 0) >= pages.count }

    /// Volume, then chapter number, like the server's chapter list.
    static func readingOrder(_ lhs: Self, _ rhs: Self) -> Bool {
        let l = (lhs.volumeNumber ?? .infinity, lhs.chapterNumber ?? .infinity)
        let r = (rhs.volumeNumber ?? .infinity, rhs.chapterNumber ?? .infinity)
        return l != r ? l < r : lhs.id < rhs.id
    }
}

nonisolated struct DownloadedManga: Codable, Identifiable, Hashable {
    let id: String
    let serverURL: String
    var title: String
    var readingDirection: String?
    var contentRating: String?
}

/// What the chapter list shows for a chapter.
enum ChapterDownloadState: Equatable {
    case none
    case queued
    /// `progress` is nil until the size is known.
    case downloading(progress: Double?)
    case failed(message: String)
    case downloaded
}

/// Downloads chapters for offline reading and keeps track of them.
@Observable
final class DownloadStore {
    static let shared = DownloadStore()

    private(set) var mangas: [String: DownloadedManga] = [:]
    /// Finished downloads by chapter id
    private(set) var chapters: [String: DownloadedChapter] = [:]
    private(set) var queue: [DownloadedChapter] = []
    private var progress: [String: Double] = [:]
    private var failures: [String: String] = [:]
    private var pendingProgress: [String: Int] = [:]

    /// Chapters with a URLSession task (or one being created)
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

    func state(of chapterId: String) -> ChapterDownloadState {
        if chapters[chapterId] != nil { return .downloaded }
        guard queue.contains(where: { $0.id == chapterId }) else { return .none }
        if let message = failures[chapterId] { return .failed(message: message) }
        if running.contains(chapterId) { return .downloading(progress: progress[chapterId]) }
        return .queued
    }

    func downloadedMangas(on serverURL: URL) -> [DownloadedManga] {
        let server = serverURL.absoluteString
        let ids = Set(chapters.values.filter { $0.serverURL == server }.map(\.mangaId))
        return ids.compactMap { mangas[$0] }
            .sorted { $0.title.localizedStandardCompare($1.title) == .orderedAscending }
    }

    func downloadedChapters(of mangaId: String) -> [DownloadedChapter] {
        chapters.values.filter { $0.mangaId == mangaId }.sorted(by: DownloadedChapter.readingOrder)
    }

    func nextDownloadedChapter(after chapterId: String) -> DownloadedChapter? {
        guard let chapter = chapters[chapterId] else { return nil }
        let siblings = downloadedChapters(of: chapter.mangaId)
        guard let index = siblings.firstIndex(where: { $0.id == chapterId }) else { return nil }
        return siblings.dropFirst(index + 1).first
    }

    func pageURL(chapterId: String, index: Int) -> URL? {
        guard let chapter = chapters[chapterId], chapter.pages.indices.contains(index) else { return nil }
        return Self.root.appending(path: chapterId).appending(path: chapter.pages[index])
    }

    func coverURL(mangaId: String) -> URL {
        Self.root.appending(path: "covers").appending(path: mangaId)
    }

    var totalBytes: Int64 { chapters.values.reduce(0) { $0 + $1.bytes } }

    // MARK: - Downloading

    /// Called whenever the app has a working connection; resumes the queue and syncs progress.
    func attach(_ client: APIClient?) {
        self.client = client
        guard let client else { return }
        startNext()
        Task { await syncProgress(using: client) }
    }

    func download(_ chapters: [Chapter], of manga: MangaDetail, using client: APIClient) {
        let server = client.baseURL.absoluteString
        let new = chapters.filter { state(of: $0.id) == .none }
        guard !new.isEmpty else { return }

        mangas[manga.id] = DownloadedManga(
            id: manga.id,
            serverURL: server,
            title: manga.name,
            readingDirection: mangas[manga.id]?.readingDirection,
            contentRating: manga.contentRating
        )
        queue += new.map { chapter in
            DownloadedChapter(
                id: chapter.id,
                mangaId: manga.id,
                serverURL: server,
                volumeNumber: chapter.volumeNumber,
                chapterNumber: chapter.chapterNumber,
                title: chapter.title,
                currentPage: chapter.currentPage
            )
        }
        save()

        self.client = client
        startNext()
        Task { await saveCover(manga, using: client) }
    }

    func retry(_ chapterId: String) {
        failures[chapterId] = nil
        retried.remove(chapterId)
        startNext()
    }

    /// Cancels a queued download or deletes a finished one.
    func remove(_ chapterId: String) {
        if queue.contains(where: { $0.id == chapterId }) {
            queue.removeAll { $0.id == chapterId }
            running.remove(chapterId)
            progress[chapterId] = nil
            failures[chapterId] = nil
            session.getAllTasks { tasks in
                tasks.filter { $0.taskDescription == chapterId }.forEach { $0.cancel() }
            }
        }
        if let chapter = chapters.removeValue(forKey: chapterId) {
            try? FileManager.default.removeItem(at: Self.root.appending(path: chapter.id))
        }
        pendingProgress[chapterId] = nil
        removeOrphanedMangas()
        save()
        startNext()
    }

    func removeManga(_ mangaId: String) {
        let ids = queue.filter { $0.mangaId == mangaId }.map(\.id)
            + chapters.values.filter { $0.mangaId == mangaId }.map(\.id)
        ids.forEach(remove)
    }

    func removeAll() {
        (queue.map(\.id) + chapters.keys).forEach(remove)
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

    private func start(_ item: DownloadedChapter, using client: APIClient) async {
        do {
            let request = try await client.authorizedRequest("chapters/\(item.id)/pages-archive")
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
                var chapter = item
                chapter.pages = pages
                chapter.bytes = bytes
                chapter.downloadedAt = .now
                queue.removeAll { $0.id == id }
                chapters[id] = chapter
                retried.remove(id)
                save()
            case .success:
                failures[id] = String(localized: "The chapter has no pages.")
            case .failure(let error):
                failures[id] = error.localizedDescription
            }
            startNext()
        }
    }

    private func saveCover(_ manga: MangaDetail, using client: APIClient) async {
        guard let data = try? await client.data(manga.coverPath) else { return }
        let url = coverURL(mangaId: manga.id)
        try? FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        try? data.write(to: url)
    }

    private func removeOrphanedMangas() {
        let used = Set(queue.map(\.mangaId) + chapters.values.map(\.mangaId))
        for id in mangas.keys where !used.contains(id) {
            mangas[id] = nil
            try? FileManager.default.removeItem(at: coverURL(mangaId: id))
        }
    }

    // MARK: - Reading progress

    /// Remembers the page for offline reading, and for the server if it couldn't be reached.
    func recordProgress(chapterId: String, page: Int, pendingSync: Bool) {
        if chapters[chapterId] != nil { chapters[chapterId]?.currentPage = page }
        if pendingSync { pendingProgress[chapterId] = page }
        save()
    }

    func setReadingDirection(_ direction: String, mangaId: String) {
        guard mangas[mangaId] != nil, mangas[mangaId]?.readingDirection != direction else { return }
        mangas[mangaId]?.readingDirection = direction
        save()
    }

    private func syncProgress(using client: APIClient) async {
        for (chapterId, page) in pendingProgress {
            do {
                try await client.request(
                    "PUT",
                    "reading/chapterProgress",
                    body: ProgressBody(chapterId: chapterId, currentPage: page)
                )
                if pendingProgress[chapterId] == page { pendingProgress[chapterId] = nil }
            } catch {
                break
            }
        }
        save()
    }

    // MARK: - Persistence

    private struct Index: Codable {
        var mangas: [String: DownloadedManga] = [:]
        var chapters: [String: DownloadedChapter] = [:]
        var queue: [DownloadedChapter] = []
        var pendingProgress: [String: Int] = [:]
    }

    private func load() {
        guard let data = try? Data(contentsOf: Self.indexURL),
              let index = try? JSONDecoder().decode(Index.self, from: data)
        else { return }
        mangas = index.mangas
        chapters = index.chapters
        queue = index.queue
        pendingProgress = index.pendingProgress
    }

    private func save() {
        let index = Index(mangas: mangas, chapters: chapters, queue: queue, pendingProgress: pendingProgress)
        guard let data = try? JSONEncoder().encode(index) else { return }
        try? data.write(to: Self.indexURL, options: .atomic)
    }

    nonisolated static func stagingFile(for chapterId: String) -> URL {
        try? FileManager.default.createDirectory(at: stagingURL, withIntermediateDirectories: true)
        return stagingURL.appending(path: "\(chapterId)-\(UUID().uuidString).zip")
    }
}

private struct ProgressBody: Encodable {
    let chapterId: String
    let currentPage: Int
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
