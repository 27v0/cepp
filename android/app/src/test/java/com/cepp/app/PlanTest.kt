package com.cepp.app

import com.cepp.app.data.*
import org.junit.Assert.*
import org.junit.Test
import java.io.File

class PlanTest {
    private val city = parseCity(File("src/main/assets/cappadocia.md").readText())

    @Test fun readsDurations() {
        assertEquals(105, stayMinutes("1.5–2 hours"))
        assertEquals(60, stayMinutes("1 hour"))
        assertEquals(60, stayMinutes(""))
    }

    @Test fun routeFitsTheAnswers() {
        for (hours in listOf(3, 5, 9)) for (start in listOf(9, 12, 15)) {
            val stops = city.dayRoute(DayPrefs(hours, start, setOf("History"), easy = true), null, emptyMap())
            assertTrue(stops.isNotEmpty())
            assertTrue(stops.last().arrive + stops.last().stay <= (start + hours) * 60)
            assertTrue(stops.none { "hiking" in it.place.tags })
            assertTrue(stops.count { it.place.category == "food" } <= 1)
        }
        val full = city.dayRoute(DayPrefs(9, 9, setOf("Food")), null, emptyMap())
        println(full.joinToString { "${it.arrive / 60}:${it.arrive % 60} ${it.place.id}" })
        assertTrue(full.any { it.place.category == "food" })
    }
}
