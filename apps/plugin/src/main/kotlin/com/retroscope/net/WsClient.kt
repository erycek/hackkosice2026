package com.retroscope.net

import com.intellij.openapi.application.ApplicationManager
import com.retroscope.RetroScopePlugin
import com.retroscope.auth.AuthService
import com.retroscope.model.ServerMessage
import com.retroscope.model.WsSubscribe
import com.retroscope.settings.RetroSettings
import kotlinx.serialization.json.Json
import java.net.URI
import java.net.URLEncoder
import java.net.http.HttpClient
import java.net.http.WebSocket
import java.nio.charset.StandardCharsets
import java.util.concurrent.CompletableFuture
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.ScheduledThreadPoolExecutor
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicReference

/**
 * Thin wrapper around [WebSocket] (Java 11 built-in).
 *
 *  - connect(): opens a WS with the stored JWT and subscribes to the configured team.
 *  - Reconnects automatically with exponential backoff (1s → 30s max).
 *  - Messages are forwarded to listeners as parsed [ServerMessage] — callers log or
 *    dispatch to their own state. Full handling lives in W3-B.
 */
class WsClient {

    enum class State { DISCONNECTED, CONNECTING, CONNECTED }

    private val http: HttpClient = HttpClient.newHttpClient()
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }

    private val scheduler = ScheduledThreadPoolExecutor(1).apply {
        removeOnCancelPolicy = true
    }

    private val webSocket = AtomicReference<WebSocket?>(null)
    private val currentState = AtomicReference(State.DISCONNECTED)
    private val shouldRun = AtomicBoolean(false)
    private var backoffMs: Long = INITIAL_BACKOFF_MS

    private val messageListeners = CopyOnWriteArrayList<(ServerMessage) -> Unit>()
    private val stateListeners = CopyOnWriteArrayList<(State) -> Unit>()

    val state: State
        get() = currentState.get()

    fun addMessageListener(l: (ServerMessage) -> Unit) { messageListeners.add(l) }
    fun addStateListener(l: (State) -> Unit) { stateListeners.add(l) }

    /** Start (or restart) the connection using the current settings + auth. */
    fun connect() {
        if (!AuthService.getInstance().isAuthenticated) {
            RetroScopePlugin.LOG.info("WsClient.connect skipped — not authenticated")
            return
        }
        shouldRun.set(true)
        backoffMs = INITIAL_BACKOFF_MS
        openSocket()
    }

    /** Close and do not reconnect. */
    fun disconnect() {
        shouldRun.set(false)
        webSocket.getAndSet(null)?.sendClose(WebSocket.NORMAL_CLOSURE, "bye")
        setState(State.DISCONNECTED)
    }

    private fun openSocket() {
        if (!shouldRun.get()) return
        val jwt = AuthService.getInstance().currentSession?.jwt
        if (jwt == null) {
            RetroScopePlugin.LOG.info("WsClient: no JWT, aborting connect")
            setState(State.DISCONNECTED)
            return
        }

        setState(State.CONNECTING)
        val base = RetroSettings.getInstance().backendUrl.trimEnd('/')
        val wsBase = when {
            base.startsWith("https://") -> "wss://" + base.removePrefix("https://")
            base.startsWith("http://")  -> "ws://"  + base.removePrefix("http://")
            else                        -> base
        }
        val token = URLEncoder.encode(jwt, StandardCharsets.UTF_8)
        val uri = URI.create("$wsBase/ws?token=$token")

        try {
            http.newWebSocketBuilder()
                .buildAsync(uri, Listener())
                .whenComplete { ws: WebSocket?, err: Throwable? ->
                    if (err != null) {
                        RetroScopePlugin.LOG.warn("WS connect failed: ${err.message}")
                        scheduleReconnect()
                    } else {
                        webSocket.set(ws)
                        setState(State.CONNECTED)
                        backoffMs = INITIAL_BACKOFF_MS
                        subscribeToTeam(ws!!)
                    }
                }
        } catch (t: Throwable) {
            RetroScopePlugin.LOG.warn("WS connect threw", t)
            scheduleReconnect()
        }
    }

    private fun subscribeToTeam(ws: WebSocket) {
        val teamId = RetroSettings.getInstance().teamId
        if (teamId.isEmpty()) {
            RetroScopePlugin.LOG.info("WsClient: no team_id configured, skipping subscribe")
            return
        }
        val payload = json.encodeToString(WsSubscribe.serializer(), WsSubscribe(team_id = teamId))
        ws.sendText(payload, true)
    }

    private fun scheduleReconnect() {
        if (!shouldRun.get()) {
            setState(State.DISCONNECTED)
            return
        }
        val delay = backoffMs
        backoffMs = (backoffMs * 2).coerceAtMost(MAX_BACKOFF_MS)
        setState(State.DISCONNECTED)
        scheduler.schedule({ openSocket() }, delay, TimeUnit.MILLISECONDS)
    }

    private fun setState(s: State) {
        val prev = currentState.getAndSet(s)
        if (prev != s) {
            for (l in stateListeners) {
                try { l.invoke(s) } catch (t: Throwable) {
                    RetroScopePlugin.LOG.warn("WS state listener threw", t)
                }
            }
        }
    }

    private inner class Listener : WebSocket.Listener {
        private val buffer = StringBuilder()

        override fun onOpen(webSocket: WebSocket) {
            RetroScopePlugin.LOG.info("WS open")
            WebSocket.Listener.super.onOpen(webSocket)
        }

        override fun onText(ws: WebSocket, data: CharSequence, last: Boolean): CompletableFuture<*>? {
            buffer.append(data)
            if (last) {
                val msg = buffer.toString()
                buffer.setLength(0)
                try {
                    val parsed = json.decodeFromString(ServerMessage.serializer(), msg)
                    RetroScopePlugin.LOG.info("WS message: type=${parsed.type}")
                    for (l in messageListeners) {
                        try { l.invoke(parsed) } catch (t: Throwable) {
                            RetroScopePlugin.LOG.warn("WS message listener threw", t)
                        }
                    }
                } catch (t: Throwable) {
                    RetroScopePlugin.LOG.warn("WS parse failed for: $msg", t)
                }
            }
            return WebSocket.Listener.super.onText(ws, data, last)
        }

        override fun onClose(ws: WebSocket, statusCode: Int, reason: String): CompletableFuture<*>? {
            RetroScopePlugin.LOG.info("WS closed: $statusCode $reason")
            webSocket.compareAndSet(ws, null)
            scheduleReconnect()
            return WebSocket.Listener.super.onClose(ws, statusCode, reason)
        }

        override fun onError(ws: WebSocket, error: Throwable) {
            RetroScopePlugin.LOG.warn("WS error: ${error.message}")
            webSocket.compareAndSet(ws, null)
            scheduleReconnect()
            WebSocket.Listener.super.onError(ws, error)
        }
    }

    companion object {
        private const val INITIAL_BACKOFF_MS = 1_000L
        private const val MAX_BACKOFF_MS = 30_000L

        @JvmStatic
        fun getInstance(): WsClient =
            ApplicationManager.getApplication().getService(WsClient::class.java)
    }
}
