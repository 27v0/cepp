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
import androidx.compose.runtime.Composable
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
import com.cepp.app.data.City
import com.cepp.app.ui.theme.*

/** Works offline. Numbers come from the hand-checked city file, never from the AI. */
@Composable
fun SosScreen(city: City, onClose: () -> Unit) {
    val context = LocalContext.current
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

        // TODO(step2): GPS position, nearest hospital and the spoken location sentence
        Column(Modifier.padding(top = 20.dp).fillMaxWidth().border(1.dp, Color.White.copy(alpha = 0.35f), RoundedCornerShape(22.dp)).padding(20.dp)) {
            Label("Your position", 10.sp, Color.White.copy(alpha = 0.75f))
            Text("GPS is not connected yet. Describe the last place you passed.", color = Color.White, fontSize = 14.sp, modifier = Modifier.padding(top = 8.dp))
        }

        Column(Modifier.padding(top = 16.dp).fillMaxWidth().background(Color.White.copy(alpha = 0.1f), RoundedCornerShape(22.dp)).padding(20.dp)) {
            Label("Hospitals with emergency department", 10.sp, Color.White.copy(alpha = 0.75f))
            city.help.filter { it.kind == "hospital" && it.er && it.phone != null }.forEach { hospital ->
                Row(Modifier.padding(top = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(hospital.name, color = Color.White, fontWeight = FontWeight.SemiBold, fontSize = 15.sp)
                        Text(hospital.phone!!, color = Color.White.copy(alpha = 0.8f), fontFamily = SpaceMono, fontSize = 11.sp)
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
    }
}
