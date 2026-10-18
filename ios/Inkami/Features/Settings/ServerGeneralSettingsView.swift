import PhotosUI
import SwiftUI
import UIKit

private struct GeneralServerSettings: Decodable {
    var concurrencyLimit: Int?
    var metadataFetchConcurrency: Int?
    var saveChapterCoversSeparately: Bool?
    var convertUnsupportedToCbz: Bool?
    var deleteOriginalAfterConversion: Bool?
    var renameZipToCbz: Bool?
    var skipImageValidationDuringScan: Bool?
    var allowUserRegistration: Bool?
    var createOptimisedMangaCovers: Bool?
    var serverName: String?
}

private let serverNameMaxLength = 64

struct ServerGeneralSettingsView: View {
    @Environment(\.apiClient) private var client
    @Environment(SessionStore.self) private var session

    @State private var loaded = false
    @State private var loadError: Error?
    @State private var actionError: String?

    @State private var convertUnsupportedToCbz = false
    @State private var deleteOriginalAfterConversion = false
    @State private var renameZipToCbz = false
    @State private var saveChapterCoversSeparately = true
    @State private var createOptimisedMangaCovers = true
    @State private var skipImageValidationDuringScan = true
    @State private var concurrencyLimit = 12
    @State private var metadataFetchConcurrency = 5
    @State private var allowUserRegistration = false

    @State private var serverName = ""
    @State private var savedServerName = ""
    @State private var isSavingName = false
    @FocusState private var isEditingName: Bool
    @State private var logoItem: PhotosPickerItem?
    @State private var isUpdatingLogo = false

    @State private var pendingSaves: [String: Task<Void, Never>] = [:]

    @State private var confirmCleanup: Cleanup?
    @State private var runningCleanup: Cleanup?
    @State private var finishedCleanup: Cleanup?

    @State private var isDownloadingLog = false
    @State private var logFile: LogFile?

    private enum Cleanup: String, Identifiable {
        case chapterCovers = "chaptercovers"
        case mangaCovers = "mangacovers"

        var id: String { rawValue }

        var title: LocalizedStringKey {
            switch self {
            case .chapterCovers: "Delete Separate Chapter Covers"
            case .mangaCovers: "Delete Optimised Manga Covers"
            }
        }

        var description: LocalizedStringKey {
            switch self {
            case .chapterCovers:
                "Delete all separately saved chapter cover images. This will not delete any embedded covers inside chapter archives."
            case .mangaCovers:
                "Delete all optimised manga cover images. This will not delete any original cover images."
            }
        }
    }

    private struct LogFile: Identifiable {
        let url: URL
        var id: URL { url }
    }

    private struct SettingBody<Value: Encodable>: Encodable {
        let value: Value
    }

    var body: some View {
        content
            .inkamiBackground()
            .navigationTitle("General")
            .navigationBarTitleDisplayMode(.inline)
            .task { await load() }
            .alert(
                "Something went wrong",
                isPresented: Binding(get: { actionError != nil }, set: { if !$0 { actionError = nil } })
            ) {
                Button("OK", role: .cancel) {}
            } message: {
                Text(actionError ?? "")
            }
            .sheet(item: $logFile) { file in
                ActivityView(items: [file.url])
                    .presentationDetents([.medium, .large])
            }
    }

    @ViewBuilder
    private var content: some View {
        if loaded {
            Form {
                brandingSection
                scanSection
                cleanupSection
                otherSection
            }
        } else if let loadError {
            ContentUnavailableView {
                Label("Couldn't load settings", systemImage: "exclamationmark.triangle")
            } description: {
                Text(loadError.localizedDescription)
            } actions: {
                Button("Try Again") { Task { await load() } }
            }
        } else {
            ProgressView()
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
    }

    // MARK: - Sections

    private var brandingSection: some View {
        Section {
            HStack {
                Text("Name")
                TextField("Server Name", text: $serverName)
                    .multilineTextAlignment(.trailing)
                    .focused($isEditingName)
                    .submitLabel(.done)
                    .onSubmit(saveServerName)
                    .onChange(of: serverName) { _, newValue in
                        if newValue.count > serverNameMaxLength {
                            serverName = String(newValue.prefix(serverNameMaxLength))
                        }
                    }
                    .onChange(of: isEditingName) { _, editing in
                        if !editing { saveServerName() }
                    }
                if isSavingName { ProgressView() }
            }

            if let url = client?.baseURL {
                HStack(spacing: 12) {
                    ServerLogo(baseURL: url, logoVersion: session.logoVersion)
                        .frame(width: 44, height: 44)
                    VStack(alignment: .leading, spacing: 6) {
                        PhotosPicker(selection: $logoItem, matching: .images) {
                            Text("Upload Logo")
                        }
                        if session.logoVersion != nil {
                            Button("Reset to Default Logo", role: .destructive, action: resetLogo)
                        }
                    }
                    .buttonStyle(.borderless)
                    .disabled(isUpdatingLogo)
                    Spacer()
                    if isUpdatingLogo { ProgressView() }
                }
                .onChange(of: logoItem) { _, item in
                    guard let item else { return }
                    logoItem = nil
                    uploadLogo(item)
                }
            }
        } header: {
            Text("Branding")
        } footer: {
            Text("Shown in the apps, the browser tab, OPDS feeds, two-factor apps and webhooks. Square logos work best.")
        }
        .inkamiCardRows()
    }

    private var scanSection: some View {
        Section {
            toggle(
                "Convert Unsupported Formats to CBZ",
                "If enabled, unsupported file formats will be converted to CBZ format during the scanning process.",
                key: "convertUnsupportedToCbz",
                value: $convertUnsupportedToCbz
            )
            toggle(
                "Delete Original After Conversion",
                "If enabled, the original files will be deleted after conversion to CBZ format.",
                key: "deleteOriginalAfterConversion",
                value: $deleteOriginalAfterConversion
            )
            toggle(
                "Rename ZIP Files to CBZ",
                "If enabled, ZIP files will be renamed to CBZ files during the scanning process.",
                key: "renameZipToCbz",
                value: $renameZipToCbz
            )
            toggle(
                "Create Optimised Chapter Covers",
                "Saves optimised chapter covers as separate files instead of reading them from the chapter archives. Faster, but uses more disk space (~20-50KB per chapter).",
                key: "saveChapterCoversSeparately",
                value: $saveChapterCoversSeparately
            )
            toggle(
                "Create Optimised Manga Covers",
                "Creates optimised manga covers during scans. Speeds up manga lists, but uses more disk space (~20-50KB per manga).",
                key: "createOptimisedMangaCovers",
                value: $createOptimisedMangaCovers
            )
            toggle(
                "Skip Image Validation During Scan",
                "Significantly speeds up scans and reduces resource usage, but may result in slightly wrong page counts. **Recommended to keep enabled** unless you frequently encounter invalid images.",
                key: "skipImageValidationDuringScan",
                value: $skipImageValidationDuringScan
            )
            stepper(
                "Scan Concurrency Limit",
                "Higher numbers scan faster, but may increase resource usage.",
                key: "concurrencyLimit",
                value: $concurrencyLimit
            )
            stepper(
                "Metadata Fetch Concurrency",
                "Higher numbers fetch metadata faster, but may increase resource usage.",
                key: "metadataFetchConcurrency",
                value: $metadataFetchConcurrency
            )
        } header: {
            Text("Scan Settings")
        } footer: {
            Text("[Learn more about optimised covers](https://inkami.org/docs/guides/optimised_covers)")
        }
        .inkamiCardRows()
    }

    private var cleanupSection: some View {
        Section("Cleanup") {
            cleanupButton(.chapterCovers)
            cleanupButton(.mangaCovers)
        }
        .inkamiCardRows()
        .confirmationDialog(
            confirmCleanup.map { Text($0.title) } ?? Text(""),
            isPresented: Binding(get: { confirmCleanup != nil }, set: { if !$0 { confirmCleanup = nil } }),
            titleVisibility: .visible,
            presenting: confirmCleanup
        ) { cleanup in
            Button("Delete", role: .destructive) { run(cleanup) }
        } message: { cleanup in
            Text(cleanup.description)
        }
    }

    private var otherSection: some View {
        Section("Other") {
            toggle(
                "Allow User Registration",
                "If enabled, new users can register an account themselves.",
                key: "allowUserRegistration",
                value: $allowUserRegistration
            )

            Button {
                downloadLog()
            } label: {
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Download Log File")
                        Text("Useful for debugging and when reporting issues.")
                            .font(.caption)
                            .foregroundStyle(Color.secondary)
                    }
                    Spacer()
                    if isDownloadingLog {
                        ProgressView()
                    } else {
                        Image(systemName: "square.and.arrow.down")
                    }
                }
            }
            .disabled(isDownloadingLog)
        }
        .inkamiCardRows()
    }

    // MARK: - Rows

    private func toggle(
        _ title: LocalizedStringKey,
        _ description: LocalizedStringKey,
        key: String,
        value: Binding<Bool>
    ) -> some View {
        Toggle(isOn: Binding(
            get: { value.wrappedValue },
            set: { newValue in
                value.wrappedValue = newValue
                Task {
                    if await !save(key, newValue) { value.wrappedValue = !newValue }
                }
            }
        )) {
            VStack(alignment: .leading, spacing: 2) {
                Text(title)
                Text(description)
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
        }
    }

    private func stepper(
        _ title: LocalizedStringKey,
        _ description: LocalizedStringKey,
        key: String,
        value: Binding<Int>
    ) -> some View {
        Stepper(value: Binding(
            get: { value.wrappedValue },
            set: { newValue in
                value.wrappedValue = newValue
                scheduleSave(key, newValue)
            }
        ), in: 1...100) {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text(title)
                    Text(description)
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
                Spacer()
                Text(value.wrappedValue, format: .number)
                    .monospacedDigit()
                    .foregroundStyle(.secondary)
                    .contentTransition(.numericText(value: Double(value.wrappedValue)))
            }
        }
    }

    private func cleanupButton(_ cleanup: Cleanup) -> some View {
        Button(role: .destructive) {
            confirmCleanup = cleanup
        } label: {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text(cleanup.title)
                    Text(cleanup.description)
                        .font(.caption)
                        .foregroundStyle(Color.secondary)
                }
                Spacer()
                if runningCleanup == cleanup {
                    ProgressView()
                } else if finishedCleanup == cleanup {
                    Image(systemName: "checkmark")
                        .foregroundStyle(.green)
                        .transition(.scale.combined(with: .opacity))
                } else {
                    Image(systemName: "trash")
                }
            }
        }
        .disabled(runningCleanup != nil)
    }

    // MARK: - Actions

    private func load() async {
        guard let client else { return }
        do {
            let settings: GeneralServerSettings = try await client.get("settings")
            convertUnsupportedToCbz = settings.convertUnsupportedToCbz ?? convertUnsupportedToCbz
            deleteOriginalAfterConversion = settings.deleteOriginalAfterConversion ?? deleteOriginalAfterConversion
            renameZipToCbz = settings.renameZipToCbz ?? renameZipToCbz
            saveChapterCoversSeparately = settings.saveChapterCoversSeparately ?? saveChapterCoversSeparately
            createOptimisedMangaCovers = settings.createOptimisedMangaCovers ?? createOptimisedMangaCovers
            skipImageValidationDuringScan = settings.skipImageValidationDuringScan ?? skipImageValidationDuringScan
            concurrencyLimit = settings.concurrencyLimit ?? concurrencyLimit
            metadataFetchConcurrency = settings.metadataFetchConcurrency ?? metadataFetchConcurrency
            allowUserRegistration = settings.allowUserRegistration ?? allowUserRegistration
            if !isEditingName {
                serverName = settings.serverName ?? session.serverName ?? "Inkami"
                savedServerName = serverName
            }
            loaded = true
            loadError = nil
        } catch {
            if !loaded, !Task.isCancelled { loadError = error }
        }
    }

    private func save<Value: Encodable>(_ key: String, _ value: Value) async -> Bool {
        guard let client else { return false }
        do {
            try await client.request("PUT", "settings/\(key)", body: SettingBody(value: value))
            return true
        } catch {
            actionError = error.localizedDescription
            return false
        }
    }

    private func saveServerName() {
        guard !isSavingName else { return }
        let name = serverName.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !name.isEmpty, name != savedServerName else {
            serverName = savedServerName
            return
        }
        serverName = name
        isSavingName = true
        Task {
            defer { isSavingName = false }
            if await save("serverName", name) {
                savedServerName = name
                session.setServerName(name)
            } else {
                serverName = savedServerName
            }
        }
    }

    private struct LogoUploaded: Decodable {
        let logoVersion: Int
    }

    private func uploadLogo(_ item: PhotosPickerItem) {
        guard let client else { return }
        isUpdatingLogo = true
        Task {
            defer { isUpdatingLogo = false }
            do {
                guard let data = try await item.loadTransferable(type: Data.self),
                      let png = UIImage(data: data)?.logoPNG()
                else { throw APIError.invalidResponse }
                let response = try await client.upload(
                    "logo", method: "PUT", field: "logo",
                    fileName: "logo.png", mimeType: "image/png", data: png
                )
                let uploaded = try APIClient.decoder.decode(LogoUploaded.self, from: response)
                session.setLogoVersion(uploaded.logoVersion)
            } catch {
                actionError = error.localizedDescription
            }
        }
    }

    private func resetLogo() {
        guard let client else { return }
        isUpdatingLogo = true
        Task {
            defer { isUpdatingLogo = false }
            do {
                try await client.request("DELETE", "logo")
                session.setLogoVersion(nil)
            } catch {
                actionError = error.localizedDescription
            }
        }
    }

    private func scheduleSave(_ key: String, _ value: Int) {
        pendingSaves[key]?.cancel()
        pendingSaves[key] = Task {
            try? await Task.sleep(for: .milliseconds(600))
            guard !Task.isCancelled else { return }
            await save(key, value)
        }
    }

    private func run(_ cleanup: Cleanup) {
        guard let client else { return }
        runningCleanup = cleanup
        Task {
            do {
                try await client.request("DELETE", "scans/\(cleanup.rawValue)")
                runningCleanup = nil
                withAnimation { finishedCleanup = cleanup }
                try? await Task.sleep(for: .seconds(1.5))
                withAnimation { if finishedCleanup == cleanup { finishedCleanup = nil } }
            } catch {
                runningCleanup = nil
                actionError = error.localizedDescription
            }
        }
    }

    private func downloadLog() {
        guard let client else { return }
        isDownloadingLog = true
        Task {
            defer { isDownloadingLog = false }
            do {
                let data = try await client.data("logs/download")
                let url = FileManager.default.temporaryDirectory.appending(path: "inkami.log")
                try data.write(to: url, options: .atomic)
                logFile = LogFile(url: url)
            } catch {
                actionError = error.localizedDescription
            }
        }
    }
}

private struct ActivityView: UIViewControllerRepresentable {
    let items: [Any]

    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: items, applicationActivities: nil)
    }

    func updateUIViewController(_ controller: UIActivityViewController, context: Context) {}
}

private extension UIImage {
    func logoPNG() -> Data? {
        let maxSide: CGFloat = 1024
        let scale = min(1, maxSide / max(size.width, size.height))
        let target = CGSize(width: size.width * scale, height: size.height * scale)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        return UIGraphicsImageRenderer(size: target, format: format).pngData { _ in
            draw(in: CGRect(origin: .zero, size: target))
        }
    }
}
