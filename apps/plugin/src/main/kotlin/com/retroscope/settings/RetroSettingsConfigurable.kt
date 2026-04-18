package com.retroscope.settings

import com.intellij.ide.BrowserUtil
import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.options.Configurable
import com.intellij.openapi.ui.Messages
import com.intellij.ui.components.JBCheckBox
import com.intellij.ui.components.JBTextField
import com.intellij.ui.dsl.builder.Align
import com.intellij.ui.dsl.builder.panel
import com.intellij.openapi.actionSystem.ActionManager
import com.intellij.openapi.actionSystem.AnActionEvent
import com.intellij.openapi.actionSystem.DataContext
import com.intellij.openapi.actionSystem.ActionUiKind
import com.retroscope.auth.AuthService
import com.retroscope.net.BackendClient
import javax.swing.JComboBox
import javax.swing.JComponent

class RetroSettingsConfigurable : Configurable {

    private val backendUrlField = JBTextField()
    private val teamIdField = JBTextField()

    private val vocabCombo = JComboBox(arrayOf("work-reflection", "feeling-based", "minimal", "custom"))

    private val inlayHintsToggle = JBCheckBox("Show inlay hints in the editor")
    private val gutterIconsToggle = JBCheckBox("Show gutter icons for flagged code")
    private val hotspotInspectionToggle = JBCheckBox("Warn when editing chronic hotspots")
    private val buildPromptsToggle = JBCheckBox("Offer to flag after build failures")
    private val commitPromptsToggle = JBCheckBox("Offer to flag after commits")

    private var rootPanel: JComponent? = null

    override fun getDisplayName(): String = "RetroScope"

    override fun createComponent(): JComponent {
        val s = RetroSettings.getInstance()
        backendUrlField.text = s.backendUrl
        teamIdField.text = s.teamId
        vocabCombo.selectedItem = s.vocabularyMode
        inlayHintsToggle.isSelected = s.showInlayHints
        gutterIconsToggle.isSelected = s.showGutterIcons
        hotspotInspectionToggle.isSelected = s.enableHotspotInspection
        buildPromptsToggle.isSelected = s.enableBuildPrompts
        commitPromptsToggle.isSelected = s.enableCommitPrompts

        val ui = panel {
            group("Connection") {
                row("Backend URL:") { cell(backendUrlField).align(Align.FILL) }
                row("Team ID:") { cell(teamIdField).align(Align.FILL) }
                row {
                    button("Test connection") {
                        ApplicationManager.getApplication().executeOnPooledThread {
                            val ok = BackendClient.getInstance().healthCheck()
                            ApplicationManager.getApplication().invokeLater {
                                Messages.showInfoMessage(
                                    if (ok) "Backend reachable." else "Could not reach backend.",
                                    "RetroScope",
                                )
                            }
                        }
                    }
                    button("Open web dashboard") {
                        BrowserUtil.browse(s.backendUrl.replace(":3001", ":5173"))
                    }
                }
                row {
                    val authed = AuthService.getInstance().isAuthenticated
                    button(if (authed) "Sign out" else "Sign in…") {
                        if (authed) {
                            AuthService.getInstance().signOut()
                            Messages.showInfoMessage("Signed out of RetroScope.", "RetroScope")
                        } else {
                            // Delegate to the registered SignInAction so we share one code path.
                            val action = ActionManager.getInstance().getAction("RetroScope.SignIn")
                            if (action != null) {
                                val event = AnActionEvent.createEvent(
                                    action,
                                    DataContext.EMPTY_CONTEXT,
                                    null,
                                    "RetroScopeSettings",
                                    ActionUiKind.NONE,
                                    null,
                                )
                                action.actionPerformed(event)
                            }
                        }
                    }
                }
            }

            group("Vocabulary") {
                row("Flag vocabulary:") { cell(vocabCombo) }
                row { comment("Teams choose a flag vocabulary; all four map to the same 4 universal categories.") }
            }

            group("Editor integration") {
                row { cell(inlayHintsToggle) }
                row { cell(gutterIconsToggle) }
                row { cell(hotspotInspectionToggle) }
            }

            group("Prompts") {
                row { cell(buildPromptsToggle) }
                row { cell(commitPromptsToggle) }
            }
        }
        rootPanel = ui
        return ui
    }

    override fun isModified(): Boolean {
        val s = RetroSettings.getInstance()
        return backendUrlField.text != s.backendUrl ||
            teamIdField.text != s.teamId ||
            (vocabCombo.selectedItem as? String) != s.vocabularyMode ||
            inlayHintsToggle.isSelected != s.showInlayHints ||
            gutterIconsToggle.isSelected != s.showGutterIcons ||
            hotspotInspectionToggle.isSelected != s.enableHotspotInspection ||
            buildPromptsToggle.isSelected != s.enableBuildPrompts ||
            commitPromptsToggle.isSelected != s.enableCommitPrompts
    }

    override fun apply() {
        val s = RetroSettings.getInstance()
        s.backendUrl = backendUrlField.text.trim().trimEnd('/')
        s.teamId = teamIdField.text.trim()
        s.vocabularyMode = (vocabCombo.selectedItem as? String) ?: "work-reflection"
        s.showInlayHints = inlayHintsToggle.isSelected
        s.showGutterIcons = gutterIconsToggle.isSelected
        s.enableHotspotInspection = hotspotInspectionToggle.isSelected
        s.enableBuildPrompts = buildPromptsToggle.isSelected
        s.enableCommitPrompts = commitPromptsToggle.isSelected
    }

    override fun reset() {
        val s = RetroSettings.getInstance()
        backendUrlField.text = s.backendUrl
        teamIdField.text = s.teamId
        vocabCombo.selectedItem = s.vocabularyMode
        inlayHintsToggle.isSelected = s.showInlayHints
        gutterIconsToggle.isSelected = s.showGutterIcons
        hotspotInspectionToggle.isSelected = s.enableHotspotInspection
        buildPromptsToggle.isSelected = s.enableBuildPrompts
        commitPromptsToggle.isSelected = s.enableCommitPrompts
    }

    override fun disposeUIResources() {
        rootPanel = null
    }
}
