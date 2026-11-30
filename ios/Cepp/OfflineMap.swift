import MapLibre
import SwiftUI

/// The same bundled map file and style as Android, so Cappadocia works with no signal.
struct OfflineMap: UIViewRepresentable {
    let places: [Place]
    @Binding var selected: String?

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

        func mapView(_ mapView: MLNMapView, didSelect annotation: MLNAnnotation) {
            if let id = (annotation as? Pin)?.place?.id { parent.selected = id }
            mapView.deselectAnnotation(annotation, animated: false)
        }
    }
}
