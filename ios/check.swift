import Foundation

@main struct Check {
    static func main() throws {
        let city = parseCity(try String(contentsOfFile: "../web/src/data/cities/cappadocia.md", encoding: .utf8))
        func expect(_ ok: Bool, _ what: String) { if !ok { print("FAIL: \(what)"); exit(1) } }
        expect(city.name == "Cappadocia" && city.language == "Turkish", "meta")
        expect(city.places.count >= 8 && !city.activities.isEmpty && !city.phrases.isEmpty, "places, activities, phrases")
        expect(!city.towns.isEmpty && !city.local.isEmpty && !city.tips.isEmpty, "towns, local, tips")
        expect(city.help.contains { $0.kind == "hospital" && $0.er && $0.phone != nil }, "hospital with ER and phone")
        let facts = sosFacts(city, LatLng(lat: 38.63, lng: 34.76))
        let said = facts.line.components(separatedBy: "\"")[1]
        expect(checkDescription("Yardıma ihtiyacım var. \(said).", facts), "true sentence accepted: \(said)")
        expect(!checkDescription("Yardıma ihtiyacım var. \(said), 999 m.", facts), "invented number rejected")
        print("ok: \(city.places.count) places, \(city.phrases.count) phrases, \(city.help.count) help")
    }
}
