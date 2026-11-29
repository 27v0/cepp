package com.cepp.app.data

import java.util.Locale

// Port of web/src/services/sosDescribe.ts (without the vector-tile map lookup): code supplies every
// hard fact, the model only phrases them, and its answer is checked against those facts.

class SosFacts(
    val lines: List<String>,
    /** Every number the model may say; anything else means it made something up. */
    val allowedNumbers: Set<String>,
    /** distance → the only direction stem that may follow it */
    val dirAfter: Map<String, String>,
    val mustMention: List<String>,
)

private val tr = Locale.forLanguageTag("tr-TR")

// Longest first, so "kuzeydoğusu" isn't read as "kuzey".
private val stems = listOf("kuzeydoğu", "kuzeybatı", "güneydoğu", "güneybatı", "kuzey", "güney", "doğu", "batı")
private fun stemOf(word: String) = stems.find { word.lowercase(tr).startsWith(it) }

/** "güneybatısı" → "güneybatısındayım": a ready phrase, so the model never flips the point of view. */
private fun iAmAt(dir: String) = dir + if (Regex("[eiöü][^aeıioöuü]*$").containsMatchIn(dir)) "ndeyim" else "ndayım"

private fun trDistance(km: Double) =
    if (km < 1) "${maxOf(10, Math.round(km * 100) * 10)} m" else String.format(Locale.US, "%.1f km", km).replace('.', ',')

private val number = Regex("\\d+(?:,\\d+)?")

fun sosFacts(city: City, at: LatLng, accuracyM: Float, legs: Map<String, Leg>): SosFacts {
    val allowed = mutableSetOf("112")
    val dirAfter = mutableMapOf<String, String>()
    fun keep(s: String) = s.also { number.findAll(s).forEach { allowed.add(it.value) } }
    // One landmark only: a call for help has to be short enough to read out in one breath.
    val near = city.places.minBy { distanceKm(it.coords, at) }
    val dist = keep(trDistance(distanceKm(near.coords, at)))
    val dir = turkishDirection(bearingDeg(near.coords, at))
    dirAfter[dist.substringBefore(' ')] = stemOf(dir)!!
    val lines = mutableListOf("PLACE: ${near.localName} — say exactly \"$dist ${iAmAt(dir)}\" about it.")
    // Baked legs have no road names, so name the road by the closer place it leads to.
    nearestRoad(legs, at)?.let { (ids, km) ->
        val ends = ids.mapNotNull { id -> city.places.find { it.id == id } }
        ends.minByOrNull { distanceKm(it.coords, at) }?.let { toward ->
            lines.add(
                if (km < 0.05) "ROAD: caller is on the road to ${toward.localName}."
                else "ROAD: the road to ${toward.localName} is ${keep(trDistance(km))} away.",
            )
        }
    }
    return SosFacts(lines, allowed, dirAfter, listOf(near.localName))
}

/** The no-AI call for help, in Turkish: "I need help. I am near X, 1,4 km east of it." */
fun turkishHelp(landmark: String, km: Double, bearing: Double): String {
    val dir = turkishDirection(bearing)
    val of = dir + if (Regex("[eiöü][^aeıioöuü]*$").containsMatchIn(dir)) "nde" else "nda"
    return "Yardıma ihtiyacım var. $landmark yakınındayım, ${trDistance(km)} $of."
}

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

/** Rejects a number not in the facts, a direction on the wrong distance, or no nearest place. */
fun checkDescription(text: String, facts: SosFacts): Boolean {
    if (!Regex("\\d+(?:[.,]\\d+)?").findAll(text).all { it.value.replace('.', ',') in facts.allowedNumbers }) return false
    val dirWords = Regex("\\p{L}+").findAll(text).count { stemOf(it.value) != null }
    var checked = 0
    for (m in Regex("(\\d+(?:[.,]\\d+)?)\\s*(?:m|km|metre|kilometre)\\s+(\\p{L}+)").findAll(text)) {
        val stem = stemOf(m.groupValues[2]) ?: continue
        if (facts.dirAfter[m.groupValues[1].replace('.', ',')] != stem) return false
        checked++
    }
    // numbers spelled out ("kırk metre") would slip past the digit check
    val spelled = "iki|üç|dört|beş|yedi|sekiz|dokuz|yirmi|otuz|kırk|elli|altmış|yetmiş|seksen|doksan|yüz|bin|two|three|four|five|ten|twenty|thirty|forty|fifty|hundred"
    if (Regex("(?<!\\p{L})($spelled)(?!\\p{L})").containsMatchIn(text.lowercase(tr))) return false
    if (Regex("(?<!\\p{L})(the|and|with|of|is|am|on|road|near|I)(?!\\p{L})").containsMatchIn(text)) return false
    if (dirWords != checked) return false // a direction with no distance in front can't be verified
    val low = text.lowercase(tr)
    return facts.mustMention.all { it.lowercase(tr).substringBefore(' ') in low }
}
