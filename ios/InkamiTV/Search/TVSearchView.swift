import SwiftUI

struct TVSearchView: View {
    @Environment(\.apiClient) private var client
    @State private var model = SearchModel()

    var body: some View {
        NavigationStack {
            ScrollView {
                content
                    .frame(maxWidth: .infinity)
                    .padding(.bottom, 60)
            }
            .scrollClipDisabled()
            .inkamiBackground()
            .searchable(text: $model.query, prompt: "Titles, authors, tags…")
            .task(id: model.trimmedQuery) {
                guard let client else { return }
                await model.search(using: client)
            }
            .tvSeriesDestinations()
        }
    }

    @ViewBuilder
    private var content: some View {
        if model.trimmedQuery.isEmpty {
            ContentUnavailableView(
                "Search your library",
                systemImage: "magnifyingglass",
                description: Text("Find series by title, author, artist or tag.")
            )
        } else if let error = model.error, model.results.isEmpty {
            TVLoadErrorView(title: "Search failed", error: error) {
                guard let client else { return }
                Task { await model.search(using: client) }
            }
        } else if model.results.isEmpty {
            if model.isSearching || model.searchedQuery.isEmpty {
                ProgressView()
            } else {
                ContentUnavailableView.search(text: model.searchedQuery)
            }
        } else {
            VStack(alignment: .leading, spacing: 30) {
                Text(model.total == 1 ? "1 result" : "\(model.total) results")
                    .font(.callout)
                    .foregroundStyle(.secondary)

                TVSeriesGrid(seriesList: model.results) { series in
                    guard let client else { return }
                    await model.loadMoreIfNeeded(after: series, using: client)
                }

                if model.isLoadingMore {
                    ProgressView()
                        .frame(maxWidth: .infinity)
                }
            }
            .opacity(model.isSearching ? 0.6 : 1)
            .animation(.default, value: model.isSearching)
        }
    }
}
