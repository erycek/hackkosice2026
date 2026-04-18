package com.retroscope.state

import com.intellij.openapi.components.Service
import com.intellij.openapi.project.Project
import com.retroscope.RetroScopePlugin
import com.retroscope.model.Flag
import java.util.concurrent.CopyOnWriteArrayList

/**
 * Per-project in-memory list of flags for the current sprint.
 * A later wave wires this up to WS messages and BackendClient.listFlagsForCurrentSprint.
 */
@Service(Service.Level.PROJECT)
class FlagStore(@Suppress("unused") private val project: Project) {

    private val flags = mutableListOf<Flag>()
    private val listeners = CopyOnWriteArrayList<() -> Unit>()

    @Synchronized
    fun snapshot(): List<Flag> = flags.toList()

    @Synchronized
    fun replaceAll(newFlags: List<Flag>) {
        flags.clear()
        flags.addAll(newFlags)
        fire()
    }

    @Synchronized
    fun upsert(flag: Flag) {
        val idx = flags.indexOfFirst { it.id == flag.id }
        if (idx >= 0) flags[idx] = flag else flags.add(flag)
        fire()
    }

    @Synchronized
    fun remove(flagId: String) {
        flags.removeAll { it.id == flagId }
        fire()
    }

    fun addListener(l: () -> Unit) { listeners.add(l) }
    fun removeListener(l: () -> Unit) { listeners.remove(l) }

    private fun fire() {
        for (l in listeners) {
            try { l.invoke() } catch (t: Throwable) {
                RetroScopePlugin.LOG.warn("FlagStore listener threw", t)
            }
        }
    }

    companion object {
        @JvmStatic
        fun getInstance(project: Project): FlagStore =
            project.getService(FlagStore::class.java)
    }
}
