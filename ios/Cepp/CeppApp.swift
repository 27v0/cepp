import FirebaseAppCheck
import FirebaseCore
import SwiftUI

#if DEBUG
/// CI launches the app with `-demo chat|talk|sos` to screenshot that screen with a real AI call.
let demo = UserDefaults.standard.string(forKey: "demo")
#else
let demo: String? = nil
#endif

enum Backend {
    /// Without the plist (local or fork builds) the app still runs on the city file.
    static let configured = Bundle.main.path(forResource: "GoogleService-Info", ofType: "plist") != nil
}

private final class CheckFactory: NSObject, AppCheckProviderFactory {
    func createProvider(with app: FirebaseApp) -> AppCheckProvider? {
        #if DEBUG
        AppCheckDebugProvider(app: app)
        #else
        AppAttestProvider(app: app)
        #endif
    }
}

@main
struct CeppApp: App {
    @State private var model = Model()

    init() {
        registerFonts()
        guard Backend.configured else { return }
        AppCheck.setAppCheckProviderFactory(CheckFactory())
        FirebaseApp.configure()
        #if DEBUG
        if demo != nil {
            AppCheck.appCheck().token(forcingRefresh: false) { token, error in
                NSLog("CeppAI appcheck expires=%@ error=%@", String(describing: token?.expirationDate), String(describing: error))
            }
        }
        #endif
    }

    var body: some Scene {
        WindowGroup {
            RootView().environment(model).preferredColorScheme(.light).tint(.ink)
        }
    }
}
