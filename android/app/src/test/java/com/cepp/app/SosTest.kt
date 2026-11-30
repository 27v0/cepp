package com.cepp.app

import com.cepp.app.data.District
import com.cepp.app.data.LatLng
import com.cepp.app.data.SosMap
import com.cepp.app.data.SosPlace
import com.cepp.app.data.Street
import com.cepp.app.data.address
import com.cepp.app.data.checkSentence
import com.cepp.app.data.pronounce
import com.cepp.app.data.starEdges
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SosTest {
    // a square district around two villages, one street through the first
    private val map = SosMap(
        listOf(District("Ürgüp", "Nevşehir", listOf(doubleArrayOf(38.0, 34.0, 38.0, 35.0, 39.0, 35.0), doubleArrayOf(39.0, 35.0, 39.0, 34.0, 38.0, 34.0)))),
        listOf(SosPlace("Mustafapaşa", "village", LatLng(38.5, 34.5)), SosPlace("Ürgüp", "town", LatLng(38.7, 34.7))),
        listOf(Street("Atatürk Caddesi", doubleArrayOf(38.5, 34.49, 38.5, 34.51))),
    )
    private val sentence = "Yardıma ihtiyacım var. Nevşehir, Ürgüp, Mustafapaşa, Atatürk Caddesi civarındayım."

    @Test fun namesOnlyWhatIsThere() {
        assertEquals(sentence, map.address(LatLng(38.5002, 34.5), 10f)!!.sentence)
        assertEquals("poor fix: no street", "I need help. I am near Mustafapaşa, Ürgüp, Nevşehir.", map.address(LatLng(38.5002, 34.5), 500f)!!.english)
        assertEquals("district town not repeated", "Yardıma ihtiyacım var. Nevşehir, Ürgüp civarındayım.", map.address(LatLng(38.7, 34.7), 10f)!!.sentence)
        assertNull("outside the districts", map.address(LatLng(40.0, 34.5), 10f))
    }

    @Test fun acceptsOnlyTheTemplate() {
        val address = map.address(LatLng(38.5002, 34.5), 10f)!!
        assertTrue(checkSentence(sentence.uppercase(java.util.Locale.forLanguageTag("tr-TR")).replace(",", ""), address))
        assertFalse("other place", checkSentence(sentence.replace("Mustafapaşa", "Göreme"), address))
        assertFalse("added words", checkSentence("$sentence Lütfen acele edin.", address))
        assertFalse("dropped street", checkSentence(sentence.replace(", Atatürk Caddesi", ""), address))
        assertFalse("empty", checkSentence("", address))
    }

    @Test fun pronunciation() {
        assertEquals("yahr-duh-mah eeh-tee-yah-juhm vahr", pronounce("Yardıma ihtiyacım var"))
        assertEquals("beer veer-gewl durrt kee-loh-meht-reh", pronounce("1,4 km"))
        assertEquals("ewch yewz ehl-lee meht-reh", pronounce("350 m"))
    }

    @Test fun fivePlacesMakeAStar() {
        // a pentagon given in order: the star never joins neighbours, and every point has two lines
        val points = (0 until 5).map { LatLng(kotlin.math.sin(it * 1.2566), kotlin.math.cos(it * 1.2566)) }
        val edges = starEdges(points)
        assertEquals(5, edges.size)
        edges.forEach { (a, b) -> assert((a - b + 5) % 5 in listOf(2, 3)) }
        points.indices.forEach { i -> assertEquals(2, edges.count { it.first == i || it.second == i }) }
    }
}
