import Foundation

@main struct Check {
    static func main() throws {
        let city = parseCity(try String(contentsOfFile: "../web/src/data/cities/cappadocia.md", encoding: .utf8))
        func expect(_ ok: Bool, _ what: String) { if !ok { print("FAIL: \(what)"); exit(1) } }
        expect(city.name == "Cappadocia" && city.language == "Turkish", "meta")
        expect(city.places.count >= 8 && !city.activities.isEmpty && !city.phrases.isEmpty, "places, activities, phrases")
        expect(!city.local.isEmpty && !city.tips.isEmpty, "local, tips")
        expect(city.help.contains { $0.kind == "hospital" && $0.er && $0.phone != nil }, "hospital with ER and phone")
        expect(city.trip.count >= 5, "trip list: \(city.trip.count)")
        expect(city.routes.count == 3 && city.routes.allSatisfy { $0.stops.count >= 2 }, "routes")
        expect(!city.dayRoute(hours: 9, startHour: 9, likes: [], easy: false, here: nil, legs: [:]).isEmpty, "day route")
        expect(city.currencyCode == "TRY" && stayMinutes("1.5–2 hours") == 105, "currency, duration")
        let json = try Data(contentsOf: URL(fileURLWithPath: "../android/app/src/main/assets/map/cappadocia.sos.json"))
        let map = try JSONDecoder().decode(SosMap.self, from: json)
        let address = map.address(LatLng(lat: 38.65722, lng: 34.83510), accuracy: 20)
        expect(address?.sentence == "Yardıma ihtiyacım var. Nevşehir, Merkez, Göreme, Göreme yolu civarındayım.", "same sentence as Android: \(address?.sentence ?? "nil")")
        expect(checkSentence(address!.sentence.replacingOccurrences(of: ",", with: ""), address!), "template accepted")
        expect(!checkSentence(address!.sentence + " Acele edin.", address!), "added words rejected")
        expect(map.address(LatLng(lat: 40, lng: 34.8), accuracy: 20)?.sentence == nil, "outside the districts")
        print("ok: \(city.places.count) places, \(city.phrases.count) phrases, \(city.help.count) help")
    }
}
