package com.retroscope.ui.dialogs

import com.intellij.openapi.ide.CopyPasteManager
import com.intellij.openapi.project.Project
import com.intellij.openapi.ui.DialogWrapper
import com.intellij.ui.components.JBLabel
import com.intellij.ui.dsl.builder.panel
import com.intellij.util.ui.JBFont
import java.awt.Cursor
import java.awt.datatransfer.StringSelection
import java.awt.event.MouseAdapter
import java.awt.event.MouseEvent
import javax.swing.JComponent

/**
 * Modal dialog shown during the device-flow sign-in. Displays the user_code large
 * enough to read across the room, plus a copy button and a live status line.
 *
 * The dialog closes itself when [closeApproved] / [closeError] / [closeCancelled]
 * is called from the [com.retroscope.auth.DeviceFlowController] callbacks.
 */
class DeviceFlowDialog(
    project: Project?,
    private val userCode: String,
    private val verificationUri: String,
) : DialogWrapper(project, true) {

    private val statusLabel = JBLabel("Waiting for approval…")

    init {
        title = "Sign in to RetroScope"
        setOKButtonText("Close")
        isModal = false
        init()
    }

    override fun createCenterPanel(): JComponent {
        val codeLabel = JBLabel(userCode).apply {
            font = JBFont.h0().asBold()
        }

        return panel {
            row {
                label("Open this URL in your browser and enter the code:")
            }
            row {
                val link = JBLabel("<html><a href=\"\">$verificationUri</a></html>").apply {
                    cursor = Cursor.getPredefinedCursor(Cursor.HAND_CURSOR)
                    addMouseListener(object : MouseAdapter() {
                        override fun mouseClicked(e: MouseEvent) {
                            com.intellij.ide.BrowserUtil.browse(verificationUri)
                        }
                    })
                }
                cell(link)
            }
            row {
                cell(codeLabel)
            }
            row {
                button("Copy code") {
                    CopyPasteManager.getInstance().setContents(StringSelection(userCode))
                }
            }
            row {
                cell(statusLabel)
            }
        }
    }

    fun setStatus(text: String) {
        statusLabel.text = text
    }

    fun closeApproved() {
        setStatus("Approved — signed in.")
        close(OK_EXIT_CODE)
    }

    fun closeError(message: String) {
        setStatus("Error: $message")
    }

    fun closeCancelled() {
        setStatus("Cancelled.")
        close(CANCEL_EXIT_CODE)
    }
}
