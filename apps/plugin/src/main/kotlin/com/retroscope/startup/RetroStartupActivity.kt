package com.retroscope.startup

import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.compiler.CompilerTopics
import com.intellij.openapi.project.Project
import com.intellij.openapi.startup.ProjectActivity
import com.retroscope.RetroScopePlugin
import com.retroscope.auth.AuthService
import com.retroscope.listeners.BuildCompletionListener
import com.retroscope.model.Flag
import com.retroscope.model.ServerMessage
import com.retroscope.net.BackendClient
import com.retroscope.net.WsClient
import com.retroscope.settings.RetroSettings
import com.retroscope.state.FlagStore
import com.retroscope.state.SprintState
import kotlinx.serialization.json.Json

/**
 * Wires up project-level listeners on open:
 *   - Subscribes [BuildCompletionListener] to the compiler message bus.
 *   - Refreshes the current sprint from the backend.
 *   - Registers a WS listener that dispatches flag:* events into [FlagStore].
 *   - If the user is authenticated, triggers a flag fetch for the current sprint.
 */
class RetroStartupActivity : ProjectActivity {

    override suspend fun execute(project: Project) {
        val bus = project.messageBus.connect()
        bus.subscribe(CompilerTopics.COMPILATION_STATUS, BuildCompletionListener(project))

        // Project-level sprint + flags.
        val sprintState = SprintState.getInstance(project)
        val flagStore = FlagStore.getInstance(project)

        // Dispatch server messages into the flag store.
        val json = Json { ignoreUnknownKeys = true }
        WsClient.getInstance().addMessageListener { msg: ServerMessage ->
            when (msg.type) {
                "flag:created", "flag:updated" -> {
                    val payload = msg.payload ?: return@addMessageListener
                    try {
                        val flag = json.decodeFromJsonElement(Flag.serializer(), payload)
                        ApplicationManager.getApplication().invokeLater {
                            flagStore.upsert(flag)
                        }
                    } catch (t: Throwable) {
                        RetroScopePlugin.LOG.warn("WS flag decode failed: ${t.message}")
                    }
                }
                "flag:deleted" -> {
                    val id = msg.payload?.let {
                        try {
                            it.toString().trim('"').let { raw ->
                                // Payload may be {id: "..."} or plain id string
                                Regex("\"id\"\\s*:\\s*\"([^\"]+)\"").find(raw)?.groupValues?.get(1)
                                    ?: raw.takeIf { r -> r.length in 8..64 }
                            }
                        } catch (t: Throwable) { null }
                    }
                    if (id != null) ApplicationManager.getApplication().invokeLater {
                        flagStore.remove(id)
                    }
                }
                // action-item:*, sprint:*, etc. — logged only for now
                else -> RetroScopePlugin.LOG.debug("WS server message: ${msg.type}")
            }
        }

        // If already authenticated at project open (persisted session), refresh state.
        if (AuthService.getInstance().isAuthenticated && RetroSettings.getInstance().teamId.isNotBlank()) {
            sprintState.refreshAsync()
            ApplicationManager.getApplication().executeOnPooledThread {
                try {
                    val resp = BackendClient.getInstance()
                        .listFlagsForCurrentSprint(RetroSettings.getInstance().teamId)
                    ApplicationManager.getApplication().invokeLater {
                        flagStore.replaceAll(resp.flags)
                    }
                } catch (t: Throwable) {
                    RetroScopePlugin.LOG.info("Initial flag fetch failed: ${t.message}")
                }
            }
            WsClient.getInstance().connect()
        }
    }
}
