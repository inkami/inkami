import SwiftUI

/// Cover with title and book counts
struct SeriesCard: View {
    let series: Series
    var subtitle: String?

    @Environment(UserSettingsStore.self) private var settings

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Cover(path: series.coverPath, blurred: settings.shouldBlur(series.contentRating))

            VStack(alignment: .leading, spacing: 2) {
                Text(series.name)
                    .font(.subheadline.weight(.semibold))
                    .lineLimit(1)
                Text(subtitle ?? series.countText)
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

/// A large card for a few random series, swiped through one at a time.
struct FeaturedBanner: View {
    let items: [HomeRowItem]
    /// At the top of the page: no card, and the cover bleeds into the background behind the title.
    var hero = false

    @Environment(UserSettingsStore.self) private var settings
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var selection: String?

    private var current: HomeRowItem? {
        items.first { $0.id == selection } ?? items.first
    }

    var body: some View {
        TabView(selection: $selection) {
            ForEach(items) { item in
                NavigationLink(value: SeriesRoute(item.series)) {
                    card(item)
                }
                .buttonStyle(.plain)
                .tag(Optional(item.id))
            }
        }
        .tabViewStyle(.page(indexDisplayMode: items.count > 1 ? .always : .never))
        .frame(height: hero ? 260 : 240)
        .background(alignment: hero ? .bottom : .center) {
            if hero {
                // Reaches well above the screen top, so neither the status bar nor a
                // pull-to-refresh shows a gap above it.
                coverWash
                    .frame(height: 1000)
                    .opacity(0.55)
                    .mask(LinearGradient(stops: [
                        .init(color: .black, location: 0),
                        .init(color: .black, location: 0.7),
                        .init(color: .clear, location: 1),
                    ], startPoint: .top, endPoint: .bottom))
                    .offset(y: 120)
            } else {
                // One card behind all pages, so swiping fades its tint instead of sliding it.
                coverWash
                    .opacity(0.5)
                    .background(.regularMaterial)
            }
        }
        // A card clips to its rounded shape. A hero isn't clipped, so its tint bleeds into the
        // page, and its pages span the full width so cover shadows aren't cut off.
        .modifier(FeaturedCardShape(enabled: !hero))
        .padding(.horizontal, hero ? 0 : 16)
        .task(id: selection) {
            // Moves on after a while; restarts on every change, so a manual swipe gets the full time.
            guard items.count > 1, !reduceMotion else { return }
            try? await Task.sleep(for: .seconds(7))
            guard !Task.isCancelled, let current,
                  let index = items.firstIndex(where: { $0.id == current.id }) else { return }
            withAnimation(.easeInOut(duration: 0.6)) {
                selection = items[(index + 1) % items.count].id
            }
        }
    }

    /// The current series' cover, blurred, crossfading as the page changes. Every cover stays
    /// loaded so switching fades instead of popping.
    private var coverWash: some View {
        ZStack {
            ForEach(items) { item in
                RemoteImage(path: item.series.coverPath, blurred: settings.shouldBlur(item.series.contentRating))
                    .scaledToFill()
                    .opacity(item.id == current?.id ? 1 : 0)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .clipped()
        .blur(radius: 40)
        .saturation(1.5)
        .allowsHitTesting(false)
        .animation(.easeInOut(duration: 0.7), value: current?.id)
        .accessibilityHidden(true)
    }

    private func card(_ item: HomeRowItem) -> some View {
        let blurred = settings.shouldBlur(item.series.contentRating)
        return HStack(alignment: .top, spacing: 16) {
            Cover(path: item.series.coverPath, blurred: blurred)
                .frame(width: hero ? 130 : 110)

            VStack(alignment: .leading, spacing: 4) {
                Label("Featured", systemImage: "star")
                    .font(.caption.weight(.semibold))
                    .textCase(.uppercase)
                    .foregroundStyle(.secondary)
                Text(item.series.name)
                    .font(.title3.bold())
                    .lineLimit(2)
                if let author = item.author, !author.isEmpty {
                    Text(author)
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                }
                if let description = item.description {
                    Text(description)
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                        .lineLimit(4)
                        .padding(.top, 2)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(.horizontal, hero ? 16 : 18)
        .padding(.top, hero ? 6 : 18)
        .padding(.bottom, hero ? 40 : 34)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .contentShape(.rect)
        .accessibilityElement(children: .combine)
    }
}

private struct FeaturedCardShape: ViewModifier {
    let enabled: Bool

    func body(content: Content) -> some View {
        if enabled {
            content
                .clipShape(.rect(cornerRadius: 24))
                .overlay {
                    RoundedRectangle(cornerRadius: 24)
                        .strokeBorder(.primary.opacity(0.08))
                }
        } else {
            content
        }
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
