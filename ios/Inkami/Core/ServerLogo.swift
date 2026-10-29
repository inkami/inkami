import SwiftUI

private let logoCache = NSCache<NSURL, PlatformImage>()

struct ServerLogo: View {
    let baseURL: URL
    let logoVersion: Int?

    @State private var loaded: (url: URL, image: PlatformImage)?
    @State private var failedURL: URL?

    private var url: URL? {
        logoVersion.flatMap { try? APIClient.logoURL(baseURL, version: $0) }
    }

    var body: some View {
        Group {
            if let url {
                if let image = logoCache.object(forKey: url as NSURL)
                    ?? (loaded?.url == url ? loaded?.image : nil) {
                    Image(platformImage: image).resizable().scaledToFit()
                } else if failedURL == url {
                    Image("Logo").resizable().scaledToFit()
                } else {
                    Color.clear
                }
            } else {
                Image("Logo").resizable().scaledToFit()
            }
        }
        .accessibilityHidden(true)
        .task(id: url) { await load() }
    }

    private func load() async {
        guard let url, logoCache.object(forKey: url as NSURL) == nil else { return }
        do {
            let (data, response) = try await APIClient.session.data(from: url)
            guard (response as? HTTPURLResponse)?.statusCode == 200,
                  let decoded = PlatformImage(data: data)
            else {
                failedURL = url
                return
            }
            logoCache.setObject(decoded, forKey: url as NSURL)
            withAnimation(.easeOut(duration: 0.2)) { loaded = (url, decoded) }
        } catch {
            if !Task.isCancelled { failedURL = url }
        }
    }
}
