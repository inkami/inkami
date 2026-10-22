import SwiftUI

private struct ScanJob: Decodable, Identifiable {
    let id: Int
    let kind: String
    let status: String
    let phase: String
    let progress: Double?
    let totalSeries: Int?
    let scannedSeries: Int?
    let totalBooks: Int?
    let scannedBooks: Int?
    let savedBooks: Int?
    let createdAt: Double
    let finishedAt: Double?
    let seriesTitle: String?
    let error: String?

    var isActive: Bool { status == "queued" || status == "running" }

    var title: String {
        if kind == "seriesScan" {
            if let seriesTitle { return String(localized: "Series Scan: \(seriesTitle)") }
            return String(localized: "Series Scan")
        }
        return String(localized: "Full Library Scan")
    }

    var statusText: String {
        switch status {
        case "queued": String(localized: "Queued")
        case "running": String(localized: "Running")
        case "succeeded": String(localized: "Succeeded")
        case "failed": String(localized: "Failed")
        case "canceled": String(localized: "Canceled")
        default: status.capitalized
        }
    }

    var statusColor: Color {
        switch status {
        case "succeeded": .green
        case "failed": .red
        default: .secondary
        }
    }

    var phaseText: String {
        switch phase {
        case "enumerating": String(localized: "Enumerating")
        case "scanning": String(localized: "Scanning")
        case "converting": String(localized: "Converting")
        case "renaming": String(localized: "Renaming")
        case "metadata": String(localized: "Fetching Metadata")
        case "downloading-db": String(localized: "Downloading Metadata DB")
        case "writing": String(localized: "Writing to Database")
        case "finalizing": String(localized: "Finalizing")
        case "idle": String(localized: "Idle")
        default: phase.capitalized
        }
    }

    var fraction: Double { min(1, max(0, progress ?? 0)) }

    var details: String? {
        var parts: [String] = []
        if let scannedSeries, let totalSeries {
            parts.append(String(localized: "\(scannedSeries)/\(totalSeries) series"))
        }
        if let scannedBooks {
            parts.append(String(localized: "\(scannedBooks) books scanned"))
        }
        if let savedBooks, let totalBooks {
            parts.append(String(localized: "saved \(savedBooks)/\(totalBooks)"))
        }
        return parts.isEmpty ? nil : parts.joined(separator: " · ")
    }

    var finishedDate: Date? {
        finishedAt.map { Date(timeIntervalSince1970: $0 / 1000) }
    }
}

private struct MinimalSeries: Decodable, Identifiable {
    let id: String
    let title: String
}

struct ServerScansView: View {
    @Environment(\.apiClient) private var client

    @State private var jobs: [ScanJob]?
    @State private var loadError: Error?
    @State private var actionError: String?
    @State private var isStarting = false
    @State private var showsSeriesPicker = false

    private var activeJobs: [ScanJob] { jobs?.filter(\.isActive) ?? [] }
    private var recentJobs: [ScanJob] { Array((jobs ?? []).filter { !$0.isActive }.prefix(5)) }
    private var isScanning: Bool { !activeJobs.isEmpty }

    var body: some View {
        content
            .inkamiBackground()
            .navigationTitle("Scans")
            .navigationBarTitleDisplayMode(.inline)
            .task(id: isScanning) { await poll() }
            .refreshable { await load() }
            .alert(
                "Something went wrong",
                isPresented: Binding(get: { actionError != nil }, set: { if !$0 { actionError = nil } })
            ) {
                Button("OK", role: .cancel) {}
            } message: {
                Text(actionError ?? "")
            }
            .sheet(isPresented: $showsSeriesPicker) {
                SeriesScanPicker { series in
                    start("scans/series/\(series.id)")
                }
            }
    }

    @ViewBuilder
    private var content: some View {
        if jobs != nil {
            Form {
                startSection
                activeSection
                recentSection
            }
        } else if let loadError {
            ContentUnavailableView {
                Label("Couldn't load scans", systemImage: "exclamationmark.triangle")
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

    private var startSection: some View {
        Section {
            actionRow(
                "Full Library Scan",
                nil,
                systemImage: "books.vertical"
            ) {
                start("scans/fullscan")
            }
            actionRow(
                "Series Scan",
                nil,
                systemImage: "book"
            ) {
                showsSeriesPicker = true
            }
        } header: {
            Text("Start a Scan")
        } footer: {
            Text("Only one scan can run at a time.")
        }
        .inkamiCardRows()
        .disabled(isScanning || isStarting)
    }

    private var activeSection: some View {
        Section("Active Scans") {
            if activeJobs.isEmpty {
                Text("No active scans.")
                    .foregroundStyle(.secondary)
            } else {
                ForEach(activeJobs) { job in
                    VStack(alignment: .leading, spacing: 6) {
                        HStack(alignment: .firstTextBaseline) {
                            Text(job.title)
                                .font(.headline)
                            Spacer()
                            Text(job.fraction, format: .percent.precision(.fractionLength(0)))
                                .monospacedDigit()
                                .foregroundStyle(.secondary)
                                .contentTransition(.numericText(value: job.fraction))
                        }
                        Text("\(job.statusText) · \(job.phaseText)")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                        ProgressView(value: job.fraction)
                            .animation(.default, value: job.fraction)
                        if let details = job.details {
                            Text(details)
                                .font(.caption)
                                .foregroundStyle(.secondary)
                                .monospacedDigit()
                        }
                    }
                    .padding(.vertical, 4)
                }
            }
        }
        .inkamiCardRows()
    }

    private var recentSection: some View {
        Section("Recent Scans") {
            if recentJobs.isEmpty {
                Text("No recent scans.")
                    .foregroundStyle(.secondary)
            } else {
                ForEach(recentJobs) { job in
                    VStack(alignment: .leading, spacing: 2) {
                        HStack(alignment: .firstTextBaseline) {
                            Text(job.title)
                            Spacer()
                            Text(job.statusText)
                                .font(.caption.weight(.medium))
                                .foregroundStyle(job.statusColor)
                        }
                        if let finished = job.finishedDate {
                            Text(finished, format: .relative(presentation: .named))
                                .font(.caption)
                                .foregroundStyle(.secondary)
                        }
                        if job.status == "failed", let error = job.error {
                            Text(error)
                                .font(.caption)
                                .foregroundStyle(.red)
                        }
                    }
                }
            }
        }
        .inkamiCardRows()
    }

    private func actionRow(
        _ title: LocalizedStringKey,
        _ description: LocalizedStringKey?,
        systemImage: String,
        action: @escaping () -> Void
    ) -> some View {
        Button(action: action) {
            HStack(spacing: 12) {
                Image(systemName: systemImage)
                    .frame(width: 28)
                VStack(alignment: .leading, spacing: 2) {
                    Text(title)
                    if let desc = description {
                        Text(desc)
                            .font(.caption)
                            .foregroundStyle(Color.secondary)
                    }
                }
                Spacer()
                if isStarting {
                    ProgressView()
                }
            }
        }
    }

    // MARK: - Actions

    private func load() async {
        guard let client else { return }
        do {
            let loaded: [ScanJob] = try await client.get("scans/jobs")
            withAnimation { jobs = loaded }
            loadError = nil
        } catch {
            if jobs == nil, !Task.isCancelled { loadError = error }
        }
    }

    /// Loads once, then keeps refreshing while a scan is running
    private func poll() async {
        await load()
        while isScanning, !Task.isCancelled {
            try? await Task.sleep(for: .seconds(1.2))
            guard !Task.isCancelled else { return }
            await load()
        }
    }

    /// The server answers 202 for a new job, or 303 to the job that's already running
    private func start(_ path: String) {
        guard let client else { return }
        isStarting = true
        Task {
            defer { isStarting = false }
            do {
                try await client.request("POST", path)
                await load()
            } catch {
                actionError = error.localizedDescription
            }
        }
    }
}

private struct SeriesScanPicker: View {
    let onSelect: (MinimalSeries) -> Void

    @Environment(\.apiClient) private var client
    @Environment(\.dismiss) private var dismiss

    @State private var seriesList: [MinimalSeries]?
    @State private var loadError: Error?
    @State private var query = ""

    private var filtered: [MinimalSeries] {
        guard let seriesList else { return [] }
        let trimmed = query.trimmingCharacters(in: .whitespaces)
        guard !trimmed.isEmpty else { return seriesList }
        return seriesList.filter { $0.title.localizedStandardContains(trimmed) }
    }

    var body: some View {
        NavigationStack {
            content
                .inkamiBackground()
                .navigationTitle("Scan Series")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) {
                        Button("Cancel", role: .cancel) { dismiss() }
                    }
                }
                .task { await load() }
        }
    }

    @ViewBuilder
    private var content: some View {
        if seriesList != nil {
            List(filtered) { series in
                Button {
                    onSelect(series)
                    dismiss()
                } label: {
                    Text(series.title)
                        .foregroundStyle(Color.primary)
                }
            }
            .inkamiCardRows()
            .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always))
            .overlay {
                if filtered.isEmpty {
                    ContentUnavailableView.search(text: query)
                }
            }
        } else if let loadError {
            ContentUnavailableView {
                Label("Couldn't load series", systemImage: "exclamationmark.triangle")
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

    private func load() async {
        guard let client else { return }
        do {
            seriesList = try await client.get("series", query: [URLQueryItem(name: "minimal", value: "true")])
            loadError = nil
        } catch {
            if !Task.isCancelled { loadError = error }
        }
    }
}
