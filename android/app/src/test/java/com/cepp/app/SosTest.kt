package com.cepp.app

import com.cepp.app.data.SosFacts
import com.cepp.app.data.checkDescription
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
}
