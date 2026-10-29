import AppKit
import SwiftUI

struct MacReaderWindow: View {
    let value: ReaderWindowValue

    @Environment(SessionStore.self) private var session

    var body: some View {
        if let client = session.client {
            MacReaderView(launch: value.launch)
                .id(ObjectIdentifier(client))
                .environment(\.apiClient, client)
        } else {
            ContentUnavailableView("Not signed in", systemImage: "person.crop.circle.badge.exclamationmark")
                .frame(minWidth: 400, minHeight: 300)
        }
    }
}

struct MacReaderView: View {
    @Environment(\.apiClient) private var client
    @Environment(\.dismissWindow) private var dismissWindow
    @Environment(LibraryEvents.self) private var events

    @State private var model: ReaderModel
    @State private var showsControls = true
    @State private var isOverControls = false
    @State private var hideTask: Task<Void, Never>?
    @State private var scroll = ScrollPosition(idType: Int.self)
    @State private var scrollOffset: CGFloat = 0
    @State private var viewportHeight: CGFloat = 0
    @State private var isAtBottom = false
    @FocusState private var isFocused: Bool

    init(launch: ReaderLaunch) {
        _model = State(initialValue: ReaderModel(launch: launch))
    }

    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()

            if model.data != nil {
                if model.isAtEnd {
                    endOfBook
                } else if model.direction == .vertical {
                    verticalPages
                } else {
                    pagedPages
                }
            } else if let error = model.error {
                ContentUnavailableView {
                    Label("Couldn't open book", systemImage: "exclamationmark.triangle")
                } description: {
                    Text(error.localizedDescription)
                } actions: {
                    Button("Try Again") { load() }
                }
            } else {
                ProgressView()
            }
        }
        .overlay(alignment: .bottom) {
            if model.data != nil, !model.isAtEnd, model.pageCount > 0 {
                scrubber
                    .opacity(showsControls ? 1 : 0)
                    .offset(y: showsControls ? 0 : 12)
                    .animation(.easeOut(duration: 0.2), value: showsControls)
            }
        }
        .preferredColorScheme(.dark)
        .navigationTitle(model.data?.series.name ?? String(localized: "Reader"))
        .navigationSubtitle(bookTitle)
        .toolbar { toolbar }
        .focusable()
        .focusEffectDisabled()
        .focused($isFocused)
        .onKeyPress(phases: [.down, .repeat], action: handleKey)
        .onContinuousHover { phase in
            if case .active = phase { revealControls() }
        }
        .task { if model.data == nil { load() } }
        .onAppear { isFocused = true }
        .onChange(of: model.position) {
            model.pageChanged(using: client)
        }
        .onDisappear {
            hideTask?.cancel()
            let model = model, client = client, events = events
            Task {
                await model.saveProgress(using: client)
                events.progressChanged()
            }
        }
    }

    // MARK: - Toolbar

    @ToolbarContentBuilder
    private var toolbar: some ToolbarContent {
        ToolbarItem {
            Menu {
                Picker("Reading Direction", selection: $model.direction) {
                    ForEach(ReadingDirection.allCases) { direction in
                        Label(direction.label, systemImage: direction.systemImage).tag(direction)
                    }
                }
                .pickerStyle(.inline)
            } label: {
                Label("Reading Direction", systemImage: model.direction.systemImage)
            }
            .help("Reading direction")
            .disabled(model.data == nil)
        }
        ToolbarItem {
            Button("Next Book", systemImage: "forward.end") {
                Task { await model.openNextBook(using: client) }
            }
            .keyboardShortcut("]", modifiers: .command)
            .help("Next Book")
            .disabled(model.data?.nextBookId == nil)
        }
        ToolbarItem {
            Button("Full Screen", systemImage: "arrow.up.left.and.arrow.down.right") {
                NSApp.keyWindow?.toggleFullScreen(nil)
            }
            .keyboardShortcut("f", modifiers: [.command, .control])
            .help("Toggle Full Screen")
        }
    }

    // MARK: - Paged

    private var pagedPages: some View {
        MacPageImage(model: model, index: model.currentPage)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .overlay {
                HStack(spacing: 0) {
                    clickZone(forward: model.direction == .rtl)
                    clickZone(forward: model.direction != .rtl)
                }
            }
    }

    private func clickZone(forward: Bool) -> some View {
        Color.clear
            .contentShape(.rect)
            .onTapGesture { turn(forward: forward) }
    }

    // MARK: - Vertical

    private var verticalPages: some View {
        ScrollView(.vertical) {
            LazyVStack(spacing: 0) {
                ForEach(0..<model.pageCount, id: \.self) { index in
                    MacPageImage(model: model, index: index, fitsWidth: true)
                        .frame(maxWidth: 960)
                }
                Button {
                    go(to: model.pageCount)
                } label: {
                    Label("Finish Book", systemImage: "checkmark.circle")
                        .padding(.vertical, 6)
                }
                .buttonStyle(.glass)
                .controlSize(.large)
                .padding(.vertical, 60)
            }
            .frame(maxWidth: .infinity)
            .scrollTargetLayout()
        }
        .scrollPosition($scroll)
        .id("vertical-\(model.bookId)")
        .onAppear { scroll.scrollTo(id: model.currentPage, anchor: .top) }
        .onScrollGeometryChange(for: ScrollState.self) { geometry in
            ScrollState(
                offset: geometry.contentOffset.y,
                viewport: geometry.containerSize.height,
                atBottom: geometry.contentOffset.y + geometry.containerSize.height
                    >= geometry.contentSize.height - 2
            )
        } action: { _, state in
            scrollOffset = state.offset
            viewportHeight = state.viewport
            isAtBottom = state.atBottom
        }
        .onScrollTargetVisibilityChange(idType: Int.self, threshold: 0.2) { visible in
            if let page = visible.min(), page != model.position { model.position = page }
        }
    }

    private struct ScrollState: Equatable {
        let offset: CGFloat
        let viewport: CGFloat
        let atBottom: Bool
    }

    private func scrollVertically(by delta: CGFloat) {
        withAnimation(.easeOut(duration: 0.25)) {
            scroll.scrollTo(y: max(scrollOffset + delta, 0))
        }
    }

    // MARK: - Controls

    private var scrubber: some View {
        HStack(spacing: 14) {
            Text("\(model.currentPage + 1)")
                .monospacedDigit()
                .frame(minWidth: 28, alignment: .trailing)
            Slider(
                value: Binding(
                    get: { Double(model.currentPage) },
                    set: { jump(to: Int($0.rounded())) }
                ),
                in: 0...Double(max(model.pageCount - 1, 1)),
                step: 1
            )
            .environment(\.layoutDirection, model.direction == .rtl ? .rightToLeft : .leftToRight)
            Text("\(model.pageCount)")
                .monospacedDigit()
                .foregroundStyle(.secondary)
                .frame(minWidth: 28, alignment: .leading)
        }
        .font(.callout)
        .padding(.horizontal, 18)
        .padding(.vertical, 10)
        .frame(maxWidth: 560)
        .glassEffect(in: .capsule)
        .padding(.horizontal, 24)
        .padding(.bottom, 20)
        .onHover { hovering in
            isOverControls = hovering
            if hovering { revealControls() }
        }
    }

    private var endOfBook: some View {
        VStack(spacing: 18) {
            Image(systemName: "checkmark.circle")
                .font(.system(size: 56))
                .foregroundStyle(.tint)
            Text("End of \(bookTitle)")
                .font(.title.bold())
                .multilineTextAlignment(.center)
            if model.data?.nextBookId == nil {
                Text("You're all caught up.")
                    .foregroundStyle(.secondary)
            }
            HStack(spacing: 12) {
                Button("Previous Page", systemImage: "arrow.uturn.backward") {
                    go(to: model.pageCount - 1)
                    if model.direction == .vertical {
                        scroll.scrollTo(id: model.pageCount - 1, anchor: .top)
                    }
                }
                .buttonStyle(.glass)
                if model.data?.nextBookId != nil {
                    Button("Next Book", systemImage: "forward.end") {
                        Task { await model.openNextBook(using: client) }
                    }
                    .buttonStyle(.glassProminent)
                    .keyboardShortcut(.defaultAction)
                } else {
                    Button("Close Reader", systemImage: "xmark") { dismissWindow() }
                        .buttonStyle(.glassProminent)
                        .keyboardShortcut(.defaultAction)
                }
            }
            .controlSize(.large)
            .padding(.top, 10)
        }
        .padding(40)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private var bookTitle: String {
        guard let book = model.data?.book else { return "" }
        if let title = book.title, !title.isEmpty { return title }
        return book.label
    }

    // MARK: - Input

    private func handleKey(_ press: KeyPress) -> KeyPress.Result {
        guard model.data != nil else { return .ignored }
        let vertical = model.direction == .vertical
        switch press.key {
        case .leftArrow:
            if vertical { jump(to: model.currentPage - 1) } else { turn(forward: model.direction == .rtl) }
        case .rightArrow:
            if vertical { jump(to: model.currentPage + 1) } else { turn(forward: model.direction != .rtl) }
        case .downArrow:
            if vertical { scrollVertically(by: 120) } else { turn(forward: true) }
        case .upArrow:
            if vertical { scrollVertically(by: -120) } else { turn(forward: false) }
        case .space, .pageDown:
            let backward = press.key == .space && press.modifiers.contains(.shift)
            if vertical {
                if !backward, isAtBottom { go(to: model.pageCount) } else {
                    scrollVertically(by: (backward ? -1 : 1) * viewportHeight * 0.85)
                }
            } else {
                turn(forward: !backward)
            }
        case .pageUp:
            if vertical { scrollVertically(by: -viewportHeight * 0.85) } else { turn(forward: false) }
        case .home:
            jump(to: 0)
        case .end:
            jump(to: model.pageCount - 1)
        case .escape:
            guard let window = NSApp.keyWindow, window.styleMask.contains(.fullScreen) else { return .ignored }
            window.toggleFullScreen(nil)
        default:
            return .ignored
        }
        return .handled
    }

    private func turn(forward: Bool) {
        if model.isAtEnd {
            if !forward { go(to: model.pageCount - 1) }
            return
        }
        go(to: model.currentPage + (forward ? 1 : -1))
        NSCursor.setHiddenUntilMouseMoves(true)
    }

    private func go(to page: Int) {
        let target = min(max(page, 0), model.pageCount)
        guard target != model.position else { return }
        model.position = target
    }

    private func jump(to page: Int) {
        let target = min(max(page, 0), model.pageCount - 1)
        guard target != model.currentPage || model.isAtEnd else { return }
        if model.direction == .vertical {
            scroll.scrollTo(id: target, anchor: .top)
        }
        model.position = target
    }

    private func revealControls() {
        showsControls = true
        hideTask?.cancel()
        hideTask = Task {
            try? await Task.sleep(for: .seconds(2.5))
            guard !Task.isCancelled, !isOverControls else { return }
            showsControls = false
        }
    }

    private func load() {
        Task { await model.load(using: client) }
    }
}

private struct MacPageImage: View {
    let model: ReaderModel
    let index: Int
    var fitsWidth = false

    @Environment(\.apiClient) private var client
    @State private var loaded: (key: String, image: PlatformImage)?
    @State private var failed = false

    private var key: String { "\(model.bookId)/\(index)" }

    private var image: PlatformImage? {
        model.images.cached(bookId: model.bookId, index: index) ?? (loaded?.key == key ? loaded?.image : nil)
    }

    var body: some View {
        ZStack {
            if let image {
                Image(platformImage: image)
                    .resizable()
                    .interpolation(.high)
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
        .task(id: key) {
            failed = false
            guard image == nil else { return }
            let key = key
            if let image = await model.images.image(bookId: model.bookId, index: index, using: client) {
                loaded = (key, image)
            } else {
                failed = !Task.isCancelled
            }
        }
    }
}
