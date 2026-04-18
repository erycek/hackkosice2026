package com.retroscope.ui.dialogs

import com.intellij.icons.AllIcons
import com.intellij.openapi.ide.CopyPasteManager
import com.intellij.openapi.project.Project
import com.intellij.openapi.ui.DialogWrapper
import com.intellij.ui.JBColor
import com.intellij.ui.components.JBLabel
import com.intellij.util.ui.JBFont
import com.intellij.util.ui.JBUI
import java.awt.BorderLayout
import java.awt.Component
import java.awt.Cursor
import java.awt.Dimension
import java.awt.FlowLayout
import java.awt.datatransfer.StringSelection
import java.awt.event.MouseAdapter
import java.awt.event.MouseEvent
import javax.swing.BorderFactory
import javax.swing.Box
import javax.swing.BoxLayout
import javax.swing.JButton
import javax.swing.JComponent
import javax.swing.JPanel
import javax.swing.SwingConstants
import javax.swing.Timer

/**
 * Non-modal sign-in dialog for the OAuth2 Device Flow.
 *
 *  Layout (top → bottom, centered):
 *   1. Header icon + title
 *   2. Large user_code (monospace, letter-spaced, copy-on-click)
 *   3. Verification URL (clickable, opens browser)
 *   4. Elapsed-time status with animated dots / state colors
 *   5. Action buttons (Copy code, Open in browser)
 *
 *  State transitions:
 *   - waiting: gray icon, "Waiting for approval…"
 *   - approved: green check, "Signed in!" — auto-closes after 900 ms
 *   - error: red warning, message text, Close button becomes prominent
 */
class DeviceFlowDialog(
    project: Project?,
    private val userCode: String,
    private val verificationUri: String,
) : DialogWrapper(project, true) {

    private val statusIcon = JBLabel(AllIcons.Process.Step_1).apply {
        alignmentX = Component.CENTER_ALIGNMENT
    }
    private val statusLabel = JBLabel("Waiting for approval…").apply {
        foreground = JBColor.GRAY
        alignmentX = Component.CENTER_ALIGNMENT
        horizontalAlignment = SwingConstants.CENTER
    }

    init {
        title = "Sign in to RetroScope"
        setOKButtonText("Close")
        isResizable = false
        isModal = false
        init()
        // Pre-copy the code so the user only has to paste in the browser.
        CopyPasteManager.getInstance().setContents(StringSelection(userCode))
        statusLabel.text = "Code copied — paste it in your browser to approve."
    }

    override fun createCenterPanel(): JComponent {
        val root = JPanel().apply {
            layout = BoxLayout(this, BoxLayout.Y_AXIS)
            border = JBUI.Borders.empty(24, 32)
            preferredSize = Dimension(440, 340)
        }

        val headerIcon = JBLabel(AllIcons.General.User).apply {
            alignmentX = Component.CENTER_ALIGNMENT
        }
        val title = JBLabel("Sign in to RetroScope").apply {
            font = JBFont.h1().asBold()
            alignmentX = Component.CENTER_ALIGNMENT
            horizontalAlignment = SwingConstants.CENTER
        }
        val subtitle = JBLabel("Authorize RetroScope in your browser").apply {
            foreground = JBColor.GRAY
            alignmentX = Component.CENTER_ALIGNMENT
            horizontalAlignment = SwingConstants.CENTER
        }

        // Large code
        val codeLabel = JBLabel(userCode.formatCode()).apply {
            font = JBFont.h0().asBold().deriveFont(32f)
            alignmentX = Component.CENTER_ALIGNMENT
            horizontalAlignment = SwingConstants.CENTER
            toolTipText = "Click to copy"
            cursor = Cursor.getPredefinedCursor(Cursor.HAND_CURSOR)
            border = BorderFactory.createCompoundBorder(
                JBUI.Borders.customLine(JBColor.border(), 1),
                JBUI.Borders.empty(12, 24),
            )
            addMouseListener(object : MouseAdapter() {
                override fun mouseClicked(e: MouseEvent) {
                    CopyPasteManager.getInstance().setContents(StringSelection(userCode))
                }
            })
        }

        // Verification URL (clickable)
        val urlLabel = JBLabel(
            "<html><a href=''>${verificationUri}</a></html>"
        ).apply {
            alignmentX = Component.CENTER_ALIGNMENT
            horizontalAlignment = SwingConstants.CENTER
            cursor = Cursor.getPredefinedCursor(Cursor.HAND_CURSOR)
            addMouseListener(object : MouseAdapter() {
                override fun mouseClicked(e: MouseEvent) {
                    com.intellij.ide.BrowserUtil.browse(verificationUri)
                }
            })
        }

        // Status row
        val statusRow = JPanel(FlowLayout(FlowLayout.CENTER, 8, 0)).apply {
            alignmentX = Component.CENTER_ALIGNMENT
            isOpaque = false
        }
        statusRow.add(statusIcon)
        statusRow.add(statusLabel)

        // Action buttons
        val copyBtn = JButton("Copy code", AllIcons.Actions.Copy).apply {
            addActionListener {
                CopyPasteManager.getInstance().setContents(StringSelection(userCode))
            }
        }
        val browseBtn = JButton("Open in browser", AllIcons.General.Web).apply {
            addActionListener {
                com.intellij.ide.BrowserUtil.browse(verificationUri)
            }
        }
        val buttonRow = JPanel(FlowLayout(FlowLayout.CENTER, 8, 0)).apply {
            alignmentX = Component.CENTER_ALIGNMENT
            isOpaque = false
        }
        buttonRow.add(copyBtn)
        buttonRow.add(browseBtn)

        val stepHint = JBLabel(
            "<html><div style='text-align:center;color:#808080;'>" +
                "1. Your browser should open automatically.<br/>" +
                "2. Sign in with Google and confirm the code above.</div></html>"
        ).apply {
            font = JBFont.small()
            alignmentX = Component.CENTER_ALIGNMENT
            horizontalAlignment = SwingConstants.CENTER
        }

        root.add(headerIcon)
        root.add(Box.createVerticalStrut(10))
        root.add(title)
        root.add(Box.createVerticalStrut(4))
        root.add(subtitle)
        root.add(Box.createVerticalStrut(22))
        root.add(codeLabel)
        root.add(Box.createVerticalStrut(10))
        root.add(urlLabel)
        root.add(Box.createVerticalStrut(18))
        root.add(buttonRow)
        root.add(Box.createVerticalStrut(14))
        root.add(stepHint)
        root.add(Box.createVerticalStrut(8))
        root.add(statusRow)

        return JPanel(BorderLayout()).apply {
            add(root, BorderLayout.CENTER)
        }
    }

    fun setStatus(text: String) {
        statusLabel.text = text
        statusLabel.foreground = JBColor.GRAY
        statusIcon.icon = AllIcons.Process.Step_1
    }

    fun closeApproved() {
        statusIcon.icon = AllIcons.General.InspectionsOK
        statusLabel.text = "Signed in — you can close this."
        statusLabel.foreground = JBColor(0x2E7D32, 0x7FCB7F)
        // Give the user ~900 ms to see the success state before auto-dismissing.
        val timer = Timer(900) { close(OK_EXIT_CODE) }
        timer.isRepeats = false
        timer.start()
    }

    fun closeError(message: String) {
        statusIcon.icon = AllIcons.General.Error
        statusLabel.text = message
        statusLabel.foreground = JBColor(0xC62828, 0xE06666)
    }

    fun closeCancelled() {
        statusIcon.icon = AllIcons.Actions.Cancel
        statusLabel.text = "Cancelled."
        statusLabel.foreground = JBColor.GRAY
        close(CANCEL_EXIT_CODE)
    }

    /** Insert a hyphen between halves for readability: ABCD1234 → ABCD-1234. */
    private fun String.formatCode(): String =
        if (length in 6..10) {
            val mid = length / 2
            substring(0, mid) + "-" + substring(mid)
        } else this
}
