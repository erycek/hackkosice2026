package com.retroscope.flags

import com.intellij.notification.NotificationGroupManager
import com.intellij.notification.NotificationType
import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.progress.ProgressIndicator
import com.intellij.openapi.progress.ProgressManager
import com.intellij.openapi.progress.Task
import com.intellij.openapi.project.Project
import com.retroscope.RetroScopePlugin
import com.retroscope.auth.AuthService
import com.retroscope.model.FlagCategory
import com.retroscope.model.FlagCreateRequest
import com.retroscope.net.BackendClient
import com.retroscope.psi.PsiAnchor
import com.retroscope.settings.RetroSettings
import com.retroscope.state.FlagStore
import com.retroscope.state.SprintState
import com.retroscope.ui.RetroIcons

/**
 * Central path for creating a flag. Collects context, sends to backend, mirrors
 * into local [FlagStore] optimistically (or on success), and shows a balloon.
 */
object FlagCreator {

    fun create(
        project: Project,
        anchor: PsiAnchor,
        category: FlagCategory,
        note: String? = null,
    ) {
        val auth = AuthService.getInstance()
        if (!auth.isAuthenticated) {
            notifyBalloon(project, NotificationType.INFORMATION,
                "Sign in to RetroScope first.\nUse Tools → Sign in to RetroScope…")
            return
        }
        val settings = RetroSettings.getInstance()
        if (settings.teamId.isBlank()) {
            notifyBalloon(project, NotificationType.WARNING,
                "No team configured. Open Settings → Tools → RetroScope.")
            return
        }

        val sprintState = SprintState.getInstance(project)
        val sprint = sprintState.sprint
        if (sprint == null) {
            // Try to refresh once — user probably just signed in
            sprintState.refreshAsync()
            notifyBalloon(project, NotificationType.WARNING,
                "No active sprint for your team. Create one in the web dashboard.")
            return
        }

        val label = RetroIcons.shortLabel(category)
        val request = FlagCreateRequest(
            team_id = settings.teamId,
            sprint_id = sprint.id,
            category = category,
            label = label,
            note = note,
            psi_path = anchor.psiPath,
            file_path = anchor.filePath,
            git_blob_sha = anchor.gitBlobSha,
            line_start = anchor.lineStart,
            line_end = anchor.lineEnd,
        )

        ProgressManager.getInstance().run(object : Task.Backgroundable(
            project, "Flagging as ${RetroIcons.displayName(category)}", false
        ) {
            override fun run(indicator: ProgressIndicator) {
                try {
                    val created = BackendClient.getInstance().createFlag(request)
                    ApplicationManager.getApplication().invokeLater {
                        FlagStore.getInstance(project).upsert(created)
                        notifyBalloon(
                            project,
                            NotificationType.INFORMATION,
                            "Flagged ${anchor.filePath}:${anchor.lineStart} as $label"
                        )
                    }
                } catch (t: Throwable) {
                    RetroScopePlugin.LOG.warn("createFlag failed", t)
                    ApplicationManager.getApplication().invokeLater {
                        notifyBalloon(
                            project,
                            NotificationType.ERROR,
                            "Couldn't create flag: ${t.message}"
                        )
                    }
                }
            }
        })
    }

    private fun notifyBalloon(project: Project, type: NotificationType, text: String) {
        NotificationGroupManager.getInstance()
            .getNotificationGroup("RetroScope")
            .createNotification(text, type)
            .notify(project)
    }
}
