import SwiftUI

/// Cover with title and chapter count
struct MangaCard: View {
    let manga: Manga

    @Environment(UserSettingsStore.self) private var settings

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Cover(path: manga.coverPath, blurred: settings.shouldBlur(manga.contentRating))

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

    @Environment(UserSettingsStore.self) private var settings

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Cover(path: item.coverPath, blurred: settings.shouldBlur(item.mangaContentRating)) {
                GeometryReader { proxy in
                    Rectangle()
                        .fill(.tint)
                        .frame(width: proxy.size.width * item.progress)
                }
                .frame(height: 4)
                .background(.black.opacity(0.35))
            }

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

private struct Cover<BottomOverlay: View>: View {
    let path: String
    var blurred = false
    @ViewBuilder var bottomOverlay: BottomOverlay

    init(
        path: String,
        blurred: Bool = false,
        @ViewBuilder bottomOverlay: () -> BottomOverlay = { EmptyView() }
    ) {
        self.path = path
        self.blurred = blurred
        self.bottomOverlay = bottomOverlay()
    }

    var body: some View {
        Color.clear
            .aspectRatio(2 / 3, contentMode: .fit)
            .overlay { RemoteImage(path: path, blurred: blurred) }
            .overlay {
                // spine fold on the left edge
                LinearGradient(
                    stops: [
                        .init(color: .black.opacity(0.28), location: 0),
                        .init(color: .white.opacity(0.12), location: 0.035),
                        .init(color: .black.opacity(0.08), location: 0.06),
                        .init(color: .clear, location: 0.12),
                    ],
                    startPoint: .leading,
                    endPoint: .trailing
                )
            }
            .overlay {
                // light falling from the top
                LinearGradient(
                    colors: [.white.opacity(0.14), .clear, .black.opacity(0.12)],
                    startPoint: .top,
                    endPoint: .bottom
                )
            }
            .overlay(alignment: .bottom) { bottomOverlay }
            .clipShape(.rect(cornerRadius: 8))
            .overlay {
                RoundedRectangle(cornerRadius: 8)
                    .strokeBorder(.primary.opacity(0.08))
            }
            .shadow(color: .black.opacity(0.14), radius: 1.5, y: 1)
            .shadow(color: .black.opacity(0.2), radius: 8, y: 6)
    }
}

extension View {
    @ViewBuilder
    func blurredCover(_ blurred: Bool, radius: CGFloat = 16) -> some View {
        if blurred {
            self
                .blur(radius: radius, opaque: true)
                .overlay {
                    Image(systemName: "eye.slash")
                        .font(radius < 12 ? .caption : .title2)
                        .foregroundStyle(.white.opacity(0.85))
                        .shadow(radius: 3)
                }
        } else {
            self
        }
    }
}
