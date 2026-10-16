import UIKit

final class PageImageStore {
    private let cache: NSCache<NSString, UIImage> = {
        let cache = NSCache<NSString, UIImage>()
        cache.countLimit = 24
        return cache
    }()
    private var tasks: [String: Task<UIImage?, Never>] = [:]

    func cached(chapterId: String, index: Int) -> UIImage? {
        cache.object(forKey: key(chapterId, index) as NSString)
    }

    func image(chapterId: String, index: Int, using client: APIClient?) async -> UIImage? {
        let key = key(chapterId, index)
        if let image = cache.object(forKey: key as NSString) { return image }
        if let task = tasks[key] { return await task.value }

        let file = DownloadStore.shared.pageURL(chapterId: chapterId, index: index)
        let task = Task<UIImage?, Never> {
            if let file,
               let data = await Task.detached(operation: { try? Data(contentsOf: file) }).value,
               let image = await Self.decode(data) {
                return image
            }
            guard let client else { return nil }
            let path = "chapters/\(chapterId)/images/\(index)"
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

    func prefetch(chapterId: String, pages: some Sequence<Int>, using client: APIClient?) {
        for index in pages where cached(chapterId: chapterId, index: index) == nil {
            Task { _ = await image(chapterId: chapterId, index: index, using: client) }
        }
    }

    private func key(_ chapterId: String, _ index: Int) -> String {
        "\(chapterId)/\(index)"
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
