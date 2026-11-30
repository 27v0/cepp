import SwiftUI

struct LocalView: View {
    @Environment(Model.self) private var model
    @Environment(\.openURL) private var openURL
    @State private var open: String?
    let onSos: () -> Void

    var body: some View {
        let city = model.city
        let origin = model.here ?? city.center
        let number = city.emergency.range(of: "\\d{3,}", options: .regularExpression).map { String(city.emergency[$0]) } ?? "112"
        let nearby = ["hospital", "pharmacy", "police"].compactMap { kind in
            city.help.filter { $0.kind == kind }.min { distanceKm(origin, $0.coords) < distanceKm(origin, $1.coords) }
        }
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                Text(city.name.uppercased()).font(mono(10)).foregroundStyle(Color.muted)
                Text("Like a local").font(inter(34, 600))
                Glances()
                HStack(spacing: 10) {
                    quick("SOS", "exclamationmark.shield", .sos, onSos)
                    quick("Call \(number)", "phone", .ink) { call(number) }
                }
                Text("GOOD TO KNOW").font(mono(10)).foregroundStyle(Color.muted).padding(.top, 18)
                ForEach(Array(city.local.enumerated()), id: \.element.title) { i, section in
                    topic(section, i)
                }
                Text(model.here == nil ? "HELP NEAR THE CENTRE" : "HELP NEAR YOU").font(mono(10)).foregroundStyle(Color.muted).padding(.top, 18)
                ForEach(nearby, id: \.name) { place in
                    HStack {
                        VStack(alignment: .leading, spacing: 3) {
                            Text((place.er ? "\(place.kind) · Emergency dept." : place.kind).uppercased()).font(mono(8)).foregroundStyle(Color.sos)
                            Text(place.name).font(inter(14, 600))
                            Text("\(formatKm(distanceKm(origin, place.coords))) · \(place.phone ?? "no number, calls \(number)")").font(mono(11)).foregroundStyle(Color.muted)
                        }.frame(maxWidth: .infinity, alignment: .leading)
                        Button { call(place.phone ?? number) } label: {
                            Image(systemName: "phone").frame(width: 44, height: 44).overlay(Circle().stroke(Color.rule))
                        }.buttonStyle(.plain).accessibilityLabel("Call \(place.name)")
                    }.panel()
                }
            }.padding(16)
        }
        .background(LogoPattern().ignoresSafeArea())
    }

    private func quick(_ title: String, _ icon: String, _ color: Color, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Label(title, systemImage: icon).font(inter(14, 600)).foregroundStyle(.white)
                .frame(maxWidth: .infinity).frame(height: 56).background(color, in: RoundedRectangle(cornerRadius: 20))
        }.buttonStyle(.plain)
    }

    private func topic(_ section: LocalSection, _ index: Int) -> some View {
        // "**name**: text"
        let items = section.lines.map { line -> (name: String, text: String) in
            let parts = line.components(separatedBy: "**: ")
            return parts.count == 2 ? (parts[0].replacingOccurrences(of: "**", with: ""), parts[1]) : ("", line)
        }
        let expanded = open == section.title
        // each topic is a slice of the painting from the home screen
        let art = ["getting around", "apps", "money", "manners", "fall for"].firstIndex { section.title.lowercased().contains($0) } ?? 0
        return VStack(spacing: 8) {
            Button { withAnimation { open = expanded ? nil : section.title } } label: {
                fill(Image(uiImage: Bundle.main.path(forResource: "topics/\(art)", ofType: "jpg").flatMap(UIImage.init(contentsOfFile:)) ?? UIImage()))
                    .overlay(LinearGradient(colors: [.clear, .black.opacity(0.72)], startPoint: .center, endPoint: .bottom))
                    .overlay(alignment: .bottomLeading) {
                        HStack(alignment: .bottom) {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(section.title).font(inter(18, 600))
                                Text(items.map(\.name).joined(separator: " · ")).font(inter(12)).lineLimit(1).opacity(0.85)
                            }.frame(maxWidth: .infinity, alignment: .leading)
                            Image(systemName: expanded ? "chevron.up" : "chevron.down")
                        }.foregroundStyle(.white).padding(14)
                    }
                    .frame(height: 112)
                    .clipShape(RoundedRectangle(cornerRadius: 22))
            }.buttonStyle(.plain)
            if expanded {
                VStack(alignment: .leading, spacing: 14) {
                    ForEach(Array(items.enumerated()), id: \.offset) { _, item in
                        VStack(alignment: .leading, spacing: 2) {
                            if !item.name.isEmpty { Text(item.name).font(inter(15, 600)) }
                            Text(item.text).font(inter(14)).foregroundStyle(Color.muted)
                        }
                    }
                }.panel()
            }
        }
    }

    private func call(_ number: String) {
        if let url = URL(string: "tel://\(number.filter { $0.isNumber || $0 == "+" })") { openURL(url) }
    }
}
