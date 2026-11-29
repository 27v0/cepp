package com.cepp.app.ui.theme

import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import com.cepp.app.R

// Mapped from the CSS variables in web/src/index.css
val Paper = Color(0xFFEDECE7)
val Card = Color(0xFFF7F6F2)
val Ink = Color(0xFF111111)
val OnInk = Color(0xFFF2F1EC)
val Muted = Color(0xFF6B6A66)
val Rule = Color(0xFFD6D4CC)
val Red = Color(0xFFD71921)
val LedOff = Color(0xFFB9B7AF)

val PanelRadius = 22.dp

private fun variable(res: Int, weight: Int) = Font(
    res,
    weight = FontWeight(weight),
    variationSettings = FontVariation.Settings(FontVariation.weight(weight)),
)

val InterTight = FontFamily(listOf(400, 500, 600, 700).map { variable(R.font.inter_tight, it) })
val Doto = FontFamily(variable(R.font.doto, 900))
val SpaceMono = FontFamily(
    Font(R.font.space_mono_regular, FontWeight.Normal),
    Font(R.font.space_mono_bold, FontWeight.Bold),
)
val InstrumentSerif = FontFamily(Font(R.font.instrument_serif))

val Body = TextStyle(fontFamily = InterTight, color = Ink, letterSpacing = (-0.01).em)

@Composable
fun CeppTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = lightColorScheme(primary = Ink, background = Paper, surface = Card, onSurface = Ink, error = Red),
    ) {
        CompositionLocalProvider(LocalTextStyle provides Body, content = content)
    }
}
