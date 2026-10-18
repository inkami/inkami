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

struct Manga: Decodable, Identifiable, Hashable {
    let id: String
    let title: String
    let displayTitle: String?
    let coverVersion: Int?
    var contentRating: String?
    @FlexibleInt var chapterCount: Int

    var name: String {
        if let displayTitle, !displayTitle.isEmpty { return displayTitle }
        return title
    }

    var coverPath: String {
        "mangas/\(id)/cover?v=\(coverVersion ?? 0)"
    }
}

struct MangaPage: Decodable {
    let items: [Manga]
    let total: Int
    let limit: Int
    let offset: Int
}

struct ContinueReadingItem: Decodable, Identifiable {
    let mangaId: String
    let mangaContentRating: String?
    let chapterId: String
    let chapterTitle: String?
    let chapterNumber: Double?
    let totalPages: Int?
    let currentPage: Int?

    var id: String { chapterId }

    var coverPath: String { "chapters/\(chapterId)/cover" }

    var progress: Double {
        guard let totalPages, totalPages > 0, let currentPage else { return 0 }
        return min(1, Double(currentPage) / Double(totalPages))
    }
}

/// Navigation value for the manga detail page. `preview` fills the header while loading.
struct MangaRoute: Hashable {
    let id: String
    var preview: Manga?

    init(_ manga: Manga) {
        id = manga.id
        preview = manga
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

nonisolated struct MangaDetail: Decodable, Identifiable {
    let id: String
    let title: String
    let displayTitle: String?
    let altTitle: String?
    let description: String?
    let author: String?
    let artist: String?
    let status: String?
    let contentRating: String?
    let language: String?
    let coverVersion: Int?
    let chapterCount: Int
    let tags: [Tag]?

    enum CodingKeys: String, CodingKey {
        case id, title, displayTitle, altTitle, description, author, artist, status
        case contentRating, language, coverVersion, chapterCount
        case tags = "Tags"
    }

    var name: String {
        if let displayTitle, !displayTitle.isEmpty { return displayTitle }
        return title
    }

    var coverPath: String {
        "mangas/\(id)/cover?v=\(coverVersion ?? 0)"
    }
}

struct Chapter: Decodable, Identifiable {
    let id: String
    let volumeNumber: Double?
    let chapterNumber: Double?
    let title: String?
    @FlexibleInt var totalPages: Int
    @FlexibleInt var currentPage: Int

    var isRead: Bool { totalPages > 0 && currentPage >= totalPages }

    var progress: Double {
        guard totalPages > 0 else { return 0 }
        return min(1, Double(currentPage) / Double(totalPages))
    }
}

struct NextChapter: Decodable {
    let nextChapterId: String
    let currentPage: Int?
    let totalPages: Int?
    let chapterNumber: Double?

    /// Matches the web: anything past the very beginning counts as continuing.
    var isContinuing: Bool {
        (chapterNumber ?? 0) > 1 || (currentPage ?? 0) > 0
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
    struct ReaderChapter: Decodable {
        let id: String
        let mangaId: String
        let volumeNumber: Double?
        let chapterNumber: Double?
        let title: String?
        @FlexibleInt var totalPages: Int
    }

    struct ReaderManga: Decodable {
        let id: String
        let title: String
        let displayTitle: String?
        let readingDirection: String?

        var name: String {
            if let displayTitle, !displayTitle.isEmpty { return displayTitle }
            return title
        }
    }

    let chapter: ReaderChapter
    let manga: ReaderManga
    let nextChapterId: String?
}

/// Opens the reader at a chapter. `startPage` is a 0-based page index.
struct ReaderLaunch: Identifiable {
    let id = UUID()
    let chapterId: String
    var startPage: Int = 0

    /// The server stores progress as a 1-based page number; a finished chapter starts over.
    init(chapterId: String, savedPage: Int?, totalPages: Int?) {
        self.chapterId = chapterId
        let page = savedPage ?? 0
        if let totalPages, totalPages > 0, page >= totalPages {
            startPage = 0
        } else {
            startPage = max(page - 1, 0)
        }
    }
}

struct ChapterPage: Decodable {
    let items: [Chapter]
    let total: Int
}

enum MangaSortField: String, CaseIterable, Identifiable {
    case title
    case lastUpdated = "last_updated"
    case chapterCount

    var id: String { rawValue }

    var label: String {
        switch self {
        case .title: String(localized: "Title")
        case .lastUpdated: String(localized: "Last updated")
        case .chapterCount: String(localized: "Chapter count")
        }
    }
}

enum SortOrder: String, CaseIterable, Identifiable {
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
