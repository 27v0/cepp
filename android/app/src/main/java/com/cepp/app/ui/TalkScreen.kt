package com.cepp.app.ui

import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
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

/** Face-to-face conversation (UI only for now), phrasebook below the fold. */
@Composable
fun TalkScreen(city: City) {
    var flipped by rememberSaveable { mutableStateOf(true) }
    BoxWithConstraints(Modifier.fillMaxSize()) {
        val stage = maxHeight - 90.dp - dockBottomPadding()
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
            Column(Modifier.height(stage)) {
                Half(
                    city.localLanguage,
                    if (city.localLanguage == "Turkish") "Merhaba! Konuşmak için mikrofona dokunun." else "Tap the mic and say something.",
                    Modifier.weight(1f).background(Card).statusBarsPadding().rotate(if (flipped) 180f else 0f),
                )
                Row(
                    Modifier.fillMaxWidth().background(Ink).padding(horizontal = 16.dp, vertical = 8.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("Translation: next step", color = Color.White.copy(alpha = 0.6f), fontFamily = SpaceMono, fontSize = 10.sp)
                    Row(
                        Modifier.height(36.dp).clip(CircleShape).border(1.dp, Color.White.copy(alpha = 0.3f), CircleShape)
                            .toggleable(flipped, role = Role.Switch) { flipped = it }.padding(horizontal = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Icon(painterResource(R.drawable.ic_refresh_ccw), null, Modifier.size(14.dp), tint = Color.White)
                        Label(if (flipped) "Facing them" else "Flip 180°", 9.sp, Color.White)
                    }
                }
                Half("English", "Tap the mic and say something.", Modifier.weight(1f))
            }

            Column(Modifier.padding(horizontal = 16.dp).padding(top = 32.dp, bottom = 100.dp + dockBottomPadding())) {
                Label("Works with zero signal", 10.sp)
                Text("Phrasebook", fontSize = 28.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 4.dp, bottom = 12.dp))
                city.phrases.forEach { phrase ->
                    Column(Modifier.padding(bottom = 10.dp).fillMaxWidth().panel().padding(18.dp)) {
                        Label(phrase.category, 8.sp, Red)
                        Text(phrase.english, fontSize = 13.sp, color = Muted, modifier = Modifier.padding(top = 6.dp))
                        Text(phrase.local, fontSize = 20.sp, lineHeight = 25.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 2.dp))
                        Text(phrase.phonetic, fontFamily = SpaceMono, fontSize = 11.sp, color = Muted, modifier = Modifier.padding(top = 4.dp))
                    }
                }
            }
        }
    }
}

@Composable
private fun Half(language: String, hint: String, modifier: Modifier) {
    val context = LocalContext.current
    // TODO(step2): speech recognition and translation through Firebase AI Logic
    val soon = { Toast.makeText(context, "Voice translation comes next", Toast.LENGTH_SHORT).show() }
    Column(modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 16.dp), verticalArrangement = Arrangement.SpaceBetween) {
        Label(language, 10.sp)
        Text(hint, fontFamily = InstrumentSerif, fontSize = 26.sp, lineHeight = 30.sp, color = Muted)
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Box(Modifier.size(56.dp).clip(CircleShape).background(Ink).clickable(role = Role.Button) { soon() }, Alignment.Center) {
                Icon(painterResource(R.drawable.ic_mic), "Speak $language", Modifier.size(20.dp), tint = Color.White)
            }
            Box(Modifier.weight(1f).height(48.dp).clip(CircleShape).background(Paper).clickable { soon() }.padding(horizontal = 16.dp), Alignment.CenterStart) {
                Text("or type in $language", color = Muted, fontSize = 14.sp)
            }
            RoundButton(R.drawable.ic_send, "Translate", border = Ink) { soon() }
        }
    }
}
