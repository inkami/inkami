import SwiftUI

extension View {
    func inkamiBackground() -> some View {
        #if os(tvOS)
        frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(Color.appBackground.ignoresSafeArea())
        #else
        scrollContentBackground(.hidden)
            .background(Color.appBackground.ignoresSafeArea())
        #endif
    }

    func inkamiCardRows() -> some View {
        listRowBackground(Color.cardBackground)
    }
}
