import SwiftUI

private typealias Heard = (text: String, origin: Origin, replies: [Reply])

/// Face to face: the phone lies between two people, each reads and types on their own half.
struct TalkView: View {
    @Environment(Model.self) private var model
    @State private var typedByMe = ""
    @State private var typedByThem = ""
    @State private var forLocal: Heard?
    @State private var forTraveler: Heard?
    /// Which half is waiting: true while translating into the local language
    @State private var translating: Bool?
    @State private var flipped = true
    @State private var listener = Listener()

    var body: some View {
        let city = model.city
        GeometryReader { geo in
            ScrollViewReader { proxy in
                ScrollView {
                    VStack(spacing: 0) {
                        VStack(spacing: 0) {
                            half(city.language, heard: forLocal, loading: translating == true, typed: $typedByThem, toLocal: false) {
                                Text(city.language == "Turkish" ? "Merhaba! Konuşmak için mikrofona dokunun." : "Tap the mic and say something.")
                                    .font(inter(22, 600)).foregroundStyle(Color.muted)
                            }
                            .background(Color.card)
                            .rotationEffect(.degrees(flipped ? 180 : 0))
                            HStack {
                                Button("PHRASEBOOK ↓") { withAnimation { proxy.scrollTo("phrases", anchor: .top) } }
                                Spacer()
                                Button {
                                    flipped.toggle()
                                } label: {
                                    Label(flipped ? "TOP FACES THEM" : "TOP FACES YOU", systemImage: "arrow.triangle.2.circlepath")
                                        .padding(.horizontal, 12).frame(height: 32).overlay(Capsule().stroke(.white.opacity(0.3)))
                                }
                            }
                            .font(mono(10)).foregroundStyle(.white).padding(.horizontal, 16).padding(.vertical, 8).background(Color.ink)
                            half("English", heard: forTraveler, loading: translating == false, typed: $typedByMe, toLocal: true) { faceToFace }
                        }
                        .frame(height: geo.size.height)

                        phrasebook.id("phrases")
                    }
                }
                .scrollDismissesKeyboard(.interactively)
            }
        }
        .background(LogoPattern().ignoresSafeArea())
        .onDisappear { listener.stop() }
        .onAppear {
            if demo == "talk" { typedByMe = "Where is the bus station?"; submit(typedByMe, toLocal: true) }
        }
    }

    private var faceToFace: some View {
        VStack(spacing: 6) {
            HStack(spacing: 18) {
                Image(systemName: "person.fill").font(.system(size: 56)).foregroundStyle(Color.ink)
                Image(systemName: "iphone.landscape").font(.system(size: 44)).foregroundStyle(Color.ink)
                Image(systemName: "person.fill").font(.system(size: 56)).foregroundStyle(Color.sos)
            }.accessibilityHidden(true)
            Text("Put the phone between you").font(inter(18, 600))
            Text("Each of you taps the mic on your own half.").font(inter(13)).foregroundStyle(Color.muted)
        }.multilineTextAlignment(.center).frame(maxWidth: .infinity)
    }

    private func half(_ language: String, heard: Heard?, loading: Bool, typed: Binding<String>, toLocal: Bool, @ViewBuilder idle: () -> some View) -> some View {
        let placeholder = idle()
        return VStack(alignment: .leading, spacing: 8) {
            Text(language.uppercased()).font(mono(10)).foregroundStyle(Color.muted)
            GeometryReader { box in
                ScrollView {
                    VStack(alignment: .leading, spacing: 6) {
                        if loading {
                            Text("Translating…").font(inter(14)).foregroundStyle(Color.muted)
                        } else if let heard {
                            // the top half shows the local language, the bottom one English
                            Button { model.speak(heard.text, toLocal ? "en-US" : model.city.voiceCode) } label: {
                                Text(heard.text).font(inter(heard.replies.isEmpty ? 28 : 20, 600)).multilineTextAlignment(.leading)
                            }.accessibilityHint("Reads aloud")
                            ForEach(heard.replies, id: \.self) { reply in
                                Button {
                                    forLocal = (reply.local, heard.origin, [])
                                    model.speak(reply.local, model.city.voiceCode)
                                } label: {
                                    Text(reply.en).font(inter(13)).multilineTextAlignment(.leading).foregroundStyle(.white)
                                        .padding(.horizontal, 14).padding(.vertical, 8).background(Color.ink, in: RoundedRectangle(cornerRadius: 18))
                                }
                            }
                            Text(heard.origin.rawValue.uppercased()).font(mono(8)).foregroundStyle(Color.muted)
                        } else {
                            placeholder
                        }
                    }
                    .frame(maxWidth: .infinity, minHeight: box.size.height, alignment: .leading)
                }
            }
            HStack(spacing: 8) {
                Button {
                    // the bottom half speaks English, the top one the local language
                    let names = model.city.places.map { $0.localName.components(separatedBy: " (")[0] } + [model.city.name]
                    listener.toggle(toLocal ? "en-US" : model.city.voiceCode, names: names, heard: { typed.wrappedValue = $0 }) {
                        submit(typed.wrappedValue, toLocal: toLocal)
                    }
                } label: {
                    Image(systemName: listener.language == (toLocal ? "en-US" : model.city.voiceCode) ? "stop.fill" : "mic.fill")
                        .foregroundStyle(.white).frame(width: 56, height: 56)
                        .background(listener.language == (toLocal ? "en-US" : model.city.voiceCode) ? Color.sos : Color.ink, in: Circle())
                }.accessibilityLabel("Speak \(language)")
                TextField("or type in \(language)", text: typed).font(inter(14)).padding(.horizontal, 16).frame(height: 48)
                    .background(Color.paper, in: Capsule()).submitLabel(.send).onSubmit { submit(typed.wrappedValue, toLocal: toLocal) }
                Button { submit(typed.wrappedValue, toLocal: toLocal) } label: {
                    Image(systemName: "paperplane").frame(width: 48, height: 48).overlay(Circle().stroke(Color.ink))
                }.accessibilityLabel("Translate")
            }
        }
        .buttonStyle(.plain)
        .padding(.horizontal, 20).padding(.vertical, 12)
        .frame(maxHeight: .infinity)
    }

    private var phrasebook: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("WORKS WITH ZERO SIGNAL").font(mono(10)).foregroundStyle(Color.muted)
            Text("Phrasebook").font(inter(28, 600))
            ForEach(model.city.phrases, id: \.local) { phrase in
                Button { model.speak(phrase.local, model.city.voiceCode) } label: {
                    HStack(spacing: 12) {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(phrase.category.uppercased()).font(mono(8)).foregroundStyle(Color.sos)
                            Text(phrase.english).font(inter(13)).foregroundStyle(Color.muted)
                            Text(phrase.local).font(inter(20, 600))
                            Text(phrase.phonetic).font(mono(11)).foregroundStyle(Color.muted)
                        }.multilineTextAlignment(.leading).frame(maxWidth: .infinity, alignment: .leading)
                        Image(systemName: "speaker.wave.2").frame(width: 40, height: 40).background(Color.paper, in: Circle())
                    }.panel()
                }.buttonStyle(.plain)
            }
        }.padding(16).padding(.top, 24)
    }

    private func submit(_ text: String, toLocal: Bool) {
        let phrase = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !phrase.isEmpty, translating == nil else { return }
        UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil)
        translating = toLocal
        Task { @MainActor in
            let answer = await model.city.translate(phrase, toLocal: toLocal)
            translating = nil
            if toLocal { forLocal = answer } else { forTraveler = answer }
            model.speak(answer.text, toLocal ? model.city.voiceCode : "en-US")
        }
    }
}
