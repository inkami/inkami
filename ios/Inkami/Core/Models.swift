import Foundation

/// Response of `GET /api/v1/about`, used to verify that a URL points to an Inkami server.
struct ServerInfo: Decodable, Hashable {
    let status: String
    let version: String?
    let name: String?
    let logoVersion: Int?
}

/// Token pair returned by `/api/v1/auth/login` and `/api/v1/auth/refresh` for `client: "app"`.
struct AuthTokens: Decodable {
    let accessToken: String
    let expiresIn: Int
    let refreshToken: String
    let refreshExpiresAt: String?
}

struct CurrentUser: Decodable, Identifiable {
    let id: Int
    let username: String
    let role: String

    var isAdmin: Bool { role == "admin" }
}

struct Series: Decodable, Identifiable, Hashable {
    let id: String
    let title: String
    let displayTitle: String?
    let coverVersion: Int?
    var contentRating: String?
    @FlexibleInt var bookCount: Int
    @FlexibleInt var volumeCount: Int
    @FlexibleInt var chapterCount: Int

    var countText: String {
        bookCountText(books: bookCount, volumes: volumeCount, chapters: chapterCount)
    }

    var name: String {
        if let displayTitle, !displayTitle.isEmpty { return displayTitle }
        return title
    }

    var coverPath: String {
        "series/\(id)/cover?v=\(coverVersion ?? 0)"
    }
}

struct SeriesPage: Decodable {
    let items: [Series]
    let total: Int
    let limit: Int
    let offset: Int
}

struct ContinueReadingItem: Decodable, Identifiable, BookLabelled {
    let seriesId: String
    let seriesContentRating: String?
    let bookId: String
    let bookTitle: String?
    let kind: BookKind
    let volumeNumber: Double?
    let chapterStart: Double?
    let chapterEnd: Double?
    let totalPages: Int?
    let page: Int?
    let progression: Double?

    var id: String { bookId }

    var coverPath: String { "books/\(bookId)/cover" }

    var progress: Double { progression ?? 0 }
}

/// Navigation value for the series detail page. `preview` fills the header while loading.
struct SeriesRoute: Hashable {
    let id: String
    var preview: Series?

    init(_ series: Series) {
        id = series.id
        preview = series
    }

    init(id: String) {
        self.id = id
    }
}

nonisolated struct Tag: Decodable, Identifiable, Hashable {
    let id: Int
    let name: String
    let color: String?
}

nonisolated struct SeriesDetail: Decodable, Identifiable {
    let id: String
    let title: String
    let displayTitle: String?
    let altTitle: String?
    let description: String?
    let author: String?
    let artist: String?
    let status: String?
    let type: SeriesType?
    let contentRating: String?
    let language: String?
    let coverVersion: Int?
    let bookCount: Int
    let volumeCount: Int
    let chapterCount: Int
    let tags: [Tag]?

    enum CodingKeys: String, CodingKey {
        case id, title, displayTitle, altTitle, description, author, artist, status, type
        case contentRating, language, coverVersion, bookCount, volumeCount, chapterCount
        case tags = "Tags"
    }

    var countText: String {
        bookCountText(books: bookCount, volumes: volumeCount, chapters: chapterCount)
    }

    var name: String {
        if let displayTitle, !displayTitle.isEmpty { return displayTitle }
        return title
    }

    var coverPath: String {
        "series/\(id)/cover?v=\(coverVersion ?? 0)"
    }
}

/// What kind of work a series is. Matches `SeriesType` in packages/shared.
nonisolated enum SeriesType: String, Decodable, Hashable {
    case manga, manhwa, manhua, novel, oel, other

    init(from decoder: Decoder) throws {
        let raw = try decoder.singleValueContainer().decode(String.self)
        self = SeriesType(rawValue: raw) ?? .other
    }

    var label: String {
        switch self {
        case .manga: String(localized: "Manga")
        case .manhwa: String(localized: "Manhwa")
        case .manhua: String(localized: "Manhua")
        case .novel: String(localized: "Light Novel")
        case .oel: String(localized: "OEL Manga")
        case .other: String(localized: "Other")
        }
    }
}

/// What part of the story a book covers. A book is always one file or folder on the server.
nonisolated enum BookKind: String, Codable, Hashable {
    case chapter, volume, oneshot, special

    init(from decoder: Decoder) throws {
        let raw = try decoder.singleValueContainer().decode(String.self)
        self = BookKind(rawValue: raw) ?? .special
    }
}

/// Anything that can be labelled like a book: "Volume 3", "Chapter 12", "Vol. 3 · Ch. 10–18".
nonisolated protocol BookLabelled {
    var kind: BookKind { get }
    var volumeNumber: Double? { get }
    var chapterStart: Double? { get }
    var chapterEnd: Double? { get }
}

nonisolated extension BookLabelled {
    /// Mirrors `describeBook` in packages/shared/src/bookLabel.ts.
    var label: String {
        let range = chapterEnd.flatMap { $0 != chapterStart ? $0 : nil }
        switch kind {
        case .oneshot:
            return String(localized: "Oneshot")
        case .special:
            if let volumeNumber { return String(localized: "Volume \(volumeNumber.formatted()) Special") }
            return String(localized: "Special")
        case .volume, .chapter:
            guard let chapterStart, kind == .chapter || volumeNumber == nil else {
                if let volumeNumber { return String(localized: "Volume \(volumeNumber.formatted())") }
                return String(localized: "Special")
            }
            let chapters = range.map { String(localized: "Ch. \(chapterStart.formatted())–\($0.formatted())") }
            if let volumeNumber {
                return String(localized: "Vol. \(volumeNumber.formatted())") + " · "
                    + (chapters ?? String(localized: "Ch. \(chapterStart.formatted())"))
            }
            if let range { return String(localized: "Chapters \(chapterStart.formatted())–\(range.formatted())") }
            return String(localized: "Chapter \(chapterStart.formatted())")
        }
    }
}

/// "2 volumes · 30 chapters"
nonisolated func bookCountText(books: Int, volumes: Int, chapters: Int) -> String {
    var parts: [String] = []
    if volumes > 0 {
        parts.append(volumes == 1 ? String(localized: "1 volume") : String(localized: "\(volumes) volumes"))
    }
    // Oneshots and specials only count as chapters when there's nothing else to count.
    let chapterCount = chapters > 0 ? chapters : (parts.isEmpty ? books : 0)
    if chapterCount > 0 {
        parts.append(chapterCount == 1 ? String(localized: "1 chapter") : String(localized: "\(chapterCount) chapters"))
    }
    return parts.isEmpty ? String(localized: "No chapters") : parts.joined(separator: " · ")
}

struct Book: Decodable, Identifiable, BookLabelled {
    let id: String
    let kind: BookKind
    let volumeNumber: Double?
    let chapterStart: Double?
    let chapterEnd: Double?
    let sortKey: Double?
    let title: String?
    @FlexibleInt var totalPages: Int
    /// Last page read, 1-based.
    @FlexibleInt var page: Int
    var progression: Double
    var completed: Bool

    var isRead: Bool { completed }

    var progress: Double { progression }

    var displayTitle: String {
        if let title, !title.isEmpty { return title }
        return label
    }
}

struct NextBook: Decodable, BookLabelled {
    let nextBookId: String
    let page: Int?
    let totalPages: Int?
    let kind: BookKind
    let volumeNumber: Double?
    let chapterStart: Double?
    let chapterEnd: Double?
    let title: String?
    let readBooks: Int
    let totalBooks: Int

    /// Matches the web: anything past the very beginning counts as continuing.
    var isContinuing: Bool {
        readBooks > 0 || (page ?? 0) > 0
    }
}

enum ReadingDirection: String, CaseIterable, Identifiable {
    case rtl, ltr, vertical

    var id: String { rawValue }

    var label: String {
        switch self {
        case .rtl: String(localized: "Right to Left")
        case .ltr: String(localized: "Left to Right")
        case .vertical: String(localized: "Vertical")
        }
    }

    var systemImage: String {
        switch self {
        case .rtl: "arrow.left"
        case .ltr: "arrow.right"
        case .vertical: "arrow.down"
        }
    }
}

struct ReaderData: Decodable {
    struct ReaderBook: Decodable, BookLabelled {
        let id: String
        let seriesId: String
        let kind: BookKind
        let volumeNumber: Double?
        let chapterStart: Double?
        let chapterEnd: Double?
        let title: String?
        @FlexibleInt var totalPages: Int
    }

    struct ReaderSeries: Decodable {
        let id: String
        let title: String
        let displayTitle: String?
        let readingDirection: String?

        var name: String {
            if let displayTitle, !displayTitle.isEmpty { return displayTitle }
            return title
        }
    }

    let book: ReaderBook
    let series: ReaderSeries
    let nextBookId: String?
}

/// Opens the reader at a book. `startPage` is a 0-based page index.
struct ReaderLaunch: Identifiable {
    let id = UUID()
    let bookId: String
    var startPage: Int = 0

    /// The server stores progress as a 1-based page number; a finished book starts over.
    init(bookId: String, savedPage: Int?, totalPages: Int?) {
        self.bookId = bookId
        let page = savedPage ?? 0
        if let totalPages, totalPages > 0, page >= totalPages {
            startPage = 0
        } else {
            startPage = max(page - 1, 0)
        }
    }
}

struct BookPage: Decodable {
    let items: [Book]
    let total: Int
}

enum SeriesSortField: String, CaseIterable, Identifiable {
    case title
    case lastUpdated = "last_updated"
    case bookCount
    case createdAt = "created_at"
    case latestBook = "latest_book"

    var id: String { rawValue }

    var label: String {
        switch self {
        case .title: String(localized: "Title")
        case .lastUpdated: String(localized: "Last updated")
        case .bookCount: String(localized: "Length")
        case .createdAt: String(localized: "Date added")
        case .latestBook: String(localized: "Latest book")
        }
    }
}

enum SortOrder: String, Codable, CaseIterable, Identifiable {
    case asc, desc

    var id: String { rawValue }

    var label: String {
        switch self {
        case .asc: String(localized: "Ascending")
        case .desc: String(localized: "Descending")
        }
    }
}

/// Decodes integers that the server may send either as a number or as a string
/// (SQLite aggregates are not always typed consistently).
@propertyWrapper
struct FlexibleInt: Decodable, Hashable {
    var wrappedValue: Int

    init(wrappedValue: Int) {
        self.wrappedValue = wrappedValue
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.singleValueContainer()
        if let int = try? container.decode(Int.self) {
            wrappedValue = int
        } else if let string = try? container.decode(String.self), let int = Int(string) {
            wrappedValue = int
        } else {
            wrappedValue = 0
        }
    }
}

extension KeyedDecodingContainer {
    func decode(_ type: FlexibleInt.Type, forKey key: Key) throws -> FlexibleInt {
        try decodeIfPresent(type, forKey: key) ?? FlexibleInt(wrappedValue: 0)
    }
}

extension Date {
    /// Parses timestamps from the API, e.g. `2026-10-15T20:31:18.850Z`.
    init?(serverString: String) {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        guard let date = formatter.date(from: serverString) ?? ISO8601DateFormatter().date(from: serverString)
        else { return nil }
        self = date
    }
}
