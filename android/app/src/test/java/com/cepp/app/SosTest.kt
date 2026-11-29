package com.cepp.app

import com.cepp.app.data.SosFacts
import com.cepp.app.data.LatLng
import com.cepp.app.data.checkDescription
import com.cepp.app.data.genitive
import com.cepp.app.data.starEdges
import com.cepp.app.data.pronounce
import com.cepp.app.data.turkishHelp
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SosTest {
    private val facts = SosFacts(emptyList(), setOf("112", "350", "1,2", "2,7"), mapOf("350" to "kuzey", "2,7" to "kuzeydoğu"), listOf("Paşabağ"))

    @Test
    fun acceptsOnlyWhatTheFactsSay() {
        assertTrue(checkDescription("Paşabağ’ın 350 m kuzeyindeyim, Aşk Vadisi’nin 2,7 km kuzeydoğusundayım, yoldan 1,2 km uzakta.", facts))
        assertFalse("flipped direction", checkDescription("Paşabağ’ın 350 m kuzeyindeyim, Aşk Vadisi 2,7 km güneydoğumda.", facts))
        assertFalse("stray direction", checkDescription("Paşabağ’ın 350 m kuzeyindeyim, batıda bir dere var.", facts))
        assertFalse("english", checkDescription("Paşabağ’ın 350 m kuzeyindeyim. I am on the road.", facts))
        assertFalse("bad number", checkDescription("Paşabağ’ın 400 m kuzeyindeyim.", facts))
        assertFalse("spelled number", checkDescription("Paşabağ’ın 350 m kuzeyindeyim, yol kırk metre uzakta.", facts))
        assertFalse("missing place", checkDescription("Göreme’nin 350 m kuzeyindeyim.", facts))
    }

    @Test fun genitiveEndings() {
        assertEquals("Uçhisar Kalesi’nin", genitive("Uçhisar Kalesi"))
        assertEquals("Mustafapaşa’nın", genitive("Mustafapaşa"))
        assertEquals("Avanos’un", genitive("Avanos"))
        assertEquals("Ürgüp’ün", genitive("Ürgüp"))
        assertEquals("kah-leh-see-neen", pronounce("Kalesi’nin"))
    }

    @Test fun helpLineAndPronunciation() {
        assertEquals("Yardıma ihtiyacım var. Aşk Vadisi yakınındayım, 1,4 km doğusunda.", turkishHelp("Aşk Vadisi", 1.4, 90.0))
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
