import SwiftUI

private struct Weather: Decodable {
    struct Now: Decodable { let temperature_2m: Double; let weather_code: Int; let wind_speed_10m: Double }
    struct Days: Decodable { let time: [String]; let temperature_2m_max: [Double]; let temperature_2m_min: [Double] }
    let current: Now
    let daily: Days
}
private struct Rates: Decodable { let rates: [String: Double] }

private func weatherWord(_ code: Int) -> String {
    [(0, "Clear"), (1, "Mostly clear"), (2, "Partly cloudy"), (3, "Overcast"), (45, "Fog"), (51, "Drizzle"), (61, "Rain"), (71, "Snow"), (80, "Showers"), (85, "Snow showers"), (95, "Storm")]
        .last { code >= $0.0 }?.1 ?? "Unknown"
}

/// Last good answer is kept, so the numbers survive losing signal
private func fetch<T: Decodable>(_ url: String, key: String) async -> T? {
    if let url = URL(string: url), let (data, _) = try? await URLSession.shared.data(from: url), let value = try? JSONDecoder().decode(T.self, from: data) {
        UserDefaults.standard.set(data, forKey: key)
        return value
    }
    return UserDefaults.standard.data(forKey: key).flatMap { try? JSONDecoder().decode(T.self, from: $0) }
}

/// Weather and money, tap for more
struct Glances: View {
    @Environment(Model.self) private var model
    @State private var weather: Weather?
    @State private var rates: Rates?
    @State private var amount = "100"
    @State private var detail: Bool?

    var body: some View {
        let code = model.city.currencyCode
        let base = code == "USD" ? "EUR" : "USD"
        let one = rates.flatMap { r in r.rates[base].flatMap { from in r.rates[code].map { $0 / from } } }
        HStack(spacing: 10) {
            tile("WEATHER", weather.map { "\(Int($0.current.temperature_2m.rounded()))°" } ?? "—", weather.map { weatherWord($0.current.weather_code) } ?? "Connect once") { detail = true }
            tile("1 \(base) IN \(code)", one.map { String(format: "%.1f", $0) } ?? "—", one == nil ? "Connect once" : "Tap to convert") { detail = false }
        }
        .task(id: model.cityFile) {
            weather = nil
            let at = model.city.center
            weather = await fetch("https://api.open-meteo.com/v1/forecast?latitude=\(String(format: "%.3f", at.lat))&longitude=\(String(format: "%.3f", at.lng))&current=temperature_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min&forecast_days=4&timezone=auto", key: "wx_\(model.cityFile)")
            rates = await fetch("https://open.er-api.com/v6/latest/USD", key: "fx")
        }
        .sheet(isPresented: Binding(get: { detail != nil }, set: { if !$0 { detail = nil } })) {
            VStack(alignment: .leading, spacing: 14) {
                if detail == true {
                    Text("Weather").font(inter(22, 600))
                    if let weather {
                        Text("\(Int(weather.current.temperature_2m.rounded()))°").font(dots(56))
                        Text("\(weatherWord(weather.current.weather_code)) · wind \(Int(weather.current.wind_speed_10m.rounded())) km/h").font(inter(14))
                        ForEach(Array(weather.daily.time.enumerated()), id: \.element) { i, day in
                            HStack {
                                Text(day).font(mono(12))
                                Spacer()
                                Text("\(Int(weather.daily.temperature_2m_max[i].rounded()))° / \(Int(weather.daily.temperature_2m_min[i].rounded()))°").font(dots(18))
                            }
                        }
                    } else {
                        Text("Connect once and the forecast is saved.").foregroundStyle(Color.muted)
                    }
                } else {
                    Text("Currency").font(inter(22, 600))
                    TextField("Amount in \(base)", text: $amount).keyboardType(.decimalPad).font(dots(34)).padding(8).background(Color.card)
                    Text("\(base) → \(code)").font(mono(10)).foregroundStyle(Color.muted)
                    Text(one.flatMap { rate in Double(amount.replacingOccurrences(of: ",", with: ".")).map { String(format: "= %.2f", $0 * rate) } } ?? "—").font(dots(40)).foregroundStyle(Color.sos)
                }
                Spacer()
            }
            .padding(24).frame(maxWidth: .infinity, alignment: .leading)
            .presentationBackground(Color.paper)
            .presentationDetents([.medium])
        }
    }

    private func tile(_ title: String, _ value: String, _ note: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(mono(9)).foregroundStyle(Color.muted)
                Text(value).font(dots(36)).lineLimit(1)
                Text(note).font(inter(12)).foregroundStyle(Color.muted).lineLimit(1)
            }.panel()
        }.buttonStyle(.plain)
    }
}
