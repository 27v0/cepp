import SwiftUI

private let starters = [
    "Where do locals eat testi kebab?", "Best spot for sunrise balloons tomorrow?",
    "I have 3 hours, what should I see?", "Is Derinkuyu worth it with kids?",
]

struct ChatView: View {
    @Environment(Model.self) private var model
    @State private var draft = ""

    var body: some View {
        VStack(spacing: 0) {
            header
            if model.messages.isEmpty {
                Spacer(minLength: 0)
                Button { model.cover = .plan } label: {
                    HStack {
                        VStack(alignment: .leading, spacing: 4) {
                            Text("4 QUICK QUESTIONS · WORKS OFFLINE").font(mono(9)).opacity(0.6)
                            Text("Plan my day").font(inter(29, 600))
                            Text("A route with stops, times and drives, made for you.").font(inter(13)).opacity(0.7).multilineTextAlignment(.leading)
                        }.frame(maxWidth: .infinity, alignment: .leading)
                        Image(systemName: "arrow.up.right").frame(width: 48, height: 48).background(Color.sos, in: Circle())
                    }
                    .foregroundStyle(.white).padding(22).background(Color.ink, in: RoundedRectangle(cornerRadius: 26))
                }
                .buttonStyle(.plain).padding(.bottom, 20)
                Text("OR JUST ASK").font(mono(9)).foregroundStyle(Color.muted).frame(maxWidth: .infinity, alignment: .leading).padding(.bottom, 10)
                LazyVGrid(columns: [GridItem(.flexible(), spacing: 8), GridItem(.flexible())], spacing: 8) {
                    ForEach(model.cityFile == "cappadocia" ? starters : ["What should I see first in \(model.city.name)?", "Where do locals eat in \(model.city.name)?", "I have half a day, plan it for me"], id: \.self) { question in
                        Button { model.send(question) } label: {
                            Text(question).font(inter(13, 500)).multilineTextAlignment(.leading)
                                .padding(.horizontal, 14).padding(.vertical, 12)
                                .frame(maxWidth: .infinity, minHeight: 62, alignment: .leading)
                                .background(Color.card, in: RoundedRectangle(cornerRadius: 18))
                                .overlay(RoundedRectangle(cornerRadius: 18).stroke(Color.rule))
                        }.buttonStyle(.plain)
                    }
                }
            } else {
                ScrollViewReader { proxy in
                    ScrollView {
                        VStack(spacing: 18) {
                            ForEach(model.messages) { bubble($0) }
                            if model.thinking { Text("THINKING ABOUT \(model.city.name.uppercased())…").font(mono(10)).foregroundStyle(Color.muted) }
                            Color.clear.frame(height: 1).id("end")
                        }.padding(.vertical, 12)
                    }
                    .scrollDismissesKeyboard(.interactively)
                    .onAppear { proxy.scrollTo("end") }
                    .onChange(of: model.messages.count) { withAnimation { proxy.scrollTo("end") } }
                }
            }
            composer
        }
        .padding(.horizontal, 16)
        .background(LogoPattern().ignoresSafeArea())
    }

    private var header: some View {
        let origin = model.messages.last { $0.origin != nil }?.origin ?? .cloud
        return HStack {
            round("xmark", "Close chat") { model.screen = .home }
            VStack(spacing: 2) {
                Text("Cepp in \(model.city.name)").font(inter(15, 600))
                originMeta(origin)
            }.frame(maxWidth: .infinity)
            round("square.and.pencil", "New conversation") { model.messages = [] }
                .opacity(model.messages.isEmpty ? 0 : 1)
                .disabled(model.messages.isEmpty || model.thinking)
        }.padding(.vertical, 10)
    }

    private func round(_ icon: String, _ name: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: icon).frame(width: 44, height: 44).background(.white, in: Circle()).overlay(Circle().stroke(Color.rule))
        }.buttonStyle(.plain).accessibilityLabel(name)
    }

    private func originMeta(_ origin: Origin) -> some View {
        HStack(spacing: 6) {
            Circle().fill(origin == .onDevice ? Color.green : origin == .cloud ? Color.blue : Color.gray).frame(width: 7, height: 7)
            Text(origin.rawValue.uppercased()).font(mono(8)).foregroundStyle(Color.muted)
        }
    }

    @ViewBuilder private func bubble(_ message: Message) -> some View {
        if message.fromUser {
            Text(message.text).font(inter(15)).foregroundStyle(.white)
                .padding(.horizontal, 16).padding(.vertical, 10)
                .background(Color.ink, in: RoundedRectangle(cornerRadius: 22))
                .frame(maxWidth: .infinity, alignment: .trailing).padding(.leading, 48)
        } else {
            VStack(alignment: .leading, spacing: 6) {
                ForEach(Array(message.text.split(separator: "\n").enumerated()), id: \.offset) { _, line in
                    formatted(line.trimmingCharacters(in: .whitespaces))
                }
                if let origin = message.origin { originMeta(origin).padding(.top, 6) }
            }
            .textSelection(.enabled)
            .panel()
        }
    }

    /// The little Markdown the model actually uses: bullets, headings, bold, italic
    @ViewBuilder private func formatted(_ line: String) -> some View {
        let marker = line.range(of: "^[-*•]\\s+", options: .regularExpression)
        let body = String(line[(marker?.upperBound ?? line.startIndex)...].drop { $0 == "#" || $0 == " " })
        let text = (try? AttributedString(markdown: body, options: .init(interpretedSyntax: .inlineOnlyPreservingWhitespace))) ?? AttributedString(body)
        if !line.isEmpty {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                if marker != nil { Text("•").foregroundStyle(Color.sos) }
                Text(text).font(inter(15, line.hasPrefix("#") ? 600 : 400)).lineSpacing(4)
            }
        }
    }

    private var composer: some View {
        let ready = !draft.trimmingCharacters(in: .whitespaces).isEmpty && !model.thinking
        return HStack(alignment: .bottom) {
            TextField("Ask about \(model.city.name)…", text: $draft, axis: .vertical).lineLimit(1...5).font(inter(16)).padding(10)
            Button {
                model.send(draft)
                draft = ""
            } label: {
                Image(systemName: "arrow.up").foregroundStyle(.white).frame(width: 40, height: 40).background(Color.ink.opacity(ready ? 1 : 0.25), in: Circle())
            }
            .disabled(!ready)
            .accessibilityLabel("Send")
        }
        .padding(6)
        .background(Color.card, in: RoundedRectangle(cornerRadius: 26))
        .overlay(RoundedRectangle(cornerRadius: 26).stroke(Color.rule))
        .shadow(color: .black.opacity(0.08), radius: 6, y: 3)
        .padding(.vertical, 8)
    }
}
