import SwiftUI

/// Cover with title and book counts
struct SeriesCard: View {
    let series: Series

    @Environment(UserSettingsStore.self) private var settings

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Cover(path: series.coverPath, blurred: settings.shouldBlur(series.contentRating))

            VStack(alignment: .leading, spacing: 2) {
                Text(series.name)
                    .font(.subheadline.weight(.semibold))
                    .lineLimit(1)
                Text(series.countText)
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
            }
        }
        .accessibilityElement(children: .combine)
    }

}

/// Adaptive grid of series cards
struct SeriesGrid: View {
    let seriesList: [Series]
    var onAppear: (Series) async -> Void = { _ in }

    private let columns = [GridItem(.adaptive(minimum: 104, maximum: 160), spacing: 14)]

    var body: some View {
        LazyVGrid(columns: columns, alignment: .leading, spacing: 18) {
            ForEach(seriesList) { series in
                NavigationLink(value: SeriesRoute(series)) {
                    SeriesCard(series: series)
                }
                .buttonStyle(.plain)
                .task { await onAppear(series) }
            }
        }
        .padding(.horizontal)
    }
}

/// Book cover with reading progress
struct ContinueReadingCard: View {
    let item: ContinueReadingItem

    @Environment(UserSettingsStore.self) private var settings

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Cover(path: item.coverPath, blurred: settings.shouldBlur(item.seriesContentRating)) {
                GeometryReader { proxy in
                    Rectangle()
                        .fill(.tint)
                        .frame(width: proxy.size.width * item.progress)
                }
                .frame(height: 4)
                .background(.black.opacity(0.35))
            }

            VStack(alignment: .leading, spacing: 2) {
                Text(hasTitle ? item.bookTitle! : item.label)
                    .font(.subheadline.weight(.semibold))
                    .lineLimit(1)
                Text(detail)
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
            }
        }
        .accessibilityElement(children: .combine)
    }

    private var hasTitle: Bool { item.bookTitle?.isEmpty == false }

    private var detail: String {
        if hasTitle { return item.label }
        guard let page = item.page, page > 0, let total = item.totalPages, total > 0 else { return "" }
        return String(localized: "Page \(page) of \(total)")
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
