package com.cepp.app

import com.cepp.app.data.firstListTitles
import com.cepp.app.data.parseCity
import com.cepp.app.data.routes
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
        assertEquals("Essentials", city.firstListTitles().first)
        assertEquals(8, city.firstListTitles().second.size)
        assertEquals(listOf("taste", "history", "popular"), city.routes().map { it.id })
        city.places.forEach { assert(File("src/main/assets${it.image}").exists()) { it.id } }
    }
}
