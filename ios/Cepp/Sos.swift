import Foundation

// Port of android/.../data/Sos.kt. What a rescuer can act on: province, district, village/neighbourhood,
// street, all from OpenStreetMap (baked by web/scripts/sos-places.mjs). The model only writes them into
// a fixed sentence.

/// Lines are flat lat, lon, lat, lon…
struct SosMap: Decodable {
    struct District: Decodable { let name: String; let province: String; let lines: [[Double]] }
    struct Spot: Decodable { let name: String; let kind: String; let at: [Double] }
    struct Street: Decodable { let name: String; let line: [Double] }
    let districts: [District]
    let places: [Spot]
    let streets: [Street]
}

/// Slot name → value, broadest first. Only what the map actually knows.
struct SosAddress {
    let slots: [(key: String, value: String)]
    var sentence: String { "Yardıma ihtiyacım var. \(slots.map(\.value).joined(separator: ", ")) civarındayım." }
    var english: String { "I need help. I am near \(slots.reversed().map(\.value).joined(separator: ", "))." }
}

/// Ray casting over the loose outline segments; their order does not matter.
private func contains(_ district: SosMap.District, _ at: LatLng) -> Bool {
    var inside = false
    for l in district.lines {
        for i in stride(from: 0, to: l.count - 2, by: 2) {
            let (y1, x1, y2, x2) = (l[i], l[i + 1], l[i + 2], l[i + 3])
            if (y1 > at.lat) != (y2 > at.lat), at.lng < x1 + (at.lat - y1) / (y2 - y1) * (x2 - x1) { inside.toggle() }
        }
    }
    return inside
}

private func metersToLine(_ at: LatLng, _ line: [Double]) -> Double {
    let kx = 111_320 * cos(at.lat * .pi / 180), ky = 110_540.0
    var best = Double.greatestFiniteMagnitude
    for i in stride(from: 0, to: line.count - 2, by: 2) {
        let ax = (line[i + 1] - at.lng) * kx, ay = (line[i] - at.lat) * ky
        let dx = (line[i + 3] - at.lng) * kx - ax, dy = (line[i + 2] - at.lat) * ky - ay
        let len = dx * dx + dy * dy
        let t = len == 0 ? 0 : min(1, max(0, -(ax * dx + ay * dy) / len))
        best = min(best, hypot(ax + t * dx, ay + t * dy))
    }
    return best
}

extension SosMap {
    /// Nil outside the mapped districts: then only the GPS position is shown.
    func address(_ at: LatLng, accuracy: Double) -> SosAddress? {
        guard let district = districts.first(where: { contains($0, at) }) else { return nil }
        let villageKinds: Set = ["town", "village", "hamlet"]
        func nearest(_ withinKm: Double, village: Bool) -> String? {
            places
                .filter { villageKinds.contains($0.kind) == village }
                .map { (spot: $0, at: LatLng(lat: $0.at[0], lng: $0.at[1])) }
                .filter { distanceKm($0.at, at) < withinKm && contains(district, $0.at) }
                .min { distanceKm($0.at, at) < distanceKm($1.at, at) }?.spot.name
        }
        let prefix = "\(district.province) "
        let name = district.name.hasPrefix(prefix) ? String(district.name.dropFirst(prefix.count)) : district.name
        var slots = [(key: "il", value: district.province), (key: "ilçe", value: name)]
        if let village = nearest(2.5, village: true), village != name { slots.append((key: "köy", value: village)) }
        if let quarter = nearest(0.6, village: false) {
            slots.append((key: "mahalle", value: quarter.contains("Mahalle") ? quarter : "\(quarter) Mahallesi"))
        }
        // a poor fix would name the wrong street
        if accuracy <= 100,
           let street = streets.map({ (name: $0.name, away: metersToLine(at, $0.line)) }).min(by: { $0.away < $1.away }),
           street.away < 80 {
            slots.append((key: "sokak", value: street.name))
        }
        return SosAddress(slots: slots)
    }
}

private func plain(_ text: String) -> String {
    text.lowercased(with: Locale(identifier: "tr-TR"))
        .components(separatedBy: CharacterSet.alphanumerics.inverted)
        .filter { !$0.isEmpty }.joined(separator: " ")
}

/// Anything but the template with the map's values (punctuation and case aside) is rejected.
func checkSentence(_ text: String, _ address: SosAddress) -> Bool { plain(text) == plain(address.sentence) }
