import SwiftUI

struct TVServerUnreachableView: View {
    @Environment(SessionStore.self) private var session

    let message: String

    @State private var confirmLogout = false

    var body: some View {
        ContentUnavailableView {
            Label("Can't Reach Server", systemImage: "wifi.exclamationmark")
        } description: {
            VStack(spacing: 8) {
                if let url = session.client?.baseURL {
                    Text(verbatim: url.absoluteString)
                        .monospaced()
                }
                Text(message)
            }
        } actions: {
            HStack(spacing: 30) {
                Button("Try Again") {
                    Task { await session.checkConnection() }
                }
                .buttonStyle(.borderedProminent)

                Button("Log Out", role: .destructive) { confirmLogout = true }
            }
        }
        .background(Color.appBackground.ignoresSafeArea())
        .confirmationDialog(
            "Log out of this server?",
            isPresented: $confirmLogout,
            titleVisibility: .visible
        ) {
            Button("Log Out", role: .destructive) {
                Task { await session.signOut() }
            }
        } message: {
            Text("You can then connect to a different server.")
        }
    }
}

struct TVConnectingView: View {
    var body: some View {
        VStack(spacing: 40) {
            Image("Logo")
                .resizable()
                .scaledToFit()
                .frame(width: 200, height: 200)
            ProgressView()
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color.appBackground)
        .ignoresSafeArea()
    }
}
