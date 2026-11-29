package com.cepp.app.data

// Port of web/src/services/plan.ts: we compute order, road distances and forecast; the model only arranges days.

data class PlanPrefs(val days: Int = 2, val packed: Boolean = false, val likes: Set<String> = emptySet())

fun City.planContext(items: List<TripItem>, prefs: PlanPrefs, from: LatLng?, legs: Map<String, Leg>, forecast: List<String>): String {
    // item keys are "place:<id>" or "act:<id>"
    fun placeOf(item: TripItem): Place? {
        val id = item.key.substringAfter(':')
        return if (item.isPlace) places.find { it.id == id } else activities.find { it.id == id }?.at?.let { at -> places.find { it.id == at } }
    }
    val ordered = orderStops(from ?: center, items.mapNotNull(::placeOf).distinct())
    val roads = ordered.zipWithNext { a, b ->
        val leg = legs["${a.id}|${b.id}"] ?: legs["${b.id}|${a.id}"]
        "- ${a.name} → ${b.name}: ${leg?.let { "${it.km} km, ~${it.min} min drive" } ?: "no road data"}"
    }
    val lines = items.map { item ->
        val place = placeOf(item)
        val time = if (item.isPlace) null else activities.find { it.id == item.key.substringAfter(':') }?.time
        listOfNotNull(
            "- ${item.title}" + if (!item.isPlace && place != null) " (at ${place.name})" else "",
            place?.let { "takes ${it.duration} | signal ${it.signal}" },
            time?.let { "best at $it" },
            place?.tip?.takeIf { it.isNotEmpty() }?.let { "tip: ${it.take(120)}" },
        ).joinToString(" | ")
    }
    return listOf(
        "TRAVELER'S LIST (plan ONLY these):\n${lines.joinToString("\n")}",
        "ROAD DISTANCES (OpenStreetMap, nearest-first order${if (from != null) " from the traveler" else ""}; use these numbers, never estimate your own):\n${roads.joinToString("\n").ifEmpty { "- single stop" }}",
        if (forecast.isEmpty()) "FORECAST: not available offline; mention balloon flights depend on morning wind." else "FORECAST:\n${forecast.take(prefs.days + 1).joinToString("\n")}",
        "PREFERENCES: ${prefs.days} day(s), ${if (prefs.packed) "packed days" else "relaxed pace with long breaks"}${if (prefs.likes.isEmpty()) "" else ", loves ${prefs.likes.joinToString(", ")}"}.",
        "FORMAT: one heading per day (\"Day 1\"), time-ordered bullets with morning/afternoon/evening, drive times between stops from the list above, and one backup for bad weather. Put outdoor/balloon/sunset items on the clearest day. Use the exact place names above.",
    ).joinToString("\n\n")
}

/** Places from the city file that an answer names, in the order it names them. */
fun City.placesIn(text: String): List<Place> {
    val t = text.lowercase()
    return places.mapNotNull { p ->
        val short = p.name.substringBefore('(').trim()
        val words = short.split(Regex("\\s+"))
        // full name, local name, first two words, or a long first word; short generic words never match alone
        val keys = listOfNotNull(short, p.localName, words.take(2).joinToString(" "), words[0].takeIf { it.length >= 7 })
        keys.map { t.indexOf(it.lowercase()) }.filter { it >= 0 }.minOrNull()?.let { p to it }
    }.sortedBy { it.second }.map { it.first }
}

// "Plan my day": a route from the city file and the answers. No AI, so it works offline and invents nothing.

data class DayPrefs(val hours: Int = 5, val startHour: Int = 9, val likes: Set<String> = emptySet(), val easy: Boolean = false)

data class DayStop(val place: Place, val arrive: Int, val stay: Int, val drive: Int)

val dayLikes = listOf("History", "Views", "Walks", "Food")

private fun Place.matches(like: String) = when (like) {
    "History" -> category == "heritage" || category == "underground" || "history" in tags
    "Views" -> category == "viewpoint" || "viewpoint" in tags || "panorama" in tags || "sunset" in tags
    "Walks" -> category == "trail" || category == "valley" || "hiking" in tags
    else -> category == "food"
}

/** "1.5–2 hours" -> 105 minutes (middle of the range); an hour when unreadable. */
fun stayMinutes(duration: String): Int {
    val n = Regex("\\d+(\\.\\d+)?").findAll(duration).map { it.value.toDouble() }.toList()
    return if (n.isEmpty()) 60 else (n.average() * if ("min" in duration) 1 else 60).toInt()
}

/** Times are minutes since midnight. Greedy: best liking per minute spent, until the hours run out. */
fun City.dayRoute(prefs: DayPrefs, here: LatLng?, legs: Map<String, Leg>): List<DayStop> {
    var from = here?.takeIf { distanceKm(it, center) < 80 } ?: center
    var last: Place? = null
    var clock = prefs.startHour * 60
    val end = clock + prefs.hours * 60
    val out = mutableListOf<DayStop>()
    val left = places.filter { !(prefs.easy && ("hiking" in it.tags || it.category == "trail")) }.toMutableList()
    while (true) {
        fun drive(p: Place) = last?.let { a -> (legs["${a.id}|${p.id}"] ?: legs["${p.id}|${a.id}"])?.min }
            ?: Math.round(distanceKm(from, p.coords) * 1.5).toInt() // ~40 km/h on winding roads
        val next = left.filter { p ->
            clock + drive(p) + stayMinutes(p.duration) <= end &&
                !("evening" in p.tags && clock < 16 * 60) &&
                !(p.category == "food" && out.any { it.place.category == "food" })
        }.maxByOrNull { p ->
            val liking = 1 + 3 * prefs.likes.count { p.matches(it) }
            liking.toDouble() / (30 + drive(p) + stayMinutes(p.duration) / 3)
        } ?: return out
        val d = drive(next)
        out.add(DayStop(next, clock + d, stayMinutes(next.duration), d))
        clock += d + stayMinutes(next.duration)
        left.remove(next)
        last = next
        from = next.coords
    }
}
