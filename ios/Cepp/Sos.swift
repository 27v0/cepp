import Foundation

// Port of android/.../data/Sos.kt: code supplies every hard fact, the model only phrases them,
// and its answer is checked against those facts.

struct SosFacts {
    let line: String
    let allowedNumbers: Set<String>
    /// distance → the only direction stem that may follow it
    let dirAfter: [String: String]
    let mustMention: String
}

private let tr = Locale(identifier: "tr-TR")
private let vowels = "aeıioöuü"
// Longest first, so "kuzeydoğusu" isn't read as "kuzey".
private let stems = ["kuzeydoğu", "kuzeybatı", "güneydoğu", "güneybatı", "kuzey", "güney", "doğu", "batı"]
private func stemOf(_ word: String) -> String? { stems.first { word.lowercased(with: tr).hasPrefix($0) } }
private func front(_ dir: String) -> Bool { dir.range(of: "[eiöü][^aeıioöuü]*$", options: .regularExpression) != nil }

/// "Uçhisar Kalesi" → "Uçhisar Kalesi’nin"
func genitive(_ name: String) -> String {
    let low = name.lowercased(with: tr)
    let v: String
    switch low.last(where: { vowels.contains($0) }) {
    case "a", "ı": v = "ı"
    case "o", "u": v = "u"
    case "ö", "ü": v = "ü"
    default: v = "i"
    }
    let buffer = low.last.map { vowels.contains($0) } == true ? "n" : ""
    return "\(name)’\(buffer)\(v)n"
}

private func trDistance(_ km: Double) -> String {
    km < 1 ? "\(max(10, Int((km * 100).rounded()) * 10)) m" : String(format: "%.1f km", km).replacingOccurrences(of: ".", with: ",")
}

private func matches(_ pattern: String, in text: String) -> [[String]] {
    let ns = text as NSString
    return (try! NSRegularExpression(pattern: pattern)).matches(in: text, range: NSRange(location: 0, length: ns.length)).map { m in
        (0..<m.numberOfRanges).map { ns.substring(with: m.range(at: $0)) }
    }
}

private func nearest(_ city: City, _ at: LatLng) -> Place {
    city.places.min { distanceKm($0.coords, at) < distanceKm($1.coords, at) }!
}

func sosFacts(_ city: City, _ at: LatLng) -> SosFacts {
    let near = nearest(city, at)
    let dist = trDistance(distanceKm(near.coords, at))
    let dir = turkishDirection(bearingDeg(near.coords, at))
    let name = near.localName.components(separatedBy: " (")[0]
    let number = String(dist.split(separator: " ")[0])
    let allowed = Set(["112", number] + matches("\\d+(?:,\\d+)?", in: name).map { $0[0] })
    let iAm = dir + (front(dir) ? "ndeyim" : "ndayım")
    return SosFacts(line: "PLACE: say exactly \"\(genitive(name)) \(dist) \(iAm)\".",
                    allowedNumbers: allowed, dirAfter: [number: stemOf(dir)!], mustMention: name)
}

/// The no-AI call for help, in Turkish.
func turkishHelp(_ city: City, _ at: LatLng) -> String {
    let near = nearest(city, at)
    let dir = turkishDirection(bearingDeg(near.coords, at))
    return "Yardıma ihtiyacım var. \(near.localName.components(separatedBy: " (")[0]) yakınındayım, \(trDistance(distanceKm(near.coords, at))) \(dir)\(front(dir) ? "nde" : "nda")."
}

/// Rejects a number not in the facts, a direction on the wrong distance, or no nearest place.
func checkDescription(_ text: String, _ facts: SosFacts) -> Bool {
    func dotless(_ s: String) -> String { s.replacingOccurrences(of: ".", with: ",") }
    if !matches("\\d+(?:[.,]\\d+)?", in: text).allSatisfy({ facts.allowedNumbers.contains(dotless($0[0])) }) { return false }
    let dirWords = matches("\\p{L}+", in: text).filter { stemOf($0[0]) != nil }.count
    var checked = 0
    for m in matches("(\\d+(?:[.,]\\d+)?)\\s*(?:m|km|metre|kilometre)\\s+(\\p{L}+)", in: text) {
        guard let stem = stemOf(m[2]) else { continue }
        if facts.dirAfter[dotless(m[1])] != stem { return false }
        checked += 1
    }
    // numbers spelled out would slip past the digit check; English words mean it ignored the language
    let spelled = "iki|üç|dört|beş|yedi|sekiz|dokuz|yirmi|otuz|kırk|elli|altmış|yetmiş|seksen|doksan|yüz|bin|two|three|four|five|ten|twenty|thirty|forty|fifty|hundred"
    if !matches("(?<!\\p{L})(\(spelled))(?!\\p{L})", in: text.lowercased(with: tr)).isEmpty { return false }
    if !matches("(?<!\\p{L})(the|and|with|of|is|am|on|road|near|I)(?!\\p{L})", in: text).isEmpty { return false }
    if dirWords != checked { return false }
    return text.lowercased(with: tr).contains(facts.mustMention.lowercased(with: tr).components(separatedBy: " ")[0])
}
