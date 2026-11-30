import Foundation

// Port of the parts of android/.../data/City.kt that iOS v1 shows. Foundation only: check.swift compiles it alone.

struct LatLng: Equatable { let lat, lng: Double }

struct Place: Identifiable {
    let id, name, localName, category, summary, history, tip, signal, duration, credit: String
    let coords: LatLng
    let tags: [String]
    let image: String?
}

struct TripItem { let key, title, detail: String; let image: String?; let isPlace: Bool }
struct CityList { let id, title: String; let ids: [String]; let blurb: String }
struct Activity { let id, title: String; let at, time: String?; let detail: String }
struct Phrase { let category, english, local, phonetic: String }
struct HelpPlace { let kind, name: String; let coords: LatLng; let phone: String?; let er: Bool }
struct LocalSection { let title: String; let lines: [String] }

struct City {
    let name, country, language, emergency, friendVoice: String
    let tips: [String]
    let places: [Place]
    let activities: [Activity]
    let phrases: [Phrase]
    let local: [LocalSection]
    let help: [HelpPlace]
    /// The first list under "## Lists": what the home counts off
    let trip: [TripItem]
    let lists: [CityList]
    let cover, currency: String

    var voiceCode: String { ["Turkish": "tr-TR", "Arabic": "ar-SA"][language] ?? "en-US" }
    var currencyCode: String { currency.range(of: "[A-Z]{3}", options: .regularExpression).map { String(currency[$0]) } ?? "USD" }
}

private func blocks(_ text: String, _ mark: String) -> [(title: String, body: [String])] {
    ("\n" + text).components(separatedBy: "\n\(mark) ").dropFirst().map {
        let lines = $0.components(separatedBy: "\n")
        return (lines[0].trimmingCharacters(in: .whitespaces), Array(lines.dropFirst()))
    }
}

private func bullets(_ lines: [String]) -> [String] {
    lines.filter { $0.hasPrefix("- ") }.map { String($0.dropFirst(2)).trimmingCharacters(in: .whitespaces) }
}

private func latLng(_ s: String) -> LatLng? {
    let n = s.split(separator: ",").compactMap { Double($0.trimmingCharacters(in: .whitespaces)) }
    return n.count == 2 ? LatLng(lat: n[0], lng: n[1]) : nil
}

/// "key: value" lines until the first prose line, then prose.
private func fields(_ lines: [String]) -> (kv: [String: String], prose: [String]) {
    var kv: [String: String] = [:]
    var prose: [String] = []
    for line in lines {
        if prose.isEmpty, let m = line.range(of: "^[a-z]+:", options: .regularExpression) {
            kv[String(line[m].dropLast())] = line[m.upperBound...].trimmingCharacters(in: .whitespaces)
        } else if !line.trimmingCharacters(in: .whitespaces).isEmpty {
            prose.append(line.trimmingCharacters(in: .whitespaces))
        }
    }
    return (kv, prose)
}

func parseCity(_ markdown: String) -> City {
    let raw = markdown.replacingOccurrences(of: "\r\n", with: "\n")
    var meta: [String: String] = [:]
    for line in raw.components(separatedBy: "\n---").first!.components(separatedBy: "\n") {
        let parts = line.split(separator: ":", maxSplits: 1)
        if parts.count == 2 { meta[String(parts[0])] = parts[1].trimmingCharacters(in: .whitespaces) }
    }
    let sections = Dictionary(blocks(raw, "##").map { ($0.title, $0.body) }, uniquingKeysWith: { a, _ in a })
    func items(_ name: String) -> [(title: String, body: [String])] {
        blocks((sections[name] ?? []).joined(separator: "\n"), "###")
    }
    func para(_ prose: [String], _ label: String) -> String {
        let mark = "**\(label):**"
        return prose.first { $0.hasPrefix(mark) }.map { $0.dropFirst(mark.count).trimmingCharacters(in: .whitespaces) } ?? ""
    }

    let places: [Place] = items("Places").compactMap { item in
        let (kv, prose) = fields(item.body)
        guard let id = kv["id"], let coords = kv["coords"].flatMap(latLng) else { return nil }
        return Place(
            id: id, name: item.title, localName: kv["local"] ?? item.title, category: kv["category"] ?? "",
            summary: prose.first { !$0.hasPrefix("**") } ?? "", history: para(prose, "History"), tip: para(prose, "Tip"),
            signal: kv["signal"] ?? "good", duration: kv["duration"] ?? "", credit: kv["credit"] ?? "", coords: coords,
            tags: (kv["tags"] ?? "").split(separator: ",").map { $0.trimmingCharacters(in: .whitespaces) },
            image: kv["image"].map { ($0 as NSString).lastPathComponent })
    }
    let activities: [Activity] = items("Things to do").compactMap { item in
        let (kv, prose) = fields(item.body)
        return kv["id"].map { Activity(id: $0, title: item.title, at: kv["at"], time: kv["time"], detail: prose.joined(separator: " ")) }
    }
    let phrases: [Phrase] = (sections["Phrases"] ?? []).compactMap { line in
        let c = line.split(separator: "|", omittingEmptySubsequences: false).map { $0.trimmingCharacters(in: .whitespaces) }
        guard line.hasPrefix("|"), c.count >= 7, c[1] != "id", !c[1].hasPrefix("-") else { return nil }
        return Phrase(category: c[2], english: c[3], local: c[4], phonetic: c[5])
    }
    // "hospital | Name: lat, lng · phone · ER"
    let help: [HelpPlace] = bullets(sections["Help nearby"] ?? []).compactMap { b in
        let head = b.components(separatedBy: " | ")
        guard head.count == 2, let colon = head[1].range(of: ": ", options: .backwards) else { return nil }
        let rest = head[1][colon.upperBound...].components(separatedBy: "·").map { $0.trimmingCharacters(in: .whitespaces) }
        guard let coords = latLng(rest[0]) else { return nil }
        return HelpPlace(
            kind: head[0], name: String(head[1][..<colon.lowerBound]), coords: coords,
            phone: rest.dropFirst().first { $0.range(of: "\\d{3}", options: .regularExpression) != nil },
            er: rest.contains("ER"))
    }

    return City(
        name: meta["name"] ?? "", country: meta["country"] ?? "", language: meta["language"] ?? "",
        emergency: meta["emergency"] ?? "112",
        friendVoice: (sections["Friend's voice"] ?? []).joined(separator: " ").trimmingCharacters(in: .whitespaces),
        tips: bullets(sections["Field tips"] ?? []), places: places, activities: activities, phrases: phrases,
        local: items("Like a local").map { LocalSection(title: $0.title, lines: bullets($0.body)) },
        help: help,
        trip: bullets(items("Lists").first?.body ?? []).compactMap { id in
            if let a = activities.first(where: { $0.id == id }) { return TripItem(key: "act:\(id)", title: a.title, detail: a.detail, image: nil, isPlace: false) }
            return places.first { $0.id == id }.map { TripItem(key: "place:\($0.id)", title: $0.name, detail: $0.summary, image: $0.image, isPlace: true) }
        },
        lists: items("Lists").map { item in
            let (kv, prose) = fields(item.body)
            return CityList(
                id: kv["id"] ?? item.title.lowercased(), title: item.title, ids: bullets(prose),
                blurb: prose.first { !$0.hasPrefix("- ") } ?? "")
        },
        cover: ((meta["cover"] ?? "cappadocia-cover.jpg") as NSString).lastPathComponent, currency: meta["currency"] ?? "")
}

func distanceKm(_ a: LatLng, _ b: LatLng) -> Double {
    let r = Double.pi / 180
    let h = pow(sin((b.lat - a.lat) * r / 2), 2) + cos(a.lat * r) * cos(b.lat * r) * pow(sin((b.lng - a.lng) * r / 2), 2)
    return 2 * 6371 * asin(sqrt(h))
}

func bearingDeg(_ from: LatLng, _ to: LatLng) -> Double {
    let r = Double.pi / 180
    let d = (to.lng - from.lng) * r
    let y = sin(d) * cos(to.lat * r)
    let x = cos(from.lat * r) * sin(to.lat * r) - sin(from.lat * r) * cos(to.lat * r) * cos(d)
    return (atan2(y, x) / r + 360).truncatingRemainder(dividingBy: 360)
}

private func octant(_ deg: Double) -> Int { Int((deg / 45).rounded()) % 8 }
func compassWord(_ deg: Double) -> String { ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"][octant(deg)] }

func compassShort(_ deg: Double) -> String { ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][octant(deg)] }

func formatKm(_ km: Double) -> String {
    km < 1 ? "\(Int((km * 1000).rounded())) m" : String(format: km < 10 ? "%.1f km" : "%.0f km", km)
}

struct Route: Identifiable { let id, title: String; let stops: [Place] }

extension City {
    /// Same three themes and nearest-next ordering as Android
    var routes: [Route] {
        let themes: [(String, String, (Place) -> Bool)] = [
            ("taste", "Taste tour", { $0.category == "food" }),
            ("history", "Ancient & sacred", { ($0.category == "heritage" || $0.category == "underground") && !$0.tags.contains("start") && !$0.tags.contains("town") }),
            ("popular", "The classics", { $0.category == "viewpoint" || $0.category == "valley" }),
        ]
        return themes.compactMap { id, title, pick in
            var left = places.filter(pick), stops: [Place] = [], at = center
            while let i = left.indices.min(by: { distanceKm(at, left[$0].coords) < distanceKm(at, left[$1].coords) }) {
                at = left[i].coords
                stops.append(left.remove(at: i))
            }
            return stops.count < 2 ? nil : Route(id: id, title: title, stops: stops)
        }
    }

    var center: LatLng {
        LatLng(lat: places.map(\.coords.lat).reduce(0, +) / Double(places.count),
               lng: places.map(\.coords.lng).reduce(0, +) / Double(places.count))
    }

    /// Time-of-day pick from the city file only, no AI.
    func suggestion(hour: Int) -> (label: String, text: String) {
        let (slot, label) = hour < 7 ? ("sunrise", "Early start") : hour < 12 ? ("morning", "Good morning")
            : hour < 16 ? ("afternoon", "This afternoon") : hour < 19 ? ("sunset", "Golden hour soon") : ("evening", "Tonight")
        guard let pick = activities.first(where: { $0.time == slot }) ?? activities.first else { return (label, "") }
        let place = places.first { $0.id == pick.at }.map { " at \($0.name.components(separatedBy: "(")[0].trimmingCharacters(in: .whitespaces))" } ?? ""
        return (label, "\(pick.title)\(place).")
    }
}

// "Plan my day": a route from the city file and the answers. No AI, so it works offline. Same scoring as Android.
struct DayStop { let place: Place; let arrive, stay, drive: Int }

func clockText(_ minutes: Int) -> String { String(format: "%02d:%02d", minutes / 60 % 24, minutes % 60) }

/// "1.5–2 hours" -> 105 minutes; an hour when unreadable.
func stayMinutes(_ duration: String) -> Int {
    let n = duration.split { !($0.isNumber || $0 == ".") }.compactMap { Double($0) }
    return n.isEmpty ? 60 : Int(n.reduce(0, +) / Double(n.count) * (duration.contains("min") ? 1 : 60))
}

extension Place {
    func matches(_ like: String) -> Bool {
        switch like {
        case "History": return category == "heritage" || category == "underground" || tags.contains("history")
        case "Views": return category == "viewpoint" || ["viewpoint", "panorama", "sunset"].contains { tags.contains($0) }
        case "Walks": return category == "trail" || category == "valley" || tags.contains("hiking")
        default: return category == "food"
        }
    }
}

extension City {
    func dayRoute(hours: Int, startHour: Int, likes: Set<String>, easy: Bool, here: LatLng?, legs: [String: Int]) -> [DayStop] {
        var from = here.flatMap { distanceKm($0, center) < 80 ? $0 : nil } ?? center
        var last: Place?
        var clock = startHour * 60
        let end = clock + hours * 60
        var out: [DayStop] = []
        var left = places.filter { !(easy && ($0.tags.contains("hiking") || $0.category == "trail")) }
        while true {
            func drive(_ p: Place) -> Int {
                if let a = last, let minutes = legs["\(a.id)|\(p.id)"] ?? legs["\(p.id)|\(a.id)"] { return minutes }
                return Int((distanceKm(from, p.coords) * 1.5).rounded()) // ~40 km/h on winding roads
            }
            func score(_ p: Place) -> Double {
                Double(1 + 3 * likes.filter { p.matches($0) }.count) / Double(30 + drive(p) + stayMinutes(p.duration) / 3)
            }
            let fits = left.filter { p in
                clock + drive(p) + stayMinutes(p.duration) <= end && !(p.tags.contains("evening") && clock < 16 * 60)
                    && !(p.category == "food" && out.contains { $0.place.category == "food" })
            }
            guard let next = fits.max(by: { score($0) < score($1) }) else { return out }
            let d = drive(next)
            out.append(DayStop(place: next, arrive: clock + d, stay: stayMinutes(next.duration), drive: d))
            clock += d + stayMinutes(next.duration)
            left.removeAll { $0.id == next.id }
            last = next
            from = next.coords
        }
    }
}
