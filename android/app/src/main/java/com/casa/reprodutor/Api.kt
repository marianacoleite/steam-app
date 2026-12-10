package com.casa.reprodutor

import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

class ApiException(val code: Int, message: String) : Exception(message)

object Api {
    fun normalize(input: String): String {
        var value = input.trim().trimEnd('/')
        if (value.isNotEmpty() && !value.startsWith("http://") && !value.startsWith("https://")) {
            value = "http://$value"
        }
        return value
    }

    fun health(base: String) {
        request(base, "/api/health", "GET", null, null)
    }

    fun login(base: String, username: String, password: String): String {
        val body = JSONObject().put("username", username).put("password", password)
        val json = request(base, "/api/login", "POST", body.toString(), null)
        return json.getString("token")
    }

    fun playlist(base: String, token: String): Catalog {
        val json = request(base, "/api/playlist", "GET", null, token)
        return Catalog(
            live = readChannels(json.optJSONArray("live"), "Canais ao vivo"),
            movies = readChannels(json.optJSONArray("movies"), "Filmes"),
            series = readChannels(json.optJSONArray("series"), "Séries"),
            lists = readLists(json.optJSONArray("lists"))
        )
    }

    private fun readChannels(array: org.json.JSONArray?, group: String): List<Channel> {
        if (array == null) return emptyList()
        val channels = ArrayList<Channel>()
        for (n in 0 until array.length()) {
            val channel = array.getJSONObject(n)
            channels.add(
                Channel(
                    id = channel.optString("id"),
                    name = channel.optString("name", "Sem nome"),
                    logo = channel.optString("logo", ""),
                    url = channel.optString("url"),
                    group = group
                )
            )
        }
        return channels
    }

    private fun readLists(array: org.json.JSONArray?): List<MediaList> {
        if (array == null) return emptyList()
        val lists = ArrayList<MediaList>()
        for (n in 0 until array.length()) {
            val item = array.getJSONObject(n)
            lists.add(
                MediaList(
                    name = item.optString("name", "Lista"),
                    mac = item.optString("mac", ""),
                    password = item.optString("password", "")
                )
            )
        }
        return lists
    }

    private fun request(base: String, path: String, method: String, body: String?, token: String?): JSONObject {
        val connection = (URL(normalize(base) + path).openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 10000
            readTimeout = 20000
            setRequestProperty("Accept", "application/json")
            if (token != null) setRequestProperty("Authorization", "Bearer $token")
            if (body != null) {
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                outputStream.use { it.write(body.toByteArray()) }
            }
        }
        val code = connection.responseCode
        val stream = if (code in 200..299) connection.inputStream else connection.errorStream
        val text = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
        if (code !in 200..299) {
            val message = runCatching { JSONObject(text).optString("error") }.getOrDefault("")
            throw ApiException(code, if (message.isBlank()) "Não consegui falar com o servidor." else message)
        }
        if (text.isBlank()) return JSONObject()
        return JSONObject(text)
    }
}
