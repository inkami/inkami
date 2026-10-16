import Foundation
import Observation

@Observable
final class MangaDetailModel {
    let mangaId: String

    private(set) var manga: MangaDetail?
    private(set) var chapters: [Chapter] = []
    private(set) var chapterTotal = 0
    private(set) var isInReadingList = false
    private(set) var nextChapter: NextChapter?
    private(set) var isUpdatingReadingList = false
    private(set) var isLoadingMoreChapters = false
    private(set) var error: Error?
    private(set) var actionError: String?

    private static let chapterPageSize = 100

    var canLoadMoreChapters: Bool { chapters.count < chapterTotal }

    var volumeGroups: [VolumeGroup]? {
        guard Set(chapters.compactMap(\.volumeNumber)).count > 1 else { return nil }

        var groups: [VolumeGroup] = []
        for chapter in chapters {
            if let index = groups.firstIndex(where: { $0.volume == chapter.volumeNumber }) {
                groups[index].chapters.append(chapter)
            } else {
                groups.append(VolumeGroup(volume: chapter.volumeNumber, chapters: [chapter]))
            }
        }
        return groups.sorted { ($0.volume ?? .infinity) < ($1.volume ?? .infinity) }
    }

    init(mangaId: String) {
        self.mangaId = mangaId
    }

    func load(using client: APIClient) async {
        async let mangaTask: MangaDetail = client.get("mangas/\(mangaId)")
        async let chaptersTask = fetchChapters(client: client, offset: 0)
        async let readingListTask: [Manga] = client.get("readinglists")

        do {
            manga = try await mangaTask
            error = nil
        } catch {
            if !Task.isCancelled { self.error = error }
        }
        if let page = try? await chaptersTask {
            chapters = page.items
            chapterTotal = page.total
        }
        if let readingList = try? await readingListTask {
            isInReadingList = readingList.contains { $0.id == mangaId }
        }
        await loadNextChapter(using: client)
    }

    /// The server answers 404 when every chapter is read.
    func loadNextChapter(using client: APIClient) async {
        nextChapter = try? await client.get("reading/nextChapter/\(mangaId)")
    }

    func loadMoreChaptersIfNeeded(after chapter: Chapter, using client: APIClient) async {
        guard chapter.id == chapters.last?.id, canLoadMoreChapters, !isLoadingMoreChapters else { return }
        isLoadingMoreChapters = true
        defer { isLoadingMoreChapters = false }

        guard let page = try? await fetchChapters(client: client, offset: chapters.count) else { return }
        let known = Set(chapters.map(\.id))
        chapters += page.items.filter { !known.contains($0.id) }
        chapterTotal = page.total
    }

    func loadAllChapters(using client: APIClient) async {
        while canLoadMoreChapters {
            guard let page = try? await fetchChapters(client: client, offset: chapters.count),
                  !page.items.isEmpty
            else { return }
            let known = Set(chapters.map(\.id))
            chapters += page.items.filter { !known.contains($0.id) }
            chapterTotal = page.total
        }
    }

    func toggleReadingList(using client: APIClient) async {
        isUpdatingReadingList = true
        defer { isUpdatingReadingList = false }

        let adding = !isInReadingList
        do {
            try await client.request(adding ? "POST" : "DELETE", "readinglists/\(mangaId)")
            isInReadingList = adding
        } catch {
            actionError = error.localizedDescription
        }
    }

    func setRead(_ read: Bool, chapter: Chapter, using client: APIClient) async {
        guard let index = chapters.firstIndex(where: { $0.id == chapter.id }) else { return }
        let page = read ? chapter.totalPages : 0
        let previous = chapters[index].currentPage
        chapters[index].currentPage = page

        do {
            try await client.request(
                "PUT",
                "reading/chapterProgress",
                body: ChapterProgressBody(chapterId: chapter.id, currentPage: page)
            )
            await loadNextChapter(using: client)
        } catch {
            chapters[index].currentPage = previous
            actionError = error.localizedDescription
        }
    }

    func clearActionError() {
        actionError = nil
    }

    private func fetchChapters(client: APIClient, offset: Int) async throws -> ChapterPage {
        try await client.get("mangas/\(mangaId)/chapters", query: [
            URLQueryItem(name: "limit", value: String(Self.chapterPageSize)),
            URLQueryItem(name: "offset", value: String(offset)),
        ])
    }
}

struct VolumeGroup: Identifiable {
    let volume: Double?
    var chapters: [Chapter]

    var id: String { volume.map { "\($0)" } ?? "none" }
}

private struct ChapterProgressBody: Encodable {
    let chapterId: String
    let currentPage: Int
}
