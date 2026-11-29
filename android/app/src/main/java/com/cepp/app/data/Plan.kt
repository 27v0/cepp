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
