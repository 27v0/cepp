package com.cepp.app

import com.cepp.app.ai.starterTemplates
import com.cepp.app.ai.startersFor
import com.cepp.app.ai.pickPlaces
import com.cepp.app.data.Place
import android.Manifest
import android.annotation.SuppressLint
import android.app.Application
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.os.Looper
import androidx.core.content.ContextCompat
import androidx.core.location.LocationListenerCompat
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.cepp.app.ai.Origin
import com.cepp.app.ai.askFriend
import com.cepp.app.ai.Translation
import com.cepp.app.ai.prepareOnDevice
import com.cepp.app.ai.translate
import com.cepp.app.data.City
import com.cepp.app.data.CityList
import com.cepp.app.data.LatLng
import com.cepp.app.data.parseCity
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

data class Message(
    val fromUser: Boolean,
    val text: String,
    val origin: Origin? = null,
    val seconds: Float = 0f,
    val deepPlan: Boolean = false,
)

/** What the map is drawing: a themed route, one place, or an AI pick (origin set). */
data class MapRoute(val title: String, val stops: List<Place>, val note: String = "", val origin: Origin? = null)

class CeppViewModel(app: Application) : AndroidViewModel(app) {
    // shortcut: parsed on the main thread (one 20 KB file); move it off when more cities are bundled
    val city: City = parseCity(app.assets.open("cappadocia.md").bufferedReader().use { it.readText() })

    // Chat. shortcut: history lives as long as the process; persist it when the app needs it across launches
    val messages = mutableStateListOf<Message>()
    var thinking by mutableStateOf(false)
        private set
    var draft by mutableStateOf("")
    private var job: Job? = null

    var deviceAi by mutableStateOf<String?>(null)
        private set

    init {
        viewModelScope.launch { prepareOnDevice { deviceAi = it } }
    }

    /** Set after the Discover feed: the chat opens on starter questions even if there is history. */
    var starters by mutableStateOf<List<String>?>(null)
    private var startersJob: Job? = null

    fun openStarters(seen: List<Place>) {
        startersJob?.cancel()
        val templates = starterTemplates(seen.map { it.name })
        starters = templates.ifEmpty { null }
        if (seen.isNotEmpty()) startersJob = viewModelScope.launch {
            startersFor(city, seen)?.let { if (starters != null) starters = it }
        }
    }

    var mapRoute by mutableStateOf<MapRoute?>(null)
    var mapAsking by mutableStateOf(false)
        private set

    fun askMap(request: String) {
        if (mapAsking) return
        mapAsking = true
        viewModelScope.launch {
            try {
                val pick = pickPlaces(city, request, here)
                mapRoute = MapRoute(request, pick.places, pick.note, pick.origin)
            } finally {
                mapAsking = false
            }
        }
    }

    fun send(question: String, deepPlan: Boolean = false, extra: String? = null) {
        val text = question.trim()
        if (text.isEmpty() || thinking) return
        val history = messages.map { it.fromUser to it.text }
        starters = null
        messages.add(Message(true, text))
        draft = ""
        thinking = true
        job = viewModelScope.launch {
            val start = System.currentTimeMillis()
            val answer = askFriend(city, text, history, deepPlan, extra)
            messages.add(Message(false, answer.text, answer.origin, (System.currentTimeMillis() - start) / 1000f, deepPlan))
            thinking = false
        }
    }

    fun newChat() {
        job?.cancel()
        thinking = false
        messages.clear()
    }

    // Face-to-face translation, one slot per speaker
    var translating by mutableStateOf<Boolean?>(null)
        private set
    var forLocal by mutableStateOf<Translation?>(null)
        private set
    var forTraveler by mutableStateOf<Translation?>(null)
        private set

    fun translatePhrase(phrase: String, toLocal: Boolean, spoken: (Translation) -> Unit) {
        if (phrase.isBlank() || translating != null) return
        translating = toLocal
        viewModelScope.launch {
            val result = translate(city, phrase.trim(), toLocal)
            if (toLocal) forLocal = result else forTraveler = result
            translating = null
            spoken(result)
        }
    }

    // GPS: satellite based, works with no signal
    var here by mutableStateOf<LatLng?>(null)
        private set
    var accuracy by mutableStateOf(0f)
        private set
    private val locations = app.getSystemService(LocationManager::class.java)
    private val listener = LocationListenerCompat { fix: Location ->
        // keep a precise GPS fix over a rough network one
        if (here == null || fix.accuracy <= accuracy * 2 || fix.provider == LocationManager.GPS_PROVIDER) {
            here = LatLng(fix.latitude, fix.longitude)
            accuracy = fix.accuracy
        }
    }

    @SuppressLint("MissingPermission")
    fun startLocation() {
        val fine = ContextCompat.checkSelfPermission(getApplication(), Manifest.permission.ACCESS_FINE_LOCATION)
        val coarse = ContextCompat.checkSelfPermission(getApplication(), Manifest.permission.ACCESS_COARSE_LOCATION)
        if (fine != PackageManager.PERMISSION_GRANTED && coarse != PackageManager.PERMISSION_GRANTED) return
        stopLocation()
        listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER)
            .filter { it in locations.allProviders && (it != LocationManager.GPS_PROVIDER || fine == PackageManager.PERMISSION_GRANTED) }
            .forEach { provider ->
                locations.getLastKnownLocation(provider)?.let(listener::onLocationChanged)
                locations.requestLocationUpdates(provider, 5_000L, 10f, listener, Looper.getMainLooper())
            }
    }

    fun stopLocation() = locations.removeUpdates(listener)

    // Trip lists: ticks are stored on the phone
    private val prefs = app.getSharedPreferences("cepp", Context.MODE_PRIVATE)
    var done by mutableStateOf(prefs.getStringSet("done", emptySet()).orEmpty().toSet())
        private set
    var listId by mutableStateOf(prefs.getString("list", null))
        private set
    val list: CityList get() = city.lists.find { it.id == listId } ?: city.lists.first()

    fun toggle(key: String) {
        done = if (key in done) done - key else done + key
        prefs.edit().putStringSet("done", done).apply()
    }

    fun choose(id: String) {
        listId = id
        prefs.edit().putString("list", id).apply()
    }
}
