package com.retroscope.actions

import com.intellij.notification.NotificationGroupManager
import com.intellij.notification.NotificationType
import com.intellij.openapi.actionSystem.ActionUpdateThread
import com.intellij.openapi.actionSystem.AnAction
import com.intellij.openapi.actionSystem.AnActionEvent
import com.intellij.openapi.actionSystem.CommonDataKeys
import com.intellij.openapi.fileEditor.OpenFileDescriptor
import com.intellij.openapi.vfs.LocalFileSystem
import com.retroscope.state.FlagStore

/**
 * Navigate to the code element with the highest flag count in the current sprint.
 * Keyboard: Ctrl+Alt+Shift+R (Meta+Alt+Shift+R on Mac).
 */
class GoToHotspotAction : AnAction("Go to Most Concerning Code") {

    override fun getActionUpdateThread(): ActionUpdateThread = ActionUpdateThread.BGT

    override fun update(e: AnActionEvent) {
        e.presentation.isEnabled = e.getData(CommonDataKeys.PROJECT) != null
    }

    override fun actionPerformed(e: AnActionEvent) {
        val project = e.getData(CommonDataKeys.PROJECT) ?: return
        val flags = FlagStore.getInstance(project).snapshot()
        if (flags.isEmpty()) {
            notify(e, "No flags yet — nothing to jump to.")
            return
        }

        // Group by (file, psi_path) pair and rank by attention weight.
        val grouped = flags.groupBy { "${it.file_path}::${it.psi_path}" }
        val hottest = grouped.maxByOrNull { (_, list) ->
            list.count { it.category.name == "ATTENTION" } * 3 +
                list.count { it.category.name == "DISCUSSION" } * 2 +
                list.size
        }?.value ?: return

        val first = hottest.first()
        val path = first.file_path ?: run {
            notify(e, "Hotspot has no file path.")
            return
        }

        val basePath = project.basePath
        val full = if (path.startsWith("/")) path else "$basePath/$path"
        val vf = LocalFileSystem.getInstance().refreshAndFindFileByPath(full) ?: run {
            notify(e, "Could not locate hotspot file: $path")
            return
        }

        val line = (first.line_start ?: 1) - 1
        OpenFileDescriptor(project, vf, line.coerceAtLeast(0), 0).navigate(true)
    }

    private fun notify(e: AnActionEvent, text: String) {
        val project = e.getData(CommonDataKeys.PROJECT) ?: return
        NotificationGroupManager.getInstance()
            .getNotificationGroup("RetroScope")
            .createNotification(text, NotificationType.INFORMATION)
            .notify(project)
    }
}
