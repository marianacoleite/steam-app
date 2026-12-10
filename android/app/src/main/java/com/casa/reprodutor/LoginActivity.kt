package com.casa.reprodutor

import android.content.Intent
import android.os.Bundle
import android.widget.Button
import android.widget.EditText
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class LoginActivity : AppCompatActivity() {
    private lateinit var session: Session

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        session = Session(this)
        if (session.token.isNotBlank() && session.baseUrl.isNotBlank()) {
            startActivity(Intent(this, BrowseActivity::class.java))
            finish()
            return
        }
        setContentView(R.layout.activity_login)
        val server = findViewById<EditText>(R.id.server)
        val username = findViewById<EditText>(R.id.username)
        val password = findViewById<EditText>(R.id.password)
        val message = findViewById<TextView>(R.id.message)
        server.setText(session.baseUrl)
        username.setText(session.username)

        findViewById<Button>(R.id.test).setOnClickListener {
            session.baseUrl = Api.normalize(server.text.toString())
            server.setText(session.baseUrl)
            lifecycleScope.launch {
                val ok = runCatching { withContext(Dispatchers.IO) { Api.health(session.baseUrl) } }.isSuccess
                message.text = if (ok) getString(R.string.server_ok) else getString(R.string.server_missing)
            }
        }

        findViewById<Button>(R.id.enter).setOnClickListener {
            session.baseUrl = Api.normalize(server.text.toString())
            session.username = username.text.toString().trim()
            server.setText(session.baseUrl)
            lifecycleScope.launch {
                try {
                    val token = withContext(Dispatchers.IO) {
                        Api.login(session.baseUrl, session.username, password.text.toString())
                    }
                    session.token = token
                    startActivity(Intent(this@LoginActivity, BrowseActivity::class.java))
                    finish()
                } catch (error: Exception) {
                    message.text = error.message
                }
            }
        }
    }
}
