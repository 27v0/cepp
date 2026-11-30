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

