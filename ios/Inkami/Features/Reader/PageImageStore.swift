import Foundation
import UIKit

final class PageImageStore {
    private let cache: NSCache<NSString, UIImage> = {
        let cache = NSCache<NSString, UIImage>()
        cache.countLimit = 24
        return cache
    }()
    private var tasks: [String: Task<UIImage?, Never>] = [:]

    func cached(bookId: String, index: Int) -> UIImage? {
        cache.object(forKey: key(bookId, index) as NSString)
    }

    func image(bookId: String, index: Int, using client: APIClient?) async -> UIImage? {
        let key = key(bookId, index)
        if let image = cache.object(forKey: key as NSString) { return image }
        if let task = tasks[key] { return await task.value }

        #if os(tvOS)
        let file: URL? = nil
        #else
        let file = DownloadStore.shared.pageURL(bookId: bookId, index: index)
        #endif
        let task = Task<UIImage?, Never> {
            if let file,
               let data = await Task.detached(operation: { try? Data(contentsOf: file) }).value,
               let image = await Self.decode(data) {
                return image
            }
            guard let client else { return nil }
            let path = "books/\(bookId)/images/\(index)"
            if let data = try? await client.data(path), let image = await Self.decode(data) {
                return image
            }
            // formats UIKit can't decode are converted by the server
            if let data = try? await client.data(path, query: [URLQueryItem(name: "format", value: "jpeg")]) {
                return await Self.decode(data)
            }
            return nil
        }
        tasks[key] = task
        let image = await task.value
        tasks[key] = nil
        if let image { cache.setObject(image, forKey: key as NSString) }
        return image
    }

    func prefetch(bookId: String, pages: some Sequence<Int>, using client: APIClient?) {
        for index in pages where cached(bookId: bookId, index: index) == nil {
            Task { _ = await image(bookId: bookId, index: index, using: client) }
        }
    }

    private func key(_ bookId: String, _ index: Int) -> String {
        "\(bookId)/\(index)"
    }

    private static func decode(_ data: Data) async -> UIImage? {
        await Task.detached(priority: .userInitiated) {
            guard let image = UIImage(data: data) else { return nil }
            if let prepared = image.preparingForDisplay() { return prepared }
            // e.g. palette PNGs, whose color space can't be decoded for display directly
            let format = UIGraphicsImageRendererFormat()
            format.scale = image.scale
            return UIGraphicsImageRenderer(size: image.size, format: format).image { _ in
                image.draw(at: .zero)
            }
        }.value
    }
}
