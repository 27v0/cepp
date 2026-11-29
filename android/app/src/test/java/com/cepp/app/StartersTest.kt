package com.cepp.app

import com.cepp.app.ai.starterTemplates
import org.junit.Assert.assertEquals
import org.junit.Test

class StartersTest {
    @Test
    fun templatesFollowWhatWasSeen() {
        assertEquals(emptyList<String>(), starterTemplates(emptyList()))
        assertEquals(2, starterTemplates(listOf("Uchisar")).size)
        assertEquals("Is Goreme worth it, and when should I go?", starterTemplates(listOf("Goreme (Open Air)", "B", "C")).first())
        assertEquals(4, starterTemplates(listOf("A", "B", "C")).size)
    }
}
