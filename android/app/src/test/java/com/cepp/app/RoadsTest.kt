package com.cepp.app

import com.cepp.app.data.LatLng
import com.cepp.app.data.decodePolyline
import org.junit.Assert.assertEquals
import org.junit.Test

class RoadsTest {
    @Test
    fun decodesTheCanonicalPolyline() {
        assertEquals(
            listOf(LatLng(38.5, -120.2), LatLng(40.7, -120.95), LatLng(43.252, -126.453)),
            decodePolyline("_p~iF~ps|U_ulLnnqC_mqNvxq`@"),
        )
    }
}
