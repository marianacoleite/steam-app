package com.casa.reprodutor

import android.content.Intent
import android.graphics.BitmapFactory
import android.os.Bundle
import android.text.Editable
import android.text.TextWatcher
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.EditText
import android.widget.ImageView
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.net.URL

class BrowseActivity : AppCompatActivity() {
    private val sections = listOf("Canais ao vivo", "Filmes", "Séries", "Listas")
    private lateinit var session: Session
    private var catalog = Catalog(emptyList(), emptyList(), emptyList(), emptyList())
    private var sectionIndex = 0
    private lateinit var groupList: RecyclerView
    private lateinit var channelList: RecyclerView
    private lateinit var message: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        session = Session(this)
        setContentView(R.layout.activity_browse)
        message = findViewById(R.id.message)
        groupList = findViewById(R.id.groups)
        channelList = findViewById(R.id.channels)
        groupList.layoutManager = LinearLayoutManager(this)
        channelList.layoutManager = LinearLayoutManager(this)

        findViewById<EditText>(R.id.search).addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {}
            override fun afterTextChanged(s: Editable?) { showChannels() }
        })
        findViewById<Button>(R.id.about).setOnClickListener {
            startActivity(Intent(this, AboutActivity::class.java))
        }
        findViewById<Button>(R.id.logout).setOnClickListener {
            session.clearToken()
            startActivity(Intent(this, LoginActivity::class.java))
            finish()
        }
        load()
    }

    private fun load() {
        message.setText(R.string.empty_list)
        lifecycleScope.launch {
            try {
                catalog = withContext(Dispatchers.IO) { Api.playlist(session.baseUrl, session.token) }
                sectionIndex = 0
                showGroups()
                showChannels()
                message.text = ""
                groupList.post { groupList.requestFocus() }
            } catch (error: ApiException) {
                if (error.code == 401) {
                    session.clearToken()
                    startActivity(Intent(this@BrowseActivity, LoginActivity::class.java))
                    finish()
                } else {
                    message.text = error.message
                }
            } catch (error: Exception) {
                message.text = error.message
            }
        }
    }

    private fun query(): String {
        return findViewById<EditText>(R.id.search).text.toString().trim().lowercase()
    }

    private fun shownChannels(): List<Channel> {
        val pool = when (sectionIndex) {
            1 -> catalog.movies
            2 -> catalog.series
            else -> catalog.live
        }
        val q = query()
        if (q.isEmpty()) return pool
        return pool.filter { it.name.lowercase().contains(q) }
    }

    private fun showGroups() {
        groupList.adapter = RowAdapter(sections) { index ->
            sectionIndex = index
            showChannels()
        }
    }

    private fun showChannels() {
        if (sectionIndex == 3) {
            message.text = ""
            channelList.adapter = RowAdapter(catalog.lists.map { it.name }, selectOnFocus = false) { index ->
                val item = catalog.lists[index]
                val mac = item.mac.ifBlank { "Sem MAC" }
                val password = item.password.ifBlank { "Sem senha" }
                message.text = "Nome do MAC\n$mac\n\nSenha\n$password"
            }
            return
        }
        val channels = shownChannels()
        if (channels.isEmpty()) message.setText(R.string.empty_list) else message.text = ""
        channelList.adapter = ChannelAdapter(channels) { index ->
            PlaylistSession.channels = channels
            PlaylistSession.index = index
            startActivity(Intent(this, PlayerActivity::class.java))
        }
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent): Boolean {
        if (keyCode == KeyEvent.KEYCODE_DPAD_RIGHT && groupList.hasFocus()) {
            channelList.requestFocus()
            return true
        }
        if (keyCode == KeyEvent.KEYCODE_DPAD_LEFT && channelList.hasFocus()) {
            groupList.requestFocus()
            return true
        }
        return super.onKeyDown(keyCode, event)
    }
}

private class RowAdapter(
    private val labels: List<String>,
    private val selectOnFocus: Boolean = true,
    private val onClick: (Int) -> Unit
) : RecyclerView.Adapter<RowAdapter.Holder>() {
    class Holder(view: TextView) : RecyclerView.ViewHolder(view) {
        val label: TextView = view
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): Holder {
        val view = android.view.LayoutInflater.from(parent.context)
            .inflate(R.layout.item_row, parent, false) as TextView
        return Holder(view)
    }

    override fun onBindViewHolder(holder: Holder, position: Int) {
        holder.label.text = labels[position]
        holder.label.setOnClickListener { onClick(position) }
        holder.label.setOnFocusChangeListener { _, hasFocus ->
            val index = holder.bindingAdapterPosition
            if (selectOnFocus && hasFocus && index != RecyclerView.NO_POSITION) onClick(index)
        }
    }

    override fun getItemCount() = labels.size
}

private class ChannelAdapter(
    private val channels: List<Channel>,
    private val onClick: (Int) -> Unit
) : RecyclerView.Adapter<ChannelAdapter.Holder>() {
    class Holder(view: View) : RecyclerView.ViewHolder(view) {
        val label: TextView = view.findViewById(R.id.label)
        val logo: ImageView = view.findViewById(R.id.logo)
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): Holder {
        val view = android.view.LayoutInflater.from(parent.context)
            .inflate(R.layout.item_channel, parent, false)
        return Holder(view)
    }

    override fun onBindViewHolder(holder: Holder, position: Int) {
        val channel = channels[position]
        holder.label.text = channel.name
        holder.itemView.setOnClickListener { onClick(position) }
        holder.logo.setImageDrawable(null)
        holder.logo.tag = channel.logo
        if (channel.logo.isNotBlank()) {
            Thread {
                val bitmap = runCatching {
                    BitmapFactory.decodeStream(URL(channel.logo).openStream())
                }.getOrNull()
                holder.logo.post {
                    if (holder.logo.tag == channel.logo && bitmap != null) holder.logo.setImageBitmap(bitmap)
                }
            }.start()
        }
    }

    override fun getItemCount() = channels.size
}
