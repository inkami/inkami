import SwiftUI

/// Cover with title and chapter count
struct MangaCard: View {
    let manga: Manga

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Cover(path: manga.coverPath)

            VStack(alignment: .leading, spacing: 2) {
                Text(manga.name)
                    .font(.subheadline.weight(.semibold))
                    .lineLimit(1)
                Text(chapterCountText)
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
            }
        }
        .accessibilityElement(children: .combine)
    }

    private var chapterCountText: String {
        switch manga.chapterCount {
        case 0: String(localized: "No chapters")
        case 1: String(localized: "1 chapter")
        default: String(localized: "\(manga.chapterCount) chapters")
        }
    }
}

/// Adaptive grid of manga cards
struct MangaGrid: View {
    let mangas: [Manga]
    var onAppear: (Manga) async -> Void = { _ in }

    private let columns = [GridItem(.adaptive(minimum: 104, maximum: 160), spacing: 14)]

    var body: some View {
        LazyVGrid(columns: columns, alignment: .leading, spacing: 18) {
            ForEach(mangas) { manga in
                NavigationLink(value: MangaRoute(manga)) {
                    MangaCard(manga: manga)
                }
                .buttonStyle(.plain)
                .task { await onAppear(manga) }
            }
        }
        .padding(.horizontal)
    }
}

/// Chapter cover with reading progress
struct ContinueReadingCard: View {
    let item: ContinueReadingItem

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Cover(path: item.coverPath)
                .overlay(alignment: .bottom) {
                    GeometryReader { proxy in
                        Rectangle()
                            .fill(.tint)
                            .frame(width: proxy.size.width * item.progress)
                    }
                    .frame(height: 4)
                    .background(.black.opacity(0.35))
                }
                .clipShape(.rect(cornerRadius: 8))

            VStack(alignment: .leading, spacing: 2) {
                Text(item.chapterTitle?.isEmpty == false ? item.chapterTitle! : String(localized: "Untitled chapter"))
                    .font(.subheadline.weight(.semibold))
                    .lineLimit(1)
                Text(chapterText)
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
            }
        }
        .accessibilityElement(children: .combine)
    }

    private var chapterText: String {
        guard let number = item.chapterNumber else { return String(localized: "No chapter number") }
        return String(localized: "Chapter \(number.formatted())")
    }
}

private struct Cover: View {
    let path: String

    var body: some View {
        Color.clear
            .aspectRatio(2 / 3, contentMode: .fit)
            .overlay { RemoteImage(path: path) }
            .clipShape(.rect(cornerRadius: 8))
            .overlay {
                RoundedRectangle(cornerRadius: 8)
                    .strokeBorder(.primary.opacity(0.08))
            }
    }
}
