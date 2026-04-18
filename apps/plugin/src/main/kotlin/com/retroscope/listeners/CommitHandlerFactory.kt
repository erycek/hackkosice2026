package com.retroscope.listeners

import com.intellij.notification.NotificationAction
import com.intellij.notification.NotificationGroupManager
import com.intellij.notification.NotificationType
import com.intellij.openapi.actionSystem.AnActionEvent
import com.intellij.openapi.vcs.CheckinProjectPanel
import com.intellij.openapi.vcs.changes.CommitContext
import com.intellij.openapi.vcs.checkin.CheckinHandler
import com.intellij.openapi.vcs.checkin.CheckinHandlerFactory
import com.intellij.openapi.wm.ToolWindowManager
import com.retroscope.settings.RetroSettings

/**
 * After a successful commit, offers the user a chance to capture the moment as
 * a "Learned" or "Win" flag via a balloon notification.
 */
class CommitHandlerFactory : CheckinHandlerFactory() {
    override fun createHandler(panel: CheckinProjectPanel, commitContext: CommitContext): CheckinHandler {
        return CommitHandler(panel)
    }
}

private class CommitHandler(private val panel: CheckinProjectPanel) : CheckinHandler() {
    override fun checkinSuccessful() {
        if (!RetroSettings.getInstance().enableCommitPrompts) return
        val project = panel.project
        NotificationGroupManager.getInstance()
            .getNotificationGroup("RetroScope")
            .createNotification(
                "Nice commit — share a learning?",
                "Capture what just clicked so the team sees it in the next retro.",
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
