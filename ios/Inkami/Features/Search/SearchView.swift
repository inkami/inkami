import SwiftUI

struct SearchView: View {
    @Environment(\.apiClient) private var client
    @State private var model = SearchModel()

    var body: some View {
        NavigationStack {
            content
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .inkamiBackground()
                .navigationTitle("Search")
                .task(id: model.trimmedQuery) {
                    guard let client else { return }
                    await model.search(using: client)
                }
                .navigationDestination(for: SeriesRoute.self) { SeriesDetailView(route: $0) }
        }
        .searchable(text: $model.query, prompt: "Titles, authors, tags…")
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
            ContentUnavailableView {
                Label("Search failed", systemImage: "wifi.exclamationmark")
            } description: {
                Text(error.localizedDescription)
            } actions: {
                Button("Try Again") {
                    guard let client else { return }
                    Task { await model.search(using: client) }
                }
                .buttonStyle(.borderedProminent)
            }
        } else if model.results.isEmpty {
            if model.isSearching || model.searchedQuery.isEmpty {
                ProgressView()
            } else {
                ContentUnavailableView.search(text: model.searchedQuery)
            }
        } else {
            results
        }
    }

    private var results: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Text(model.total == 1 ? "1 result" : "\(model.total) results")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .padding(.horizontal)

                SeriesGrid(seriesList: model.results) { series in
                    guard let client else { return }
                    await model.loadMoreIfNeeded(after: series, using: client)
                }

                if model.isLoadingMore {
                    ProgressView()
                        .frame(maxWidth: .infinity)
                        .padding()
                }
            }
            .padding(.vertical)
        }
        .scrollDismissesKeyboard(.immediately)
        .opacity(model.isSearching ? 0.6 : 1)
        .animation(.default, value: model.isSearching)
    }
}

#Preview {
    SearchView()
}
