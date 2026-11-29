package com.cepp.app.data

import kotlin.math.asin
import kotlin.math.cos
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

// Port of the parts of web/src/data/cityMarkdown.ts, routes.ts and services/trip.ts that Home shows.

data class LatLng(val lat: Double, val lng: Double)

data class Place(
    val id: String,
    val name: String,
    val category: String,
    val coords: LatLng,
    val tags: List<String>,
    val image: String?,
)

data class Activity(val id: String, val title: String, val at: String?, val time: String?)

data class CityList(val id: String, val title: String, val ids: List<String>)

data class City(
    val name: String,
    val country: String,
    val places: List<Place>,
    val activities: List<Activity>,
    val lists: List<CityList>,
)

private class Item(val title: String, val kv: Map<String, String>, val prose: List<String>)

private val keyLine = Regex("^([a-z]+):\\s*(.*)$")

private fun items(section: String?): List<Item> =
    section.orEmpty().split(Regex("\n(?=### )")).mapNotNull { chunk ->
        val m = Regex("^### (.+)\n([\\s\\S]*)$").find(chunk) ?: return@mapNotNull null
        val kv = mutableMapOf<String, String>()
        val prose = mutableListOf<String>()
        m.groupValues[2].split('\n').forEach { line ->
            val k = keyLine.find(line)
            if (k != null && prose.isEmpty()) kv[k.groupValues[1]] = k.groupValues[2]
            else if (line.isNotBlank()) prose.add(line.trim())
        }
        Item(m.groupValues[1].trim(), kv, prose)
    }

fun parseCity(markdown: String): City {
    val raw = markdown.replace("\r\n", "\n")
    val front = Regex("^---\n([\\s\\S]*?)\n---").find(raw)
    val meta = front?.groupValues?.get(1).orEmpty().split('\n')
        .filter { ':' in it }
        .associate { it.substringBefore(':').trim() to it.substringAfter(':').trim() }
    val sections = raw.substring(front?.value?.length ?: 0)
        .split(Regex("\n(?=## )"))
        .mapNotNull { Regex("^## (.+)\n([\\s\\S]*)$").find(it) }
        .associate { it.groupValues[1].trim() to it.groupValues[2] }

    return City(
        name = meta.getValue("name"),
        country = meta.getValue("country"),
        places = items(sections["Places"]).map { item ->
            val (lat, lng) = item.kv.getValue("coords").split(',').map { it.trim().toDouble() }
            Place(
                id = item.kv.getValue("id"),
                name = item.title,
                category = item.kv["category"].orEmpty(),
                coords = LatLng(lat, lng),
                tags = item.kv["tags"].orEmpty().split(',').map { it.trim() }.filter { it.isNotEmpty() },
                image = item.kv["image"],
            )
        },
        activities = items(sections["Things to do"]).map {
            Activity(it.kv.getValue("id"), it.title, it.kv["at"], it.kv["time"])
        },
        lists = items(sections["Lists"]).map { item ->
            CityList(
                id = item.kv["id"] ?: item.title.lowercase(),
                title = item.title,
                ids = item.prose.filter { it.startsWith("- ") }.map { it.drop(2).trim() },
            )
        },
    )
}

fun distanceKm(a: LatLng, b: LatLng): Double {
    val dLat = Math.toRadians(b.lat - a.lat)
    val dLng = Math.toRadians(b.lng - a.lng)
    val h = sin(dLat / 2).pow(2) + cos(Math.toRadians(a.lat)) * cos(Math.toRadians(b.lat)) * sin(dLng / 2).pow(2)
    return 2 * 6371 * asin(sqrt(h))
}

val City.center: LatLng
    get() = LatLng(places.map { it.coords.lat }.average(), places.map { it.coords.lng }.average())

/** Greedy nearest-neighbour ordering, same as the PWA. */
fun orderStops(start: LatLng, stops: List<Place>): List<Place> {
    val left = stops.toMutableList()
    val out = mutableListOf<Place>()
    var current = start
    while (left.isNotEmpty()) {
        val next = left.minBy { distanceKm(current, it.coords) }
        left.remove(next)
        out.add(next)
        current = next.coords
    }
    return out
}

data class Route(val id: String, val title: String, val stops: List<Place>)

fun City.routes(): List<Route> {
    val themes = listOf<Triple<String, String, (Place) -> Boolean>>(
        Triple("taste", "Taste tour") { it.category == "food" },
        Triple("history", "Ancient & sacred") { p ->
            (p.category == "heritage" || p.category == "underground") && p.tags.none { it == "start" || it == "town" }
        },
        Triple("popular", "The classics") { it.category == "viewpoint" || it.category == "valley" },
    )
    return themes
        .map { (id, title, pick) -> Route(id, title, orderStops(center, places.filter(pick))) }
        .filter { it.stops.size >= 2 }
}

/** Titles on the first curated list, in order. */
fun City.firstListTitles(): Pair<String, List<String>> {
    val list = lists.first()
    return list.title to list.ids.mapNotNull { id ->
        activities.find { it.id == id }?.title ?: places.find { it.id == id }?.name
    }
}

data class Suggestion(val label: String, val text: String)

/** Time-of-day pick from the city file only: no distance (no GPS yet), no AI. */
fun City.suggestion(hour: Int): Suggestion {
    val (slot, label) = when {
        hour < 7 -> "sunrise" to "Early start"
        hour < 12 -> "morning" to "Good morning"
        hour < 16 -> "afternoon" to "This afternoon"
        hour < 19 -> "sunset" to "Golden hour soon"
        else -> "evening" to "Tonight"
    }
    val pick = activities.firstOrNull { it.time == slot } ?: activities.first()
    val where = places.find { it.id == pick.at }?.let { " at ${it.name.substringBefore('(').trim()}" }.orEmpty()
    return Suggestion(label, "${pick.title}$where.")
}
