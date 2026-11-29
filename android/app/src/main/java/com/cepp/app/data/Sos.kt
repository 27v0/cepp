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
    val near = city.places.sortedBy { distanceKm(it.coords, at) }
        .filterIndexed { i, p -> i == 0 || distanceKm(p.coords, at) < 5 } // a place 40 km away helps no rescuer
        .take(3)
    val lines = near.map { p ->
        val dist = keep(trDistance(distanceKm(p.coords, at)))
        val dir = turkishDirection(bearingDeg(p.coords, at))
        dirAfter[dist.substringBefore(' ')] = stemOf(dir)!!
        "PLACE: ${p.localName} — say exactly \"$dist ${iAmAt(dir)}\" about it. Looks like: ${keep(p.summary.trimEnd('.'))}."
    }.toMutableList()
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
    lines.add("GPS ACCURACY: ±${keep(Math.round(accuracyM).toString())} m.")
    return SosFacts(lines, allowed, dirAfter, listOfNotNull(near.firstOrNull()?.localName))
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
