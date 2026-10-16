import SwiftUI

extension View {
    func inkamiBackground() -> some View {
        scrollContentBackground(.hidden)
            .background(Color.appBackground.ignoresSafeArea())
    }

    func inkamiCardRows() -> some View {
        listRowBackground(Color.cardBackground)
    }
}
