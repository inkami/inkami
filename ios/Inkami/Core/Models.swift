import Foundation

/// Response of `GET /api/v1/about`, used to verify that a URL points to an Inkami server.
struct ServerInfo: Decodable {
    let status: String
    let version: String?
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
