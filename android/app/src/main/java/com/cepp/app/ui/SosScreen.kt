package com.cepp.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import android.content.ClipData
import android.content.ClipboardManager
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.cepp.app.R
import com.cepp.app.CeppViewModel
import com.cepp.app.ai.Origin
import com.cepp.app.data.City
import com.cepp.app.data.LatLng
import com.cepp.app.data.bearingDeg
import com.cepp.app.data.compassWord
import com.cepp.app.data.distanceKm
import com.cepp.app.data.formatKm
import com.cepp.app.data.areaName
import com.cepp.app.data.pronounce
import com.cepp.app.data.turkishHelp
import com.cepp.app.ui.theme.*
import java.util.Locale

/** Works offline. Numbers come from the hand-checked city file, never from the AI. */
@Composable
fun SosScreen(vm: CeppViewModel, onClose: () -> Unit) {
    val city = vm.city
    val here = vm.here
    val accuracy = vm.accuracy
    // run on the first fix only, not on every GPS tick
    LaunchedEffect(here != null) { vm.describeSos() }
    val context = LocalContext.current
    val speak = rememberSpeaker()
    var copied by remember { mutableStateOf(false) }
    // Nearest landmark, and the direction FROM it TO the traveler: that's how a rescuer reads it.
    // These two are templates; the checked AI sentence is shown separately.
    val landmark = here?.let { h -> city.places.minBy { distanceKm(h, it.coords) } }
    val english: String?
    val local: String?
    if (here != null && landmark != null) {
        val km = distanceKm(landmark.coords, here)
        val deg = bearingDeg(landmark.coords, here)
        english = "I need help. I am ${formatKm(km)} ${compassWord(deg)} of ${landmark.name}."
        local = if (city.localLanguage == "Turkish") {
            turkishHelp(landmark.localName, km, deg)
        } else {
            null
        }
    } else {
        english = null
        local = null
    }
    val coords = here?.let { String.format(Locale.US, "%.5f, %.5f", it.lat, it.lng) }
    val message = listOfNotNull(
        "SOS — I need help.",
        english,
        coords?.let { "GPS: $it" },
        coords?.let { "https://maps.google.com/?q=${it.replace(" ", "")}" },
        vm.sosLine?.first ?: local,
    ).joinToString("\n")
    val number = Regex("\\d{3,}").find(city.emergency)?.value ?: "112"
    Column(
        Modifier.fillMaxSize().background(Red).systemBarsPadding().verticalScroll(rememberScrollState()).padding(20.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Label("Emergency card · works offline", 11.sp, Color.White, Modifier.weight(1f))
            RoundButton(R.drawable.ic_close, "Close emergency card", tint = Color.White, border = Color.White.copy(alpha = 0.4f), onClick = onClose)
        }
        Text("SOS", fontFamily = Doto, fontWeight = FontWeight.Black, fontSize = 64.sp, color = Color.White, modifier = Modifier.padding(top = 24.dp))
        Text("Stay where you are if you can. Call first, then read the lines below to the operator.", color = Color.White.copy(alpha = 0.9f), fontSize = 14.sp)

        Row(
            Modifier.padding(top = 24.dp).fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(Color.White)
                .clickable(role = Role.Button) { context.dial(number) }.padding(20.dp, 16.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f)) {
                Label("Tap to call", 10.sp, Color(0xFFB0121A))
                Text(number, fontFamily = Doto, fontWeight = FontWeight.Black, fontSize = 48.sp, color = Red)
            }
            Icon(painterResource(R.drawable.ic_phone), null, Modifier.size(32.dp), tint = Red)
        }
        Text(city.emergency, color = Color.White.copy(alpha = 0.8f), fontSize = 12.sp, modifier = Modifier.padding(top = 8.dp))

        Column(Modifier.padding(top = 20.dp).fillMaxWidth().border(1.dp, Color.White.copy(alpha = 0.35f), RoundedCornerShape(22.dp)).padding(20.dp)) {
            Label("Your position · GPS (no signal needed)", 10.sp, Color.White.copy(alpha = 0.75f))
            if (coords != null) {
                here.let { city.areaName(it) }?.let { area ->
                    Text("Near $area", color = Color.White, fontSize = 22.sp, lineHeight = 27.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 8.dp))
                    if (city.localLanguage == "Turkish") Text(pronounce(area.replace(" / ", ", ")), color = Color.White.copy(alpha = 0.75f), fontSize = 13.sp)
                }
                Text(coords, color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 10.dp))
                Text("±${accuracy.toInt()} m", fontSize = 12.sp, color = Color.White.copy(alpha = 0.8f))
            } else {
                Text("Waiting for a location fix. Check that location is on, or describe the last place you passed.", color = Color.White, fontSize = 14.sp, modifier = Modifier.padding(top = 8.dp))
            }
        }

        if (vm.sosWriting) Label("Writing directions from the map…", 9.sp, Color.White.copy(alpha = 0.75f), Modifier.padding(top = 16.dp))
        // One Turkish call for help: the checked AI wording when there is one, else the template
        val ai = vm.sosLine
        (ai?.first ?: local)?.let { line ->
            Column(Modifier.padding(top = 12.dp).fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(Color.White).clickable(onClickLabel = "Read aloud") { speak(line, Locale.forLanguageTag("tr-TR")) }.padding(18.dp)) {
                Label(
                    when (ai?.second) {
                        null -> "Say this in Turkish"
                        Origin.ON_DEVICE -> "Say this · written on this phone"
                        else -> "Say this · Gemini cloud"
                    },
                    9.sp, Color(0xFFB0121A),
                )
                Row(Modifier.padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(line, Modifier.weight(1f), color = Ink, fontSize = 18.sp, lineHeight = 23.sp, fontWeight = FontWeight.SemiBold)
                    Icon(painterResource(R.drawable.ic_volume_2), "Read aloud", Modifier.padding(start = 12.dp).size(22.dp), tint = Red)
                }
                Text(pronounce(line), color = Color(0xFF6B6A66), fontSize = 13.sp, lineHeight = 18.sp, modifier = Modifier.padding(top = 8.dp))
            }
        }
        english?.let { line ->
            Row(
                Modifier.padding(top = 12.dp).fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(Color.White.copy(alpha = 0.1f))
                    .clickable(onClickLabel = "Read aloud") { speak(line, Locale.US) }.padding(18.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(line, Modifier.weight(1f), color = Color.White, fontSize = 16.sp, lineHeight = 21.sp, fontWeight = FontWeight.SemiBold)
                Icon(painterResource(R.drawable.ic_volume_2), null, Modifier.padding(start = 12.dp).size(22.dp), tint = Color.White)
            }
        }

        Column(Modifier.padding(top = 16.dp).fillMaxWidth().background(Color.White.copy(alpha = 0.1f), RoundedCornerShape(22.dp)).padding(20.dp)) {
            Label(if (here == null) "Hospitals with emergency department" else "Nearest hospitals with emergency department", 10.sp, Color.White.copy(alpha = 0.75f))
            city.help.filter { it.kind == "hospital" && it.er && it.phone != null }
                .sortedBy { here?.let { h -> distanceKm(h, it.coords) } ?: 0.0 }
                .forEach { hospital ->
                Row(Modifier.padding(top = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(hospital.name, color = Color.White, fontWeight = FontWeight.SemiBold, fontSize = 15.sp)
                        Text(listOfNotNull(here?.let { formatKm(distanceKm(it, hospital.coords)) }, hospital.phone).joinToString(" · "), color = Color.White.copy(alpha = 0.8f), fontFamily = SpaceMono, fontSize = 11.sp)
                    }
                    Box(
                        Modifier.height(40.dp).clip(CircleShape).background(Color.White)
                            .clickable(role = Role.Button) { context.dial(hospital.phone!!) }.padding(horizontal = 18.dp),
                        Alignment.Center,
                    ) { Text("Call", color = Red, fontSize = 12.sp, fontWeight = FontWeight.SemiBold) }
                }
            }
        }

        Column(Modifier.padding(top = 16.dp).fillMaxWidth().background(Color.White.copy(alpha = 0.1f), RoundedCornerShape(22.dp)).padding(20.dp)) {
            Label("How to describe where you are", 10.sp, Color.White.copy(alpha = 0.75f))
            listOf(
                "Say the nearest landmark and your distance from it.",
                "Read your GPS numbers slowly, two digits at a time.",
                "Describe what you see: valley floor or ridge, rock colour, trail sign, river.",
                "Say how many people, and if anyone is injured.",
            ).forEachIndexed { i, step ->
                Row(Modifier.padding(top = 8.dp)) {
                    Text("0${i + 1}", color = Color.White, fontFamily = SpaceMono, fontSize = 13.sp, modifier = Modifier.padding(end = 10.dp))
                    Text(step, color = Color.White.copy(alpha = 0.9f), fontSize = 14.sp)
                }
            }
        }

        Row(
            Modifier.padding(top = 20.dp).fillMaxWidth().height(52.dp).clip(CircleShape).border(1.dp, Color.White, CircleShape)
                .clickable(role = Role.Button) {
                    context.getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText("SOS", message))
                    copied = true
                },
            horizontalArrangement = Arrangement.Center,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(painterResource(if (copied) R.drawable.ic_check else R.drawable.ic_copy), null, Modifier.size(16.dp), tint = Color.White)
            Text(if (copied) "Copied. Paste into SMS" else "Copy SOS text message", color = Color.White, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(start = 8.dp))
        }
    }
}
