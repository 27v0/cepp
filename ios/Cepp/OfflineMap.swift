import MapLibre
import SwiftUI

/// The same bundled map file and style as Android, so Cappadocia works with no signal.
struct OfflineMap: UIViewRepresentable {
    let places: [Place]
    @Binding var selected: String?
    let line: [CLLocationCoordinate2D]

    static var style: URL? = {
        guard let tiles = Bundle.main.url(forResource: "cappadocia", withExtension: "pmtiles"),
              let source = Bundle.main.url(forResource: "style", withExtension: "json", subdirectory: "map"),
              let json = try? String(contentsOf: source, encoding: .utf8) else { return nil }
        let target = FileManager.default.temporaryDirectory.appendingPathComponent("cepp-style.json")
        let filled = json.replacingOccurrences(of: "\"PMTILES\"", with: "\"pmtiles://\(tiles.absoluteString)\"")
        return (try? filled.write(to: target, atomically: true, encoding: .utf8)) == nil ? nil : target
    }()

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIView(context: Context) -> MLNMapView {
        let map = MLNMapView(frame: .zero, styleURL: Self.style)
        map.delegate = context.coordinator
        map.showsUserLocation = true
        map.setCenter(CLLocationCoordinate2D(latitude: 38.65, longitude: 34.84), zoomLevel: 10, animated: false)
        return map
    }

    func updateUIView(_ map: MLNMapView, context: Context) {
        let c = context.coordinator
        c.parent = self
        let ids = places.map(\.id)
        if ids != c.ids {
            c.ids = ids
            map.removeAnnotations(c.pins)
            c.pins = places.map { place in
                let pin = Pin()
                pin.place = place
                pin.coordinate = CLLocationCoordinate2D(latitude: place.coords.lat, longitude: place.coords.lng)
                pin.title = place.name
                return pin
            }
            map.addAnnotations(c.pins)
            if let old = c.road { map.removeAnnotation(old); c.road = nil }
            if line.count > 1 {
                var points = line
                let road = MLNPolyline(coordinates: &points, count: UInt(points.count))
                c.road = road
                map.addAnnotation(road)
            }
        }
        if selected != c.selected {
            c.selected = selected
            if let pin = c.pins.first(where: { $0.place?.id == selected }) { map.setCenter(pin.coordinate, zoomLevel: 11.5, animated: true) }
            for pin in c.pins { (map.view(for: pin) as? PinView)?.mark(pin.place?.id == selected) }
        }
    }

    final class Pin: MLNPointAnnotation { var place: Place? }

    final class PinView: MLNAnnotationView {
        func mark(_ on: Bool) { layer.borderColor = (on ? UIColor(Color.sos) : .white).cgColor }
    }

    final class Coordinator: NSObject, MLNMapViewDelegate {
        var parent: OfflineMap
        var ids: [String] = []
        var pins: [Pin] = []
        var selected: String?
        var road: MLNPolyline?

        init(_ parent: OfflineMap) { self.parent = parent }

        func mapView(_ mapView: MLNMapView, viewFor annotation: MLNAnnotation) -> MLNAnnotationView? {
            guard let pin = annotation as? Pin, let place = pin.place else { return nil }
            let view = PinView(reuseIdentifier: nil)
            view.frame = CGRect(x: 0, y: 0, width: 40, height: 40)
            let image = UIImageView(frame: view.bounds)
            image.image = Bundle.main.path(forResource: "places/\(place.image ?? "")", ofType: nil).flatMap(UIImage.init(contentsOfFile:))
            image.contentMode = .scaleAspectFill
            image.layer.cornerRadius = 20
            image.clipsToBounds = true
            view.addSubview(image)
            view.layer.cornerRadius = 20
            view.layer.borderWidth = 3
            view.mark(place.id == selected)
            view.isAccessibilityElement = true
            view.accessibilityLabel = place.name
            return view
        }

        func mapView(_ mapView: MLNMapView, strokeColorForShapeAnnotation annotation: MLNShape) -> UIColor { UIColor(Color.sos) }
        func mapView(_ mapView: MLNMapView, lineWidthForPolylineAnnotation annotation: MLNPolyline) -> CGFloat { 4 }

        func mapView(_ mapView: MLNMapView, didSelect annotation: MLNAnnotation) {
            if let id = (annotation as? Pin)?.place?.id { parent.selected = id }
            mapView.deselectAnnotation(annotation, animated: false)
        }
    }
}

/// Same baked legs as Android and the web (map/roads.json, keyed "idA|idB"); a missing leg is drawn straight.
enum Roads {
    private struct Leg: Decodable { let line: String }
    private struct File: Decodable { let legs: [String: Leg] }

    private static let legs: [String: Leg] = Bundle.main.url(forResource: "roads", withExtension: "json", subdirectory: "map")
        .flatMap { try? Data(contentsOf: $0) }
        .flatMap { try? JSONDecoder().decode(File.self, from: $0) }?.legs ?? [:]

    static func path(_ stops: [Place]) -> [CLLocationCoordinate2D] {
        zip(stops, stops.dropFirst()).flatMap { a, b -> [CLLocationCoordinate2D] in
            if let leg = legs["\(a.id)|\(b.id)"] { return decode(leg.line) }
            if let leg = legs["\(b.id)|\(a.id)"] { return decode(leg.line).reversed() }
            return [a, b].map { CLLocationCoordinate2D(latitude: $0.coords.lat, longitude: $0.coords.lng) }
        }
    }

    /// Google encoded polyline.
    private static func decode(_ s: String) -> [CLLocationCoordinate2D] {
        var out: [CLLocationCoordinate2D] = [], sum = [0, 0], k = 0, shift = 0, result = 0
        for byte in s.utf8 {
            let b = Int(byte) - 63
            result |= (b & 0x1f) << shift
            shift += 5
            if b >= 0x20 { continue }
            sum[k] += result & 1 == 1 ? ~(result >> 1) : result >> 1
            (shift, result) = (0, 0)
            if k == 1 { out.append(CLLocationCoordinate2D(latitude: Double(sum[0]) / 1e5, longitude: Double(sum[1]) / 1e5)) }
            k = 1 - k
        }
        return out
    }
}
