import Foundation

enum APIError: LocalizedError {
    /// The server answered with a non-2xx status. `message` is the server's `error` field if present.
    case http(status: Int, message: String?)
    case notAnInkamiServer
    case invalidURL
    case invalidResponse
    /// The refresh token is no longer valid; the user has to log in again.
    case sessionExpired

    var errorDescription: String? {
        switch self {
        case .http(let status, let message):
            message ?? HTTPURLResponse.localizedString(forStatusCode: status).capitalized
        case .notAnInkamiServer:
            String(localized: "No Inkami server was found at this address.")
        case .invalidURL:
            String(localized: "Please enter a valid server address.")
        case .invalidResponse:
            String(localized: "The server sent an unexpected response.")
        case .sessionExpired:
            String(localized: "Your session has expired. Please log in again.")
        }
    }

    var status: Int? {
        if case .http(let status, _) = self { return status }
        return nil
    }
}

/// Shape of error bodies sent by the Inkami API.
nonisolated struct ServerErrorBody: Decodable {
    let error: String?
    let requiresTOTP: Bool?
}
