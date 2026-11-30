import FirebaseAILogic
import Foundation

// Port of android/.../ai/Friend.kt. All inference goes through Firebase AI Logic:
// Apple's on-device model first, Gemini in the cloud when the phone has none.

enum Origin: String { case onDevice = "On-device", cloud = "Cloud", cityFile = "Saved city pack" }

struct AIError: Error {}

/// A ready answer for the traveler: `en` to choose by, `local` to show and say.
struct Reply: Decodable, Hashable { let en: String; let local: String }

private struct Heard: Decodable { let translated: String; let replies: [Reply]? }

private func generate(_ prompt: String, seconds: Double = 20) async throws -> (text: String, origin: Origin) {
    guard Backend.configured else { throw AIError() }
    return try await withThrowingTaskGroup(of: (String, Origin).self) { group in
        group.addTask {
            let session = FirebaseAI.firebaseAI(backend: .googleAI()).generativeModelSession(
                model: .hybridModel(primary: .systemModel(), secondary: .geminiModel(name: "gemini-3.5-flash-lite")))
            let response: GenerativeModelSession.Response<String>
            do { response = try await session.respond(to: prompt) } catch {
                NSLog("CeppAI failed: %@", String(describing: error))
                throw error
            }
            NSLog("CeppAI answered with %@", response.rawResponse.modelVersion ?? "?")
            let text = response.content.trimmingCharacters(in: .whitespacesAndNewlines)
            if text.isEmpty { throw AIError() }
            let version = response.rawResponse.modelVersion ?? ""
            return (text, version.contains("apple") ? .onDevice : .cloud)
        }
        group.addTask {
            try await Task.sleep(for: .seconds(seconds))
            throw AIError()
        }
        defer { group.cancelAll() }
        return try await group.next()!
    }
}

extension City {
    /// The places a question is most likely about, best first.
    private func relevant(_ question: String) -> [(place: Place, score: Int)] {
        let q = question.lowercased()
        return places.map { p in
            var score = q.contains(p.name.lowercased()) || q.contains(p.localName.lowercased()) ? 10 : 0
            score += 3 * p.tags.filter { q.contains($0.lowercased()) }.count
            if q.contains(p.category) { score += 2 }
            return (p, score)
        }.enumerated().sorted { ($0.element.1, -$0.offset) > ($1.element.1, -$1.offset) }.map(\.element)
    }

    private func prompt(_ question: String, history: [(user: Bool, text: String)]) -> String {
        let spots = relevant(question).prefix(2)
            .map { "- \($0.place.name) (signal: \($0.place.signal), visit time once there, not travel time: \($0.place.duration)): \($0.place.summary) \($0.place.tip)" }
        // the whole city file is small: always send the local know-how and a name-only index of every place
        let knowHow = local.flatMap { s in s.lines.map { "- [\(s.title)] \($0)" } }
        let clock = DateFormatter()
        clock.locale = Locale(identifier: "en_GB")
        clock.dateFormat = "EEEE d MMMM, HH:mm"
        let recent = history.suffix(2).map { "\($0.user ? "User" : "Cepp"): \($0.text.prefix(140))" }
        return ([
            "You are Cepp: the traveler's friend who lives in \(name) and knows it inside out. Talk like a warm, honest local friend (not a brochure): give your real recommendation, say what to skip, mention timing and small insider tips.",
            "Answer in the SAME language as the traveler's question using the field pack below. Keep answers clear and practical.",
            "Right now it is \(clock.string(from: Date())). Mind the season, daylight and opening times.",
            "How you talk: lead with ONE clear pick and why. At most 80 words unless asked for a plan. No greeting, no \"great question\", no headings. Plain words, like a text from a friend. Ask at most one short question, at the end, only if it changes your advice. If the field pack does not cover it, say you are not sure.",
            "Never invent phone numbers, prices, or business names that are not in the field pack; if unsure, say so and suggest asking the hotel.",
            "\n--- FIELD PACK CONTEXT ---",
            "Destination: \(name), \(country) (Emergency: \(emergency)).",
            "Field tips: \(tips.joined(separator: " "))",
            "All places you know: \(places.map { "\($0.name) (\($0.category), \($0.duration))" }.joined(separator: "; "))",
        ] + (knowHow.isEmpty ? [] : ["Local know-how (verified, use it):"] + knowHow)
          + ["Relevant Spots:"] + spots
          + (recent.isEmpty ? [] : ["\n--- RECENT CHAT ---"] + recent)
          + ["\nTraveler question: \(question)"]).joined(separator: "\n")
    }

    /// No model and no signal: hand back what the hand-checked city file says.
    private func fileAnswer(_ question: String) -> String {
        if let top = relevant(question).first, top.score >= 3 {
            let p = top.place
            return "**\(p.name)** (\(p.localName))\n\n\(p.summary)\n\n**History:** \(p.history)\n\n**Tip:** \(p.tip)"
        }
        return "**I can't reach the AI right now.** Here is what the saved city file says:\n\n" + tips.prefix(3).map { "- \($0)" }.joined(separator: "\n")
    }

    func ask(_ question: String, history: [(user: Bool, text: String)]) async -> (text: String, origin: Origin) {
        (try? await generate(prompt(question, history: history))) ?? (fileAnswer(question), .cityFile)
    }

    /// Falls back to the phrasebook when no model answers.
    func translate(_ phrase: String, toLocal: Bool) async -> (text: String, origin: Origin, replies: [Reply]) {
        // dictation turns "Göreme" into "good ema": the model gets the names it should have heard
        let names = places.map { $0.localName.components(separatedBy: " (")[0] } + ["Göreme", "Ürgüp", "Avanos", "Uçhisar", "Ortahisar", "Nevşehir"]
        let ask = "Translate the traveler's phrase into natural, polite \(toLocal ? language : "English").\n" +
            "The phrase may come from dictation and contain mis-heard words. If something sounds like one of these local place names, it is that place: \(names.joined(separator: ", ")).\n" +
            (toLocal ? "Reply with the translation only."
                : "Return ONLY valid JSON: {\"translated\": \"...\", \"replies\": [3 short, different answers the traveler might give back, each {\"en\": \"in English\", \"local\": \"the same in \(language)\"}]}. Do not invent prices, addresses or hotel names in the replies.") +
            "\nPhrase: \"\(phrase)\""
        if let answer = try? await generate(ask, seconds: 15) {
            let quotes = CharacterSet(charactersIn: "\"“”")
            if !toLocal, let start = answer.text.firstIndex(of: "{"), let end = answer.text.lastIndex(of: "}"),
               let json = try? JSONDecoder().decode(Heard.self, from: Data(answer.text[start...end].utf8)) {
                return (json.translated, answer.origin, Array((json.replies ?? []).prefix(3)))
            }
            return (answer.text.trimmingCharacters(in: quotes), answer.origin, [])
        }
        let match = phrases.first { $0.english.localizedCaseInsensitiveContains(phrase) || $0.local.localizedCaseInsensitiveContains(phrase) }
        return (match.map { toLocal ? $0.local : $0.english } ?? "No AI right now. Try the phrasebook below.", .cityFile, [])
    }

    /// Has the model write the call for help into the fixed template: on-device when the phone can, so the
    /// location never leaves it. Nil (offline, or rejected) shows only the GPS position.
    func describeLocation(_ address: SosAddress) async -> (text: String, origin: Origin)? {
        let template = "Yardıma ihtiyacım var. \(address.slots.map { "{\($0.key)}" }.joined(separator: ", ")) civarındayım."
        let ask = "Fill in this Turkish sentence for a call to the 112 emergency operator.\n" +
            "Template: \(template)\n" +
            address.slots.map { "{\($0.key)} = \($0.value)" }.joined(separator: "\n") +
            "\nReply with the filled sentence only. Copy each value exactly. Add, remove or change nothing else."
        for _ in 0..<2 {
            guard let answer = try? await generate(ask, seconds: 12) else { return nil }
            let text = answer.text.trimmingCharacters(in: CharacterSet(charactersIn: "\"“”"))
            if checkSentence(text, address) { return (text, answer.origin) }
            NSLog("CeppAI SOS sentence rejected: %@", text)
        }
        return nil
    }
}
