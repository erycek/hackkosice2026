package com.retroscope.actions

import com.intellij.openapi.actionSystem.ActionUpdateThread
import com.intellij.openapi.actionSystem.AnAction
import com.intellij.openapi.actionSystem.AnActionEvent
import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.project.Project
import com.intellij.openapi.ui.DialogWrapper
import com.intellij.openapi.ui.Messages
import com.intellij.ui.components.JBLabel
import com.intellij.ui.components.JBScrollPane
import com.intellij.ui.components.JBTextArea
import com.retroscope.auth.AuthService
import com.retroscope.model.DailyReportCreateRequest
import com.retroscope.net.BackendClient
import com.retroscope.settings.RetroSettings
import com.retroscope.state.SprintState
import java.awt.Dimension
import java.awt.GridBagConstraints
import java.awt.GridBagLayout
import java.awt.Insets
import javax.swing.JComponent
import javax.swing.JPanel

/**
 * F-daily: Opens the "Post Daily Report" dialog so a developer can submit
 * their standup update (completed / planned / blockers) without leaving the IDE.
 * The report is sent to the backend and broadcast in real-time to the web dashboard.
 *
 * Available from: Tools menu → "Post Daily Report…"
 */
class SubmitDailyReportAction : AnAction() {

    override fun getActionUpdateThread(): ActionUpdateThread = ActionUpdateThread.BGT

    override fun update(e: AnActionEvent) {
        e.presentation.isEnabledAndVisible =
            AuthService.getInstance().isAuthenticated &&
            RetroSettings.getInstance().teamId.isNotBlank()
    }

    override fun actionPerformed(e: AnActionEvent) {
        val project = e.project ?: return
        val dialog = DailyReportDialog(project)
        if (!dialog.showAndGet()) return // user cancelled

        val teamId = RetroSettings.getInstance().teamId
        if (teamId.isBlank()) {
            Messages.showErrorDialog(project, "No team configured. Set your team in RetroScope Settings.", "RetroScope")
            return
        }
        val completed = dialog.completed.trim()
        if (completed.isEmpty()) return

        val sprint = SprintState.getInstance(project).sprint
        val request = DailyReportCreateRequest(
            team_id = teamId,
            sprint_id = sprint?.id,
            completed = completed,
            planned = dialog.planned.trim().ifEmpty { null },
            blockers = dialog.blockers.trim().ifEmpty { null },
        )

        ApplicationManager.getApplication().executeOnPooledThread {
            try {
                BackendClient.getInstance().submitDailyReport(request)
                ApplicationManager.getApplication().invokeLater {
                    Messages.showInfoMessage(
                        project,
                        "Your daily report is now visible on the team dashboard.",
                        "Report posted!",
                    )
                }
            } catch (t: Throwable) {
                ApplicationManager.getApplication().invokeLater {
                    Messages.showErrorDialog(
                        project,
                        "Failed to submit: ${t.message}",
                        "RetroScope",
                    )
                }
            }
        }
    }
}

// ---------------------------------------------------------------------------
// Dialog
// ---------------------------------------------------------------------------

private class DailyReportDialog(project: Project) : DialogWrapper(project, true) {

    private val completedArea = JBTextArea(4, 50).apply {
        lineWrap = true
        wrapStyleWord = true
        emptyText.text = "What did you complete today?"
    }
    private val plannedArea = JBTextArea(3, 50).apply {
        lineWrap = true
        wrapStyleWord = true
        emptyText.text = "What do you plan to work on next? (optional)"
    }
    private val blockersArea = JBTextArea(2, 50).apply {
        lineWrap = true
        wrapStyleWord = true
        emptyText.text = "Any blockers? (optional)"
    }

    val completed: String get() = completedArea.text
    val planned: String get() = plannedArea.text
    val blockers: String get() = blockersArea.text

    init {
        title = "Post Daily Report"
        init()
    }

    override fun createCenterPanel(): JComponent {
        val panel = JPanel(GridBagLayout())
        val gbc = GridBagConstraints().apply {
            fill = GridBagConstraints.HORIZONTAL
            insets = Insets(4, 0, 4, 0)
            gridx = 0; weightx = 1.0
        }

        fun scrollWrap(area: JBTextArea): JBScrollPane =
            JBScrollPane(area).also { it.preferredSize = Dimension(480, area.preferredScrollableViewportSize.height) }

        gbc.gridy = 0
        panel.add(JBLabel("✅ What did you complete?"), gbc)
        gbc.gridy = 1
        panel.add(scrollWrap(completedArea), gbc)

        gbc.gridy = 2
        panel.add(JBLabel("🔜 What's next? (optional)"), gbc)
        gbc.gridy = 3
        panel.add(scrollWrap(plannedArea), gbc)

        gbc.gridy = 4
        panel.add(JBLabel("🚧 Any blockers? (optional)"), gbc)
        gbc.gridy = 5
        panel.add(scrollWrap(blockersArea), gbc)

        return panel
    }

    override fun doOKAction() {
        if (completedArea.text.isBlank()) {
            Messages.showWarningDialog(
                contentPane,
                "Please describe what you completed.",
                "Required field",
            )
            return
        }
        super.doOKAction()
    }

    override fun getPreferredFocusedComponent(): JComponent = completedArea
}
