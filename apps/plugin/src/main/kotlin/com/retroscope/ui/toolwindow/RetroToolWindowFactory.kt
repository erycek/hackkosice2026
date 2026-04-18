package com.retroscope.ui.toolwindow

import com.intellij.openapi.actionSystem.AnActionEvent
import com.intellij.openapi.actionSystem.DefaultActionGroup
import com.intellij.openapi.project.DumbAware
import com.intellij.openapi.project.DumbAwareAction
import com.intellij.openapi.project.Project
import com.intellij.openapi.wm.ToolWindow
import com.intellij.openapi.wm.ToolWindowFactory
import com.intellij.openapi.wm.ex.ToolWindowEx
import com.intellij.ui.content.ContentFactory
import com.retroscope.auth.AuthService
import com.retroscope.net.WsClient

class RetroToolWindowFactory : ToolWindowFactory, DumbAware {

    override fun createToolWindowContent(project: Project, toolWindow: ToolWindow) {
        val panel = RetroToolWindowPanel(project)
        val content = ContentFactory.getInstance().createContent(panel, "", false)
        content.setDisposer(panel)
        toolWindow.contentManager.addContent(content)

        // "Sign out" lives in the tool window's gear (⚙) menu — the
        // standard JetBrains placement for secondary per-tool-window
        // actions. Users expect to find it there alongside "Remove from
        // sidebar" / "Move to…" etc.
        (toolWindow as? ToolWindowEx)?.setAdditionalGearActions(
            DefaultActionGroup(
                object : DumbAwareAction("Sign Out of RetroScope") {
                    override fun update(e: AnActionEvent) {
                        e.presentation.isEnabledAndVisible =
                            AuthService.getInstance().isAuthenticated
                    }

                    override fun actionPerformed(e: AnActionEvent) {
                        AuthService.getInstance().signOut()
                        WsClient.getInstance().disconnect()
                    }
                },
            ),
        )
    }
}
