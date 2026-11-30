import AVFoundation
import CoreLocation
import SwiftUI

struct Message: Identifiable {
    let id = UUID()
    let fromUser: Bool
    let text: String
    var origin: Origin?
}

enum Screen: Hashable { case home, map, friend, talk, local }
enum Cover: String, Identifiable {
    case discover, plan, cities
    var id: String { rawValue }
}

let cityFiles = ["cappadocia", "petra", "zion"]

func loadCity(_ file: String) -> City {
    parseCity(Bundle.main.url(forResource: file, withExtension: "md").flatMap { try? String(contentsOf: $0, encoding: .utf8) } ?? "")
}

@Observable
final class Model: NSObject, CLLocationManagerDelegate {
    private(set) var cityFile = UserDefaults.standard.string(forKey: "city") ?? "cappadocia"
    private(set) var city = loadCity(UserDefaults.standard.string(forKey: "city") ?? "cappadocia")
    var cover: Cover?

    func choose(_ file: String) {
        guard file != cityFile else { return }
        cityFile = file
        city = loadCity(file)
        messages = []
        route = []
        UserDefaults.standard.set(file, forKey: "city")
    }

    /// Baked road minutes between places, keyed "idA|idB"
    var legs: [String: Int] {
        struct Leg: Decodable { let min: Int }
        struct Roads: Decodable { let legs: [String: Leg] }
        guard let url = Bundle.main.url(forResource: "\(cityFile).roads", withExtension: "json"), let data = try? Data(contentsOf: url),
              let roads = try? JSONDecoder().decode(Roads.self, from: data) else { return [:] }
        return roads.legs.mapValues(\.min)
    }
    var screen = Screen.home
    // shortcut: chat lives as long as the process; persist it when it has to survive a relaunch
    var messages: [Message] = []
    var thinking = false
    /// Stops the map is limited to; empty means every place
    var route: [Place] = []
    var here: LatLng?
    var accuracy = 0.0

    @ObservationIgnored private let locations = CLLocationManager()
    @ObservationIgnored private let voice = AVSpeechSynthesizer()

    override init() {
        super.init()
        locations.delegate = self
        locations.distanceFilter = 10
    }

    func startLocation() { locations.requestWhenInUseAuthorization() }

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) { manager.startUpdatingLocation() }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations fixes: [CLLocation]) {
        guard let fix = fixes.last else { return }
        here = LatLng(lat: fix.coordinate.latitude, lng: fix.coordinate.longitude)
        accuracy = fix.horizontalAccuracy
    }

    func send(_ question: String) {
        let text = question.trimmingCharacters(in: .whitespacesAndNewlines)
        screen = .friend
        guard !text.isEmpty, !thinking else { return }
        let history = messages.map { (user: $0.fromUser, text: $0.text) }
        messages.append(Message(fromUser: true, text: text))
        thinking = true
        Task { @MainActor in
            let answer = await city.ask(text, history: history)
            messages.append(Message(fromUser: false, text: answer.text, origin: answer.origin))
            thinking = false
        }
    }

    func speak(_ text: String, _ language: String) {
        // play even with the silent switch on: this is how the other person hears it
        try? AVAudioSession.sharedInstance().setCategory(.playback)
        let utterance = AVSpeechUtterance(string: text)
        utterance.voice = AVSpeechSynthesisVoice(language: language)
        voice.stopSpeaking(at: .immediate)
        voice.speak(utterance)
    }
}
