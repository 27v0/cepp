import MapKit
import SwiftUI

// shortcut: only Cappadocia ships a map file; the other cities use Apple's map, which needs signal
struct MapView: View {
    @Environment(Model.self) private var model
    @Environment(\.openURL) private var openURL
    @State private var camera = MapCameraPosition.automatic
    @State private var selected: String?

    private var places: [Place] { model.route.isEmpty ? model.city.places : model.route }

    var body: some View {
        Group {
            if model.cityFile == "cappadocia" && OfflineMap.style != nil {
                OfflineMap(places: places, selected: $selected, line: Roads.path(model.route)).ignoresSafeArea(edges: .top)
            } else {
                appleMap
            }
        }
        .safeAreaInset(edge: .bottom) { cards }
        .overlay(alignment: .top) {
            if !model.route.isEmpty {
                Button {
                    model.route = []
                } label: {
                    Label("Show all places", systemImage: "xmark").font(inter(13, 600))
                        .padding(.horizontal, 14).frame(height: 40).background(Color.card, in: Capsule()).shadow(radius: 4)
                }.buttonStyle(.plain).padding(.top, 8)
            }
        }
        .onAppear { selected = selected ?? places.first?.id }
        .onChange(of: model.route.map(\.id)) {
            selected = places.first?.id
            camera = .automatic
        }
        .onChange(of: selected) {
            guard let place = places.first(where: { $0.id == selected }) else { return }
            withAnimation { camera = .region(MKCoordinateRegion(center: coordinate(place), latitudinalMeters: 8000, longitudinalMeters: 8000)) }
        }
    }

    private var appleMap: some View {
        Map(position: $camera) {
            UserAnnotation()
            if model.route.count > 1 { MapPolyline(coordinates: Roads.path(model.route)).stroke(Color.sos, lineWidth: 4) }
            ForEach(places) { place in
                Annotation(place.name, coordinate: coordinate(place)) {
                    Button { withAnimation { selected = place.id } } label: {
                        fill(photo(place.image)).frame(width: selected == place.id ? 48 : 34, height: selected == place.id ? 48 : 34)
                            .clipShape(Circle()).overlay(Circle().stroke(selected == place.id ? Color.sos : .white, lineWidth: 3)).shadow(radius: 3)
                    }
                    .accessibilityLabel(place.name)
                }
            }
        }
    }

    private func coordinate(_ place: Place) -> CLLocationCoordinate2D {
        CLLocationCoordinate2D(latitude: place.coords.lat, longitude: place.coords.lng)
    }

    private var cards: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            LazyHStack(spacing: 10) {
                ForEach(places) { place in
                    card(place).containerRelativeFrame(.horizontal)
                }
            }.scrollTargetLayout()
        }
        .scrollTargetBehavior(.viewAligned)
        .scrollPosition(id: $selected)
        .contentMargins(.horizontal, 16, for: .scrollContent)
        .frame(height: 108)
    }

    private func card(_ place: Place) -> some View {
        HStack(spacing: 10) {
            fill(photo(place.image)).frame(width: 64, height: 64).clipShape(RoundedRectangle(cornerRadius: 14))
            VStack(alignment: .leading, spacing: 3) {
                Text((model.here.map { "\(formatKm(distanceKm($0, place.coords))) \(compassShort(bearingDeg($0, place.coords))) · " } ?? "") + place.category.uppercased())
                    .font(mono(9)).foregroundStyle(Color.muted).lineLimit(1)
                Text(place.name).font(inter(15, 600)).lineLimit(2)
                Text(place.credit).font(.system(size: 7)).foregroundStyle(Color.muted).lineLimit(1)
            }.frame(maxWidth: .infinity, alignment: .leading)
            Button {
                if let url = URL(string: "https://maps.apple.com/?daddr=\(place.coords.lat),\(place.coords.lng)") { openURL(url) }
            } label: {
                Image(systemName: "location.north.line").frame(width: 40, height: 40).overlay(Circle().stroke(Color.rule))
            }.accessibilityLabel("Directions in Maps")
            Button {
                model.send("Tell me the story of \(place.name) (\(place.localName)) and what I should watch out for on-site.")
            } label: {
                Text("Ask").font(inter(13, 600)).foregroundStyle(.white).padding(.horizontal, 14).frame(height: 40).background(Color.ink, in: Capsule())
            }
        }
        .buttonStyle(.plain)
        .panel()
    }
}
