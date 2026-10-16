import SwiftUI

struct VerticalReaderView<EndPage: View>: View {
    let model: ReaderModel
    var onTap: () -> Void
    @ViewBuilder var endPage: EndPage

    @Environment(\.apiClient) private var client

    var body: some View {
        @Bindable var model = model

        ScrollViewReader { proxy in
            ScrollView(.vertical) {
                LazyVStack(spacing: 0) {
                    ForEach(0..<model.pageCount, id: \.self) { index in
                        VerticalPageView(model: model, index: index)
                    }
                    endPage
                        .frame(minHeight: 420)
                        .id(model.pageCount)
                }
                .scrollTargetLayout()
            }
            .scrollPosition(id: $model.position, anchor: .top)
            .scrollIndicators(.hidden)
            .contentShape(.rect)
            .onTapGesture(perform: onTap)
            .ignoresSafeArea()
            .task {
                let start = model.currentPage
                guard let client, start > 0 else { return }
                _ = await model.images.image(chapterId: model.chapterId, index: start, using: client)
                try? await Task.sleep(for: .milliseconds(150))
                proxy.scrollTo(start, anchor: .top)
            }
        }
    }
}

private struct VerticalPageView: View {
    let model: ReaderModel
    let index: Int

    @Environment(\.apiClient) private var client
    @State private var image: UIImage?

    var body: some View {
        Group {
            if let image {
                Image(uiImage: image)
                    .resizable()
                    .scaledToFit()
            } else {
                Color.white.opacity(0.04)
                    .aspectRatio(0.7, contentMode: .fit)
                    .overlay { ProgressView() }
            }
        }
        .frame(maxWidth: .infinity)
        .task(id: "\(model.chapterId)/\(index)") {
            image = model.images.cached(chapterId: model.chapterId, index: index)
            guard image == nil, let client else { return }
            image = await model.images.image(chapterId: model.chapterId, index: index, using: client)
        }
    }
}
