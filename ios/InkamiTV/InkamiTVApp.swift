import SwiftUI

@main
struct InkamiTVApp: App {
    @State private var session = SessionStore()

    var body: some Scene {
        WindowGroup {
            TVRootView()
                .environment(session)
                .environment(UserSettingsStore.shared)
        }
    }
}

struct TVRootView: View {
    @Environment(SessionStore.self) private var session

    var body: some View {
        Group {
            if let client = session.client {
                switch session.connection {
                case .checking:
                    TVConnectingView()
                case .unreachable(let message):
                    TVServerUnreachableView(message: message)
                case .online, .offline:
                    // Apple TV has no downloads, so there is nothing to read offline
                    TVMainTabView()
                        .id(ObjectIdentifier(client))
                        .environment(\.apiClient, client)
                        .task(id: ObjectIdentifier(client)) {
                            await UserSettingsStore.shared.load(using: client)
                        }
                }
            } else {
                TVOnboardingView()
            }
        }
        .animation(.default, value: session.client == nil)
        .animation(.default, value: session.connection)
    }
}

struct TVMainTabView: View {
    var body: some View {
        TabView {
            Tab("Home", systemImage: "house") {
                TVHomeView()
            }
            Tab("Library", systemImage: "books.vertical") {
                NavigationStack {
                    TVLibraryView()
                        .tvSeriesDestinations()
                }
            }
            Tab("Search", systemImage: "magnifyingglass", role: .search) {
                TVSearchView()
            }
            Tab("Settings", systemImage: "gearshape") {
                TVSettingsView()
            }
        }
    }
}

extension View {
    func tvSeriesDestinations() -> some View {
        navigationDestination(for: SeriesRoute.self) { TVSeriesDetailView(route: $0) }
            .navigationDestination(for: LibraryRoute.self) { TVLibraryView(route: $0) }
    }
}
