package com.cepp.app.data

import java.util.Locale
import kotlin.math.cos
import kotlin.math.hypot
import org.json.JSONArray
import org.json.JSONObject

// What a rescuer can act on: province, district, village/neighbourhood, street, all from OpenStreetMap
// (baked by web/scripts/sos-places.mjs). The model only writes them into a fixed sentence.

/** Lines are flat lat, lon, lat, lon… */
class District(val name: String, val province: String, val lines: List<DoubleArray>)

class SosPlace(val name: String, val kind: String, val at: LatLng)

class Street(val name: String, val line: DoubleArray)

class SosMap(val districts: List<District>, val places: List<SosPlace>, val streets: List<Street>)

/** Slot name → value, broadest first. Only what the map actually knows. */
class SosAddress(val slots: List<Pair<String, String>>) {
    val sentence = "Yardıma ihtiyacım var. ${slots.joinToString(", ") { it.second }} civarındayım."
    val english = "I need help. I am near ${slots.asReversed().joinToString(", ") { it.second }}."
}

private fun JSONArray.objects() = (0 until length()).map { getJSONObject(it) }
private fun JSONArray.doubles() = DoubleArray(length()) { getDouble(it) }

fun parseSosMap(json: String): SosMap {
    val root = JSONObject(json)
    return SosMap(
        root.getJSONArray("districts").objects().map { d ->
            val lines = d.getJSONArray("lines")
            District(d.getString("name"), d.getString("province"), (0 until lines.length()).map { lines.getJSONArray(it).doubles() })
        },
        root.getJSONArray("places").objects().map { p ->
            val at = p.getJSONArray("at")
            SosPlace(p.getString("name"), p.getString("kind"), LatLng(at.getDouble(0), at.getDouble(1)))
        },
        root.getJSONArray("streets").objects().map { Street(it.getString("name"), it.getJSONArray("line").doubles()) },
    )
}

/** Ray casting over the loose outline segments; their order does not matter. */
private fun District.contains(at: LatLng): Boolean {
    var inside = false
    for (l in lines) for (i in 0 until l.size - 2 step 2) {
        val (y1, x1, y2, x2) = listOf(l[i], l[i + 1], l[i + 2], l[i + 3])
        if ((y1 > at.lat) != (y2 > at.lat) && at.lng < x1 + (at.lat - y1) / (y2 - y1) * (x2 - x1)) inside = !inside
    }
    return inside
}

private fun metersToLine(at: LatLng, line: DoubleArray): Double {
    val kx = 111_320 * cos(Math.toRadians(at.lat))
    val ky = 110_540.0
    var best = Double.MAX_VALUE
    for (i in 0 until line.size - 2 step 2) {
        val ax = (line[i + 1] - at.lng) * kx
        val ay = (line[i] - at.lat) * ky
        val dx = (line[i + 3] - at.lng) * kx - ax
        val dy = (line[i + 2] - at.lat) * ky - ay
        val len = dx * dx + dy * dy
        val t = if (len == 0.0) 0.0 else (-(ax * dx + ay * dy) / len).coerceIn(0.0, 1.0)
        best = minOf(best, hypot(ax + t * dx, ay + t * dy))
    }
    return best
}

private val villages = setOf("town", "village", "hamlet")

/** Null outside the mapped districts: then only the GPS position is shown. */
fun SosMap.address(at: LatLng, accuracyM: Float): SosAddress? {
    val district = districts.find { it.contains(at) } ?: return null
    fun nearest(withinKm: Double, wanted: (String) -> Boolean) = places
        .filter { wanted(it.kind) && distanceKm(it.at, at) < withinKm && district.contains(it.at) }
        .minByOrNull { distanceKm(it.at, at) }?.name
    val districtName = district.name.removePrefix("${district.province} ")
    val village = nearest(2.5) { it in villages }?.takeIf { it != districtName }
    val quarter = nearest(0.6) { it !in villages }?.let { if ("Mahalle" in it) it else "$it Mahallesi" }
    // a poor fix would name the wrong street
    val street = if (accuracyM > 100) null else streets
        .map { it.name to metersToLine(at, it.line) }
        .minByOrNull { it.second }?.takeIf { it.second < 80 }?.first
    return SosAddress(
        listOfNotNull(
            "il" to district.province,
            "ilçe" to districtName,
            village?.let { "köy" to it },
            quarter?.let { "mahalle" to it },
            street?.let { "sokak" to it },
        ),
    )
}

private val tr = Locale.forLanguageTag("tr-TR")
private fun plain(text: String) = Regex("[\\p{L}\\p{N}]+").findAll(text.lowercase(tr)).joinToString(" ") { it.value }

/** Anything but the template with the map's values (punctuation and case aside) is rejected. */
fun checkSentence(text: String, address: SosAddress) = plain(text) == plain(address.sentence)

private val units = listOf("", "bir", "iki", "üç", "dört", "beş", "altı", "yedi", "sekiz", "dokuz")
private val tens = listOf("", "on", "yirmi", "otuz", "kırk", "elli", "altmış", "yetmiş", "seksen", "doksan")

private fun spell(n: Int): String = if (n == 0) "sıfır" else listOfNotNull(
    (n / 1000).takeIf { it > 0 }?.let { if (it == 1) "bin" else "${spell(it)} bin" },
    (n / 100 % 10).takeIf { it > 0 }?.let { if (it == 1) "yüz" else "${units[it]} yüz" },
    tens[n / 10 % 10].ifEmpty { null },
    units[n % 10].ifEmpty { null },
).joinToString(" ")

private val sounds = mapOf(
    'a' to "ah", 'e' to "eh", 'ı' to "uh", 'i' to "ee", 'o' to "oh", 'ö' to "ur", 'u' to "oo", 'ü' to "ew",
    'c' to "j", 'ç' to "ch", 'ş' to "sh", 'j' to "zh", 'ğ' to "",
)
private const val VOWELS = "aeıioöuü"

/** Read-it-like-English spelling of Turkish. Syllables are regular: a consonant before a vowel starts one. */
fun pronounce(turkish: String): String {
    val spoken = turkish
        .replace("’", "")
        .replace(Regex("(\\d+),(\\d+)")) { "${spell(it.groupValues[1].toInt())} virgül ${spell(it.groupValues[2].toInt())}" }
        .replace(Regex("\\d+")) { spell(it.value.toInt()) }
        .replace(Regex("(?<!\\p{L})km(?!\\p{L})"), "kilometre").replace(Regex("(?<!\\p{L})m(?!\\p{L})"), "metre")
        .replace("&", "ve")
    return Regex("\\p{L}+").replace(spoken) { match ->
        val word = match.value.lowercase(tr).replace('â', 'a')
        val starts = word.indices.filter { i -> i > 0 && word[i] in VOWELS }
            .map { i -> if (word[i - 1] in VOWELS) i else i - 1 }.filter { it > 0 && word.take(it).any { c -> c in VOWELS } }
        (listOf(0) + starts + word.length).zipWithNext { from, to ->
            word.substring(from, to).map { sounds[it] ?: it.toString() }.joinToString("")
        }.joinToString("-")
    }
}
