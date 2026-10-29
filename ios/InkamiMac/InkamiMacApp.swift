import SwiftUI

@main
struct InkamiMacApp: App {
    @State private var session = SessionStore()
    @State private var events = LibraryEvents()

    var body: some Scene {
        WindowGroup("Inkami", id: "main") {
            MacRootView()
                .environment(session)
                .environment(events)
                .environment(UserSettingsStore.shared)
                .frame(minWidth: 760, minHeight: 480)
        }
        .defaultSize(width: 1240, height: 820)
        .windowToolbarStyle(.unified)
        .commands {
            SidebarCommands()
            ToolbarCommands()
            CommandGroup(replacing: .newItem) {}
        }

        WindowGroup("Reader", id: "reader", for: ReaderWindowValue.self) { $value in
            if let value {
                MacReaderWindow(value: value)
                    .environment(session)
                    .environment(events)
                    .environment(UserSettingsStore.shared)
            }
        }
        .defaultSize(width: 860, height: 1080)
        .windowToolbarStyle(.unifiedCompact)
        .commandsRemoved()

        Settings {
            MacSettingsView()
                .environment(session)
                .environment(UserSettingsStore.shared)
        }
    }
}

/// Identifies a reader window. Opening the same book twice brings its window to the front.
struct ReaderWindowValue: Codable, Hashable {
    let bookId: String
    /// 0-based page to open at.
    var startPage: Int

    init(bookId: String, savedPage: Int?, totalPages: Int?) {
        self.bookId = bookId
        startPage = ReaderLaunch(bookId: bookId, savedPage: savedPage, totalPages: totalPages).startPage
    }

    var launch: ReaderLaunch {
        ReaderLaunch(bookId: bookId, savedPage: startPage + 1, totalPages: nil)
    }
}

/// Lets the main window refresh when a reader window saved progress.
@Observable
final class LibraryEvents {
    private(set) var progressRevision = 0

    func progressChanged() {
        progressRevision += 1
    }
}

struct MacRootView: View {
    @Environment(SessionStore.self) private var session

    var body: some View {
        Group {
            if let client = session.client {
                switch session.connection {
                case .checking:
                    ProgressView("Connecting…")
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                case .unreachable(let message):
                    MacServerUnreachableView(message: message)
                case .online, .offline:
                    MacMainView()
                        .id(ObjectIdentifier(client))
                        .environment(\.apiClient, client)
                        .task(id: ObjectIdentifier(client)) {
                            await UserSettingsStore.shared.load(using: client)
                        }
                }
            } else {
                MacOnboardingView()
            }
        }
        .animation(.default, value: session.client == nil)
        .animation(.default, value: session.connection)
    }
}
