import SwiftUI

/// Typed (or keyboard-dictated) translation both ways, read aloud, plus the offline phrasebook.
struct TalkView: View {
    @Environment(Model.self) private var model
    @State private var typed = ""
    @State private var toLocal = true
    @State private var result: (text: String, origin: Origin, replies: [Reply])?
    /// The suggested answer the traveler picked, in the local language
    @State private var said: String?
    @State private var busy = false

    private var voiceCode: String { toLocal ? "tr-TR" : "en-US" }

    var body: some View {
        let city = model.city
        ScrollView {
            VStack(spacing: 10) {
                Picker("Direction", selection: $toLocal) {
                    Text("English → \(city.language)").tag(true)
                    Text("\(city.language) → English").tag(false)
                }.pickerStyle(.segmented)

                HStack {
                    TextField("Type in \(toLocal ? "English" : city.language)", text: $typed).padding(12).background(Color.card, in: Capsule()).onSubmit(translate)
                    Button("Translate", action: translate).disabled(busy)
                }

                if busy { ProgressView().padding() }
                if let result {
                    Button { model.speak(result.text, voiceCode) } label: {
                        VStack(alignment: .leading, spacing: 8) {
                            Text(result.text).font(.system(size: 28, weight: .semibold)).multilineTextAlignment(.leading)
                            label("\(result.origin.rawValue) · tap to hear")
                        }.panel()
                    }.buttonStyle(.plain)

                    ForEach(result.replies, id: \.self) { reply in
                        Button {
                            said = reply.local
                            model.speak(reply.local, "tr-TR")
                        } label: {
                            Text(reply.en).font(.subheadline).multilineTextAlignment(.leading).foregroundStyle(.white)
                                .padding(.horizontal, 14).padding(.vertical, 10).background(Color.ink, in: Capsule())
                        }
                        .buttonStyle(.plain)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .accessibilityHint("Says this in \(city.language)")
                    }
                }

                if let said {
                    Button { model.speak(said, "tr-TR") } label: {
                        VStack(alignment: .leading, spacing: 8) {
                            label("Show them · tap to hear")
                            Text(said).font(.system(size: 28, weight: .semibold)).multilineTextAlignment(.leading)
                        }.panel()
                    }.buttonStyle(.plain)
                }

                label("Phrasebook · works with zero signal").frame(maxWidth: .infinity, alignment: .leading).padding(.top, 20)
                ForEach(city.phrases, id: \.local) { phrase in
                    Button { model.speak(phrase.local, "tr-TR") } label: {
                        VStack(alignment: .leading, spacing: 4) {
                            label(phrase.category, .sos)
                            Text(phrase.english).font(.footnote).foregroundStyle(Color.muted)
                            Text(phrase.local).font(.title3.weight(.semibold))
                            label(phrase.phonetic)
                        }.multilineTextAlignment(.leading).panel()
                    }.buttonStyle(.plain)
                }
            }.padding(16)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(Color.paper)
        .onChange(of: toLocal) {
            result = nil
            said = nil
        }
        .onAppear {
            if demo == "talk" { typed = "Where is the bus station?"; translate() }
        }
    }

    private func translate() {
        let phrase = typed.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !phrase.isEmpty, !busy else { return }
        busy = true
        said = nil
        let direction = toLocal
        Task { @MainActor in
            let answer = await model.city.translate(phrase, toLocal: direction)
            busy = false
            if direction != toLocal { return }
            result = answer
            model.speak(answer.text, voiceCode)
        }
    }
}
