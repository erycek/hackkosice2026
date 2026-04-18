package com.retroscope.state

import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.components.Service
import com.retroscope.RetroScopePlugin
import com.retroscope.model.FlagCategory
import com.retroscope.model.Vocabulary
import com.retroscope.model.VocabularyConfigEntry
import com.retroscope.net.BackendClient
import com.retroscope.settings.RetroSettings
import java.util.concurrent.CopyOnWriteArrayList

/**
 * App-scoped cache of the current team's vocabulary.
 *
 * The plugin renders category labels ("Friction" / "Learned" / etc.) from
 * this cache. Falls back to hardcoded defaults when no vocab is loaded yet or
 * the team hasn't configured one.
 *
 * Refresh points:
 *  - [refreshAsync] on sign-in and team change
 *  - On future WS `vocabulary:updated` event (not yet wired)
 */
@Service(Service.Level.APP)
class VocabularyState {

    @Volatile
    private var vocab: Vocabulary? = null
    private val listeners = CopyOnWriteArrayList<() -> Unit>()

    val current: Vocabulary? get() = vocab

    fun addListener(l: () -> Unit) { listeners.add(l) }
    fun removeListener(l: () -> Unit) { listeners.remove(l) }

    /** Label for a category — first matching vocab entry, or hardcoded fallback. */
    fun labelFor(category: FlagCategory): String {
        val v = vocab ?: return hardcodedLabel(category)
        return v.config_json.values.firstOrNull { it.category == category }?.label
            ?: hardcodedLabel(category)
    }

    /** All entries grouped by category — useful when a vocab has multiple per category. */
    fun entriesByCategory(): Map<FlagCategory, List<VocabularyConfigEntry>> =
        vocab?.config_json?.values?.groupBy { it.category } ?: emptyMap()

    /** Fetch from the backend on a pooled thread. */
    fun refreshAsync() {
        val teamId = RetroSettings.getInstance().teamId
        if (teamId.isBlank()) return
        ApplicationManager.getApplication().executeOnPooledThread {
            try {
                val resp = BackendClient.getInstance().getVocabulary(teamId)
                vocab = resp.vocabulary
                fireChanged()
            } catch (t: Throwable) {
                RetroScopePlugin.LOG.info("vocab refresh failed: ${t.message}")
            }
        }
    }

    fun clear() {
        vocab = null
        fireChanged()
    }

    private fun fireChanged() {
        for (l in listeners) {
            try { l.invoke() } catch (t: Throwable) {
                RetroScopePlugin.LOG.warn("Vocabulary listener threw", t)
            }
        }
    }

    private fun hardcodedLabel(category: FlagCategory): String = when (category) {
        FlagCategory.ATTENTION -> "Friction"
        FlagCategory.LEARNING -> "Learned"
        FlagCategory.POSITIVE -> "Win"
        FlagCategory.DISCUSSION -> "Discuss"
    }

    companion object {
        @JvmStatic
        fun getInstance(): VocabularyState =
            ApplicationManager.getApplication().getService(VocabularyState::class.java)
    }
}
