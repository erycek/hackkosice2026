package com.retroscope.ui.statusbar

import com.intellij.openapi.project.Project
import com.intellij.openapi.wm.StatusBarWidget
import com.intellij.openapi.wm.StatusBarWidgetFactory
import com.retroscope.auth.AuthService

class RetroStatusBarWidgetFactory : StatusBarWidgetFactory {
    override fun getId(): String = RetroStatusBarWidget.ID
    override fun getDisplayName(): String = "RetroScope"
    override fun isAvailable(project: Project): Boolean = true
    override fun createWidget(project: Project): StatusBarWidget = RetroStatusBarWidget(project)
    override fun disposeWidget(widget: StatusBarWidget) { widget.dispose() }
    override fun canBeEnabledOn(statusBar: com.intellij.openapi.wm.StatusBar): Boolean = true

    @Suppress("UnstableApiUsage")
    override fun isEnabledByDefault(): Boolean = true

    @Suppress("unused")
    private fun ping() { AuthService.getInstance() } // ensure class load
}
