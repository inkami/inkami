import SwiftUI

struct OfflineView: View {
    @Environment(SessionStore.self) private var session

    var body: some View {
        NavigationStack {
            ContentUnavailableView {
                Label("Downloads Coming Soon", systemImage: "arrow.down.circle")
            } description: {
                Text("You're offline. Soon you'll be able to read downloaded chapters here.")
            } actions: {
                Button {
                    Task { await session.checkConnection() }
                } label: {
                    Text("Reconnect").bold()
                }
                .prominentGlassButtonStyle()
                .controlSize(.large)
            }
            .background(Color.appBackground.ignoresSafeArea())
            .navigationTitle("Offline")
        }
    }
}

#Preview {
    OfflineView()
        .environment(SessionStore())
}
