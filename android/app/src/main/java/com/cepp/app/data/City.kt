package com.cepp.app.data

import java.util.Locale
import kotlin.math.asin
import kotlin.math.atan2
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
    val localName: String = name,
    val summary: String = "",
    val history: String = "",
    val tip: String = "",
    val signal: String = "good",
    val duration: String = "",
    val credit: String = "",
    val video: String? = null,
)

data class Activity(val id: String, val title: String, val at: String?, val time: String?, val detail: String = "")

data class Phrase(val category: String, val english: String, val local: String, val phonetic: String)

data class LocalItem(val name: String, val text: String)

data class LocalSection(val title: String, val items: List<LocalItem>)

data class Stand(val name: String, val coords: LatLng, val phone: String?)

data class Town(val name: String, val coords: LatLng)

data class HelpPlace(val kind: String, val name: String, val coords: LatLng, val phone: String?, val er: Boolean)

data class CityList(val id: String, val title: String, val ids: List<String>, val blurb: String = "")

data class City(
    val name: String,
    val country: String,
    val places: List<Place>,
    val activities: List<Activity>,
    val lists: List<CityList>,
    val localLanguage: String = "",
    val emergency: String = "",
    val checked: String = "",
    val offlineTips: List<String> = emptyList(),
    val friendVoice: String = "",
    val phrases: List<Phrase> = emptyList(),
    val local: List<LocalSection> = emptyList(),
    val taxiStands: List<Stand> = emptyList(),
    val help: List<HelpPlace> = emptyList(),
    val id: String = "",
    val currency: String = "",
    val cover: String = "images/cappadocia-cover.jpg",
    val mapFile: String? = null,
    val towns: List<Town> = emptyList(),
)

private fun bullets(section: String?) =
    section.orEmpty().split('\n').filter { it.startsWith("- ") }.map { it.drop(2).trim() }

private fun Item.paragraph(label: String) =
    prose.find { it.startsWith("**$label:**") }?.removePrefix("**$label:**")?.trim().orEmpty()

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
        id = meta["id"].orEmpty(),
        currency = meta["currency"].orEmpty(),
        cover = meta["cover"]?.removePrefix("/") ?: "images/cappadocia-cover.jpg",
        mapFile = meta["map"]?.substringAfterLast('/'),
        places = items(sections["Places"]).map { item ->
            val (lat, lng) = item.kv.getValue("coords").split(',').map { it.trim().toDouble() }
            Place(
                id = item.kv.getValue("id"),
                name = item.title,
                category = item.kv["category"].orEmpty(),
                coords = LatLng(lat, lng),
                tags = item.kv["tags"].orEmpty().split(',').map { it.trim() }.filter { it.isNotEmpty() },
                image = item.kv["image"],
                localName = item.kv["local"] ?: item.title,
                summary = item.prose.find { !it.startsWith("**") }.orEmpty(),
                history = item.paragraph("History"),
                tip = item.paragraph("Tip"),
                signal = item.kv["signal"] ?: "good",
                duration = item.kv["duration"].orEmpty(),
                credit = item.kv["credit"].orEmpty(),
                video = item.kv["video"]?.removePrefix("/"),
            )
        },
        activities = items(sections["Things to do"]).map {
            Activity(it.kv.getValue("id"), it.title, it.kv["at"], it.kv["time"], it.prose.joinToString(" "))
        },
        lists = items(sections["Lists"]).map { item ->
            CityList(
                id = item.kv["id"] ?: item.title.lowercase(),
                title = item.title,
                ids = item.prose.filter { it.startsWith("- ") }.map { it.drop(2).trim() },
                blurb = item.prose.find { !it.startsWith("- ") }.orEmpty(),
            )
        },
        localLanguage = meta["language"].orEmpty(),
        emergency = meta["emergency"].orEmpty(),
        checked = meta["checked"].orEmpty(),
        offlineTips = bullets(sections["Field tips"]),
        friendVoice = sections["Friend's voice"].orEmpty().trim().replace(Regex("\\s*\n\\s*"), " "),
        phrases = sections["Phrases"].orEmpty().split('\n')
            .filter { it.startsWith("|") && !Regex("^\\|\\s*(id|-)").containsMatchIn(it) }
            .map { line -> line.split('|').drop(1).dropLast(1).map { it.trim() } }
            .map { Phrase(it[1], it[2], it[3], it[4]) },
        local = items(sections["Like a local"]).map { item ->
            LocalSection(item.title, item.prose.filter { it.startsWith("- ") }.map { line ->
                val m = Regex("^- \\*\\*(.+?)\\*\\*:\\s*(.*)$").find(line)
                if (m != null) LocalItem(m.groupValues[1], m.groupValues[2]) else LocalItem("", line.drop(2))
            })
        },
        taxiStands = bullets(sections["Taxi stands"]).mapNotNull { b ->
            val m = Regex("^(.+?):\\s*(-?[\\d.]+),\\s*(-?[\\d.]+)(?:\\s*·\\s*(.+))?$").find(b) ?: return@mapNotNull null
            Stand(m.groupValues[1], LatLng(m.groupValues[2].toDouble(), m.groupValues[3].toDouble()), m.groupValues[4].ifEmpty { null })
        },
        towns = bullets(sections["Towns"]).mapNotNull { b ->
            val m = Regex("^(.+?):\\s*(-?[\\d.]+),\\s*(-?[\\d.]+)$").find(b) ?: return@mapNotNull null
            Town(m.groupValues[1], LatLng(m.groupValues[2].toDouble(), m.groupValues[3].toDouble()))
        },
        help = bullets(sections["Help nearby"]).mapNotNull { b ->
            val m = Regex("^(hospital|clinic|police|pharmacy)\\s*\\|\\s*(.+?):\\s*(-?[\\d.]+),\\s*(-?[\\d.]+)(.*)$").find(b)
                ?: return@mapNotNull null
            val rest = m.groupValues[5].split('·').map { it.trim() }.filter { it.isNotEmpty() }
            HelpPlace(
                kind = m.groupValues[1],
                name = m.groupValues[2].trim(),
                coords = LatLng(m.groupValues[3].toDouble(), m.groupValues[4].toDouble()),
                phone = rest.find { Regex("\\d{3}").containsMatchIn(it) },
                er = "ER" in rest,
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

fun bearingDeg(from: LatLng, to: LatLng): Double {
    val dLng = Math.toRadians(to.lng - from.lng)
    val y = sin(dLng) * cos(Math.toRadians(to.lat))
    val x = cos(Math.toRadians(from.lat)) * sin(Math.toRadians(to.lat)) -
        sin(Math.toRadians(from.lat)) * cos(Math.toRadians(to.lat)) * cos(dLng)
    return (Math.toDegrees(atan2(y, x)) + 360) % 360
}

private fun octant(deg: Double) = Math.round(deg / 45).toInt() % 8
fun compassShort(deg: Double) = listOf("N", "NE", "E", "SE", "S", "SW", "W", "NW")[octant(deg)]
fun compassWord(deg: Double) = listOf("north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west")[octant(deg)]
fun turkishDirection(deg: Double) = listOf("kuzeyi", "kuzeydoğusu", "doğusu", "güneydoğusu", "güneyi", "güneybatısı", "batısı", "kuzeybatısı")[octant(deg)]

fun formatKm(km: Double): String = when {
    km < 1 -> "${Math.round(km * 1000)} m"
    km < 10 -> String.format(Locale.US, "%.1f km", km)
    else -> "${Math.round(km)} km"
}

/** A real emergency department beats a slightly closer clinic; a number you can call beats 2 km. */
fun City.nearestHelp(origin: LatLng, kind: String): HelpPlace? = help.filter { it.kind == kind }
    .minByOrNull { distanceKm(origin, it.coords) - (if (it.er) 3 else 0) - (if (it.phone != null) 2 else 0) }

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

/** A thing on a city list: a place to see or a thing to do. */
data class TripItem(val key: String, val title: String, val detail: String, val image: String?, val isPlace: Boolean)

fun City.tripItems(list: CityList): List<TripItem> = list.ids.mapNotNull { id ->
    activities.find { it.id == id }?.let { a ->
        TripItem("act:$id", a.title, a.detail, places.find { it.id == a.at }?.image, false)
    } ?: places.find { it.id == id }?.let { TripItem("place:$id", it.name, it.summary, it.image, true) }
}

data class Suggestion(val label: String, val text: String)

/** Time-of-day pick from the city file only: no distance (no GPS yet), no AI. */
fun City.suggestion(hour: Int, here: LatLng? = null): Suggestion {
    val (slot, label) = when {
        hour < 7 -> "sunrise" to "Early start"
        hour < 12 -> "morning" to "Good morning"
        hour < 16 -> "afternoon" to "This afternoon"
        hour < 19 -> "sunset" to "Golden hour soon"
        else -> "evening" to "Tonight"
    }
    val pick = activities.firstOrNull { it.time == slot } ?: activities.first()
    val where = places.find { it.id == pick.at }?.let { place ->
        val away = here?.let { ", ${formatKm(distanceKm(it, place.coords))} away" }.orEmpty()
        " at ${place.name.substringBefore('(').trim()}$away"
    }.orEmpty()
    return Suggestion(label, "${pick.title}$where.")
}

/** "Göreme / Nevşehir": the closest village, only if it is close enough to help a rescuer. */
fun City.areaName(at: LatLng): String? =
    towns.minByOrNull { distanceKm(it.coords, at) }?.takeIf { distanceKm(it.coords, at) < 10 }?.name

/**
 * Lines of the trip's star: points ordered around their centre, each joined to the one almost opposite.
 * Five or more make a star, three or four a closed shape, two a single line.
 */
fun starEdges(points: List<LatLng>): List<Pair<Int, Int>> {
    if (points.size < 2) return emptyList()
    val lat = points.map { it.lat }.average()
    val lng = points.map { it.lng }.average()
    val ring = points.indices.sortedBy { kotlin.math.atan2(points[it].lat - lat, points[it].lng - lng) }
    if (ring.size == 2) return listOf(ring[0] to ring[1])
    val step = (ring.size - 1) / 2
    return ring.indices.map { ring[it] to ring[(it + step) % ring.size] }
}
