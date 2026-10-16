import SwiftUI

struct OfflineView: View {
    @Environment(SessionStore.self) private var session

    var body: some View {
        NavigationStack {
            Group {
                if let url = session.client?.baseURL {
                    DownloadsView(serverURL: url)
                }
            }
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button {
                        Task { await session.checkConnection() }
                    } label: {
                        Label("Reconnect", systemImage: "arrow.clockwise")
                    }
                }
                ToolbarItem(placement: .principal) {
                    Label("Offline", systemImage: "wifi.slash")
                        .labelStyle(.titleAndIcon)
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(.secondary)
                }
            }
        }
    }
}

#Preview {
    OfflineView()
        .environment(SessionStore())
        .environment(DownloadStore.shared)
}
