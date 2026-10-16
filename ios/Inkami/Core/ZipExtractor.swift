import Compression
import Foundation

nonisolated enum ZipExtractor {
    enum Failure: LocalizedError {
        case corrupt
        case unsupportedMethod(UInt16)

        var errorDescription: String? {
            switch self {
            case .corrupt: String(localized: "The downloaded chapter is damaged.")
            case .unsupportedMethod: String(localized: "The downloaded chapter uses an unsupported format.")
            }
        }
    }

    /// Writes every file entry into `directory` and returns the file names in archive order.
    static func extract(_ archive: URL, to directory: URL) throws -> [String] {
        let data = try Data(contentsOf: archive, options: .alwaysMapped)
        let entries = try centralDirectory(of: data)

        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)

        var names: [String] = []
        for entry in entries {
            guard let name = entry.name.split(separator: "/").last.map(String.init),
                  !entry.name.hasSuffix("/"), !name.hasPrefix(".")
            else { continue }

            let header = entry.localHeaderOffset
            guard data.count >= header + 30, data.uint32(at: header) == 0x0403_4b50 else {
                throw Failure.corrupt
            }
            let start = header + 30 + Int(data.uint16(at: header + 26)) + Int(data.uint16(at: header + 28))
            guard data.count >= start + entry.compressedSize else { throw Failure.corrupt }
            let compressed = data[start ..< start + entry.compressedSize]

            let contents: Data
            switch entry.method {
            case 0: contents = Data(compressed)
            case 8: contents = try inflate(compressed, size: entry.uncompressedSize)
            default: throw Failure.unsupportedMethod(entry.method)
            }
            try contents.write(to: directory.appending(path: name))
            names.append(name)
        }
        return names
    }

    private struct Entry {
        let name: String
        let method: UInt16
        let compressedSize: Int
        let uncompressedSize: Int
        let localHeaderOffset: Int
    }

    private static func centralDirectory(of data: Data) throws -> [Entry] {
        // the end of central directory record is 22 bytes plus an optional comment
        let minEOCD = 22
        guard data.count >= minEOCD else { throw Failure.corrupt }
        var eocd = data.count - minEOCD
        let lowest = max(0, data.count - minEOCD - 0xFFFF)
        while eocd >= lowest, data.uint32(at: eocd) != 0x0605_4b50 { eocd -= 1 }
        guard eocd >= lowest else { throw Failure.corrupt }

        let count = Int(data.uint16(at: eocd + 10))
        var offset = Int(data.uint32(at: eocd + 16))

        var entries: [Entry] = []
        for _ in 0 ..< count {
            guard data.count >= offset + 46, data.uint32(at: offset) == 0x0201_4b50 else {
                throw Failure.corrupt
            }
            let nameLength = Int(data.uint16(at: offset + 28))
            let extraLength = Int(data.uint16(at: offset + 30))
            let commentLength = Int(data.uint16(at: offset + 32))
            guard data.count >= offset + 46 + nameLength else { throw Failure.corrupt }
            let nameData = data[offset + 46 ..< offset + 46 + nameLength]

            entries.append(Entry(
                name: String(decoding: nameData, as: UTF8.self),
                method: data.uint16(at: offset + 10),
                compressedSize: Int(data.uint32(at: offset + 20)),
                uncompressedSize: Int(data.uint32(at: offset + 24)),
                localHeaderOffset: Int(data.uint32(at: offset + 42))
            ))
            offset += 46 + nameLength + extraLength + commentLength
        }
        return entries
    }

    /// `COMPRESSION_ZLIB` is raw DEFLATE, which is what ZIP stores
    private static func inflate(_ compressed: Data, size: Int) throws -> Data {
        guard size > 0 else { return Data() }
        var output = Data(count: size)
        let written = output.withUnsafeMutableBytes { out in
            compressed.withUnsafeBytes { input in
                compression_decode_buffer(
                    out.bindMemory(to: UInt8.self).baseAddress!, size,
                    input.bindMemory(to: UInt8.self).baseAddress!, compressed.count,
                    nil, COMPRESSION_ZLIB
                )
            }
        }
        guard written == size else { throw Failure.corrupt }
        return output
    }
}

private extension Data {
    nonisolated func uint16(at offset: Int) -> UInt16 {
        let i = startIndex + offset
        return UInt16(self[i]) | UInt16(self[i + 1]) << 8
    }

    nonisolated func uint32(at offset: Int) -> UInt32 {
        let i = startIndex + offset
        return UInt32(self[i]) | UInt32(self[i + 1]) << 8 | UInt32(self[i + 2]) << 16 | UInt32(self[i + 3]) << 24
    }
}
