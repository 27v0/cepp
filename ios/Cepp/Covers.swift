import SwiftUI

private func closeButton(_ action: @escaping () -> Void) -> some View {
    Button(action: action) {
        Image(systemName: "xmark").foregroundStyle(.white).frame(width: 44, height: 44).background(.black.opacity(0.4), in: Circle())
    }.accessibilityLabel("Close")
}

private let shade = LinearGradient(colors: [.black.opacity(0.4), .black.opacity(0.1), .black.opacity(0.88)], startPoint: .top, endPoint: .bottom)

private func pill(_ title: String, filled: Bool, action: @escaping () -> Void) -> some View {
    Button(action: action) {
        Text(title).font(inter(14, 600)).foregroundStyle(filled ? Color.ink : .white)
            .frame(maxWidth: .infinity).frame(height: 48).background(filled ? Color.white : .white.opacity(0.12), in: Capsule())
    }
}

/// One place per screen, swipe up for the next
struct DiscoverView: View {
    @Environment(Model.self) private var model
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        let places = model.city.places.filter { $0.image != nil }
        GeometryReader { geo in
            ScrollView(showsIndicators: false) {
                LazyVStack(spacing: 0) {
                    ForEach(places) { place in
                        reel(place, last: place.id == places.last?.id, bottom: geo.safeAreaInsets.bottom)
                            .containerRelativeFrame([.horizontal, .vertical])
                    }
                }.scrollTargetLayout()
            }
            .scrollTargetBehavior(.paging)
            .ignoresSafeArea()
            .overlay(alignment: .topTrailing) { closeButton { dismiss() }.padding(.trailing, 16) }
        }
        .background(.black)
    }

    private func reel(_ place: Place, last: Bool, bottom: CGFloat) -> some View {
        fill(photo(place.image))
            .overlay(shade)
            .overlay(alignment: .bottomLeading) {
                VStack(alignment: .leading, spacing: 8) {
                    Text("\(place.category) · \(place.duration)".uppercased()).font(mono(9)).opacity(0.7)
                    Text(place.name).font(inter(30, 600))
                    Text(place.localName).font(inter(14)).opacity(0.7)
                    Text(place.summary).font(inter(15)).lineLimit(3)
                    Text(place.tip).font(inter(13)).opacity(0.65).lineLimit(3)
                    HStack(spacing: 8) {
                        pill("Take me there", filled: true) {
                            model.route = [place]
                            model.screen = .map
                            dismiss()
                        }
                        pill("Ask Cepp", filled: false) {
                            model.send("Tell me the story of \(place.name) (\(place.localName)) and what I should watch out for on-site.")
                            dismiss()
                        }
                    }.padding(.top, 8)
                    Text(last ? "THAT'S ALL OF THEM" : "↑ SWIPE FOR MORE").font(mono(8)).frame(maxWidth: .infinity)
                    Text(place.credit).font(.system(size: 9)).opacity(0.55).lineLimit(1)
                }
                .foregroundStyle(.white).padding(20).padding(.bottom, bottom)
            }
    }
}

struct CitiesView: View {
    @Environment(Model.self) private var model
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL

    var body: some View {
        let city = model.city
        TabView {
            page(fill(photo(nil)), city.country, city.name, "\(city.places.count) places · offline map", "You're here · continue") { dismiss() }
            page(fill(bundled("cepp_logo_sky")), "Your region", "Coming soon", "Know a place well? Add it with us.", "Tell us about your city") {
                if let url = URL(string: "https://cepp.com.tr/#region") { openURL(url) }
            }
        }
        .tabViewStyle(.page)
        .ignoresSafeArea()
        .overlay(alignment: .topTrailing) { closeButton { dismiss() }.padding(.trailing, 16) }
        .background(.black)
    }

    private func page(_ art: some View, _ top: String, _ title: String, _ note: String, _ button: String, action: @escaping () -> Void) -> some View {
        art.overlay(shade)
            .overlay(alignment: .bottomLeading) {
                VStack(alignment: .leading, spacing: 8) {
                    Text(top.uppercased()).font(mono(10)).opacity(0.75)
                    Text(title).font(inter(44, 600))
                    Text(note).font(inter(14)).opacity(0.8)
                    pill(button, filled: true, action: action).padding(.top, 14)
                }
                .foregroundStyle(.white).padding(24).padding(.bottom, 50)
            }
            .ignoresSafeArea()
    }
}

private let questions = ["How much time do you have?", "When do you set off?", "What do you love?", "How are your legs?"]
private let options: [[(String, String, Int)]] = [
    [("A few hours", "About 3 hours", 3), ("Half a day", "About 5 hours", 5), ("The whole day", "About 9 hours", 9)],
    [("Morning", "Start at 09:00", 9), ("Midday", "Start at 12:00", 12), ("Afternoon", "Start at 15:00", 15)],
    [("History", "Cave churches, underground cities", 0), ("Views", "Panoramas and sunsets", 1), ("Walks", "Valleys and trails", 2), ("Food", "A proper local meal or tasting", 3)],
    [("Happy to hike", "Valley trails are welcome", 0), ("Take it easy", "No hiking; kids or tired legs", 1)],
]

/// One question per screen, then the route
struct PlanView: View {
    @Environment(Model.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var step = 0
    @State private var hours = 5
    @State private var startHour = 9
    @State private var likes: Set<String> = []
    @State private var easy = false

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 12) {
                Button { dismiss() } label: { Image(systemName: "xmark").frame(width: 44, height: 44).overlay(Circle().stroke(Color.rule)) }
                    .accessibilityLabel("Close planner")
                HStack(spacing: 4) { ForEach(0..<4, id: \.self) { Capsule().fill($0 < step ? Color.sos : Color.rule).frame(height: 4) } }
            }
            if step < 4 { question } else { result }
        }
        .buttonStyle(.plain)
        .padding(.horizontal, 20).padding(.bottom, 12)
        .background(Color.paper)
    }

    @ViewBuilder private var question: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                Text(questions[step]).font(inter(34, 600)).padding(.vertical, 20)
                ForEach(options[step], id: \.0) { title, note, value in
                    let on = step == 0 ? hours == value : step == 1 ? startHour == value : step == 2 ? likes.contains(title) : easy == (value == 1)
                    Button {
                        switch step {
                        case 0: hours = value; step += 1
                        case 1: startHour = value; step += 1
                        case 2: if likes.remove(title) == nil { likes.insert(title) }
                        default: easy = value == 1; step += 1
                        }
                    } label: {
                        HStack {
                            VStack(alignment: .leading) {
                                Text(title).font(inter(17, 600))
                                Text(note).font(inter(13)).foregroundStyle(Color.muted)
                            }
                            Spacer()
                            if on { Image(systemName: "checkmark").foregroundStyle(Color.sos) }
                        }.panel()
                    }
                }
            }
        }
        HStack(spacing: 8) {
            if step > 0 { big("Back", filled: false) { step -= 1 } }
            if step == 2 { big(likes.isEmpty ? "Surprise me" : "Next", filled: true) { step += 1 } }
        }
    }

    @ViewBuilder private var result: some View {
        let stops = model.city.dayRoute(hours: hours, startHour: startHour, likes: likes, easy: easy, here: model.here, legs: model.legs)
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                Text("Your day").font(inter(34, 600))
                if stops.isEmpty { Text("Nothing fits those answers. Try more time.").foregroundStyle(Color.muted) }
                ForEach(stops, id: \.place.id) { stop in
                    Text("~\(stop.drive) MIN DRIVE").font(mono(8)).foregroundStyle(Color.muted)
                    HStack(spacing: 12) {
                        fill(photo(stop.place.image)).frame(width: 64, height: 64).clipShape(RoundedRectangle(cornerRadius: 14))
                        VStack(alignment: .leading, spacing: 2) {
                            Text("\(clockText(stop.arrive)) – \(clockText(stop.arrive + stop.stay))").font(dots(15)).foregroundStyle(Color.sos)
                            Text(stop.place.name).font(inter(15, 600))
                            Text(stop.place.tip.isEmpty ? stop.place.summary : stop.place.tip).font(inter(12)).foregroundStyle(Color.muted).lineLimit(2)
                        }
                    }.panel()
                }
                if !stops.isEmpty { Text("Times are estimates from the city file and road distances. Check opening hours.").font(inter(12)).foregroundStyle(Color.muted) }
            }
        }
        HStack(spacing: 8) {
            if !stops.isEmpty {
                big("Show on map", filled: true) {
                    model.route = stops.map(\.place)
                    model.screen = .map
                    dismiss()
                }
            }
            big("Start over", filled: false) { step = 0 }
        }
        if !stops.isEmpty {
            big("Ask Cepp about this day", filled: false) {
                let plan = stops.map { "\(clockText($0.arrive)) \($0.place.name)" }.joined(separator: ", ")
                model.send("Walk me through my day plan and what to watch out for: \(plan).")
                dismiss()
            }
        }
    }

    private func big(_ title: String, filled: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title).font(inter(15, 600)).foregroundStyle(filled ? .white : Color.ink)
                .frame(maxWidth: .infinity).frame(height: 52).background(filled ? Color.ink : Color.card, in: Capsule()).overlay(Capsule().stroke(Color.rule))
        }
    }
}
