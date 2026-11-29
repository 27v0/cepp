package com.cepp.app.ui

import android.text.format.DateUtils
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.cepp.app.CeppViewModel
import com.cepp.app.data.*
import com.cepp.app.ui.theme.*
import java.text.NumberFormat
import java.time.LocalDate
import java.time.format.TextStyle
import java.util.Locale

// Port of web/src/components/ToolsTab.tsx.

val City.currencyCode: String
    get() = Regex("\\(([A-Z]{3})\\)|\\b(TRY|JOD|USD|EUR)\\b").find(currency)?.value?.trim('(', ')') ?: "USD"

@Composable
private fun ToolCard(code: String, title: String, at: Long?, content: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.padding(bottom = 10.dp).fillMaxWidth().panel().padding(20.dp)) {
        Row {
            Column(Modifier.weight(1f)) {
                Text(code, fontFamily = Doto, fontWeight = FontWeight.Black, fontSize = 13.sp, color = Muted)
                Text(title, fontSize = 18.sp, fontWeight = FontWeight.SemiBold)
            }
            val saved = at?.let { DateUtils.getRelativeTimeSpanString(it, System.currentTimeMillis(), DateUtils.MINUTE_IN_MILLIS).toString() } ?: "never"
            Label("Saved · $saved", 8.sp)
        }
        content()
    }
}

@Composable
fun CurrencyTool(vm: CeppViewModel) {
    val city = vm.city
    val saved = vm.rates
    val rates = remember(saved) { saved?.let { parseRates(it.body) }.orEmpty() }
    ToolCard("FX", "Currency", saved?.at) {
        val local = city.currencyCode
        var from by rememberSaveable(city.id) { mutableStateOf(if (local == "USD") "EUR" else "USD") }
        var amount by rememberSaveable { mutableStateOf("100") }
        if (rates.isEmpty()) {
            Text("Connect once and today's rates are saved.", fontSize = 14.sp, color = Muted, modifier = Modifier.padding(top = 8.dp))
        } else {
            Row(Modifier.padding(top = 14.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf("USD", "EUR", "GBP", local).distinct().forEach { code ->
                    Chip(code, code == from) { from = code }
                }
            }
            Row(Modifier.padding(top = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                BasicTextField(
                    value = amount,
                    onValueChange = { amount = it.take(9) },
                    singleLine = true,
                    textStyle = LocalTextStyle.current.copy(fontFamily = Doto, fontWeight = FontWeight.Black, fontSize = 34.sp, color = Ink),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    modifier = Modifier.weight(1f).background(Paper).padding(8.dp),
                )
                Label(from, 10.sp, modifier = Modifier.padding(start = 8.dp))
            }
            val n = amount.replace(',', '.').toDoubleOrNull()
            val a = rates[from]
            val b = rates[local]
            val result = if (n != null && a != null && b != null) NumberFormat.getNumberInstance(Locale.US).apply { maximumFractionDigits = 2 }.format(n / a * b) else "—"
            Row(Modifier.padding(top = 8.dp), verticalAlignment = Alignment.Bottom) {
                Text("= $result", fontFamily = Doto, fontWeight = FontWeight.Black, fontSize = 40.sp, color = Red, modifier = Modifier.weight(1f))
                Label(local, 10.sp)
            }
        }
    }

}

@Composable
fun WeatherTool(vm: CeppViewModel) {
    val city = vm.city
    val weather = vm.forecast
    val forecast = remember(weather) { weather?.let { parseForecast(it.body) } }
    ToolCard("WX", "Weather", weather?.at) {
        if (forecast == null) {
            Text("Connect once and the forecast is saved for the days ahead.", fontSize = 14.sp, color = Muted, modifier = Modifier.padding(top = 8.dp))
        } else {
            Row(Modifier.padding(top = 12.dp), verticalAlignment = Alignment.Bottom) {
                Text("${forecast.now}°", fontFamily = Doto, fontWeight = FontWeight.Black, fontSize = 56.sp, modifier = Modifier.weight(1f))
                Column(horizontalAlignment = Alignment.End) {
                    Text(weatherWord(forecast.code), fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                    Text("wind ${forecast.wind} km/h", fontFamily = SpaceMono, fontSize = 11.sp, color = Muted)
                }
            }
            HorizontalDivider(Modifier.padding(vertical = 12.dp), color = Rule)
            Row {
                forecast.days.forEach { day ->
                    Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                        Label(LocalDate.parse(day.date).dayOfWeek.getDisplayName(TextStyle.SHORT, Locale.US), 9.sp)
                        Text("${day.max}°", fontFamily = Doto, fontWeight = FontWeight.Black, fontSize = 18.sp)
                        Text("${day.min}°", fontFamily = SpaceMono, fontSize = 10.sp, color = Muted)
                    }
                }
            }
            if (city.id.startsWith("cappadocia")) {
                Text("Balloons fly only in calm air. Wind under ~15 km/h at dawn is a good sign.", fontSize = 12.sp, modifier = Modifier.padding(top = 12.dp))
            }
        }
    }

}

@Composable
fun BriefingTool(vm: CeppViewModel, isNews: Boolean) {
    val data = if (isNews) vm.news else vm.week
        ToolCard(if (isNews) "NEWS" else "WEEK", if (isNews) "Local news" else "This week", data?.at) {
            if (data == null) {
                Text("Nothing saved yet.", fontSize = 14.sp, color = Muted, modifier = Modifier.padding(top = 8.dp))
            } else {
                data.body.lines().forEachIndexed { i, line ->
                    Row(Modifier.padding(top = 10.dp)) {
                        Text("0${i + 1}", fontFamily = SpaceMono, fontSize = 11.sp, color = Muted, modifier = Modifier.padding(end = 12.dp))
                        Text(line, fontSize = 14.sp, lineHeight = 19.sp)
                    }
                }
                Label("Cloud AI · check before you rely on it", 8.sp, modifier = Modifier.padding(top = 10.dp))
            }
            val busy = vm.briefing == isNews
            if (vm.briefingFailed) Text("Live search isn't available right now. Nothing was made up.", fontSize = 12.sp, color = Red, modifier = Modifier.padding(top = 8.dp))
            Box(
                Modifier.padding(top = 14.dp).height(44.dp).clip(CircleShape).border(1.dp, Ink, CircleShape)
                    .clickable(enabled = vm.briefing == null, role = Role.Button) { vm.updateBriefing(isNews) }.padding(horizontal = 18.dp),
                Alignment.Center,
            ) {
                Text(if (busy) "Asking the cloud…" else "Update now", fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
            }
        }
}

@Composable
fun Chip(text: String, on: Boolean, modifier: Modifier = Modifier, color: Color = Ink, onClick: () -> Unit) {
    Box(
        modifier.height(40.dp).clip(CircleShape).background(if (on) color else Color.Transparent)
            .border(1.dp, if (on) color else Rule, CircleShape).clickable(role = Role.Button, onClick = onClick).padding(horizontal = 14.dp),
        Alignment.Center,
    ) {
        Text(text, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = if (on) Color.White else Ink, maxLines = 1)
    }
}
