import UIKit
import WebKit
import AdServices
import Capacitor
import FBSDKCoreKit
import FirebaseCore
import FirebaseAuth

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?

    /// Meta olay köprüsü web görünümüne bir kez bağlanır (aynı ad iki kez eklenirse uygulama çöker)
    private var metaBridgeReady = false

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Meta SDK: otomatik uygulama olayları (yükleme, açılış) için başlat. ATT izni istenmez.
        ApplicationDelegate.shared.application(application, didFinishLaunchingWithOptions: launchOptions)
        // Telefon doğrulaması: Firebase, numarayı Apple'ın sessiz bildirimiyle doğrular (robot sayfası açılmaz).
        // Bunun için uygulama bildirim jetonu alır; kullanıcıya bildirim izni sorulmaz.
        if FirebaseApp.app() == nil { FirebaseApp.configure() }
        application.registerForRemoteNotifications()
        return true
    }

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        // Apple'ın verdiği jeton Firebase'e iletilir (geliştirme ya da yayın ortamını Firebase kendisi anlar)
        Auth.auth().setAPNSToken(deviceToken, type: .unknown)
        // Aynı jeton bildirim eklentisine de iletilir (Firebase Messaging bildirim jetonunu bundan üretir)
        NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications, object: deviceToken)
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
    }

    func application(_ application: UIApplication, didReceiveRemoteNotification userInfo: [AnyHashable: Any], fetchCompletionHandler completionHandler: @escaping (UIBackgroundFetchResult) -> Void) {
        // Firebase'in doğrulama bildirimi: Firebase işler, başka bir şey yapılmaz
        if Auth.auth().canHandleNotification(userInfo) {
            completionHandler(.noData)
            return
        }
        // Diğer bildirimler bildirim eklentisine iletilir (uygulama açıkken web tarafı haberdar olur)
        NotificationCenter.default.post(name: Notification.Name("didReceiveRemoteNotification"), object: nil, userInfo: userInfo)
        completionHandler(.noData)
    }

    func applicationWillResignActive(_ application: UIApplication) {
        // Sent when the application is about to move from active to inactive state. This can occur for certain types of temporary interruptions (such as an incoming phone call or SMS message) or when the user quits the application and it begins the transition to the background state.
        // Use this method to pause ongoing tasks, disable timers, and invalidate graphics rendering callbacks. Games should use this method to pause the game.
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        // Use this method to release shared resources, save user data, invalidate timers, and store enough application state information to restore your application to its current state in case it is terminated later.
        // If your application supports background execution, this method is called instead of applicationWillTerminate: when the user quits.
    }

    func applicationWillEnterForeground(_ application: UIApplication) {
        // Called as part of the transition from the background to the active state; here you can undo many of the changes made on entering the background.
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        // Restart any tasks that were paused (or not yet started) while the application was inactive. If the application was previously in the background, optionally refresh the user interface.
        installMetaBridge()
    }

    /// Uygulamanın web tarafı (src/lib/metaEvents.ts) Meta'ya olay adını bu köprüden iletir.
    /// Web görünümü henüz hazır değilse hiçbir şey yapılmaz; uygulama bir sonraki öne gelişinde yeniden denenir.
    private func installMetaBridge() {
        if metaBridgeReady { return }
        guard let controller = window?.rootViewController as? CAPBridgeViewController,
              let webView = controller.webView else { return }
        webView.configuration.userContentController.add(self, name: "metaEvents")
        webView.configuration.userContentController.add(self, name: "adAttribution")
        metaBridgeReady = true
    }

    /// Apple Ads kaynak jetonu (AdServices): web tarafı (src/lib/adAttribution.ts) ister, jeton geri iletilir.
    /// İzleme izni gerekmez; jeton yalnızca hangi Apple Ads reklamından gelindiğini sunucunun Apple'a sorması içindir.
    private func sendAdAttributionToken(to webView: WKWebView) {
        DispatchQueue.global(qos: .utility).async {
            let token = try? AAAttribution.attributionToken()
            let arg: String
            if let token = token,
               let data = try? JSONSerialization.data(withJSONObject: [token]),
               let text = String(data: data, encoding: .utf8) {
                arg = String(text.dropFirst().dropLast())
            } else {
                arg = "null"
            }
            DispatchQueue.main.async {
                webView.evaluateJavaScript("window.__hesabimAdToken && window.__hesabimAdToken(\(arg))", completionHandler: nil)
            }
        }
    }

    func applicationWillTerminate(_ application: UIApplication) {
        // Called when the application is about to terminate. Save data if appropriate. See also applicationDidEnterBackground:.
    }

    func application(_ app: UIApplication, open url: URL, options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {
        // Telefon doğrulaması: Firebase'in güvenlik sayfasından (reCAPTCHA) dönüş bağlantısı
        if FirebaseApp.app() != nil && Auth.auth().canHandle(url) {
            return true
        }
        // Called when the app was launched with a url. Feel free to add additional processing here,
        // but if you want the App API to support tracking app url opens, make sure to keep this call
        return ApplicationDelegateProxy.shared.application(app, open: url, options: options)
    }

    func application(_ application: UIApplication, continue userActivity: NSUserActivity, restorationHandler: @escaping ([UIUserActivityRestoring]?) -> Void) -> Bool {
        // Called when the app was launched with an activity, including Universal Links.
        // Feel free to add additional processing here, but if you want the App API to support
        // tracking app url opens, make sure to keep this call
        return ApplicationDelegateProxy.shared.application(application, continue: userActivity, restorationHandler: restorationHandler)
    }

}

/// Meta (Facebook) uygulama olayları: web tarafı yalnızca olayın adını gönderir, burada Meta SDK'sına iletilir.
/// Yalnızca aşağıdaki dört ad kabul edilir; başka hiçbir veri (ad, tutar, telefon) alınmaz ve gönderilmez.
extension AppDelegate: WKScriptMessageHandler {
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        if message.name == "adAttribution" {
            if let webView = message.webView { sendAdAttributionToken(to: webView) }
            return
        }
        guard message.name == "metaEvents",
              let body = message.body as? [String: Any],
              let name = body["name"] as? String else { return }
        let allowed: Set<String> = [
            "fb_mobile_complete_registration",
            "fb_mobile_tutorial_completion",
            "fb_mobile_level_achieved",
            "fb_mobile_achievement_unlocked"
        ]
        guard allowed.contains(name) else { return }
        AppEvents.shared.logEvent(AppEvents.Name(rawValue: name))
    }
}
