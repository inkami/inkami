import SwiftUI

@main
struct InkamiApp: App {
    @UIApplicationDelegateAdaptor private var appDelegate: AppDelegate
    @State private var session = SessionStore()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(session)
                .environment(DownloadStore.shared)
                .environment(UserSettingsStore.shared)
        }
    }
}

final class AppDelegate: NSObject, UIApplicationDelegate {
    func application(
        _ application: UIApplication,
        handleEventsForBackgroundURLSession identifier: String,
        completionHandler: @escaping () -> Void
    ) {
        DownloadStore.shared.backgroundCompletionHandler = completionHandler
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
                        .id(ObjectIdentifier(client))
                        .environment(\.apiClient, client)
                        .task(id: ObjectIdentifier(client)) {
                            await UserSettingsStore.shared.load(using: client)
                        }
                }
            } else {
                OnboardingView()
            }
        }
        .animation(.default, value: session.client == nil)
        .animation(.default, value: session.connection)
        .onChange(of: session.connection, initial: true) {
            DownloadStore.shared.attach(session.connection == .online ? session.client : nil)
        }
        .onChange(of: session.client.map(ObjectIdentifier.init)) {
            DownloadStore.shared.attach(session.connection == .online ? session.client : nil)
        }
    }
}

struct MainTabView: View {
    var body: some View {
        TabView {
            Tab("Home", systemImage: "house") {
                HomeView()
            }
            Tab("Library", systemImage: "books.vertical") {
                LibraryTab()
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
