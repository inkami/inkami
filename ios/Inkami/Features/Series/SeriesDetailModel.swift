import Foundation
import Observation

@Observable
final class SeriesDetailModel {
    let seriesId: String

    private(set) var series: SeriesDetail?
    private(set) var books: [Book] = []
    private(set) var bookTotal = 0
    private(set) var isInReadingList = false
    private(set) var nextBook: NextBook?
    private(set) var isUpdatingReadingList = false
    private(set) var isLoadingMoreBooks = false
    private(set) var error: Error?
    private(set) var actionError: String?

    private static let bookPageSize = 100

    var canLoadMoreBooks: Bool { books.count < bookTotal }

    /// Books split into a group per volume, loose chapters and specials, in the server's order.
    /// Nil when headers wouldn't help: a single group, or only groups of one book.
    var bookGroups: [BookGroup]? {
        var groups: [BookGroup] = []
        for book in books {
            let section: BookGroup.Section =
                if let volume = book.volumeNumber { .volume(volume) }
                else if book.kind == .chapter { .chapters }
                else { .specials }
            if groups.last?.section == section {
                groups[groups.count - 1].books.append(book)
            } else {
                groups.append(BookGroup(section: section, books: [book]))
            }
        }
        guard groups.count > 1, groups.contains(where: { $0.books.count > 1 }) else { return nil }
        return groups
    }

    init(seriesId: String) {
        self.seriesId = seriesId
    }

    func load(using client: APIClient) async {
        async let seriesTask: SeriesDetail = client.get("series/\(seriesId)")
        async let booksTask = fetchBooks(client: client, offset: 0)
        async let readingListTask: [Series] = client.get("readinglists")

        do {
            series = try await seriesTask
            error = nil
        } catch {
            if !Task.isCancelled { self.error = error }
        }
        if let page = try? await booksTask {
            books = page.items
            bookTotal = page.total
        }
        if let readingList = try? await readingListTask {
            isInReadingList = readingList.contains { $0.id == seriesId }
        }
        await loadNextBook(using: client)
    }

    /// The server answers 404 when the series has no books.
    func loadNextBook(using client: APIClient) async {
        nextBook = try? await client.get("reading/next/\(seriesId)")
    }

    func loadMoreBooksIfNeeded(after book: Book, using client: APIClient) async {
        guard book.id == books.last?.id, canLoadMoreBooks, !isLoadingMoreBooks else { return }
        isLoadingMoreBooks = true
        defer { isLoadingMoreBooks = false }

        guard let page = try? await fetchBooks(client: client, offset: books.count) else { return }
        let known = Set(books.map(\.id))
        books += page.items.filter { !known.contains($0.id) }
        bookTotal = page.total
    }

    func loadAllBooks(using client: APIClient) async {
        while canLoadMoreBooks {
            guard let page = try? await fetchBooks(client: client, offset: books.count),
                  !page.items.isEmpty
            else { return }
            let known = Set(books.map(\.id))
            books += page.items.filter { !known.contains($0.id) }
            bookTotal = page.total
        }
    }

    func toggleReadingList(using client: APIClient) async {
        isUpdatingReadingList = true
        defer { isUpdatingReadingList = false }

        let adding = !isInReadingList
        do {
            try await client.request(adding ? "POST" : "DELETE", "readinglists/\(seriesId)")
            isInReadingList = adding
        } catch {
            actionError = error.localizedDescription
        }
    }

    func setRead(_ read: Bool, book: Book, using client: APIClient) async {
        guard let index = books.firstIndex(where: { $0.id == book.id }) else { return }
        let previous = books[index]
        books[index].page = read ? book.totalPages : 0
        books[index].progression = read ? 1 : 0
        books[index].completed = read

        do {
            try await client.request(
                "PUT",
                "reading/progress",
                body: ProgressBody(bookId: book.id, page: books[index].page, completed: read)
            )
            await loadNextBook(using: client)
        } catch {
            books[index] = previous
            actionError = error.localizedDescription
        }
    }

    func clearActionError() {
        actionError = nil
    }

    private func fetchBooks(client: APIClient, offset: Int) async throws -> BookPage {
        try await client.get("series/\(seriesId)/books", query: [
            URLQueryItem(name: "limit", value: String(Self.bookPageSize)),
            URLQueryItem(name: "offset", value: String(offset)),
        ])
    }
}

struct BookGroup: Identifiable {
    enum Section: Hashable {
        case volume(Double)
        case chapters
        case specials
    }

    let section: Section
    var books: [Book]

    var id: String { "\(section)-\(books.first?.id ?? "")" }

    var title: String {
        switch section {
        case .volume(let volume): String(localized: "Volume \(volume.formatted())")
        case .chapters: String(localized: "Chapters")
        case .specials: String(localized: "Specials")
        }
    }
}

private struct ProgressBody: Encodable {
    let bookId: String
    let page: Int
    let completed: Bool
}
