import SwiftUI

// The Android home and dock, drawn in SwiftUI with the same fonts.

func registerFonts() {
    for name in ["inter_tight", "doto", "space_mono_regular", "space_mono_bold"] {
        if let url = Bundle.main.url(forResource: name, withExtension: "ttf") {
            CTFontManagerRegisterFontsForURL(url as CFURL, .process, nil)
        }
    }
}

/// A variable font at one weight, still following the text size setting
private func variable(_ family: String, _ size: CGFloat, _ weight: CGFloat) -> Font {
    let wght = 0x77676874 // 'wght'
    let descriptor = UIFontDescriptor(fontAttributes: [
        .family: family,
        UIFontDescriptor.AttributeName(rawValue: kCTFontVariationAttribute as String): [wght: weight],
    ])
    return Font(UIFontMetrics.default.scaledFont(for: UIFont(descriptor: descriptor, size: size)))
}

func inter(_ size: CGFloat, _ weight: CGFloat = 400) -> Font { variable("Inter Tight", size, weight) }
func dots(_ size: CGFloat) -> Font { variable("Doto", size, 900) }
func mono(_ size: CGFloat, bold: Bool = false) -> Font { .custom(bold ? "SpaceMono-Bold" : "SpaceMono-Regular", size: size) }

func bundled(_ name: String) -> Image {
    Image(uiImage: Bundle.main.path(forResource: name, ofType: "jpg").flatMap(UIImage.init(contentsOfFile:)) ?? UIImage())
}

func logo(_ height: CGFloat) -> some View {
    Image("cepp").resizable().scaledToFit().frame(height: height).accessibilityHidden(true)
}

/// A photo cropped to fill whatever frame it is given, without stretching the layout
func fill(_ image: Image) -> some View {
    Color.ink.overlay { image.resizable().scaledToFill() }.clipped().accessibilityHidden(true)
}

struct RootView: View {
    @Environment(Model.self) private var model
    @State private var sos = false
    @State private var keyboard = false

    var body: some View {
        @Bindable var model = model
        TabView(selection: $model.screen) {
            tab(HomeView(), .home)
            tab(MapView(), .map)
            tab(ChatView(), .friend)
            tab(TalkView(), .talk)
            tab(LocalView { sos = true }, .local)
        }
        .font(inter(17))
        .fullScreenCover(isPresented: $sos) { SosView().font(inter(17)) }
        .fullScreenCover(item: $model.cover) { cover in
            Group {
                switch cover {
                case .discover: DiscoverView()
                case .plan: PlanView()
                case .cities: CitiesView()
                }
            }.font(inter(17))
        }
        .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillShowNotification)) { _ in keyboard = true }
        .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillHideNotification)) { _ in keyboard = false }
        .onAppear {
            model.startLocation()
            if demo == "chat" { model.send("When should I visit Love Valley?") }
            if demo == "talk" { model.screen = .talk }
            if demo == "map" { model.screen = .map }
            if demo == "local" { model.screen = .local }
            if demo == "sos" { sos = true }
        }
    }

    private func tab(_ view: some View, _ screen: Screen) -> some View {
        view
            .safeAreaInset(edge: .bottom) { if !keyboard { dock } }
            .toolbar(.hidden, for: .tabBar)
            .tag(screen)
    }

    private var dock: some View {
        HStack(spacing: 4) {
            item(.home, "Home") { Image(systemName: "house") }
            item(.map, "Map") { Image(systemName: "map") }
            item(.friend, "Cepp") { logo(18) }
            item(.talk, "Talk") { Image(systemName: "character.bubble") }
            item(.local, "Local") { Image(systemName: "safari") }
        }
        .padding(6)
        .background(Color.ink, in: Capsule())
        .shadow(color: .black.opacity(0.25), radius: 10, y: 4)
        .padding(.horizontal, 16)
        .padding(.top, 6)
    }

    private func item(_ screen: Screen, _ title: String, @ViewBuilder icon: () -> some View) -> some View {
        let active = model.screen == screen
        return Button { withAnimation(.snappy) { model.screen = screen } } label: {
            VStack(spacing: 3) {
                icon().frame(height: 20)
                Text(title.uppercased()).font(mono(9, bold: true))
            }
            .foregroundStyle(active ? Color.ink : .white.opacity(0.7))
            .frame(maxWidth: .infinity).frame(height: 48)
            .background(active ? Color.paper : .clear, in: Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(active ? .isSelected : [])
    }
}

/// Our mark, faint, in rows that step sideways
struct LogoPattern: View {
    var body: some View {
        Canvas { context, size in
            var mark = context.resolve(Image("cepp"))
            mark.shading = .color(.ink)
            context.opacity = 0.04
            var row = 0
            while CGFloat(row) * 60 < size.height {
                var x = CGFloat(row * 30 % 80) - 80
                while x < size.width {
                    context.draw(mark, in: CGRect(x: x, y: CGFloat(row) * 60, width: 32, height: 36.8))
                    x += 80
                }
                row += 1
            }
        }
        .background(Color.paper)
        .accessibilityHidden(true)
    }
}

private func title(_ text: String) -> some View {
    Text(text).font(inter(15, 600)).frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 4).padding(.top, 4)
}

struct HomeView: View {
    @Environment(Model.self) private var model
    @AppStorage("done") private var done = ""
    @State private var list = false
    @State private var wrapped = false

    var body: some View {
        GeometryReader { geo in
            ScrollView {
                VStack(spacing: 0) {
                    // a third of the screen, running under the status bar
                    fill(photo(model.city.cover == "cappadocia-cover.jpg" ? nil : model.city.cover))
                        .overlay(LinearGradient(colors: [.black.opacity(0.3), .clear, .black.opacity(0.7)], startPoint: .top, endPoint: .bottom))
                        .overlay(alignment: .bottomLeading) {
                            Button { model.cover = .cities } label: {
                                HStack(spacing: 6) {
                                    Text(model.city.name).font(inter(32, 600)).lineLimit(2).multilineTextAlignment(.leading)
                                    Image(systemName: "chevron.down").font(.system(size: 18, weight: .semibold))
                                }.foregroundStyle(.white)
                            }
                            .accessibilityHint("Choose city")
                            .padding(.leading, 20).padding(.trailing, 140).padding(.bottom, 40)
                        }
                        .overlay(alignment: .bottomTrailing) {
                            Button { model.cover = .discover } label: {
                                Label("DISCOVER", systemImage: "play.fill").font(mono(9)).foregroundStyle(Color.ink)
                                    .padding(.horizontal, 14).frame(height: 36).background(.white, in: Capsule())
                            }.padding(.trailing, 20).padding(.bottom, 40)
                        }
                        .frame(height: max(220, (geo.size.height + geo.safeAreaInsets.top) * 0.35))
                    sheet
                        .background(LogoPattern())
                        .clipShape(UnevenRoundedRectangle(topLeadingRadius: 26, topTrailingRadius: 26))
                        .padding(.top, -24)
                }
            }
            .scrollBounceBehavior(.basedOnSize)
            .ignoresSafeArea(edges: .top)
        }
        .buttonStyle(.plain)
        .background(Color.paper)
        .sheet(isPresented: $list) { tripList.font(inter(17)) }
    }

    private var sheet: some View {
        VStack(spacing: 9) {
            title("Where should we go?")
            HStack(spacing: 10) {
                nearest
                friend
            }.frame(height: 188)
            title("Popular routes")
            routes
            title("Essentials of the city")
            HStack(spacing: 10) {
                trip
                Button { model.screen = .local } label: {
                    VStack(spacing: 3) {
                        Image(systemName: "exclamationmark.shield").font(.system(size: 22))
                        Text("HELP").font(mono(8))
                    }
                    .foregroundStyle(.white).frame(width: 78, height: 78).background(Color.sos, in: Circle())
                    .shadow(color: .sos.opacity(0.45), radius: 8, y: 4)
                }
                .accessibilityLabel("Emergency help")
            }
        }
        .padding(.horizontal, 16).padding(.top, 14).padding(.bottom, 16)
    }

    private var nearest: some View {
        // No fix yet: no distance, and the place closest to the city centre
        let origin = model.here ?? model.city.center
        let place = model.city.places.min { distanceKm(origin, $0.coords) < distanceKm(origin, $1.coords) }
        return Button {
            model.route = place.map { [$0] } ?? []
            model.screen = .map
        } label: {
            fill(photo(place?.image))
                .overlay(LinearGradient(colors: [.black.opacity(0.3), .clear, .black.opacity(0.9)], startPoint: .top, endPoint: .bottom))
                .overlay(alignment: .topLeading) { Text("NEAREST").font(mono(9)).foregroundStyle(.white.opacity(0.8)).padding(16) }
                .overlay(alignment: .bottomLeading) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(model.here.flatMap { here in place.map { "\(formatKm(distanceKm(here, $0.coords))) \(compassShort(bearingDeg(here, $0.coords)))" } } ?? "-- km").font(dots(20))
                        Text("Go to: \(place?.name ?? "")").font(inter(14, 600)).lineLimit(2).multilineTextAlignment(.leading)
                        Text(place?.credit ?? "").font(.system(size: 7)).opacity(0.7).lineLimit(1)
                    }.foregroundStyle(.white).padding(14)
                }
                .clipShape(RoundedRectangle(cornerRadius: 22))
        }
        .accessibilityHint("Shows it on the map")
    }

    private var friend: some View {
        let idea = model.city.suggestion(hour: Calendar.current.component(.hour, from: Date()))
        return Button {
            // the chat opens as the card shows it: Cepp's message, then our "Yes!"
            if !model.thinking { model.messages.append(Message(fromUser: false, text: idea.text)) }
            model.send("Yes!")
        } label: {
            VStack(alignment: .leading, spacing: 6) {
                HStack(spacing: 6) {
                    fill(bundled("cepp_logo_sky")).overlay { logo(15).foregroundStyle(.white) }.frame(width: 24, height: 24).clipShape(Circle())
                    Text("Cepp:").font(inter(14, 600))
                }
                // a message from Cepp, and our answer typed and waiting to be sent
                Text(idea.text).font(inter(13)).lineLimit(5).multilineTextAlignment(.leading).foregroundStyle(.white)
                    .padding(.horizontal, 10).padding(.vertical, 8)
                    .background(Color.ink, in: UnevenRoundedRectangle(topLeadingRadius: 18, bottomLeadingRadius: 4, bottomTrailingRadius: 18, topTrailingRadius: 18))
                Spacer(minLength: 0)
                HStack {
                    Text("Yes!").font(inter(14, 600))
                    Spacer()
                    Image(systemName: "arrow.up").font(.system(size: 13, weight: .semibold)).foregroundStyle(.white).frame(width: 28, height: 28).background(Color.sos, in: Circle())
                }
                .padding(.leading, 14).padding(3)
                .overlay(Capsule().stroke(Color.ink.opacity(0.25)))
            }
            .foregroundStyle(Color.ink)
            .padding(12)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            .background(Color.card, in: RoundedRectangle(cornerRadius: 22))
            .overlay(RoundedRectangle(cornerRadius: 22).stroke(Color.rule))
        }
    }

    private var routes: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 28) {
                ForEach(model.city.routes) { route in
                    Button {
                        model.route = route.stops
                        model.screen = .map
                    } label: {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(route.title).font(inter(13, 600))
                            // photos stacked back to back, the first stop on top
                            HStack(spacing: -20) {
                                ForEach(Array(route.stops.prefix(3).enumerated()), id: \.offset) { i, stop in
                                    fill(photo(stop.image)).frame(width: 52, height: 52).clipShape(Circle())
                                        .padding(2).background(Color.card, in: Circle()).zIndex(Double(-i))
                                }
                            }
                            Text("\(route.stops.count) STOPS").font(mono(7)).foregroundStyle(Color.muted)
                        }
                    }
                    .accessibilityHint("Shows this route on the map")
                }
            }.padding(.horizontal, 16).padding(.vertical, 10)
        }
        .background(Color.card)
        .clipShape(RoundedRectangle(cornerRadius: 22))
        .overlay(RoundedRectangle(cornerRadius: 22).stroke(Color.rule))
    }

    private var checked: Set<String> { Set(done.split(separator: "\n").map(String.init)) }

    private var trip: some View {
        let items = model.city.trip
        let count = items.filter { checked.contains($0.key) }.count
        return Button { list = true } label: {
            VStack(spacing: 10) {
                HStack(spacing: 0) {
                    Text(items.first { !checked.contains($0.key) }.map { "Next · \($0.title)" } ?? "All done").font(inter(13, 600)).lineLimit(1)
                    Spacer(minLength: 8)
                    Text("\(count)").font(dots(15))
                    Text("/\(items.count)").font(dots(15)).foregroundStyle(Color.muted)
                }
                HStack(spacing: 2) {
                    ForEach(items.indices, id: \.self) { Rectangle().fill($0 < count ? Color.sos : Color.rule) }
                }.frame(height: 6).clipShape(Capsule())
            }
            .padding(.vertical, 6)
            .panel()
        }
    }

    private var tripList: some View {
        List {
            Button { wrapped = true } label: { Label("Wrap my trip", systemImage: "sparkles").font(inter(17, 600)) }
            ForEach(model.city.trip, id: \.key) { item in
            Button {
                var next = checked
                if next.remove(item.key) == nil { next.insert(item.key) }
                done = next.joined(separator: "\n")
            } label: {
                Label(item.title, systemImage: checked.contains(item.key) ? "checkmark.circle.fill" : "circle")
            }
            .accessibilityAddTraits(checked.contains(item.key) ? .isSelected : [])
            }
        }
        .fullScreenCover(isPresented: $wrapped) { WrappedView(checked: checked).font(inter(17)) }
        .scrollContentBackground(.hidden)
        .presentationBackground(Color.paper)
        .presentationDetents([.medium, .large])
    }
}
