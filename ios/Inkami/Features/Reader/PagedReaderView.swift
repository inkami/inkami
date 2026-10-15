import SwiftUI

struct PagedReaderView<EndPage: View>: View {
    let model: ReaderModel
    var onTap: (_ fractionX: CGFloat) -> Void
    @ViewBuilder var endPage: EndPage

    var body: some View {
        @Bindable var model = model

        ScrollView(.horizontal) {
            LazyHStack(spacing: 0) {
                ForEach(0...model.pageCount, id: \.self) { index in
                    Group {
                        if index < model.pageCount {
                            PageView(model: model, index: index, onTap: onTap)
                        } else {
                            endPage
                        }
                    }
                    .environment(\.layoutDirection, .leftToRight)
                    .containerRelativeFrame([.horizontal, .vertical])
                }
            }
            .scrollTargetLayout()
        }
        .scrollTargetBehavior(.paging)
        .scrollPosition(id: $model.position)
        .scrollIndicators(.hidden)
        .environment(\.layoutDirection, model.direction == .rtl ? .rightToLeft : .leftToRight)
        .ignoresSafeArea()
    }
}

private struct PageView: View {
    let model: ReaderModel
    let index: Int
    var onTap: (CGFloat) -> Void

    @Environment(\.apiClient) private var client
    @State private var image: UIImage?
    @State private var failed = false

    var body: some View {
        ZStack {
            if let image {
                ZoomableImageView(image: image, onTap: onTap) { isZoomed in
                    model.isZoomed = isZoomed
                }
            } else {
                Color.black.opacity(0.001)
                    .onTapGesture(coordinateSpace: .local) { _ in onTap(0.5) }
                if failed {
                    Label("Couldn't load page", systemImage: "exclamationmark.triangle")
                        .foregroundStyle(.secondary)
                } else {
                    ProgressView()
                }
            }
        }
        .task(id: "\(model.chapterId)/\(index)") {
            image = model.images.cached(chapterId: model.chapterId, index: index)
            guard image == nil, let client else { return }
            failed = false
            image = await model.images.image(chapterId: model.chapterId, index: index, using: client)
            failed = image == nil && !Task.isCancelled
        }
    }
}
