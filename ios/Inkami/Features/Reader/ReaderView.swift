import SwiftUI

struct ReaderView: View {
    @Environment(\.apiClient) private var client
    @Environment(\.dismiss) private var dismiss
    @Environment(\.scenePhase) private var scenePhase

    @State private var model: ReaderModel
    @State private var showsControls = true
    @State private var scrubPage: Double?
    @State private var dismissOffset: CGFloat = 0
    @State private var isDismissDrag: Bool?

    init(launch: ReaderLaunch) {
        _model = State(initialValue: ReaderModel(launch: launch))
    }

    var body: some View {
        ZStack {
            // fades out while dragging down, revealing the screen underneath
            Color.black
                .opacity(1 - min(dismissOffset / 500, 1) * 0.8)
                .ignoresSafeArea()

            content
                .offset(y: dismissOffset)
        }
        .presentationBackground(.clear)
        .simultaneousGesture(dismissGesture)
        .preferredColorScheme(.dark)
        .statusBarHidden(!showsControls)
        .persistentSystemOverlays(showsControls ? .automatic : .hidden)
        .animation(.easeInOut(duration: 0.2), value: showsControls)
        .task { if model.data == nil { load() } }
        .onChange(of: model.position) {
            guard let client else { return }
            model.pageChanged(using: client)
        }
        .onChange(of: scenePhase) { _, phase in
            guard phase != .active, let client else { return }
            Task { await model.saveProgress(using: client) }
        }
    }

    private var content: some View {
        ZStack {
            if model.data != nil {
                reader
            } else if let error = model.error {
                ContentUnavailableView {
                    Label("Couldn't open chapter", systemImage: "exclamationmark.triangle")
                } description: {
                    Text(error.localizedDescription)
                } actions: {
                    Button("Try Again") { load() }
                        .buttonStyle(.borderedProminent)
                    Button("Close") { close() }
                }
            } else {
                ProgressView()
            }

            if showsControls || model.data == nil {
                controls
                    .transition(.opacity)
            }
        }
    }

    // MARK: - Drag down to close

    private var dismissGesture: some Gesture {
        DragGesture(minimumDistance: 20)
            .onChanged { value in
                if isDismissDrag == nil {
                    let dx = value.translation.width
                    let dy = value.translation.height
                    isDismissDrag = model.direction != .vertical && !model.isZoomed
                        && dy > 0 && dy > abs(dx) * 1.5
                }
                guard isDismissDrag == true else { return }
                dismissOffset = max(value.translation.height, 0)
            }
            .onEnded { value in
                defer { isDismissDrag = nil }
                guard isDismissDrag == true else { return }
                if value.translation.height > 150 || value.predictedEndTranslation.height > 500 {
                    close()
                } else {
                    withAnimation(.spring(duration: 0.3)) { dismissOffset = 0 }
                }
            }
    }

    // MARK: - Pages

    @ViewBuilder
    private var reader: some View {
        if model.direction == .vertical {
            VerticalReaderView(model: model, onTap: { showsControls.toggle() }) {
                endOfChapter
            }
            .id("vertical-\(model.chapterId)")
        } else {
            PagedReaderView(model: model, onTap: handleTap) {
                endOfChapter
            }
            .id("paged-\(model.chapterId)-\(model.direction.rawValue)")
        }
    }

    private func handleTap(_ fractionX: CGFloat) {
        let forward = model.direction == .rtl ? fractionX < 0.2 : fractionX > 0.8
        let backward = model.direction == .rtl ? fractionX > 0.8 : fractionX < 0.2
        if forward {
            go(to: (model.position ?? 0) + 1)
        } else if backward {
            go(to: (model.position ?? 0) - 1)
        } else {
            showsControls.toggle()
        }
    }

    private func go(to page: Int, animated: Bool = true) {
        let target = min(max(page, 0), model.pageCount)
        guard target != model.position else { return }
        if animated {
            withAnimation(.easeOut(duration: 0.25)) { model.position = target }
        } else {
            model.position = target
        }
    }

    private var endOfChapter: some View {
        VStack(spacing: 16) {
            Image(systemName: "checkmark.circle")
                .font(.system(size: 44))
                .foregroundStyle(.tint)
            Text("End of \(chapterTitle)")
                .font(.title3.bold())
                .multilineTextAlignment(.center)

            if model.data?.nextChapterId != nil {
                Button {
                    guard let client else { return }
                    Task { await model.openNextChapter(using: client) }
                } label: {
                    Label("Next Chapter", systemImage: model.direction == .rtl ? "arrow.left" : "arrow.right")
                        .frame(maxWidth: 240)
                }
                .buttonStyle(.borderedProminent)
                .controlSize(.large)
            } else {
                Text("You're all caught up.")
                    .foregroundStyle(.secondary)
            }

            Button("Close Reader") { close() }
                .padding(.top, 4)
        }
        .padding(32)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    // MARK: - Controls

    private var controls: some View {
        VStack(spacing: 0) {
            topBar
            Spacer()
            if model.data != nil, model.pageCount > 0 {
                bottomBar
            }
        }
    }

    private var topBar: some View {
        HStack(spacing: 12) {
            Button(action: close) {
                Image(systemName: "xmark")
                    .font(.body.weight(.semibold))
                    .frame(width: 36, height: 36)
            }
            .accessibilityLabel("Close")

            VStack(alignment: .leading, spacing: 1) {
                Text(model.data?.manga.name ?? "")
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
                Text(chapterTitle)
                    .font(.subheadline.weight(.semibold))
                    .lineLimit(1)
            }
            .frame(maxWidth: .infinity, alignment: .leading)

            Menu {
                Picker("Reading Direction", selection: $model.direction) {
                    ForEach(ReadingDirection.allCases) { direction in
                        Label(direction.label, systemImage: direction.systemImage).tag(direction)
                    }
                }
            } label: {
                Image(systemName: model.direction.systemImage)
                    .font(.body.weight(.semibold))
                    .frame(width: 36, height: 36)
            }
            .accessibilityLabel("Reading Direction")
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 8)
        .background(.ultraThinMaterial, in: .rect(cornerRadius: 22))
        .padding(.horizontal, 12)
    }

    private var bottomBar: some View {
        let lastPage = Double(max(model.pageCount - 1, 1))
        let shownPage = Int(scrubPage ?? Double(model.currentPage)) + 1

        return VStack(spacing: 6) {
            Text("\(shownPage) / \(model.pageCount)")
                .font(.footnote.monospacedDigit().weight(.medium))

            if model.pageCount > 1 {
                Slider(
                    value: Binding(
                        get: { scrubPage ?? Double(model.currentPage) },
                        set: { scrubPage = $0.rounded() }
                    ),
                    in: 0...lastPage,
                    step: 1
                ) { editing in
                    if !editing, let page = scrubPage {
                        go(to: Int(page), animated: false)
                        scrubPage = nil
                    }
                }
                // in right-to-left mode the first page is on the right
                .environment(\.layoutDirection, model.direction == .rtl ? .rightToLeft : .leftToRight)
                .id(model.direction)
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 10)
        .background(.ultraThinMaterial, in: .rect(cornerRadius: 22))
        .padding(.horizontal, 12)
    }

    private var chapterTitle: String {
        guard let chapter = model.data?.chapter else { return "" }
        if let title = chapter.title, !title.isEmpty { return title }
        if let number = chapter.chapterNumber { return String(localized: "Chapter \(number.formatted())") }
        return String(localized: "Untitled chapter")
    }

    // MARK: - Actions

    private func load() {
        guard let client else { return }
        Task { await model.load(using: client) }
    }

    private func close() {
        if let client {
            Task { await model.saveProgress(using: client) }
        }
        dismiss()
    }
}
