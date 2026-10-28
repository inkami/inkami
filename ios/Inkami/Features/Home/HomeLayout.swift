import Foundation

nonisolated enum HomeRowKind: String, Decodable, Hashable {
    case featured
    case continueReading = "continue_reading"
    case readingList = "reading_list"
    case newForYou = "new_for_you"
    case recentlyUpdated = "recently_updated"
    case popular
    case recentlyAdded = "recently_added"
    case startNew = "start_new"
    case topTags = "top_tags"
    case type, shelf, custom, discover
    case unknown

    init(from decoder: Decoder) throws {
        let raw = try decoder.singleValueContainer().decode(String.self)
        self = HomeRowKind(rawValue: raw) ?? .unknown
    }

    var systemImage: String {
        switch self {
        case .featured: "star"
        case .continueReading: "book"
        case .readingList: "bookmark"
        case .newForYou: "bell.badge"
        case .recentlyUpdated: "clock"
        case .popular: "flame"
        case .recentlyAdded: "sparkles"
        case .startNew: "binoculars"
        case .topTags: "tag"
        case .type: "square.on.circle"
        case .shelf: "books.vertical"
        case .custom: "list.bullet.rectangle"
        case .discover: "safari"
        case .unknown: "square.grid.2x2"
        }
    }
}

enum CustomRowSort: String, Codable, CaseIterable, Identifiable {
    case title
    case createdAt = "created_at"
    case latestBook = "latest_book"
    case bookCount
    case random

    var id: String { rawValue }

    var label: String {
        switch self {
        case .title: String(localized: "Title")
        case .createdAt: String(localized: "Date added")
        case .latestBook: String(localized: "Latest book")
        case .bookCount: String(localized: "Length")
        case .random: String(localized: "Random")
        }
    }
}

struct CustomRowConfig: Codable, Hashable {
    var title = ""
    var tags: [String]?
    var type: String?
    var status: String?
    var contentRating: String?
    var shelfId: Int?
    var author: String?
    var language: String?
    var unreadOnly: Bool?
    var sortBy: CustomRowSort = .latestBook
    var sortOrder: SortOrder = .desc
    var limit: Int?

    static let maxLimit = 50

    var summary: String {
        let parts: [String?] = [
            tags.flatMap { $0.isEmpty ? nil : $0.joined(separator: ", ") },
            type.flatMap { SeriesType(rawValue: $0)?.label },
            status?.capitalized,
            contentRating?.capitalized,
            author,
            language,
            unreadOnly == true ? String(localized: "Unread") : nil,
            sortBy == .random ? String(localized: "Random") : nil,
        ]
        let text = parts.compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · ")
        return text.isEmpty ? String(localized: "Custom row") : text
    }
}

struct HomeRow: Decodable, Identifiable, Hashable {
    let id: String
    let kind: HomeRowKind
    var enabled: Bool
    let type: SeriesType?
    let name: String?
    var library: [String: String]?
    var custom: CustomRowConfig?

    init(customId: String, config: CustomRowConfig) {
        id = customId
        kind = .custom
        enabled = true
        type = nil
        name = nil
        custom = config
    }

    var title: String {
        switch kind {
        case .featured: String(localized: "Featured")
        case .popular: String(localized: "Popular on This Server")
        case .startNew: String(localized: "Start Something New")
        case .topTags: String(localized: "Top Tags")
        case .custom: custom?.title ?? ""
        case .continueReading: String(localized: "Continue Reading")
        case .readingList: String(localized: "Reading List")
        case .newForYou: String(localized: "New for You")
        case .recentlyUpdated: String(localized: "Recently Updated")
        case .recentlyAdded: String(localized: "Recently Added")
        case .type: type?.label ?? String(localized: "Other")
        case .shelf: name ?? ""
        case .discover: String(localized: "Because You Read")
        case .unknown: id
        }
    }

    var detail: String {
        switch kind {
        case .featured: String(localized: "A large banner with a few random series.")
        case .popular: String(localized: "What other users on this server read the most lately.")
        case .startNew: String(localized: "Random series the user hasn't started yet.")
        case .topTags: String(localized: "A row for each of the three most common tags.")
        case .custom: custom?.summary ?? ""
        case .continueReading:
            String(localized: "Books you are partway through, and the next book in series you are reading.")
        case .readingList: String(localized: "Series you saved for later.")
        case .newForYou: String(localized: "Series you have read that got new books since.")
        case .recentlyUpdated: String(localized: "Series that got new books recently.")
        case .recentlyAdded: String(localized: "Series newly added to the library.")
        case .type: String(localized: "Recently updated series of this type.")
        case .shelf: String(localized: "Recently updated series on this shelf.")
        case .discover:
            String(localized: "Recommendations based on series you read. Always at the bottom and keeps loading as you scroll.")
        case .unknown: ""
        }
    }

    var libraryRoute: LibraryRoute? {
        guard var query = library else { return nil }
        let sortField = query.removeValue(forKey: "sortBy").flatMap(SeriesSortField.init(rawValue:))
        let sortOrder = query.removeValue(forKey: "sortOrder").flatMap(SortOrder.init(rawValue:))
        return LibraryRoute(
            sortField: sortField ?? .title,
            sortOrder: sortOrder ?? .asc,
            filters: query,
            title: query.isEmpty ? nil : title
        )
    }
}

struct HomeLayout: Decodable {
    let rows: [HomeRow]
    let editable: Bool?
}

/// What `PUT home/layout` takes for each row.
struct HomeRowSetting: Encodable {
    let id: String
    let enabled: Bool
    let custom: CustomRowConfig?
}

struct HomeRowGroup: Decodable, Identifiable {
    let id: String
    let title: String
    let library: [String: String]
    let items: [Series]

    var libraryRoute: LibraryRoute {
        LibraryRoute(sortField: .title, sortOrder: .asc, filters: library, title: title)
    }
}

struct HomeRowGroups: Decodable {
    let groups: [HomeRowGroup]
}

struct HomeRowItem: Decodable, Identifiable, Hashable {
    let series: Series
    let newBookCount: Int?
    let description: String?
    let author: String?

    var id: String { series.id }

    private enum CodingKeys: String, CodingKey {
        case newBookCount, description, author
    }

    init(from decoder: Decoder) throws {
        series = try Series(from: decoder)
        let container = try decoder.container(keyedBy: CodingKeys.self)
        newBookCount = try container.decodeIfPresent(Int.self, forKey: .newBookCount)
        description = try container.decodeIfPresent(String.self, forKey: .description)
        author = try container.decodeIfPresent(String.self, forKey: .author)
    }
}

struct HomeRowData: Decodable {
    let items: [HomeRowItem]
}

struct DiscoverGroup: Decodable, Identifiable {
    struct Source: Decodable {
        let id: String
        let title: String
        let displayTitle: String?

        var name: String {
            if let displayTitle, !displayTitle.isEmpty { return displayTitle }
            return title
        }
    }

    let source: Source
    let series: [Series]

    var id: String { source.id }
}

struct DiscoverPage: Decodable {
    let items: [DiscoverGroup]
    let nextOffset: Int?
}
