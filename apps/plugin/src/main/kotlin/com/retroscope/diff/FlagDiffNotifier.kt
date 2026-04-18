package com.retroscope.diff

import com.intellij.diff.DiffExtension
import com.intellij.diff.FrameDiffTool.DiffViewer
import com.intellij.diff.requests.DiffRequest
import com.intellij.diff.tools.util.DiffDataKeys
import com.intellij.diff.util.DiffUserDataKeys
import com.intellij.openapi.util.UserDataHolder

/**
 * Minimal diff integration: when a diff viewer opens, attach a custom user-data
 * marker. A future iteration can render a flag gutter overlay inside the diff
 * view itself using the FrameDiffTool API. The marker here keeps the hook in
 * place without risking runtime compatibility issues across IDEA versions.
 *
 * Registered via <diff.DiffExtension> in plugin.xml.
 */
class FlagDiffNotifier : DiffExtension() {
    override fun onViewerCreated(viewer: DiffViewer, context: UserDataHolder, request: DiffRequest) {
        // Mark the diff as RetroScope-aware. Consumers (future flag overlay UI) can
        // read this to decide whether to render their decorations.
        context.putUserData(KEY_ENABLED, true)
    }

    companion object {
        val KEY_ENABLED: com.intellij.openapi.util.Key<Boolean> =
            com.intellij.openapi.util.Key.create("retroscope.diff.enabled")
    }
}
