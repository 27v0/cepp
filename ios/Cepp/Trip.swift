import SwiftUI

// Port of android/.../ui/TripScreen.kt and Wrapped.kt.

extension City {
    func items(_ ids: [String]) -> [TripItem] {
        ids.compactMap { id in
            if let a = activities.first(where: { $0.id == id }) {
                return TripItem(key: "act:\(id)", title: a.title, detail: a.detail, image: places.first { $0.id == a.at }?.image, isPlace: false)
            }
            return places.first { $0.id == id }.map { TripItem(key: "place:\($0.id)", title: $0.name, detail: $0.summary, image: $0.image, isPlace: true) }
        }
    }

    var pool: [String] { activities.map(\.id) + places.map(\.id) }

    func allLists(mine: String) -> [CityList] {
        let own = mine.isEmpty ? [] : [CityList(id: "mine", title: "My list", ids: mine.components(separatedBy: "\n"), blurb: "Yours: add, remove, make it fit you.")]
        return own + lists
            + routes.map { CityList(id: "theme:\($0.id)", title: $0.title, ids: $0.stops.map(\.id), blurb: "") }
            + [CityList(id: "all", title: "Everything", ids: pool, blurb: "Every place and thing to do in \(name).")]
    }

    func list(id: String, mine: String) -> CityList {
        allLists(mine: mine).first { $0.id == id } ?? lists.first ?? CityList(id: "all", title: "Everything", ids: pool, blurb: "")
    }
}

struct TripView: View {
    @Environment(Model.self) private var model
    @Environment(\.dismiss) private var dismiss
    /// Ticked keys in the order they were ticked
    @AppStorage("done") private var done = ""
    @AppStorage("list") private var listId = ""
    @AppStorage("mine_cappadocia") private var mine = ""
    @State private var editing = false
    @State private var planning = false
    @State private var wrapping = false

    private var ticks: [String] { done.split(separator: "\n").map(String.init) }

    var body: some View {
        let city = model.city
        let list = city.list(id: listId, mine: mine)
        let items = city.items(list.ids)
        let count = items.filter { ticks.contains($0.key) }.count

        VStack(spacing: 0) {
            ScrollView {
                VStack(alignment: .leading, spacing: 8) {
                    HStack(alignment: .top, spacing: 8) {
                        VStack(alignment: .leading, spacing: 8) {
                            Menu {
                                ForEach(city.allLists(mine: mine), id: \.id) { l in Button(l.title) { listId = l.id } }
                            } label: {
                                Label(list.title.uppercased(), systemImage: "chevron.down").font(mono(10))
                                    .padding(.horizontal, 12).frame(height: 32).background(Color.card, in: Capsule()).overlay(Capsule().stroke(Color.rule))
                            }
                            HStack(alignment: .lastTextBaseline, spacing: 0) {
                                Text("\(count)").font(dots(56))
                                Text("/\(items.count)").font(dots(28)).foregroundStyle(Color.muted)
                            }
                            Text(list.blurb).font(inter(14)).foregroundStyle(Color.muted)
                        }
                        Spacer()
                        round(editing ? "checkmark" : "square.and.pencil", editing ? "Done editing" : "Edit list") { editing.toggle() }
                        round("xmark", "Close list") { dismiss() }
                    }
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 10, maximum: 10), spacing: 6)], alignment: .leading, spacing: 6) {
                        ForEach(0..<items.count, id: \.self) { Circle().fill($0 < count ? Color.sos : Color.rule).frame(height: 10) }
                    }.padding(.top, 8)
                    group("Things to do", items.filter { !$0.isPlace }, list: list)
                    group("Places to see", items.filter(\.isPlace), list: list)
                    let rest = city.items(city.pool.filter { !list.ids.contains($0) })
                    if editing && !rest.isEmpty {
                        header("Add to this list")
                        ForEach(rest, id: \.key) { item in editRow(item, "Add") { edit(list, item, add: true) } }
                    }
                }.padding(.horizontal, 20).padding(.vertical, 16)
            }
            HStack(spacing: 8) {
                Button { planning = true } label: {
                    HStack(spacing: 8) { logo(18).colorInvert(); Text("Plan it with Cepp").font(inter(16, 600)) }
                        .foregroundStyle(.white).frame(maxWidth: .infinity).frame(height: 56).background(Color.ink, in: Capsule())
                }.disabled(items.isEmpty)
                Button { wrapping = true } label: {
                    VStack(spacing: 2) {
                        Image(systemName: "sparkles").foregroundStyle(count > 0 ? Color.sos : Color.muted)
                        Text("MY RECAP").font(mono(7))
                    }.padding(.horizontal, 20).frame(height: 56).background(Color.card, in: Capsule()).overlay(Capsule().stroke(Color.rule))
                }.disabled(count == 0)
            }.padding(.horizontal, 20).padding(.vertical, 12)
        }
        .buttonStyle(.plain)
        .background(Color.paper)
        .fullScreenCover(isPresented: $wrapping) { WrappedView(items: items, ticks: ticks).font(inter(17)) }
        .sheet(isPresented: $planning) {
            PlanSheet(title: list.title, stops: items.count) { question in
                let open = items.filter { !ticks.contains($0.key) }
                planning = false
                dismiss()
                model.send("\(question) Use these stops: \((open.isEmpty ? items : open).map(\.title).joined(separator: "; ")).")
            }.font(inter(17))
        }
    }

    /// Any edit turns the current list into "My list", so the ready-made ones stay intact
    private func edit(_ list: CityList, _ item: TripItem, add: Bool) {
        let raw = String(item.key.drop { $0 != ":" }.dropFirst())
        mine = (list.ids.filter { $0 != raw } + (add ? [raw] : [])).joined(separator: "\n")
        listId = "mine"
    }

    private func toggle(_ key: String) {
        done = (ticks.contains(key) ? ticks.filter { $0 != key } : ticks + [key]).joined(separator: "\n")
    }

    private func round(_ icon: String, _ name: String, action: @escaping () -> Void) -> some View {
        Button(action: action) { Image(systemName: icon).frame(width: 44, height: 44).background(Color.card, in: Circle()) }.accessibilityLabel(name)
    }

    private func header(_ text: String) -> some View {
        Text(text.uppercased()).font(mono(10)).foregroundStyle(Color.muted).padding(.top, 24)
    }

    @ViewBuilder private func group(_ title: String, _ items: [TripItem], list: CityList) -> some View {
        if !items.isEmpty { header(title) }
        ForEach(items, id: \.key) { item in
            if editing {
                editRow(item, "Remove") { edit(list, item, add: false) }
            } else {
                let on = ticks.contains(item.key)
                Button { toggle(item.key) } label: {
                    HStack(spacing: 12) {
                        Image(systemName: on ? "checkmark.circle.fill" : "circle").font(.system(size: 20)).foregroundStyle(on ? Color.sos : Color.muted)
                        thumb(item)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(item.title).font(inter(15, 600)).strikethrough(on).foregroundStyle(on ? Color.muted : Color.ink)
                            Text(item.detail).font(inter(12)).foregroundStyle(Color.muted).lineLimit(1)
                        }.multilineTextAlignment(.leading).frame(maxWidth: .infinity, alignment: .leading)
                    }.panel()
                }.accessibilityAddTraits(on ? .isSelected : [])
            }
        }
    }

    @ViewBuilder private func thumb(_ item: TripItem) -> some View {
        if let image = item.image { fill(photo(image)).frame(width: 44, height: 44).clipShape(RoundedRectangle(cornerRadius: 12)) }
    }

    private func editRow(_ item: TripItem, _ title: String, action: @escaping () -> Void) -> some View {
        HStack(spacing: 12) {
            thumb(item)
            Text(item.title).font(inter(15, 600)).frame(maxWidth: .infinity, alignment: .leading)
            Button(action: action) {
                Text(title).font(inter(13, 600)).foregroundStyle(title == "Add" ? .white : Color.ink)
                    .padding(.horizontal, 14).frame(height: 36).background(title == "Add" ? Color.ink : Color.card, in: Capsule()).overlay(Capsule().stroke(Color.rule))
            }
        }.panel()
    }
}

private struct PlanSheet: View {
    let title: String
    let stops: Int
    let make: (String) -> Void
    @State private var days = 1
    @State private var packed = false
    @State private var likes: [String] = []

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("PLAN \(title.uppercased()) · \(stops) STOPS").font(mono(10))
            Text("How long, how fast, what do you love?").font(inter(26, 600))
            label("DAYS")
            HStack(spacing: 8) { ForEach(1...4, id: \.self) { d in chip("\(d)", days == d) { days = d } } }
            label("PACE")
            HStack(spacing: 8) { chip("Relaxed", !packed) { packed = false }; chip("Packed", packed) { packed = true } }
            label("YOU LOVE")
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 3), spacing: 8) {
                ForEach(["Food", "History", "Views", "Walks", "Photos", "Wine"], id: \.self) { like in
                    chip(like, likes.contains(like)) { if likes.contains(like) { likes.removeAll { $0 == like } } else { likes.append(like) } }
                }
            }
            Spacer()
            Button {
                let loves = likes.isEmpty ? "" : ", I love \(likes.joined(separator: ", ").lowercased())"
                make("Plan my \"\(title)\" list: \(days) \(days == 1 ? "day" : "days"), \(packed ? "packed" : "relaxed") pace\(loves).")
            } label: {
                Text("Make my plan").font(inter(16, 600)).foregroundStyle(.white).frame(maxWidth: .infinity).frame(height: 56).background(Color.ink, in: Capsule())
            }
        }
        .buttonStyle(.plain)
        .padding(20)
        .presentationBackground(Color.paper)
        .presentationDetents([.large])
    }

    private func label(_ text: String) -> some View { Text(text).font(mono(9)).foregroundStyle(Color.muted).padding(.top, 12) }

    private func chip(_ text: String, _ on: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(text).font(inter(14, 600)).foregroundStyle(on ? .white : Color.ink).frame(maxWidth: .infinity).frame(height: 44)
                .background(on ? Color.ink : Color.card, in: Capsule()).overlay(Capsule().stroke(Color.rule))
        }.accessibilityAddTraits(on ? .isSelected : [])
    }
}

/// Visited points joined into a star: around the centre, skipping about half the ring each time
private func starEdges(_ points: [LatLng]) -> [(Int, Int)] {
    if points.count < 2 { return [] }
    let lat = points.map(\.lat).reduce(0, +) / Double(points.count), lng = points.map(\.lng).reduce(0, +) / Double(points.count)
    let ring = points.indices.sorted { atan2(points[$0].lat - lat, points[$0].lng - lng) < atan2(points[$1].lat - lat, points[$1].lng - lng) }
    if ring.count == 2 { return [(ring[0], ring[1])] }
    let step = (ring.count - 1) / 2
    return ring.indices.map { (ring[$0], ring[($0 + step) % ring.count]) }
}

private struct Area: Decodable {
    let rings, borders: [[[Double]]]
    static let cappadocia: Area? = Bundle.main.url(forResource: "cappadocia.area", withExtension: "json", subdirectory: "map")
        .flatMap { try? Data(contentsOf: $0) }.flatMap { try? JSONDecoder().decode(Area.self, from: $0) }
}

/// Bird's-eye view of the trip: the places visited, joined along real roads
private struct TripMap: View {
    let visited: [Place]
    let fallback: LatLng

    var body: some View {
        Canvas { context, size in
            let points = visited.isEmpty ? [fallback] : visited.map(\.coords)
            let lats = points.map(\.lat), lngs = points.map(\.lng)
            let midLat = (lats.min()! + lats.max()!) / 2, midLng = (lngs.min()! + lngs.max()!) / 2
            let squeeze = cos(midLat * .pi / 180)
            let scale = min(287 / max((lngs.max()! - lngs.min()!) * squeeze, 0.04), 187 / max(lats.max()! - lats.min()!, 0.04))
            func at(_ lat: Double, _ lng: Double) -> CGPoint { CGPoint(x: 180 + (lng - midLng) * squeeze * scale, y: 153 - (lat - midLat) * scale) }
            func path(_ line: [CGPoint]) -> Path { var p = Path(); p.addLines(line); return p }
            context.fill(Path(CGRect(origin: .zero, size: size)), with: .color(.paper))
            for ring in Area.cappadocia?.rings ?? [] {
                let outline = path(ring.map { at($0[1], $0[0]) })
                context.fill(outline, with: .color(.card))
                context.stroke(outline, with: .color(.ink), lineWidth: 2.3)
            }
            for border in Area.cappadocia?.borders ?? [] {
                context.stroke(path(border.map { at($0[1], $0[0]) }), with: .color(.muted), style: StrokeStyle(lineWidth: 1, dash: [5, 3]))
            }
            for (a, b) in starEdges(visited.map(\.coords)) {
                let road = Roads.path([visited[a], visited[b]]).map { at($0.latitude, $0.longitude) }
                let line = [at(visited[a].coords.lat, visited[a].coords.lng)] + road + [at(visited[b].coords.lat, visited[b].coords.lng)]
                context.stroke(path(line), with: .color(.sos), style: StrokeStyle(lineWidth: 2.3, lineCap: .round, lineJoin: .round))
            }
            for place in visited {
                let p = at(place.coords.lat, place.coords.lng)
                context.fill(Path(ellipseIn: CGRect(x: p.x - 6, y: p.y - 6, width: 12, height: 12)), with: .color(.white))
                context.fill(Path(ellipseIn: CGRect(x: p.x - 4, y: p.y - 4, width: 8, height: 8)), with: .color(.sos))
            }
        }
        .frame(width: 360, height: 353)
        .clipped()
    }
}

/// The trip as a six-slide story, with a card to share
struct WrappedView: View {
    @Environment(Model.self) private var model
    @Environment(\.dismiss) private var dismiss
    let items: [TripItem]
    let ticks: [String]
    @State private var step = 0
    @State private var image: UIImage?

    var body: some View {
        let city = model.city
        let checked = ticks.compactMap { key in items.first { $0.key == key } }
        func place(_ item: TripItem) -> Place? {
            let id = String(item.key.drop { $0 != ":" }.dropFirst())
            let at = item.isPlace ? id : city.activities.first { $0.id == id }?.at
            return city.places.first { $0.id == at }
        }
        let places = checked.filter(\.isPlace)
        let acts = checked.filter { !$0.isPlace }
        let seen = places.compactMap { place($0) }
        let km = Int(zip(seen, seen.dropFirst()).map { distanceKm($0.coords, $1.coords) }.reduce(0, +).rounded())
        var ids: Set<String> = []
        let visited = checked.compactMap { place($0) }.filter { ids.insert($0.id).inserted }
        let categories = checked.compactMap { place($0)?.category }
        let top = Dictionary(grouping: categories) { $0 }.max { $0.value.count < $1.value.count }?.key
        let persona: (String, String) = top == "underground" ? ("The Explorer", "You went where the signal could never follow.")
            : top == "food" ? ("The Taster", "You ate the city, one clay pot at a time.")
            : top == "heritage" ? ("The Historian", "A thousand years of stories, and you saw them.")
            : ("The Wanderer", "Valleys, ridges, and long golden walks.")
        let deepest = seen.contains { $0.id == "derinkuyu" } ? 85 : seen.contains { $0.id == "kaymakli" } ? 40 : 0
        let stats: [(String, String)] = [("\(places.count)", "PLACES"), ("\(acts.count)", "EXPERIENCES"), ("\(km)", "KM BETWEEN THEM"),
            deepest > 0 ? ("\(deepest) m", "UNDERGROUND") : ("\(places.count + acts.count)", "TICKED OFF")]
        let paper = Color.paper
        let card = ZStack(alignment: .topLeading) {
            Color.ink
            TripMap(visited: visited, fallback: city.center)
            LinearGradient(colors: [.clear, .ink], startPoint: .top, endPoint: .bottom).frame(height: 120).offset(y: 233)
            Text("\(city.name.uppercased()) · WRAPPED").font(mono(10, bold: true)).foregroundStyle(Color.ink).padding(.leading, 27).padding(.top, 28)
            VStack(alignment: .leading, spacing: 4) {
                Text(persona.0).font(inter(40, 600)).lineLimit(1).minimumScaleFactor(0.6)
                Text(persona.1).font(inter(16)).opacity(0.75).lineLimit(1).minimumScaleFactor(0.6)
                LazyVGrid(columns: [GridItem(.flexible(), alignment: .leading), GridItem(.flexible(), alignment: .leading)], alignment: .leading, spacing: 12) {
                    ForEach(Array(stats.enumerated()), id: \.offset) { i, stat in
                        VStack(alignment: .leading, spacing: 0) {
                            Text(stat.0).font(dots(46)).foregroundStyle(i == 0 ? Color.sos : paper)
                            Text(stat.1).font(mono(9, bold: true)).opacity(0.6)
                        }
                    }
                }.padding(.top, 14)
                ForEach(acts.prefix(3), id: \.key) { Text("●  \($0.title)").font(inter(12)).lineLimit(1) }
                Spacer(minLength: 0)
                Text("CEPP · MAP © OPENSTREETMAP").font(mono(9, bold: true)).opacity(0.6)
            }
            .foregroundStyle(paper).padding(.horizontal, 27).padding(.top, 268).padding(.bottom, 18)
        }
        .frame(width: 360, height: 640)
        .environment(\.dynamicTypeSize, .large)

        return VStack(spacing: 16) {
            HStack(spacing: 6) { ForEach(0..<6, id: \.self) { Capsule().fill(.white.opacity($0 <= step ? 1 : 0.2)).frame(height: 4) } }
            HStack {
                Spacer()
                Button { dismiss() } label: {
                    Image(systemName: "xmark").foregroundStyle(.white).frame(width: 44, height: 44).overlay(Circle().stroke(.white.opacity(0.25)))
                }.accessibilityLabel("Close")
            }
            VStack(alignment: .leading, spacing: 10) {
                switch step {
                case 0:
                    Text(city.name.uppercased()).font(mono(11)).opacity(0.65)
                    Text("Your trip,\nwrapped.").font(inter(54, 600))
                case 1:
                    Text("\(places.count)").font(dots(140)).foregroundStyle(Color.sos)
                    Text("places seen with your own eyes.").font(inter(24, 600))
                    Text(seen.map { $0.name.components(separatedBy: " (")[0] }.joined(separator: " · ")).font(inter(14)).opacity(0.65)
                case 2:
                    Text("\(km) km").font(dots(80))
                    Text("between the places you checked off.").font(inter(24, 600))
                    if deepest > 0 { Text("And you went \(deepest) m underground.").font(inter(16)).opacity(0.65) }
                case 3:
                    Text("EXPERIENCES").font(mono(11)).opacity(0.65)
                    ForEach(acts, id: \.key) { Text("• \($0.title)").font(inter(20, 600)) }
                    if acts.isEmpty { Text("Nothing ticked yet. Plenty for next time.").opacity(0.65) }
                case 4:
                    Text("YOUR TRAVEL TYPE").font(mono(11)).opacity(0.65)
                    Text(persona.0).font(inter(52, 600))
                    Text(persona.1).font(inter(26, 600)).opacity(0.8)
                default:
                    if let image {
                        Image(uiImage: image).resizable().scaledToFit().clipShape(RoundedRectangle(cornerRadius: 18))
                            .accessibilityLabel("Your \(city.name) wrap card")
                    }
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            .contentShape(Rectangle())
            .onTapGesture { if step < 5 { step += 1 } }
            .accessibilityAction { if step < 5 { step += 1 } }
            if step < 5 {
                Text("TAP TO CONTINUE").font(mono(10)).opacity(0.5)
            } else if let image {
                ShareLink(item: Image(uiImage: image), preview: SharePreview("My \(city.name), wrapped", image: Image(uiImage: image))) {
                    Text("Share to stories").font(inter(16, 600)).foregroundStyle(Color.ink).frame(maxWidth: .infinity).frame(height: 56).background(.white, in: Capsule())
                }
            }
        }
        .foregroundStyle(.white).padding(.horizontal, 24).padding(.vertical, 16)
        .background(Color.ink)
        .task {
            let renderer = ImageRenderer(content: card)
            renderer.scale = 3
            image = renderer.uiImage
        }
    }
}
