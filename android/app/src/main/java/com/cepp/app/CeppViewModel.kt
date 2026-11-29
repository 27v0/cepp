package com.cepp.app

import android.app.Application
import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.cepp.app.ai.Origin
import com.cepp.app.ai.askFriend
import com.cepp.app.ai.prepareOnDevice
import com.cepp.app.data.City
import com.cepp.app.data.CityList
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

    fun send(question: String, deepPlan: Boolean = false, extra: String? = null) {
        val text = question.trim()
        if (text.isEmpty() || thinking) return
        val history = messages.map { it.fromUser to it.text }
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
