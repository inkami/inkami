import SwiftUI

/// A 2:3 cover with rounded corners and a soft shadow.
struct MacCover: View {
    let path: String
    var blurred = false
    var cornerRadius: CGFloat = 8

    var body: some View {
        Color.clear
            .aspectRatio(2 / 3, contentMode: .fit)
            .overlay { RemoteImage(path: path, blurred: blurred, placeholder: "book.closed") }
            .clipShape(.rect(cornerRadius: cornerRadius))
            .overlay {
                RoundedRectangle(cornerRadius: cornerRadius)
                    .strokeBorder(.primary.opacity(0.08), lineWidth: 1)
            }
            .shadow(color: .black.opacity(0.18), radius: 6, y: 3)
    }
}

/// Lifts the label slightly while the pointer is over it.
struct MacCardButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        HoverLift(isPressed: configuration.isPressed) { configuration.label }
    }

    private struct HoverLift<Label: View>: View {
        let isPressed: Bool
        @ViewBuilder var label: Label
        @State private var isHovered = false

        var body: some View {
            label
                .scaleEffect(isPressed ? 0.97 : isHovered ? 1.03 : 1)
                .animation(.spring(duration: 0.25, bounce: 0.3), value: isHovered)
                .animation(.spring(duration: 0.15), value: isPressed)
                .onHover { isHovered = $0 }
                .contentShape(.rect)
        }
    }
}

struct MacSeriesCard: View {
    let series: Series
    var subtitle: String?

    @Environment(UserSettingsStore.self) private var settings

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            MacCover(path: series.coverPath, blurred: settings.shouldBlur(series.contentRating))
            Text(series.name)
                .font(.callout.weight(.medium))
                .lineLimit(2, reservesSpace: true)
                .multilineTextAlignment(.leading)
            Text(subtitle ?? series.countText)
                .font(.caption)
                .foregroundStyle(.secondary)
                .lineLimit(1)
        }
        .foregroundStyle(.primary)
    }
}

struct MacContinueReadingCard: View {
    let item: ContinueReadingItem
    var seriesName: String?

    @Environment(UserSettingsStore.self) private var settings

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            MacCover(path: item.coverPath, blurred: settings.shouldBlur(item.seriesContentRating))
                .overlay(alignment: .bottom) {
                    if item.progress > 0 {
                        MacProgressBar(value: item.progress)
                            .padding(8)
                    }
                }
            Text(item.bookTitle.flatMap { $0.isEmpty ? nil : $0 } ?? item.label)
                .font(.callout.weight(.medium))
                .lineLimit(1)
            Text(progressText)
                .font(.caption)
                .foregroundStyle(.secondary)
                .lineLimit(1)
        }
        .foregroundStyle(.primary)
    }

    private var progressText: String {
        if let page = item.page, page > 0, let total = item.totalPages, total > 0 {
            return String(localized: "Page \(page) of \(total)")
        }
        return String(localized: "Up next")
    }
}

struct MacBookCard: View {
    let book: Book
    var blurred = false

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            MacCover(path: "books/\(book.id)/cover", blurred: blurred)
                .overlay(alignment: .bottom) {
                    if book.progress > 0, !book.isRead {
                        MacProgressBar(value: book.progress)
                            .padding(8)
                    }
                }
                .overlay(alignment: .topTrailing) {
                    if book.isRead {
                        Image(systemName: "checkmark.circle.fill")
                            .symbolRenderingMode(.palette)
                            .foregroundStyle(.white, .tint)
                            .font(.title3)
                            .shadow(radius: 2)
                            .padding(6)
                    }
                }
                .opacity(book.isRead ? 0.7 : 1)
            Text(book.displayTitle)
                .font(.callout.weight(.medium))
                .lineLimit(1)
            Text(subtitle)
                .font(.caption)
                .foregroundStyle(.secondary)
                .lineLimit(1)
        }
        .foregroundStyle(.primary)
    }

    private var subtitle: String {
        if book.title?.isEmpty == false { return book.label }
        if book.isRead { return String(localized: "Read") }
        if book.page > 0 { return String(localized: "Page \(book.page) of \(book.totalPages)") }
        return book.totalPages == 1 ? String(localized: "1 page") : String(localized: "\(book.totalPages) pages")
    }
}

struct MacProgressBar: View {
    let value: Double

    var body: some View {
        GeometryReader { geometry in
            Capsule()
                .fill(.black.opacity(0.35))
                .overlay(alignment: .leading) {
                    Capsule()
                        .fill(.tint)
                        .frame(width: geometry.size.width * min(max(value, 0.04), 1))
                }
        }
        .frame(height: 4)
    }
}

struct MacBadge: View {
    let text: String
    var systemImage: String?
    var tint: Color = .secondary

    var body: some View {
        HStack(spacing: 4) {
            if let systemImage { Image(systemName: systemImage) }
            Text(text)
        }
        .font(.caption.weight(.medium))
        .padding(.horizontal, 8)
        .padding(.vertical, 3)
        .foregroundStyle(tint)
        .background(tint.opacity(0.14), in: .capsule)
    }
}

/// A titled row of cards that scrolls sideways, with arrow buttons for mice without a trackpad.
struct MacShelf<Content: View>: View {
    let title: String
    let systemImage: String
    var seeAll: LibraryRoute?
    var cardWidth: CGFloat = 150
    @ViewBuilder var content: Content

    @State private var position = ScrollPosition()
    @State private var offset: CGFloat = 0
    @State private var maxOffset: CGFloat = 0
    @State private var viewport: CGFloat = 0
    @State private var isHovered = false

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .firstTextBaseline) {
                Label(title, systemImage: systemImage)
                    .font(.title3.weight(.semibold))
                    .labelStyle(.titleOnly)
                Spacer()
                if let seeAll {
                    NavigationLink(value: seeAll) {
                        Text("Show All")
                    }
                    .buttonStyle(.link)
                }
            }
            .padding(.horizontal, MacLayout.margin)

            ScrollView(.horizontal) {
                LazyHStack(alignment: .top, spacing: 18) {
                    content
                        .frame(width: cardWidth)
                }
                .padding(.horizontal, MacLayout.margin)
                .padding(.vertical, 6)
            }
            .scrollIndicators(.never)
            .scrollPosition($position)
            .onScrollGeometryChange(for: [CGFloat].self) { geometry in
                [geometry.contentOffset.x, geometry.contentSize.width - geometry.containerSize.width, geometry.containerSize.width]
            } action: { _, values in
                offset = values[0]
                maxOffset = values[1]
                viewport = values[2]
            }
            .overlay {
                HStack {
                    arrow("chevron.left", visible: offset > 1) { scroll(by: -1) }
                    Spacer()
                    arrow("chevron.right", visible: offset < maxOffset - 1) { scroll(by: 1) }
                }
                .padding(.horizontal, 8)
                .padding(.bottom, 40)
            }
            .onHover { isHovered = $0 }
        }
    }

    private func arrow(_ systemImage: String, visible: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: systemImage)
                .font(.title3.weight(.semibold))
                .frame(width: 36, height: 36)
        }
        .buttonStyle(.plain)
        .glassEffect(.regular.interactive(), in: .circle)
        .opacity(isHovered && visible ? 1 : 0)
        .animation(.easeOut(duration: 0.15), value: isHovered && visible)
        .allowsHitTesting(isHovered && visible)
    }

    private func scroll(by pages: CGFloat) {
        let target = min(max(offset + pages * viewport * 0.8, 0), maxOffset)
        withAnimation(.easeInOut(duration: 0.35)) { position.scrollTo(x: target) }
    }
}

/// A grid of series cards that asks for more when the last one appears.
struct MacSeriesGrid: View {
    let series: [Series]
    var onReachEnd: (Series) -> Void = { _ in }

    var body: some View {
        ScrollView {
            LazyVGrid(columns: MacLayout.gridColumns, alignment: .leading, spacing: 24) {
                ForEach(series) { series in
                    NavigationLink(value: SeriesRoute(series)) {
                        MacSeriesCard(series: series)
                    }
                    .buttonStyle(MacCardButtonStyle())
                    .onAppear { onReachEnd(series) }
                }
            }
            .padding(MacLayout.margin)
        }
    }
}

enum MacLayout {
    static let margin: CGFloat = 24
    static let gridColumns = [GridItem(.adaptive(minimum: 140, maximum: 190), spacing: 20, alignment: .top)]
}
