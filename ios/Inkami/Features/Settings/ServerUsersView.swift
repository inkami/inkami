import PhotosUI
import SwiftUI
import UIKit

private struct ManagedUser: Decodable, Identifiable {
    let id: Int
    let username: String
    let role: String
    let maxContentRating: String?
    let shelfIds: [Int]?

    var isAdmin: Bool { role == "admin" }
}

private enum ContentRating: String, CaseIterable, Identifiable {
    case safe, suggestive, erotica, pornographic

    var id: String { rawValue }

    var title: LocalizedStringKey {
        switch self {
        case .safe: "Safe"
        case .suggestive: "Suggestive"
        case .erotica: "Erotica"
        case .pornographic: "Pornographic"
        }
    }
}

struct ServerUsersView: View {
    @Environment(\.apiClient) private var client

    @State private var users: [ManagedUser]?
    @State private var currentUserId: Int?
    @State private var loadError: Error?
    @State private var actionError: String?
    @State private var editor: EditorTarget?
    @State private var userToDelete: ManagedUser?
    @State private var pictureVersions: [Int: Int] = [:]

    private enum EditorTarget: Identifiable {
        case create
        case edit(ManagedUser)

        var id: String {
            switch self {
            case .create: "create"
            case .edit(let user): "edit-\(user.id)"
            }
        }
    }

    var body: some View {
        content
            .inkamiBackground()
            .navigationTitle("Users")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .primaryAction) {
                    Button("Add User", systemImage: "person.badge.plus") { editor = .create }
                }
            }
            .task { await load() }
            .refreshable { await load() }
            .sheet(item: $editor) { target in
                switch target {
                case .create:
                    UserEditorSheet(user: nil, isCurrentUser: false) { id, pictureChanged in
                        await saved(id, pictureChanged)
                    }
                case .edit(let user):
                    UserEditorSheet(user: user, isCurrentUser: user.id == currentUserId) { id, pictureChanged in
                        await saved(id, pictureChanged)
                    }
                }
            }
            .alert(
                "Delete \(userToDelete?.username ?? "")?",
                isPresented: Binding(get: { userToDelete != nil }, set: { if !$0 { userToDelete = nil } }),
                presenting: userToDelete
            ) { user in
                Button("Delete", role: .destructive) { delete(user) }
            } message: { _ in
                Text("This action cannot be undone.")
            }
            .alert(
                "Something went wrong",
                isPresented: Binding(get: { actionError != nil }, set: { if !$0 { actionError = nil } })
            ) {
                Button("OK", role: .cancel) {}
            } message: {
                Text(actionError ?? "")
            }
    }

    @ViewBuilder
    private var content: some View {
        if let users {
            Form {
                Section {
                    ForEach(users) { user in
                        Button {
                            editor = .edit(user)
                        } label: {
                            row(user)
                        }
                        .swipeActions(edge: .trailing) {
                            if user.id != currentUserId {
                                Button("Delete", role: .destructive) { userToDelete = user }
                            }
                        }
                    }
                } footer: {
                    Text("Tap a user to edit them. Swipe left to delete.")
                }
                .inkamiCardRows()
            }
        } else if let loadError {
            ContentUnavailableView {
                Label("Couldn't load users", systemImage: "exclamationmark.triangle")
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

    private func row(_ user: ManagedUser) -> some View {
        HStack(spacing: 12) {
            RemoteImage(path: "users/\(user.id)/profile-picture?v=\(pictureVersions[user.id] ?? 0)", placeholder: "person.fill")
                .clipShape(Circle())
                .frame(width: 36, height: 36)
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 6) {
                    Text(user.username)
                        .foregroundStyle(Color.primary)
                    if user.id == currentUserId {
                        Text("You")
                            .font(.caption.weight(.medium))
                            .foregroundStyle(Color.secondary)
                    }
                }
                Text(user.isAdmin ? "Admin" : "User")
                    .font(.caption)
                    .foregroundStyle(user.isAdmin ? Color.red : Color.secondary)
            }
            Spacer()
            Image(systemName: "chevron.right")
                .font(.footnote.weight(.semibold))
                .foregroundStyle(.tertiary)
        }
    }

    // MARK: - Actions

    private func load() async {
        guard let client else { return }
        do {
            let list: [ManagedUser] = try await client.get("users")
            let current: CurrentUser = try await client.get("users/me")
            withAnimation { users = list }
            currentUserId = current.id
            loadError = nil
        } catch {
            if users == nil, !Task.isCancelled { loadError = error }
        }
    }

    private func saved(_ id: Int, _ pictureChanged: Bool) async {
        if pictureChanged { pictureVersions[id, default: 0] += 1 }
        await load()
    }

    private func delete(_ user: ManagedUser) {
        guard let client else { return }
        Task {
            do {
                try await client.request("DELETE", "users/\(user.id)")
                withAnimation { users?.removeAll { $0.id == user.id } }
            } catch {
                actionError = error.localizedDescription
            }
        }
    }
}

/// Creates a user (`user == nil`) or edits an existing one.
private struct UserEditorSheet: View {
    let user: ManagedUser?
    let isCurrentUser: Bool
    /// Called with the user's id and whether a new profile picture was uploaded.
    let onSaved: (Int, Bool) async -> Void

    @Environment(\.apiClient) private var client
    @Environment(\.dismiss) private var dismiss

    @State private var username: String
    @State private var password = ""
    @State private var isAdmin: Bool
    @State private var maxContentRating: ContentRating
    @State private var shelfIds: Set<Int>
    @State private var shelves: [Shelf]?
    @State private var photoItem: PhotosPickerItem?
    @State private var photo: UIImage?
    @State private var isSaving = false
    @State private var error: String?

    private struct CreateBody: Encodable {
        let username: String
        let password: String
        let role: String
        let maxContentRating: String
        let shelfIds: [Int]

        enum CodingKeys: String, CodingKey {
            case username, password, role
            case maxContentRating = "max_content_rating"
            case shelfIds = "shelf_ids"
        }
    }

    private struct UpdateBody: Encodable {
        let username: String
        let role: String
        let maxContentRating: String
        let shelfIds: [Int]

        enum CodingKeys: String, CodingKey {
            case username, role
            case maxContentRating = "max_content_rating"
            case shelfIds = "shelf_ids"
        }
    }

    private struct Created: Decodable {
        let id: Int
    }

    init(user: ManagedUser?, isCurrentUser: Bool, onSaved: @escaping (Int, Bool) async -> Void) {
        self.user = user
        self.isCurrentUser = isCurrentUser
        self.onSaved = onSaved
        _username = State(initialValue: user?.username ?? "")
        _isAdmin = State(initialValue: user?.isAdmin ?? false)
        _maxContentRating = State(
            initialValue: user?.maxContentRating.flatMap(ContentRating.init(rawValue:)) ?? .pornographic
        )
        _shelfIds = State(initialValue: Set(user?.shelfIds ?? []))
    }

    private var isCreating: Bool { user == nil }

    private var trimmedUsername: String { username.trimmingCharacters(in: .whitespaces) }

    private var isUsernameValid: Bool {
        !trimmedUsername.isEmpty && trimmedUsername.allSatisfy { $0.isASCII && ($0.isLetter || $0.isNumber || $0 == "_") }
    }

    private var isPasswordValid: Bool { !isCreating || password.count >= 3 }

    private var canSave: Bool { isUsernameValid && isPasswordValid && !isSaving }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    PhotosPicker(selection: $photoItem, matching: .images) {
                        HStack {
                            Spacer()
                            avatar
                                .frame(width: 88, height: 88)
                                .clipShape(Circle())
                                .overlay(alignment: .bottomTrailing) {
                                    Image(systemName: "camera.circle.fill")
                                        .font(.title2)
                                        .symbolRenderingMode(.palette)
                                        .foregroundStyle(.white, Color.accentColor)
                                }
                            Spacer()
                        }
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Change Profile Picture")
                }
                .listRowBackground(Color.clear)

                Section {
                    TextField("Username", text: $username)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .textContentType(nil)
                    if isCreating {
                        // A visible field on purpose: the admin hands this password on, and a
                        // SecureField makes iOS offer to save it in the admin's own keychain.
                        TextField("Initial Password", text: $password)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                            .textContentType(nil)
                            .fontDesign(.monospaced)
                    }
                } footer: {
                    if !username.isEmpty && !isUsernameValid {
                        Text("Usernames can only contain letters, numbers and underscores.")
                            .foregroundStyle(.red)
                    } else if !password.isEmpty && !isPasswordValid {
                        Text("Password must be at least 3 characters long.")
                            .foregroundStyle(.red)
                    }
                }
                .inkamiCardRows()

                Section {
                    Picker("Role", selection: $isAdmin) {
                        Text("User").tag(false)
                        Text("Admin").tag(true)
                    }
                    .disabled(isCurrentUser)

                    Picker("Max Content Rating", selection: $maxContentRating) {
                        ForEach(ContentRating.allCases) { rating in
                            Text(rating.title).tag(rating)
                        }
                    }
                    .disabled(isAdmin)
                } footer: {
                    if isCurrentUser {
                        Text("You can't change your own role.")
                    } else if isAdmin {
                        Text("Admins have access to all content regardless of the content rating.")
                    }
                }
                .inkamiCardRows()

                shelvesSection
            }
            .inkamiBackground()
            .navigationTitle(isCreating ? "Add User" : "Edit User")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel", role: .cancel) { dismiss() }
                        .disabled(isSaving)
                }
                ToolbarItem(placement: .confirmationAction) {
                    if isSaving {
                        ProgressView()
                    } else {
                        Button(isCreating ? "Add" : "Save") { save() }
                            .disabled(!canSave)
                    }
                }
            }
            .alert(
                "Couldn't save user",
                isPresented: Binding(get: { error != nil }, set: { if !$0 { error = nil } })
            ) {
                Button("OK", role: .cancel) {}
            } message: {
                Text(error ?? "")
            }
            .task(id: photoItem) { await loadPhoto() }
            .task { await loadShelves() }
            .interactiveDismissDisabled(isSaving)
        }
    }

    @ViewBuilder
    private var shelvesSection: some View {
        if let shelves {
            Section {
                ForEach(shelves) { shelf in
                    Toggle(shelf.name, isOn: Binding(
                        get: { isAdmin || shelfIds.contains(shelf.id) },
                        set: { isOn in
                            if isOn { shelfIds.insert(shelf.id) } else { shelfIds.remove(shelf.id) }
                        }
                    ))
                }
                .disabled(isAdmin)
            } header: {
                Text("Shelves")
            } footer: {
                if shelves.isEmpty {
                    Text("There are no shelves yet. Create them under Settings > Shelves.")
                } else if isAdmin {
                    Text("Admins have access to all shelves.")
                } else {
                    Text("The user only sees series from these shelves.")
                }
            }
            .inkamiCardRows()
        }
    }

    private func loadShelves() async {
        guard let client else { return }
        shelves = try? await client.get("shelves")
    }

    @ViewBuilder
    private var avatar: some View {
        if let photo {
            Image(uiImage: photo)
                .resizable()
                .scaledToFill()
        } else if let user {
            RemoteImage(path: "users/\(user.id)/profile-picture")
        } else {
            ZStack {
                Color.muted
                Image(systemName: "person.fill")
                    .font(.largeTitle)
                    .foregroundStyle(.secondary)
            }
        }
    }

    private func loadPhoto() async {
        guard let photoItem,
              let data = try? await photoItem.loadTransferable(type: Data.self),
              let image = UIImage(data: data)
        else { return }
        photo = image
    }

    private func save() {
        guard let client, canSave else { return }
        isSaving = true
        Task {
            defer { isSaving = false }
            do {
                let role = isAdmin ? "admin" : "user"
                let id: Int
                if let user {
                    try await client.request("PATCH", "users/\(user.id)", body: UpdateBody(
                        username: trimmedUsername, role: role, maxContentRating: maxContentRating.rawValue,
                        shelfIds: shelfIds.sorted()
                    ))
                    id = user.id
                } else {
                    let data = try await client.request("POST", "users", body: CreateBody(
                        username: trimmedUsername, password: password, role: role,
                        maxContentRating: maxContentRating.rawValue, shelfIds: shelfIds.sorted()
                    ))
                    id = try APIClient.decoder.decode(Created.self, from: data).id
                }

                var pictureChanged = false
                if let photo, let jpeg = photo.preparedForUpload() {
                    try await client.upload(
                        "users/\(id)/profile-picture",
                        field: "profile_picture",
                        fileName: "profile.jpg",
                        mimeType: "image/jpeg",
                        data: jpeg
                    )
                    pictureChanged = true
                }

                await onSaved(id, pictureChanged)
                dismiss()
            } catch {
                self.error = error.localizedDescription
            }
        }
    }
}

private extension UIImage {
    func preparedForUpload() -> Data? {
        let maxSide: CGFloat = 1024
        let scale = min(1, maxSide / max(size.width, size.height))
        let target = CGSize(width: size.width * scale, height: size.height * scale)
        let format = UIGraphicsImageRendererFormat.default()
        format.scale = 1
        let resized = UIGraphicsImageRenderer(size: target, format: format).image { _ in
            draw(in: CGRect(origin: .zero, size: target))
        }
        return resized.jpegData(compressionQuality: 0.85)
    }
}
