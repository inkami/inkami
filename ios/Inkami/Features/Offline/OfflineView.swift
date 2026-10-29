import SwiftUI

struct OfflineView: View {
    @Environment(SessionStore.self) private var session

    @State private var showProfiles = false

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
                if session.profiles.count > 1 {
                    ToolbarItem(placement: .topBarTrailing) {
                        Button {
                            showProfiles = true
                        } label: {
                            Label("Switch Profile", systemImage: "person.2")
                        }
                    }
                }
                ToolbarItem(placement: .principal) {
                    Label("Offline", systemImage: "wifi.slash")
                        .labelStyle(.titleAndIcon)
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(.secondary)
                }
            }
            .sheet(isPresented: $showProfiles) {
                NavigationStack { ProfilesView(isSheet: true) }
            }
        }
    }
}

#Preview {
    OfflineView()
        .environment(SessionStore())
        .environment(DownloadStore.shared)
}
