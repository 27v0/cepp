import SwiftUI

/// Position, numbers and hospitals work offline and never come from the AI.
struct SosView: View {
    @Environment(Model.self) private var model
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL
    @State private var ai: (text: String, origin: Origin)?
    @State private var address: SosAddress?
    @State private var writing = false
    @State private var copied = false

    var body: some View {
        let city = model.city
        let here = model.here
        let number = city.emergency.range(of: "\\d{3,}", options: .regularExpression).map { String(city.emergency[$0]) } ?? "112"
        // the sentence exists only when a model wrote it and it passed the check
        let english = ai == nil ? nil : address?.english
        let coords = here.map { String(format: "%.5f, %.5f", $0.lat, $0.lng) }
        let hospitals = city.help.filter { $0.kind == "hospital" && $0.er && $0.phone != nil }
            .sorted { a, b in here.map { distanceKm($0, a.coords) < distanceKm($0, b.coords) } ?? false }

        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                HStack {
                    label("Emergency card · works offline", .white)
                    Spacer()
                    Button { dismiss() } label: { Image(systemName: "xmark.circle.fill").font(.title) }.accessibilityLabel("Close emergency card")
                }
                Text("Stay where you are if you can. Call first, then give the operator your position below.")

                Button { call(number) } label: {
                    HStack {
                        Text(number).font(.system(size: 48, weight: .black))
                        Spacer()
                        Image(systemName: "phone.fill").font(.title)
                    }.foregroundStyle(Color.sos).padding(20).background(.white, in: RoundedRectangle(cornerRadius: 22))
                }.accessibilityLabel("Call \(number)")

                box("Your position · GPS (no signal needed)") {
                    if let here, let coords {
                        Text(coords).font(.title3.weight(.semibold)).textSelection(.enabled)
                        Text("±\(Int(model.accuracy)) m").font(.caption)
                    } else {
                        Text("Waiting for a location fix. Check that location is on, or describe the last place you passed.")
                    }
                }

                if writing { label("Writing your sentence from the map…", .white.opacity(0.8)) }
                if let ai {
                    line(ai.text, "tr-TR", ai.origin == .onDevice ? "Say this · written on this phone" : "Say this · Gemini cloud")
                    if let english { line(english, "en-US", "In English") }
                }

                box("Nearest hospitals with emergency department") {
                    ForEach(hospitals, id: \.name) { hospital in
                        HStack {
                            VStack(alignment: .leading) {
                                Text(hospital.name).fontWeight(.semibold)
                                Text([here.map { formatKm(distanceKm($0, hospital.coords)) }, hospital.phone].compactMap { $0 }.joined(separator: " · ")).font(.caption)
                            }
                            Spacer()
                            Button("Call") { call(hospital.phone!) }.buttonStyle(.borderedProminent).tint(.white).foregroundStyle(Color.sos)
                        }
                    }
                }

                Button(copied ? "Copied. Paste into SMS" : "Copy SOS text message") {
                    UIPasteboard.general.string = ["SOS — I need help.", english, coords.map { "GPS: \($0)" },
                        coords.map { "https://maps.google.com/?q=\($0.replacingOccurrences(of: " ", with: ""))" }, ai?.text]
                        .compactMap { $0 }.joined(separator: "\n")
                    copied = true
                }.fontWeight(.semibold).frame(maxWidth: .infinity).padding(16).overlay(Capsule().stroke(.white))
            }.padding(20)
        }
        .foregroundStyle(.white)
        .background(Color.sos)
        // once per opening, on the first fix only
        .task(id: here != nil) { await describe() }
    }

    /// The call for help is Turkish and the baked map covers Cappadocia only.
    private func describe() async {
        guard let at = model.here, ai == nil, model.city.language == "Turkish",
              let url = Bundle.main.url(forResource: "cappadocia.sos", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let map = try? JSONDecoder().decode(SosMap.self, from: data),
              let found = map.address(at, accuracy: model.accuracy) else { return }
        address = found
        writing = true
        ai = await model.city.describeLocation(found)
        writing = false
    }

    private func call(_ number: String) {
        if let url = URL(string: "tel://\(number.filter { $0.isNumber || $0 == "+" })") { openURL(url) }
    }

    private func box(_ title: String, @ViewBuilder content: () -> some View) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            label(title, .white.opacity(0.8))
            content()
        }.padding(18).frame(maxWidth: .infinity, alignment: .leading).background(.white.opacity(0.12), in: RoundedRectangle(cornerRadius: 22))
    }

    private func line(_ text: String, _ language: String, _ title: String) -> some View {
        Button { model.speak(text, language) } label: {
            box(title) { Text(text).font(.title3.weight(.semibold)).multilineTextAlignment(.leading) }
        }.accessibilityHint("Reads aloud")
    }
}
