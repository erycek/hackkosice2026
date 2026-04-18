package com.retroscope.listeners

import com.intellij.notification.NotificationAction
import com.intellij.notification.NotificationGroupManager
import com.intellij.notification.NotificationType
import com.intellij.openapi.actionSystem.AnActionEvent
import com.intellij.openapi.compiler.CompilationStatusListener
import com.intellij.openapi.compiler.CompileContext
import com.intellij.openapi.project.Project
import com.intellij.openapi.wm.ToolWindowManager
import com.retroscope.settings.RetroSettings

/**
 * Watches compile finishes. When there are errors, offers the user a one-click
 * way to flag the frustrating code as Friction.
 *
 * Subscribed on project open via RetroStartupActivity.
 */
class BuildCompletionListener(
    private val project: Project,
) : CompilationStatusListener {

    override fun compilationFinished(
        aborted: Boolean,
        errors: Int,
        warnings: Int,
        compileContext: CompileContext,
    ) {
        if (!RetroSettings.getInstance().enableBuildPrompts) return
        if (aborted || errors <= 0) return

        NotificationGroupManager.getInstance()
            .getNotificationGroup("RetroScope")
            .createNotification(
                "Build failed — flag this as friction?",
                "RetroScope can capture this moment while it's fresh.",
                NotificationType.INFORMATION,
            )
            .addAction(object : NotificationAction("Open RetroScope") {
                override fun actionPerformed(e: AnActionEvent, notification: com.intellij.notification.Notification) {
                    ToolWindowManager.getInstance(project).getToolWindow("RetroScope")?.show(null)
                    notification.expire()
                }
            })
            .addAction(object : NotificationAction("Dismiss") {
                override fun actionPerformed(e: AnActionEvent, notification: com.intellij.notification.Notification) {
                    notification.expire()
                }
            })
            .notify(project)
    }
}
