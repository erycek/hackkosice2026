package com.retroscope.actions

import com.intellij.openapi.actionSystem.AnAction
import com.intellij.openapi.actionSystem.AnActionEvent
import com.intellij.openapi.application.ApplicationManager
import com.retroscope.auth.AuthService
import com.retroscope.auth.DeviceFlowController
import com.retroscope.model.DeviceFlowStartResponse
import com.retroscope.ui.dialogs.DeviceFlowDialog

/**
 * Entry point for the Google OAuth2 Device Flow sign-in. Wired from:
 *  - Tools menu (ToolsMenu group, plugin.xml)
 *  - Tool window "Sign in" button
 *  - Notification balloon action when session is missing
 */
class SignInAction : AnAction() {

    override fun update(e: AnActionEvent) {
        e.presentation.isEnabled = !AuthService.getInstance().isAuthenticated
    }

    override fun actionPerformed(e: AnActionEvent) {
        val project = e.project
        val controller = DeviceFlowController(project)
        var dialog: DeviceFlowDialog? = null

        controller.run(object : DeviceFlowController.Callbacks {
            override fun onStarted(info: DeviceFlowStartResponse) {
                ApplicationManager.getApplication().invokeLater {
                    val d = DeviceFlowDialog(project, info.user_code, info.verification_uri)
                    dialog = d
                    // Non-modal: show() returns immediately; polling runs in the background task.
                    d.show()
                }
            }

            override fun onPolling(elapsedSeconds: Int) {
                ApplicationManager.getApplication().invokeLater {
                    dialog?.setStatus("Waiting for approval… (${elapsedSeconds}s)")
                }
            }

            override fun onApproved() {
                ApplicationManager.getApplication().invokeLater {
                    dialog?.closeApproved()
                }
            }

            override fun onError(message: String) {
                ApplicationManager.getApplication().invokeLater {
                    dialog?.closeError(message)
                }
            }

            override fun onCancelled() {
                ApplicationManager.getApplication().invokeLater {
                    dialog?.closeCancelled()
                }
            }
        })
    }
}
