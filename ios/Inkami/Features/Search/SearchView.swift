import SwiftUI

struct SearchView: View {
    var body: some View {
        NavigationStack {
            ContentUnavailableView(
                "Search is coming soon",
                systemImage: "magnifyingglass",
                description: Text("You'll be able to search your library here.")
            )
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .inkamiBackground()
            .navigationTitle("Search")
        }
    }
}

#Preview {
    SearchView()
}
