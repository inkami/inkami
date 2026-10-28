import SwiftUI

/// Width of a cover in shelves and grids.
let tvPosterWidth: CGFloat = 230

/// Leaves the focus look to the label, which reads `isFocused` itself, e.g. to lift only the cover.
struct TVPosterButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.97 : 1)
            .animation(.easeOut(duration: 0.12), value: configuration.isPressed)
    }
}

/// Book cover that lifts while its button has focus.
struct TVCover<BottomOverlay: View>: View {
    let path: String
    var blurred = false
    @ViewBuilder var bottomOverlay: BottomOverlay

    @Environment(\.isFocused) private var isFocused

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
                // light falling from the top, stronger while focused
                LinearGradient(
                    colors: [.white.opacity(isFocused ? 0.22 : 0.1), .clear, .black.opacity(0.12)],
                    startPoint: .top,
                    endPoint: .bottom
                )
            }
            .overlay(alignment: .bottom) { bottomOverlay }
            .clipShape(.rect(cornerRadius: 12))
            .overlay {
                RoundedRectangle(cornerRadius: 12)
                    .strokeBorder(.white.opacity(isFocused ? 0.5 : 0.08), lineWidth: isFocused ? 3 : 1)
            }
            .shadow(color: .black.opacity(isFocused ? 0.5 : 0.25), radius: isFocused ? 24 : 8, y: isFocused ? 18 : 6)
            .scaleEffect(isFocused ? 1.1 : 1)
            .animation(.easeOut(duration: 0.18), value: isFocused)
    }
}

/// Title lines under a cover. They move down while focused so the lifted cover doesn't hide them.
private struct TVCardCaption: View {
    let title: String
    let subtitle: String

    @Environment(\.isFocused) private var isFocused

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title)
                .font(.caption.weight(.semibold))
                .foregroundStyle(isFocused ? .primary : .secondary)
                .lineLimit(1)
            Text(subtitle)
                .font(.caption2)
                .foregroundStyle(.secondary)
                .lineLimit(1)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .offset(y: isFocused ? 16 : 0)
        .animation(.easeOut(duration: 0.18), value: isFocused)
    }
}

struct TVSeriesCard: View {
    let series: Series
    var subtitle: String?

    @Environment(UserSettingsStore.self) private var settings

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            TVCover(path: series.coverPath, blurred: settings.shouldBlur(series.contentRating))
            TVCardCaption(title: series.name, subtitle: subtitle ?? series.countText)
        }
        .accessibilityElement(children: .combine)
    }
}

struct TVContinueReadingCard: View {
    let item: ContinueReadingItem

    @Environment(UserSettingsStore.self) private var settings

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            TVCover(path: item.coverPath, blurred: settings.shouldBlur(item.seriesContentRating)) {
                GeometryReader { proxy in
                    Rectangle()
                        .fill(.tint)
                        .frame(width: proxy.size.width * item.progress)
                }
                .frame(height: 8)
                .background(.black.opacity(0.4))
            }
            TVCardCaption(title: hasTitle ? item.bookTitle! : item.label, subtitle: detail)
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

/// The last card in a shelf, leading to the full list.
struct TVSeeAllCard: View {
    @Environment(\.isFocused) private var isFocused

    var body: some View {
        RoundedRectangle(cornerRadius: 12)
            .fill(Color.cardBackground.opacity(isFocused ? 1 : 0.6))
            .aspectRatio(2 / 3, contentMode: .fit)
            .overlay {
                VStack(spacing: 12) {
                    Image(systemName: "square.grid.2x2")
                        .font(.title2)
                    Text("See All")
                        .font(.callout.weight(.semibold))
                }
                .foregroundStyle(isFocused ? .primary : .secondary)
            }
            .scaleEffect(isFocused ? 1.1 : 1)
            .shadow(color: .black.opacity(isFocused ? 0.4 : 0), radius: 20, y: 14)
            .animation(.easeOut(duration: 0.18), value: isFocused)
    }
}

/// A titled, horizontally scrolling row of cards.
struct TVShelf<Content: View>: View {
    let title: String
    let systemImage: String
    @ViewBuilder var content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: 24) {
            Label(title, systemImage: systemImage)
                .font(.headline)
                .foregroundStyle(.secondary)
                .lineLimit(1)
            ScrollView(.horizontal) {
                LazyHStack(alignment: .top, spacing: 48) {
                    content
                }
                // room for the lifted cover and its shadow
                .padding(.vertical, 24)
            }
            .scrollClipDisabled()
            .scrollIndicators(.hidden)
        }
        .focusSection()
    }
}

/// Series in a grid that fills the screen width.
struct TVSeriesGrid: View {
    let seriesList: [Series]
    var onAppear: (Series) async -> Void = { _ in }

    private let columns = [GridItem(.adaptive(minimum: tvPosterWidth, maximum: tvPosterWidth + 30), spacing: 48)]

    var body: some View {
        LazyVGrid(columns: columns, alignment: .leading, spacing: 70) {
            ForEach(seriesList) { series in
                NavigationLink(value: SeriesRoute(series)) {
                    TVSeriesCard(series: series)
                }
                .buttonStyle(TVPosterButtonStyle())
                .task { await onAppear(series) }
            }
        }
    }
}

/// Error with a retry button, shown when a page fails to load.
struct TVLoadErrorView: View {
    let title: LocalizedStringKey
    let error: Error
    let retry: () -> Void

    var body: some View {
        ContentUnavailableView {
            Label(title, systemImage: "wifi.exclamationmark")
        } description: {
            Text(error.localizedDescription)
        } actions: {
            Button("Try Again", action: retry)
        }
    }
}
