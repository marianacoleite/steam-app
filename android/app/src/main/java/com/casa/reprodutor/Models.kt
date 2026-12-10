package com.casa.reprodutor

import android.content.Context

data class Channel(
    val id: String,
    val name: String,
    val logo: String,
    val url: String,
    val group: String
)

data class Group(val name: String, val channels: List<Channel>)

data class MediaList(val name: String, val mac: String, val password: String)

data class Catalog(
    val live: List<Channel>,
    val movies: List<Channel>,
    val series: List<Channel>,
    val lists: List<MediaList>
)

object PlaylistSession {
    var channels: List<Channel> = emptyList()
    var index: Int = 0
}

class Session(context: Context) {
    private val prefs = context.getSharedPreferences("reprodutor", Context.MODE_PRIVATE)

    var baseUrl: String
        get() = prefs.getString("base", "") ?: ""
        set(value) = prefs.edit().putString("base", value).apply()

    var username: String
        get() = prefs.getString("user", "") ?: ""
        set(value) = prefs.edit().putString("user", value).apply()

    var token: String
        get() = prefs.getString("token", "") ?: ""
        set(value) = prefs.edit().putString("token", value).apply()

    fun clearToken() {
        prefs.edit().remove("token").apply()
    }
}
