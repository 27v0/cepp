import SwiftUI

extension Color {
    private static func hex(_ v: Int) -> Color {
        Color(red: Double(v >> 16 & 255) / 255, green: Double(v >> 8 & 255) / 255, blue: Double(v & 255) / 255)
    }
    static let paper = hex(0xF3F2EF), card = hex(0xFDFDFC), ink = hex(0x111111), muted = hex(0x6B6A66), sos = hex(0xD71921), rule = hex(0xD6D4CC)
}

extension View {
    func panel() -> some View {
        padding(16).frame(maxWidth: .infinity, alignment: .leading).background(Color.card, in: RoundedRectangle(cornerRadius: 22))
            .overlay(RoundedRectangle(cornerRadius: 22).stroke(Color.rule))
    }
}

func label(_ text: String, _ color: Color = .muted) -> some View {
    Text(text.uppercased()).font(mono(10)).foregroundStyle(color)
}

func photo(_ name: String?) -> Image {
    let path = name.flatMap { Bundle.main.path(forResource: "places/\($0)", ofType: nil) }
        ?? Bundle.main.path(forResource: "cappadocia-cover", ofType: "jpg")
    return Image(uiImage: path.flatMap(UIImage.init(contentsOfFile:)) ?? UIImage())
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
