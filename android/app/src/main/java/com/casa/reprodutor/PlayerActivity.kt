package com.casa.reprodutor

import android.os.Bundle
import android.view.KeyEvent
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.PlayerView

class PlayerActivity : AppCompatActivity() {
    private var player: ExoPlayer? = null
    private lateinit var title: TextView
    private lateinit var status: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (PlaylistSession.channels.isEmpty()) {
            finish()
            return
        }
        setContentView(R.layout.activity_player)
        title = findViewById(R.id.title)
        status = findViewById(R.id.status)
        val view = findViewById<PlayerView>(R.id.player)
        player = ExoPlayer.Builder(this).build().also { exo ->
            view.player = exo
            exo.addListener(object : Player.Listener {
                override fun onPlayerError(error: PlaybackException) {
                    status.setText(R.string.play_error)
                }
            })
        }
        playCurrent()
    }

    private fun playCurrent() {
        val channels = PlaylistSession.channels
        if (channels.isEmpty()) return
        val index = PlaylistSession.index.coerceIn(0, channels.lastIndex)
        PlaylistSession.index = index
        val channel = channels[index]
        title.text = channel.name
        status.setText(R.string.play_help)
        val exo = player ?: return
        exo.setMediaItem(mediaItem(channel.url))
        exo.prepare()
        exo.play()
    }

    private fun mediaItem(url: String): MediaItem {
        val lower = url.lowercase()
        val mime = when {
            lower.contains(".m3u8") -> MimeTypes.APPLICATION_M3U8
            lower.contains(".ts") -> MimeTypes.VIDEO_MP2T
            else -> null
        }
        val builder = MediaItem.Builder().setUri(url)
        if (mime != null) builder.setMimeType(mime)
        return builder.build()
    }

    private fun shift(delta: Int) {
        val total = PlaylistSession.channels.size
        if (total == 0) return
        PlaylistSession.index = (PlaylistSession.index + delta + total) % total
        playCurrent()
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent): Boolean {
        when (keyCode) {
            KeyEvent.KEYCODE_DPAD_UP, KeyEvent.KEYCODE_CHANNEL_UP -> { shift(-1); return true }
            KeyEvent.KEYCODE_DPAD_DOWN, KeyEvent.KEYCODE_CHANNEL_DOWN -> { shift(1); return true }
            KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE -> {
                val exo = player
                if (exo != null) {
                    if (exo.isPlaying) exo.pause() else exo.play()
                }
                return true
            }
            KeyEvent.KEYCODE_BACK -> {
                finish()
                return true
            }
        }
        return super.onKeyDown(keyCode, event)
    }

    override fun onStop() {
        player?.pause()
        super.onStop()
    }

    override fun onDestroy() {
        player?.release()
        player = null
        super.onDestroy()
    }
}
