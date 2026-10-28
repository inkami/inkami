import SwiftUI
import UIKit

/// Decoded images kept in memory; the encoded bytes are additionally cached on disk by `URLCache`.
private let imageCache: NSCache<NSString, UIImage> = {
    let cache = NSCache<NSString, UIImage>()
    cache.countLimit = 300
    return cache
}()

/// Loads an image from an authenticated API path, e.g. `series/abc/cover?v=1`.
struct RemoteImage: View {
    let path: String
    /// Hides the loaded image behind a heavy blur, see `blurredCover`.
    var blurred = false
    var placeholder = "photo"

    @Environment(\.apiClient) private var client
    @State private var image: UIImage?
    @State private var failed = false

    var body: some View {
        ZStack {
            Rectangle().fill(Color.muted)

            if let image {
                Image(uiImage: image)
                    .resizable()
                    .scaledToFill()
                    .blurredCover(blurred)
                    .transition(.opacity)
            } else if failed {
                Image(systemName: placeholder)
                    .font(.title2)
                    .foregroundStyle(.secondary)
            }
        }
        .task(id: path) { await load() }
    }

    private func load() async {
        guard let client else { return }
        let key = "\(client.baseURL.absoluteString)|\(path)" as NSString

        if let cached = imageCache.object(forKey: key) {
            image = cached
            return
        }

        failed = false
        do {
            let data = try await client.data(path)
            let decoded = await Task.detached(priority: .userInitiated) {
                UIImage(data: data)?.preparingForDisplay()
            }.value
            guard let decoded else {
                failed = true
                return
            }
            imageCache.setObject(decoded, forKey: key)
            withAnimation(.easeOut(duration: 0.2)) { image = decoded }
        } catch {
            // a cancelled task means the view scrolled away, not that the image is broken
            if !Task.isCancelled { failed = true }
        }
    }
}

extension View {
    @ViewBuilder
    func blurredCover(_ blurred: Bool, radius: CGFloat = 16) -> some View {
        if blurred {
            self
                .blur(radius: radius, opaque: true)
                .overlay {
                    Image(systemName: "eye.slash")
                        .font(radius < 12 ? .caption : .title2)
                        .foregroundStyle(.white.opacity(0.85))
                        .shadow(radius: 3)
                }
        } else {
            self
        }
    }
}
