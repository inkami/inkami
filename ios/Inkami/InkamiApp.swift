import SwiftUI

@main
struct InkamiApp: App {
    @State private var session = SessionStore()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(session)
        }
    }
}

struct RootView: View {
    @Environment(SessionStore.self) private var session

    var body: some View {
        Group {
            if let client = session.client {
                switch session.connection {
                case .checking:
                    ConnectingView()
                case .unreachable(let message):
                    ServerUnreachableView(message: message)
                case .offline:
                    OfflineView()
                case .online:
                    MainTabView()
                        .environment(\.apiClient, client)
                }
            } else {
                OnboardingView()
            }
        }
        .animation(.default, value: session.client == nil)
        .animation(.default, value: session.connection)
    }
}

struct MainTabView: View {
    var body: some View {
        TabView {
            Tab("Home", systemImage: "house") {
                HomeView()
            }
            Tab("Settings", systemImage: "gearshape") {
                SettingsView()
            }
            Tab("Search", systemImage: "magnifyingglass", role: .search) {
                SearchView()
            }
        }
        .searchTabActivation()
    }
}

extension View {
    @ViewBuilder
    func searchTabActivation() -> some View {
        if #available(iOS 26, *) {
            tabViewSearchActivation(.searchTabSelection)
        } else {
            self
        }
    }
    
    @ViewBuilder
    func prominentGlassButtonStyle() -> some View {
        if #available(iOS 26, *) {
            self.buttonStyle(.glassProminent)
        } else {
            self.buttonStyle(.borderedProminent)
        }
    }
    
    @ViewBuilder
    func glassButtonStyle() -> some View {
        if #available(iOS 26, *) {
            self.buttonStyle(.glass)
        } else {
            self.buttonStyle(.bordered)
        }
    }
}
