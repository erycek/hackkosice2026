package com.retroscope.markers.internal

import com.intellij.openapi.project.Project
import com.intellij.openapi.ui.popup.PopupStep
import com.intellij.openapi.ui.popup.util.BaseListPopupStep
import com.retroscope.model.Flag
import com.retroscope.ui.RetroIcons
import javax.swing.Icon

/**
 * Popup step rendering a list of flags with their category icon, label and note.
 * Used by both gutter icons and the tool window's per-element drilldown.
 */
class FlagListPopupStep(
    @Suppress("unused") private val project: Project,
    flags: List<Flag>,
    @Suppress("unused") private val element: Any?,
) : BaseListPopupStep<Flag>("RetroScope Flags", flags) {

    override fun getTextFor(value: Flag): String {
        val note = value.note?.takeIf { it.isNotBlank() }?.let { " — $it" } ?: ""
        return "${value.label}$note"
    }

    override fun getIconFor(value: Flag): Icon = RetroIcons.forCategory(value.category)

    override fun onChosen(selectedValue: Flag, finalChoice: Boolean): PopupStep<*>? {
        // No navigation on selection — the user clicked a gutter icon that already
        // sits on the element. Future: open a richer detail popup.
        return FINAL_CHOICE
    }
}
