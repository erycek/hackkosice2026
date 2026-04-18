package com.retroscope.ui.statusbar

import com.intellij.openapi.project.Project
import com.intellij.openapi.util.Disposer
import com.intellij.openapi.wm.StatusBar
import com.intellij.openapi.wm.StatusBarWidget
import com.intellij.openapi.wm.ToolWindowManager
import com.intellij.util.Consumer
import com.retroscope.auth.AuthService
import com.retroscope.state.FlagStore
import com.retroscope.state.SprintState
import java.awt.event.MouseEvent

/**
 * A tiny widget in the bottom status bar:
 *   RetroScope: {signed-in name or 'Not signed in'} · {flagCount} flags
 * Click it to open the tool window.
 */
class RetroStatusBarWidget(
    private val project: Project,
) : StatusBarWidget, StatusBarWidget.TextPresentation {

    @Volatile private var statusBar: StatusBar? = null

    private val authListener: () -> Unit = { updateText() }
    private val flagListener: () -> Unit = { updateText() }
    private val sprintListener: () -> Unit = { updateText() }

    override fun ID(): String = ID

    override fun install(statusBar: StatusBar) {
        this.statusBar = statusBar
        AuthService.getInstance().addListener(authListener)
        FlagStore.getInstance(project).addListener(flagListener)
        SprintState.getInstance(project).addListener(sprintListener)
    }

    override fun dispose() {
        AuthService.getInstance().removeListener(authListener)
        FlagStore.getInstance(project).removeListener(flagListener)
        // SprintState has no remove; noop — service-scoped, project-scoped.
        statusBar = null
    }

    override fun getPresentation(): StatusBarWidget.WidgetPresentation = this

    override fun getText(): String {
        val auth = AuthService.getInstance()
        val signed = auth.currentSession?.user?.name
            ?: auth.currentSession?.user?.email
            ?: "Not signed in"
        val count = FlagStore.getInstance(project).snapshot().size
        val sprint = SprintState.getInstance(project).sprint?.name
        val sprintSuffix = sprint?.let { " · $it" } ?: ""
        return "RetroScope: $signed · $count flags$sprintSuffix"
    }

    override fun getAlignment(): Float = 0f
    override fun getTooltipText(): String = "RetroScope · click to open tool window"
    override fun getClickConsumer(): Consumer<MouseEvent> = Consumer {
        ToolWindowManager.getInstance(project).getToolWindow("RetroScope")?.show(null)
    }

    private fun updateText() {
        statusBar?.updateWidget(ID)
    }

    companion object {
        const val ID = "com.retroscope.statusbar"
    }
}
