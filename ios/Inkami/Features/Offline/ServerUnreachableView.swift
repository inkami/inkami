import SwiftUI

struct ServerUnreachableView: View {
    @Environment(SessionStore.self) private var session

    let message: String

    @State private var confirmLogout = false

    var body: some View {
        NavigationStack {
            ContentUnavailableView {
                Label("Can't Reach Server", systemImage: "wifi.exclamationmark")
            } description: {
                VStack(spacing: 8) {
                    if let url = session.client?.baseURL {
                        Text(verbatim: url.absoluteString)
                            .font(.subheadline.monospaced())
                    }
                    Text(message)
                }
            } actions: {
                VStack(spacing: 12) {
                    Button {
                        Task { await session.checkConnection() }
                    } label: {
                        Text("Try Again").bold().frame(maxWidth: 260)
                    }
                    .prominentGlassButtonStyle()

                    Button {
                        session.goOffline()
                    } label: {
                        Text("Continue Offline").frame(maxWidth: 260)
                    }
                    .glassButtonStyle()

                    Button("Log Out", role: .destructive) { confirmLogout = true }
                        .padding(.top, 4)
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
                .controlSize(.large)
            }
            .background(Color.appBackground.ignoresSafeArea())
        }
    }
}

struct ConnectingView: View {
    var body: some View {
        VStack(spacing: 16) {
            Image("Logo")
                .resizable()
                .scaledToFit()
                .frame(width: 88, height: 88)
            ProgressView()
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color.appBackground.ignoresSafeArea())
    }
}

#Preview {
    ServerUnreachableView(message: "Could not connect to the server.")
        .environment(SessionStore())
}
