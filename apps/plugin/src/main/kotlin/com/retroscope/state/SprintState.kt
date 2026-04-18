package com.retroscope.state

import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.components.Service
import com.intellij.openapi.project.Project
import com.retroscope.RetroScopePlugin
import com.retroscope.model.Sprint
import com.retroscope.net.BackendClient
import com.retroscope.settings.RetroSettings
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.atomic.AtomicReference

/**
 * Holds the currently-active sprint for the configured team.
 * Refreshed on sign-in and on demand. Fires listeners when the sprint changes.
 */
@Service(Service.Level.PROJECT)
class SprintState(@Suppress("unused") private val project: Project) {

    private val current = AtomicReference<Sprint?>(null)
    private val listeners = CopyOnWriteArrayList<() -> Unit>()

    val sprint: Sprint? get() = current.get()

    fun addListener(l: () -> Unit) { listeners.add(l) }

    /** Fire-and-forget refresh on the pooled thread. */
    fun refreshAsync() {
        ApplicationManager.getApplication().executeOnPooledThread {
            try {
                val teamId = RetroSettings.getInstance().teamId
                if (teamId.isBlank()) return@executeOnPooledThread
                val resp = BackendClient.getInstance().currentSprint(teamId)
                setSprint(resp.sprint)
            } catch (t: Throwable) {
                RetroScopePlugin.LOG.debug("SprintState.refresh failed: ${t.message}")
            }
        }
    }

    fun setSprint(s: Sprint?) {
        val prev = current.getAndSet(s)
        if (prev?.id != s?.id) fire()
    }

    private fun fire() {
        listeners.forEach {
            try { it.invoke() } catch (t: Throwable) {
                RetroScopePlugin.LOG.warn("SprintState listener threw", t)
            }
        }
    }

    companion object {
        @JvmStatic
        fun getInstance(project: Project): SprintState =
            project.getService(SprintState::class.java)
    }
}
