package com.cepp.app.ui

import androidx.compose.foundation.Canvas
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.vector.PathParser

// The same abstract Cappadocia scenes as web/src/components/TopicArt.tsx, on a 200x100 canvas.
private val sky = Color(0xFFE9E5C9)
private val peach = Color(0xFFE8AF8B)
private val clay = Color(0xFFCB8E6C)
private val rust = Color(0xFF966754)
private val dusk = Color(0xFF594D4C)
private val mist = Color(0xFFDDCEBB)

private fun DrawScope.shape(d: String, color: Color, stroke: Stroke? = null) {
    val path = PathParser().parsePathString(d).toPath()
    if (stroke == null) drawPath(path, color) else drawPath(path, color, style = stroke)
}

private fun DrawScope.disc(x: Float, y: Float, r: Float, color: Color) = drawCircle(color, r, Offset(x, y))

private fun DrawScope.back(color: Color) = drawRect(color, size = Size(200f, 100f))

private val scenes = listOf<DrawScope.() -> Unit>(
    {
        back(sky); disc(150f, 30f, 16f, peach)
        shape("M0 62 Q50 40 100 58 T200 50 V100 H0Z", clay)
        shape("M0 78 Q60 60 120 76 T200 70 V100 H0Z", rust)
        shape("M30 100 C70 86 60 74 110 70 S170 64 200 62", sky, Stroke(3f, pathEffect = PathEffect.dashPathEffect(floatArrayOf(6f, 5f))))
    },
    {
        back(dusk); disc(100f, 100f, 52f, clay); disc(100f, 100f, 34f, peach)
        repeat(60) { disc(14f + (it % 12) * 16, 14f + (it / 12) * 14, 1.6f, sky.copy(alpha = 0.55f)) }
    },
    {
        back(peach); disc(60f, 46f, 26f, clay); disc(104f, 58f, 20f, rust); disc(142f, 38f, 14f, sky)
        shape("M0 86 H200 V100 H0Z", dusk)
        shape("M60 72 V86 M104 78 V86 M142 52 V86", dusk, Stroke(1.5f))
    },
    {
        back(clay)
        listOf(20, 70, 120, 170).forEachIndexed { i, x ->
            shape("M${x - 16} 100 V${56 - (i % 2) * 10} a16 16 0 0 1 32 0 V100Z", if (i % 2 == 1) rust else dusk)
        }
        disc(100f, 22f, 9f, sky)
    },
    {
        back(mist)
        listOf(Triple(30, 44, clay), Triple(62, 30, rust), Triple(96, 50, clay), Triple(130, 26, dusk), Triple(166, 40, rust))
            .forEach { (x, top, fill) ->
                shape("M${x - 13} 100 L${x - 6} ${top + 8} h12 L${x + 13} 100Z", fill)
                drawOval(if (x == 130) Color(0xFFD71921) else dusk, Offset(x - 9f, top.toFloat()), Size(18f, 12f))
            }
    },
)

@Composable
fun TopicArt(variant: Int, modifier: Modifier) {
    Canvas(modifier) {
        val scale = maxOf(size.width / 200f, size.height / 100f)
        clipRect {
            withTransform({
                translate((size.width - 200 * scale) / 2, (size.height - 100 * scale) / 2)
                scale(scale, scale, Offset.Zero)
            }) { scenes[variant % scenes.size]() }
        }
    }
}
