package com.cepp.app.data

import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject

// Currency and weather: keyless public APIs, the same ones the PWA uses.

/** A downloaded or generated body and when it was saved. */
data class Saved(val body: String, val at: Long)

data class Day(val date: String, val max: Int, val min: Int, val code: Int)

data class Forecast(val now: Int, val code: Int, val wind: Int, val days: List<Day>)

const val RATES_URL = "https://open.er-api.com/v6/latest/USD"

fun forecastUrl(at: LatLng) = String.format(
    Locale.US,
    "https://api.open-meteo.com/v1/forecast?latitude=%.3f&longitude=%.3f&current=temperature_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,weather_code&forecast_days=4&timezone=auto",
    at.lat, at.lng,
)

suspend fun download(url: String): String? = withContext(Dispatchers.IO) {
    runCatching {
        val connection = URL(url).openConnection() as HttpURLConnection
        connection.connectTimeout = 8000
        connection.readTimeout = 8000
        try {
            connection.inputStream.bufferedReader().use { it.readText() }
        } finally {
            connection.disconnect()
        }
    }.getOrNull()
}

fun parseForecast(body: String): Forecast? = runCatching {
    val json = JSONObject(body)
    val now = json.getJSONObject("current")
    val daily = json.getJSONObject("daily")
    val dates = daily.getJSONArray("time")
    Forecast(
        Math.round(now.getDouble("temperature_2m")).toInt(),
        now.getInt("weather_code"),
        Math.round(now.getDouble("wind_speed_10m")).toInt(),
        (0 until dates.length()).map {
            Day(
                dates.getString(it),
                Math.round(daily.getJSONArray("temperature_2m_max").getDouble(it)).toInt(),
                Math.round(daily.getJSONArray("temperature_2m_min").getDouble(it)).toInt(),
                daily.getJSONArray("weather_code").getInt(it),
            )
        },
    )
}.getOrNull()

fun parseRates(body: String): Map<String, Double> = runCatching {
    val rates = JSONObject(body).getJSONObject("rates")
    rates.keys().asSequence().associateWith { rates.getDouble(it) }
}.getOrDefault(emptyMap())

fun weatherWord(code: Int) = listOf(
    0 to "Clear", 1 to "Mostly clear", 2 to "Partly cloudy", 3 to "Overcast", 45 to "Fog", 51 to "Drizzle",
    61 to "Rain", 71 to "Snow", 80 to "Showers", 85 to "Snow showers", 95 to "Storm",
).lastOrNull { code >= it.first }?.second ?: "Unknown"

fun parseLegs(body: String): Map<String, Leg> {
    val json = JSONObject(body).getJSONObject("legs")
    return json.keys().asSequence().associateWith { key ->
        val leg = json.getJSONObject(key)
        Leg(leg.getDouble("km"), leg.getInt("min"), leg.getString("line"))
    }
}
