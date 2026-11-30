import SwiftUI

extension Color {
    private static func hex(_ v: Int) -> Color {
        Color(red: Double(v >> 16 & 255) / 255, green: Double(v >> 8 & 255) / 255, blue: Double(v & 255) / 255)
    }
    static let paper = hex(0xF3F2EF), card = hex(0xFDFDFC), ink = hex(0x111111), muted = hex(0x6B6A66), sos = hex(0xD71921)
}

extension View {
    func panel() -> some View {
        padding(16).frame(maxWidth: .infinity, alignment: .leading).background(Color.card, in: RoundedRectangle(cornerRadius: 22))
    }
}

func label(_ text: String, _ color: Color = .muted) -> some View {
    Text(text.uppercased()).font(.system(.caption2, design: .monospaced)).foregroundStyle(color)
}

func photo(_ name: String?) -> Image {
    let path = name.flatMap { Bundle.main.path(forResource: "places/\($0)", ofType: nil) }
        ?? Bundle.main.path(forResource: "cappadocia-cover", ofType: "jpg")
    return Image(uiImage: path.flatMap(UIImage.init(contentsOfFile:)) ?? UIImage())
}

struct RootView: View {
    @Environment(Model.self) private var model
    @State private var sos = false

    var body: some View {
        @Bindable var model = model
        TabView(selection: $model.screen) {
            HomeView { sos = true }.tabItem { Label("Home", systemImage: "house") }.tag(Screen.home)
            ChatView().tabItem { Label("Cepp", systemImage: "message") }.tag(Screen.friend)
            TalkView().tabItem { Label("Talk", systemImage: "character.bubble") }.tag(Screen.talk)
        }
        .fullScreenCover(isPresented: $sos) { SosView() }
        .onAppear {
            model.startLocation()
            if demo == "chat" { model.send("When should I visit Love Valley?") }
            if demo == "talk" { model.screen = .talk }
            if demo == "sos" { sos = true }
        }
    }
}

private func heading(_ text: String) -> some View {
    Text(text).font(.headline).frame(maxWidth: .infinity, alignment: .leading).padding(.top, 8)
}

struct HomeView: View {
    @Environment(Model.self) private var model
    let onSos: () -> Void

    var body: some View {
        let city = model.city
        let origin = model.here ?? city.center
        let places = city.places.sorted { distanceKm(origin, $0.coords) < distanceKm(origin, $1.coords) }
        let idea = city.suggestion(hour: Calendar.current.component(.hour, from: Date()))
        ScrollView {
            VStack(spacing: 10) {
                Color.ink.frame(height: 220)
                    .overlay { photo(nil).resizable().scaledToFill() }
                    .overlay(alignment: .bottomLeading) {
                        Text(city.name).font(.system(size: 34, weight: .semibold)).foregroundStyle(.white).shadow(radius: 6).padding(20)
                    }
                    .clipShape(RoundedRectangle(cornerRadius: 26))
                    .accessibilityElement(children: .combine)

                heading("Where should we go?")
                Button {
                    // the chat opens as the card shows it: Cepp's message, then our "Yes!"
                    if !model.thinking { model.messages.append(Message(fromUser: false, text: idea.text)) }
                    model.send("Yes!")
                } label: {
                    VStack(alignment: .leading, spacing: 8) {
                        HStack(spacing: 6) {
                            Image(systemName: "hexagon.fill").font(.system(size: 12)).foregroundStyle(.white).frame(width: 24, height: 24).background(Color.ink, in: Circle())
                                .accessibilityHidden(true)
                            Text("Cepp:").font(.subheadline.weight(.semibold)).foregroundStyle(Color.ink)
                        }
                        // a message from Cepp, and our answer typed and waiting to be sent
                        Text(idea.text).multilineTextAlignment(.leading).foregroundStyle(.white)
                            .padding(12).background(Color.ink, in: UnevenRoundedRectangle(topLeadingRadius: 18, bottomLeadingRadius: 4, bottomTrailingRadius: 18, topTrailingRadius: 18))
                        HStack {
                            Text("Yes!").fontWeight(.semibold).foregroundStyle(Color.ink)
                            Spacer()
                            Image(systemName: "arrow.up").foregroundStyle(.white).frame(width: 28, height: 28).background(Color.sos, in: Circle())
                        }
                        .padding(.leading, 14).padding(3)
                        .overlay(Capsule().stroke(Color.ink.opacity(0.25)))
                    }.panel()
                }

                heading("Essentials of the city")
                // press and hold, so it can't fire from a stray tap
                Text("HOLD FOR SOS").font(.headline).foregroundStyle(.white)
                    .frame(maxWidth: .infinity).frame(height: 56).background(Color.sos, in: Capsule())
                    .onLongPressGesture(minimumDuration: 0.9, perform: onSos)
                    .accessibilityLabel("Emergency SOS card, press and hold")
                    .accessibilityAddTraits(.isButton)
                    .accessibilityAction(.default, onSos)

                heading(model.here == nil ? "Places" : "Go to: nearest first")
                ForEach(places) { place in
                    Button { model.send("Tell me the story of \(place.name) (\(place.localName)) and what I should watch out for on-site.") } label: {
                        HStack(spacing: 12) {
                            photo(place.image).resizable().scaledToFill().frame(width: 72, height: 72).clipShape(RoundedRectangle(cornerRadius: 14))
                            VStack(alignment: .leading, spacing: 4) {
                                Text(place.name).font(.subheadline.weight(.semibold)).multilineTextAlignment(.leading)
                                if let here = model.here { label("\(formatKm(distanceKm(here, place.coords))) \(compassWord(bearingDeg(here, place.coords)))") }
                                Text(place.credit).font(.system(size: 9)).foregroundStyle(Color.muted)
                            }
                            Spacer(minLength: 0)
                        }.panel()
                    }
                }
            }.padding(16)
        }
        .buttonStyle(.plain)
        .background(Color.paper)
    }
}

struct ChatView: View {
    @Environment(Model.self) private var model
    @State private var draft = ""

    var body: some View {
        VStack(spacing: 0) {
            ScrollViewReader { proxy in
                ScrollView {
                    VStack(spacing: 10) {
                        if model.messages.isEmpty {
                            Text("Ask me anything about \(model.city.name).").font(.title2.weight(.semibold)).foregroundStyle(Color.muted).padding(.top, 60)
                        }
                        ForEach(model.messages) { m in
                            VStack(alignment: .leading, spacing: 6) {
                                Text((try? AttributedString(markdown: m.text, options: .init(interpretedSyntax: .inlineOnlyPreservingWhitespace))) ?? AttributedString(m.text))
                                    .textSelection(.enabled)
                                if let origin = m.origin { label(origin.rawValue) }
                            }
                            .panel()
                            .padding(m.fromUser ? .leading : .trailing, 40)
                        }
                        if model.thinking { ProgressView().padding() }
                        Color.clear.frame(height: 1).id("end")
                    }.padding(16)
                }
                .scrollDismissesKeyboard(.interactively)
                .onChange(of: model.messages.count) { withAnimation { proxy.scrollTo("end") } }
            }
            HStack {
                TextField("Ask Cepp", text: $draft).padding(12).background(Color.card, in: Capsule()).onSubmit(send)
                Button(action: send) { Image(systemName: "arrow.up.circle.fill").font(.system(size: 34)) }
                    .accessibilityLabel("Send")
                    .disabled(model.thinking)
            }.padding(12)
        }
        .background(Color.paper)
    }

    private func send() {
        guard !model.thinking else { return }
        model.send(draft)
        draft = ""
    }
}
