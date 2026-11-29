package com.cepp.app

import com.cepp.app.data.parseCity
import com.cepp.app.data.routes
import com.cepp.app.data.tripItems
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Test

class CityTest {
    private val city = parseCity(File("src/main/assets/cappadocia.md").readText())

    @Test
    fun parsesTheBundledCityFile() {
        assertEquals("Cappadocia", city.name)
        assertEquals(11, city.places.size)
        assertEquals(8, city.activities.size)
        assertEquals("Essentials", city.lists.first().title)
        assertEquals(8, city.tripItems(city.lists.first()).size)
        assertEquals(5, city.local.size)
        assertEquals(7, city.phrases.size)
        assertEquals(12, city.taxiStands.size)
        assertEquals(7, city.help.count { it.kind == "hospital" })
        assertEquals("+90 384 212 15 50", city.help.first().phone)
        assert(city.places.all { it.summary.isNotEmpty() && it.history.isNotEmpty() && it.tip.isNotEmpty() })
        assertEquals(listOf("taste", "history", "popular"), city.routes().map { it.id })
        city.places.forEach { assert(File("src/main/assets${it.image}").exists()) { it.id } }
    }
}
