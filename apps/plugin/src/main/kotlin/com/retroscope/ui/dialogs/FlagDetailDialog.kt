package com.retroscope.ui.dialogs

import com.intellij.openapi.fileEditor.FileDocumentManager
import com.intellij.openapi.fileEditor.OpenFileDescriptor
import com.intellij.openapi.project.Project
import com.intellij.openapi.ui.DialogWrapper
import com.intellij.openapi.vfs.LocalFileSystem
import com.intellij.ui.JBColor
import com.intellij.ui.components.JBLabel
import com.intellij.ui.components.JBScrollPane
import com.intellij.util.ui.JBFont
import com.intellij.util.ui.JBUI
import com.retroscope.model.Flag
import com.retroscope.ui.RetroIcons
import java.awt.BorderLayout
import java.awt.Component
import java.awt.Dimension
import java.awt.FlowLayout
import java.awt.Font
import javax.swing.BorderFactory
import javax.swing.Box
import javax.swing.BoxLayout
import javax.swing.JComponent
import javax.swing.JPanel
import javax.swing.JTextArea
import javax.swing.SwingConstants

/**
 * Modal shown when the user clicks a flag card in the tool window.
 *
 * Displays:
 *  - Category label + colored accent + timestamp
 *  - Full note text
 *  - Flagged code snippet with generous context (up to 60 lines, no cap at
 *    600 chars like the tool-window preview) — since we have screen space
 *    in a dialog
 *  - File path, line range, PSI path (the full metadata)
 *  - "Open in editor" button → navigates to file:line and closes the dialog
 *
 * The whole point is: if you wanted to "see what was flagged" without
 * context-switching to the editor, this dialog gives you that.
 */
class FlagDetailDialog(
    private val project: Project,
    private val flag: Flag,
) : DialogWrapper(project, true) {

    init {
        title = "Flag detail"
        isResizable = true
        setOKButtonText("Open in editor")
        setCancelButtonText("Close")
        init()
    }

    override fun createCenterPanel(): JComponent {
        val root = JPanel().apply {
            layout = BoxLayout(this, BoxLayout.Y_AXIS)
            border = JBUI.Borders.empty(16, 20)
            preferredSize = Dimension(720, 520)
        }

        // Category + time header
        val accent = RetroIcons.colorFor(flag.category)
        val header = JPanel(BorderLayout()).apply {
            alignmentX = Component.LEFT_ALIGNMENT
            isOpaque = false
            border = BorderFactory.createCompoundBorder(
                BorderFactory.createMatteBorder(0, 4, 0, 0, accent),
                JBUI.Borders.empty(4, 10),
            )
            maximumSize = Dimension(Int.MAX_VALUE, 36)
        }
        header.add(JBLabel(RetroIcons.shortLabel(flag.category), RetroIcons.forCategory(flag.category), SwingConstants.LEFT).apply {
            font = JBFont.h2().asBold()
        }, BorderLayout.WEST)
        header.add(JBLabel(fmtTime(flag.created_at)).apply {
            foreground = JBColor.GRAY
            font = JBFont.small()
        }, BorderLayout.EAST)
        root.add(header)

        // Note (if present)
        flag.note?.takeIf { it.isNotBlank() }?.let { note ->
            root.add(Box.createVerticalStrut(10))
            root.add(sectionLabel("NOTE"))
            root.add(Box.createVerticalStrut(2))
            val noteArea = JTextArea(note).apply {
                isEditable = false
                lineWrap = true
                wrapStyleWord = true
                background = JBColor(0xF5F7FA, 0x2B2D30)
                border = JBUI.Borders.empty(8, 10)
                font = JBFont.regular()
                alignmentX = Component.LEFT_ALIGNMENT
            }
            root.add(JBScrollPane(
                noteArea,
                JBScrollPane.VERTICAL_SCROLLBAR_AS_NEEDED,
                JBScrollPane.HORIZONTAL_SCROLLBAR_NEVER,
            ).apply {
                alignmentX = Component.LEFT_ALIGNMENT
                border = JBUI.Borders.customLine(JBColor.border(), 1)
                preferredSize = Dimension(Int.MAX_VALUE, 80)
                maximumSize = Dimension(Int.MAX_VALUE, 120)
            })
        }

        // Flagged code (if present)
        val snippet = readSnippet()
        if (snippet != null) {
            root.add(Box.createVerticalStrut(14))
            root.add(sectionLabel("FLAGGED CODE"))
            root.add(Box.createVerticalStrut(2))
            val codeArea = JTextArea(snippet).apply {
                isEditable = false
                font = Font(Font.MONOSPACED, Font.PLAIN, 12)
                background = JBColor(0xECEFF4, 0x1E1F22)
                foreground = JBColor.foreground()
                border = JBUI.Borders.empty(8, 10)
                tabSize = 2
                lineWrap = false
            }
            root.add(JBScrollPane(codeArea).apply {
                alignmentX = Component.LEFT_ALIGNMENT
                border = JBUI.Borders.customLine(JBColor.border(), 1)
            })
        }

        // Metadata row at the bottom
        val meta = buildMetaText()
        if (meta != null) {
            root.add(Box.createVerticalStrut(10))
            root.add(JPanel(FlowLayout(FlowLayout.LEFT, 0, 0)).apply {
                alignmentX = Component.LEFT_ALIGNMENT
                isOpaque = false
                add(JBLabel(meta).apply {
                    font = JBFont.small()
                    foreground = JBColor.GRAY
                })
            })
        }

        return JPanel(BorderLayout()).apply { add(root, BorderLayout.CENTER) }
    }

    override fun doOKAction() {
        super.doOKAction()
        navigateToFlag()
    }

    private fun navigateToFlag() {
        val path = flag.file_path?.takeIf { it.isNotBlank() } ?: return
        val basePath = project.basePath ?: return
        val full = if (path.startsWith("/")) path else "$basePath/$path"
        val vf = LocalFileSystem.getInstance().refreshAndFindFileByPath(full) ?: return
        val line = (flag.line_start ?: 1) - 1
        OpenFileDescriptor(project, vf, line.coerceAtLeast(0), 0).navigate(true)
    }

    /**
     * Read the flagged range from disk, with ±5 lines of context so the user
     * can see *around* the flag in the modal. Capped at 60 lines to keep the
     * dialog manageable for massive flagged ranges.
     */
    private fun readSnippet(): String? {
        val path = flag.file_path?.takeIf { it.isNotBlank() } ?: return null
        val lineStart = flag.line_start ?: return null
        val lineEnd = flag.line_end ?: lineStart
        val basePath = project.basePath ?: return null
        val full = if (path.startsWith("/")) path else "$basePath/$path"
        val vf = LocalFileSystem.getInstance().refreshAndFindFileByPath(full) ?: return null
        val doc = FileDocumentManager.getInstance().getDocument(vf) ?: return null
        val contextLines = 5
        val startIdx = (lineStart - 1 - contextLines).coerceAtLeast(0)
        val endIdx = (lineEnd - 1 + contextLines).coerceAtMost((doc.lineCount - 1).coerceAtLeast(0))
        if (endIdx < startIdx || doc.lineCount == 0) return null
        val maxLines = 60
        val actualEnd = (startIdx + maxLines - 1).coerceAtMost(endIdx)
        val startOffset = doc.getLineStartOffset(startIdx)
        val endOffset = doc.getLineEndOffset(actualEnd)
        val snippet = StringBuilder()
        val raw = doc.text.substring(startOffset, endOffset)
        // Prefix each line with its line number so the user can map back to
        // the file. Mark the flagged range with "▌" (left half block).
        raw.lines().forEachIndexed { i, line ->
            val lineNum = startIdx + i + 1
            val marker = if (lineNum in lineStart..lineEnd) "▌" else " "
            snippet.append(String.format("%s%4d  %s", marker, lineNum, line))
            snippet.append("\n")
        }
        return snippet.toString().trimEnd('\n')
    }

    private fun buildMetaText(): String? {
        val parts = mutableListOf<String>()
        val path = flag.file_path
        if (!path.isNullOrBlank()) {
            val lineSuffix = when {
                flag.line_start != null && flag.line_end != null && flag.line_end != flag.line_start ->
                    ":${flag.line_start}–${flag.line_end}"
                flag.line_start != null -> ":${flag.line_start}"
                else -> ""
            }
            parts += "$path$lineSuffix"
        }
        val psi = flag.psi_path
        if (!psi.isNullOrBlank()) parts += psi
        return if (parts.isEmpty()) null else parts.joinToString("   ·   ")
    }

    private fun sectionLabel(text: String): JBLabel = JBLabel(text).apply {
        font = JBFont.small().asBold()
        foreground = JBColor.GRAY
        alignmentX = Component.LEFT_ALIGNMENT
    }

    private fun fmtTime(iso: String): String {
        val then = runCatching { java.time.OffsetDateTime.parse(iso) }.getOrNull() ?: return iso
        val fmt = java.time.format.DateTimeFormatter.ofPattern("MMM d, HH:mm")
        return then.format(fmt)
    }
}
