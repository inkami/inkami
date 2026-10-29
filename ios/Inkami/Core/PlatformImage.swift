import SwiftUI

#if os(macOS)
import AppKit

typealias PlatformImage = NSImage

extension Image {
    init(platformImage: NSImage) {
        self.init(nsImage: platformImage)
    }
}
#else
import UIKit

typealias PlatformImage = UIImage

extension Image {
    init(platformImage: UIImage) {
        self.init(uiImage: platformImage)
    }
}
#endif

extension PlatformImage {
    static func decoded(from data: Data) async -> PlatformImage? {
        #if os(macOS)
        let cgImage = await Task.detached(priority: .userInitiated) { () -> CGImage? in
            guard let source = CGImageSourceCreateWithData(data as CFData, nil) else { return nil }
            return CGImageSourceCreateImageAtIndex(
                source, 0, [kCGImageSourceShouldCacheImmediately: true] as CFDictionary
            )
        }.value
        return cgImage.map { NSImage(cgImage: $0, size: NSSize(width: $0.width, height: $0.height)) }
        #else
        await Task.detached(priority: .userInitiated) {
            guard let image = UIImage(data: data) else { return nil }
            if let prepared = image.preparingForDisplay() { return prepared }
            let format = UIGraphicsImageRendererFormat()
            format.scale = image.scale
            return UIGraphicsImageRenderer(size: image.size, format: format).image { _ in
                image.draw(at: .zero)
            }
        }.value
        #endif
    }
}
