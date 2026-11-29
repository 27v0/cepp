package com.cepp.app.data

// Port of web/src/data/roads.ts. Legs are baked by web/scripts/road-legs.mjs, keyed "idA|idB".

data class Leg(val km: Double, val min: Int, val line: String)

data class RoadPath(val coords: List<LatLng>, val km: Int, val min: Int, val allRoads: Boolean)

/** Google encoded polyline. */
fun decodePolyline(s: String): List<LatLng> {
    val out = mutableListOf<LatLng>()
    var i = 0
    val sum = intArrayOf(0, 0)
    while (i < s.length) {
        for (k in 0..1) {
            var shift = 0
            var result = 0
            do {
                val b = s[i++].code - 63
                result = result or ((b and 0x1f) shl shift)
                shift += 5
            } while (b >= 0x20)
            sum[k] += if (result and 1 == 1) (result shr 1).inv() else result shr 1
        }
        out.add(LatLng(sum[0] / 1e5, sum[1] / 1e5))
    }
    return out
}

/** Joins baked legs for consecutive stops; a missing leg is drawn straight and clears allRoads. */
fun roadPath(legs: Map<String, Leg>, stops: List<Place>): RoadPath {
    val coords = mutableListOf<LatLng>()
    var km = 0.0
    var min = 0
    var allRoads = true
    stops.zipWithNext { a, b ->
        val forward = legs["${a.id}|${b.id}"]
        val leg = forward ?: legs["${b.id}|${a.id}"]
        if (leg != null) {
            val points = decodePolyline(leg.line)
            coords.addAll(if (forward != null) points else points.asReversed())
            km += leg.km
            min += leg.min
        } else {
            allRoads = false
            coords.add(a.coords)
            coords.add(b.coords)
        }
    }
    return RoadPath(coords, Math.round(km).toInt(), min, allRoads)
}

/** Closest baked road to a point: the two place ids it links and how far off it the point is. */
fun nearestRoad(legs: Map<String, Leg>, p: LatLng): Pair<List<String>, Double>? {
    val kx = 111.32 * Math.cos(Math.toRadians(p.lat))
    val ky = 110.57 // local flat projection, fine at city scale
    var best: Pair<List<String>, Double>? = null
    legs.forEach { (key, leg) ->
        decodePolyline(leg.line).zipWithNext { a, b ->
            val ax = (a.lng - p.lng) * kx
            val ay = (a.lat - p.lat) * ky
            val dx = (b.lng - a.lng) * kx
            val dy = (b.lat - a.lat) * ky
            val len = dx * dx + dy * dy
            val t = if (len > 0) (-(ax * dx + ay * dy) / len).coerceIn(0.0, 1.0) else 0.0
            val km = Math.hypot(ax + t * dx, ay + t * dy)
            if (km < (best?.second ?: Double.MAX_VALUE)) best = key.split('|') to km
        }
    }
    return best
}
