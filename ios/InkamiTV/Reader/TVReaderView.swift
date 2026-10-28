import SwiftUI
import UIKit

struct TVReaderView: View {
    @Environment(\.apiClient) private var client
    @Environment(\.dismiss) private var dismiss
    @Environment(\.scenePhase) private var scenePhase

    @State private var model: ReaderModel
    @State private var showsControls = false
    @State private var showsPageNumber = true
    @State private var movedForward = true
    @State private var scroll = ScrollPosition(idType: Int.self)
    @State private var scrollOffset: CGFloat = 0
    @State private var isAtBottom = false
    @FocusState private var focus: Focus?

    private enum Focus: Hashable {
        case page, controls, endOfBook
    }

    init(launch: ReaderLaunch) {
        _model = State(initialValue: ReaderModel(launch: launch))
    }

    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()

            if model.data != nil {
                if model.isAtEnd {
                    endOfBook
                } else {
                    pageCanvas
                }
            } else if let error = model.error {
                ContentUnavailableView {
                    Label("Couldn't open book", systemImage: "exclamationmark.triangle")
                } description: {
                    Text(error.localizedDescription)
                } actions: {
                    Button("Try Again") { load() }
                    Button("Close") { close() }
                }
            } else {
                ProgressView()
            }

            if showsControls, model.data != nil {
                controls
                    .transition(.move(edge: .bottom).combined(with: .opacity))
            } else if showsPageNumber, model.data != nil, !model.isAtEnd {
                pageNumber
                    .transition(.opacity)
            }
        }
        .preferredColorScheme(.dark)
        .animation(.easeInOut(duration: 0.25), value: showsControls)
        .animation(.easeInOut(duration: 0.25), value: showsPageNumber)
        .task { if model.data == nil { load() } }
        .onChange(of: model.position) {
            model.pageChanged(using: client)
            if model.isAtEnd { focus = .endOfBook }
        }
        .task(id: model.position) {
            showsPageNumber = true
            try? await Task.sleep(for: .seconds(4))
            guard !Task.isCancelled else { return }
            showsPageNumber = false
        }
        .onChange(of: scenePhase) { _, phase in
            guard phase != .active else { return }
            Task { await model.saveProgress(using: client) }
        }
        .onExitCommand {
            if showsControls {
                hideControls()
            } else {
                close()
            }
        }
    }

    // MARK: - Pages

    private var pageCanvas: some View {
        Button {
            showsControls = true
            focus = .controls
        } label: {
            Group {
                if model.direction == .vertical {
                    verticalPages
                } else {
                    pagedPage
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
        .buttonStyle(TVBareButtonStyle())
        .focused($focus, equals: .page)
        .defaultFocus($focus, .page)
        .disabled(showsControls)
        .onMoveCommand(perform: handleMove)
        .onPlayPauseCommand { turn(forward: true) }
        .ignoresSafeArea()
    }

    private var pagedPage: some View {
        let index = model.currentPage
        let edge: Edge = (movedForward == (model.direction == .rtl)) ? .leading : .trailing
        return TVPageImage(model: model, index: index)
            .id("\(model.bookId)/\(index)")
            .transition(.asymmetric(insertion: .move(edge: edge), removal: .move(edge: edge.opposite)))
    }

    private var verticalPages: some View {
        ScrollView(.vertical) {
            LazyVStack(spacing: 0) {
                ForEach(0..<model.pageCount, id: \.self) { index in
                    TVPageImage(model: model, index: index, fitsWidth: true)
                        .frame(width: 1100)
                }
            }
            .scrollTargetLayout()
        }
        .scrollPosition($scroll)
        .scrollIndicators(.hidden)
        .id("vertical-\(model.bookId)")
        .onAppear { scroll.scrollTo(id: model.currentPage, anchor: .top) }
        .onScrollGeometryChange(for: ScrollState.self) { geometry in
            ScrollState(
                offset: geometry.contentOffset.y,
                atBottom: geometry.contentOffset.y + geometry.containerSize.height
                    >= geometry.contentSize.height - 2
            )
        } action: { _, state in
            scrollOffset = state.offset
            isAtBottom = state.atBottom
        }
        .onScrollTargetVisibilityChange(idType: Int.self, threshold: 0.2) { visible in
            // the topmost page on screen counts as the current one
            if let page = visible.min(), page != model.position { model.position = page }
        }
    }

    private struct ScrollState: Equatable {
        let offset: CGFloat
        let atBottom: Bool
    }

    private func handleMove(_ direction: MoveCommandDirection) {
        switch (direction, model.direction) {
        case (.up, .vertical):
            withAnimation(.easeOut(duration: 0.3)) { scroll.scrollTo(y: max(scrollOffset - 700, 0)) }
        case (.down, .vertical):
            if isAtBottom {
                go(to: model.pageCount)
            } else {
                withAnimation(.easeOut(duration: 0.3)) { scroll.scrollTo(y: scrollOffset + 700) }
            }
        case (.left, .rtl), (.right, .ltr):
            turn(forward: true)
        case (.right, .rtl), (.left, .ltr):
            turn(forward: false)
        case (.left, .vertical), (.right, .vertical):
            let target = model.currentPage + (direction == .right ? 1 : -1)
            guard target >= 0, target < model.pageCount else { return }
            withAnimation(.easeOut(duration: 0.3)) { scroll.scrollTo(id: target, anchor: .top) }
        default:
            break
        }
    }

    private func turn(forward: Bool) {
        if model.direction == .vertical {
            handleMove(.down)
            return
        }
        go(to: (model.position ?? 0) + (forward ? 1 : -1))
    }

    private func go(to page: Int) {
        let target = min(max(page, 0), model.pageCount)
        guard target != model.position else { return }
        movedForward = target > (model.position ?? 0)
        withAnimation(.easeOut(duration: 0.3)) { model.position = target }
    }

    // MARK: - Overlays

    private var pageNumber: some View {
        Text("\(model.currentPage + 1) / \(model.pageCount)")
            .font(.caption.monospacedDigit().weight(.semibold))
            .padding(.horizontal, 24)
            .padding(.vertical, 10)
            .background(.ultraThinMaterial, in: .capsule)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomTrailing)
            .allowsHitTesting(false)
    }

    private var controls: some View {
        VStack(alignment: .leading, spacing: 24) {
            HStack(alignment: .firstTextBaseline) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(model.data?.series.name ?? "")
                        .font(.callout)
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                    Text(bookTitle)
                        .font(.headline)
                        .lineLimit(1)
                }
                Spacer()
                Text("Page \(model.currentPage + 1) of \(model.pageCount)")
                    .font(.callout.monospacedDigit())
                    .foregroundStyle(.secondary)
            }

            ProgressView(value: Double(model.currentPage + 1), total: Double(max(model.pageCount, 1)))
                .environment(\.layoutDirection, model.direction == .rtl ? .rightToLeft : .leftToRight)

            HStack(spacing: 30) {
                Button("Resume Reading", systemImage: "book") { hideControls() }
                    .focused($focus, equals: .controls)
                Menu {
                    Picker("Reading Direction", selection: $model.direction) {
                        ForEach(ReadingDirection.allCases) { direction in
                            Label(direction.label, systemImage: direction.systemImage).tag(direction)
                        }
                    }
                } label: {
                    Label(model.direction.label, systemImage: model.direction.systemImage)
                }
                Button("Start Over", systemImage: "backward.end") {
                    hideControls()
                    go(to: 0)
                    if model.direction == .vertical { scroll.scrollTo(id: 0, anchor: .top) }
                }
                if model.data?.nextBookId != nil {
                    Button("Next Book", systemImage: "forward.end") {
                        hideControls()
                        Task { await model.openNextBook(using: client) }
                    }
                }
                Spacer()
                Button("Close Reader", systemImage: "xmark") { close() }
            }
        }
        .padding(40)
        // material alone vanishes over the black around a page
        .background(.black.opacity(0.6), in: .rect(cornerRadius: 36))
        .background(.regularMaterial, in: .rect(cornerRadius: 36))
        .frame(maxHeight: .infinity, alignment: .bottom)
        .focusSection()
    }

    private var endOfBook: some View {
        VStack(spacing: 30) {
            Image(systemName: "checkmark.circle")
                .font(.system(size: 90))
                .foregroundStyle(.tint)
            Text("End of \(bookTitle)")
                .font(.title2.bold())
                .multilineTextAlignment(.center)

            if model.data?.nextBookId == nil {
                Text("You're all caught up.")
                    .foregroundStyle(.secondary)
            }

            HStack(spacing: 30) {
                Button("Previous Page", systemImage: "arrow.uturn.backward") {
                    go(to: model.pageCount - 1)
                    focus = .page
                }
                if model.data?.nextBookId != nil {
                    Button("Next Book", systemImage: "forward.end") {
                        Task {
                            await model.openNextBook(using: client)
                            focus = .page
                        }
                    }
                    .focused($focus, equals: .endOfBook)
                    Button("Close Reader", systemImage: "xmark") { close() }
                } else {
                    Button("Close Reader", systemImage: "xmark") { close() }
                        .focused($focus, equals: .endOfBook)
                }
            }
            .padding(.top, 20)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .focusSection()
    }

    private var bookTitle: String {
        guard let book = model.data?.book else { return "" }
        if let title = book.title, !title.isEmpty { return title }
        return book.label
    }

    // MARK: - Actions

    private func load() {
        Task {
            await model.load(using: client)
            focus = .page
        }
    }

    private func hideControls() {
        showsControls = false
        focus = model.isAtEnd ? .endOfBook : .page
    }

    private func close() {
        Task { await model.saveProgress(using: client) }
        dismiss()
    }
}

/// One page, fitted to the screen height, or to the column width in vertical books.
private struct TVPageImage: View {
    let model: ReaderModel
    let index: Int
    var fitsWidth = false

    @Environment(\.apiClient) private var client
    @State private var image: UIImage?
    @State private var failed = false

    var body: some View {
        ZStack {
            if let image {
                Image(uiImage: image)
                    .resizable()
                    .scaledToFit()
            } else {
                Color.clear
                    .aspectRatio(fitsWidth ? 0.7 : nil, contentMode: .fit)
                if failed {
                    Label("Couldn't load page", systemImage: "exclamationmark.triangle")
                        .foregroundStyle(.secondary)
                } else {
                    ProgressView()
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: fitsWidth ? nil : .infinity)
        .task(id: "\(model.bookId)/\(index)") {
            image = model.images.cached(bookId: model.bookId, index: index)
            guard image == nil else { return }
            failed = false
            image = await model.images.image(bookId: model.bookId, index: index, using: client)
            failed = image == nil && !Task.isCancelled
        }
    }
}

private struct TVBareButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
    }
}

private extension Edge {
    var opposite: Edge {
        switch self {
        case .leading: .trailing
        case .trailing: .leading
        case .top: .bottom
        case .bottom: .top
        }
    }
}
