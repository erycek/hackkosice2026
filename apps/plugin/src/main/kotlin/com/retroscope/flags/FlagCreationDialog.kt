package com.retroscope.flags

import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.editor.Caret
import com.intellij.openapi.editor.Editor
import com.intellij.openapi.project.Project
import com.intellij.openapi.ui.DialogWrapper
import com.intellij.psi.PsiDocumentManager
import com.intellij.psi.PsiFile
import com.intellij.ui.JBColor
import com.intellij.ui.components.JBLabel
import com.intellij.ui.components.JBScrollPane
import com.intellij.util.ui.JBFont
import com.intellij.util.ui.JBUI
import com.retroscope.model.FlagCategory
import com.retroscope.psi.PsiAnchor
import com.retroscope.psi.PsiAnchorFactory
import com.retroscope.state.VocabularyState
import com.retroscope.ui.RetroIcons
import java.awt.BorderLayout
import java.awt.Color
import java.awt.Component
import java.awt.Dimension
import java.awt.FlowLayout
import java.awt.Insets
import java.awt.event.KeyEvent
import javax.swing.AbstractAction
import javax.swing.BorderFactory
import javax.swing.Box
import javax.swing.BoxLayout
import javax.swing.ButtonGroup
import javax.swing.JComponent
import javax.swing.JPanel
import javax.swing.JRadioButton
import javax.swing.JTextArea
import javax.swing.JToggleButton
import javax.swing.KeyStroke
import javax.swing.SwingConstants

/**
 * Flag creation dialog — designed for speed of capture.
 *
 * UX principles:
 *
 *  1. **Note-first.** The textarea is the biggest thing in the dialog,
 *     auto-focused on open. The *why* matters more than the category; most
 *     flags need a note to be useful in the retro later.
 *
 *  2. **Context-honest scope labels.** Instead of "Enclosing function" we
 *     show the actual PSI element name ("Foo.bar() · function"), so the user
 *     sees exactly what they're flagging without having to translate.
 *
 *  3. **Keyboard-first.**  `Cmd+Enter` / `Ctrl+Enter` posts, `Esc` cancels,
 *     `Tab` walks through the controls in natural order.
 *
 *  4. **Progressive disclosure.** Scope defaults to the most specific
 *     structural anchor available (function → class → file → note-only);
 *     the user only has to change it if they want a different scope.
 *
 *  5. **Visual coherence.** Each category has a consistent accent color that
 *     appears on the chip and is the *only* thing that changes between
 *     selected/unselected — so the color is the semantic identity, not
 *     decoration.
 */
class FlagCreationDialog(
    private val project: Project,
    private val editor: Editor?,
    private val caret: Caret?,
    initialCategory: FlagCategory = FlagCategory.ATTENTION,
) : DialogWrapper(project, true) {

    enum class Scope { SELECTION, LINE, FUNCTION, CLASS_, FILE, NOTE_ONLY }

    private var selectedCategory: FlagCategory = initialCategory
    private var selectedScope: Scope = pickDefaultScope()

    private val noteArea = JTextArea().apply {
        lineWrap = true
        wrapStyleWord = true
        rows = 4
        font = JBFont.regular()
    }

    private val chipPanels = mutableMapOf<FlagCategory, CategoryChip>()
    private val scopeRadios = mutableMapOf<Scope, JRadioButton>()
    private val scopeGroup = ButtonGroup()

    init {
        title = "New flag"
        setOKButtonText("Post flag")
        setCancelButtonText("Cancel")
        isResizable = false
        init()
        pack()
    }

    /* ------ layout ------ */

    override fun createCenterPanel(): JComponent {
        val root = JPanel().apply {
            layout = BoxLayout(this, BoxLayout.Y_AXIS)
            border = JBUI.Borders.empty(18, 22, 6, 22)
            preferredSize = Dimension(520, 440)
        }

        // 0. Code context preview (if we have editor context)
        val contextLine = readContextLine()
        if (contextLine != null) {
            val contextPanel = JPanel(BorderLayout()).apply {
                alignmentX = Component.LEFT_ALIGNMENT
                background = JBColor(0xECEFF4, 0x1E1F22)
                isOpaque = true
                border = BorderFactory.createCompoundBorder(
                    JBUI.Borders.customLine(JBColor.border(), 1),
                    JBUI.Borders.empty(6, 10),
                )
                maximumSize = Dimension(Int.MAX_VALUE, 44)
            }
            contextPanel.add(JBLabel(contextLine).apply {
                font = java.awt.Font(java.awt.Font.MONOSPACED, java.awt.Font.PLAIN, 11)
                foreground = JBColor.foreground()
            }, BorderLayout.CENTER)
            root.add(contextPanel)
            root.add(Box.createVerticalStrut(14))
        }

        // 1. Note (primary action)
        root.add(sectionLabel("WHAT'S ON YOUR MIND?"))
        root.add(Box.createVerticalStrut(2))
        root.add(JBLabel("Describe what made this worth flagging (optional).").apply {
            font = JBFont.small()
            foreground = JBColor.GRAY
            alignmentX = Component.LEFT_ALIGNMENT
        })
        root.add(Box.createVerticalStrut(6))
        val noteScroll = JBScrollPane(noteArea).apply {
            alignmentX = Component.LEFT_ALIGNMENT
            preferredSize = Dimension(Int.MAX_VALUE, 100)
            maximumSize = Dimension(Int.MAX_VALUE, 100)
            border = BorderFactory.createCompoundBorder(
                JBUI.Borders.customLine(JBColor.border(), 1),
                JBUI.Borders.empty(2),
            )
        }
        root.add(noteScroll)

        // 2. Category chips
        root.add(Box.createVerticalStrut(18))
        root.add(sectionLabel("TYPE"))
        root.add(Box.createVerticalStrut(6))
        root.add(buildChipRow())

        // 3. Scope (only if we have editor context)
        root.add(Box.createVerticalStrut(18))
        root.add(sectionLabel("ATTACH TO"))
        root.add(Box.createVerticalStrut(6))
        root.add(buildScopeList())

        // 4. Keyboard hint
        root.add(Box.createVerticalStrut(16))
        root.add(shortcutHint())

        // Key bindings (root-scope Cmd/Ctrl+Enter to post)
        bindShortcuts(root)

        // Auto-focus the note area once the dialog is shown.
        ApplicationManager.getApplication().invokeLater { noteArea.requestFocusInWindow() }

        return JPanel(BorderLayout()).apply { add(root, BorderLayout.CENTER) }
    }

    private fun buildChipRow(): JPanel {
        val row = JPanel(FlowLayout(FlowLayout.LEFT, 8, 0)).apply {
            alignmentX = Component.LEFT_ALIGNMENT
            isOpaque = false
        }
        FlagCategory.values().forEachIndexed { i, cat ->
            val chip = CategoryChip(cat, selected = cat == selectedCategory) {
                selectedCategory = cat
                chipPanels.values.forEach { it.updateSelection(it.category == cat) }
            }
            chipPanels[cat] = chip
            // Tooltip hints at the 1-4 shortcut.
            chip.toolTipText = "${RetroIcons.displayName(cat)}  ·  press ${i + 1}"
            row.add(chip)
        }
        return row
    }

    private fun buildScopeList(): JPanel {
        val panel = JPanel().apply {
            layout = BoxLayout(this, BoxLayout.Y_AXIS)
            alignmentX = Component.LEFT_ALIGNMENT
            isOpaque = false
        }

        val options = if (editor != null) listOfNotNull(
            describeScope(Scope.SELECTION),   // only present when a selection exists
            describeScope(Scope.FUNCTION),
            describeScope(Scope.CLASS_),
            describeScope(Scope.LINE),
            describeScope(Scope.FILE),
            describeScope(Scope.NOTE_ONLY),
        ) else listOfNotNull(describeScope(Scope.NOTE_ONLY))

        // Ensure selectedScope is actually one of the available options.
        if (options.none { it.scope == selectedScope }) {
            selectedScope = options.firstOrNull()?.scope ?: Scope.NOTE_ONLY
        }

        options.forEach { desc ->
            val rb = JRadioButton(desc.primary).apply {
                isOpaque = false
                isSelected = (desc.scope == selectedScope)
                alignmentX = Component.LEFT_ALIGNMENT
                addActionListener { selectedScope = desc.scope }
            }
            val wrapper = JPanel(FlowLayout(FlowLayout.LEFT, 4, 0)).apply {
                alignmentX = Component.LEFT_ALIGNMENT
                isOpaque = false
            }
            wrapper.add(rb)
            if (desc.secondary != null) {
                wrapper.add(JBLabel(desc.secondary).apply {
                    font = JBFont.small()
                    foreground = JBColor.GRAY
                })
            }
            scopeRadios[desc.scope] = rb
            scopeGroup.add(rb)
            panel.add(wrapper)
        }
        return panel
    }

    private fun shortcutHint(): JPanel = JPanel(FlowLayout(FlowLayout.LEFT, 0, 0)).apply {
        alignmentX = Component.LEFT_ALIGNMENT
        isOpaque = false
        add(JBLabel("⌘↵ to post  ·  Esc to cancel  ·  1–4 to pick type").apply {
            font = JBFont.small()
            foreground = JBColor.GRAY
        })
    }

    private fun sectionLabel(text: String): JBLabel = JBLabel(text).apply {
        font = JBFont.small().asBold()
        foreground = JBColor.GRAY
        alignmentX = Component.LEFT_ALIGNMENT
    }

    /* ------ shortcuts ------ */

    private fun bindShortcuts(root: JComponent) {
        val im = root.getInputMap(JComponent.WHEN_IN_FOCUSED_WINDOW)
        val am = root.actionMap

        // Cmd+Enter / Ctrl+Enter → Post flag. (Enter alone stays inside the
        // textarea so users can write multi-line notes.)
        im.put(KeyStroke.getKeyStroke(KeyEvent.VK_ENTER, java.awt.event.InputEvent.META_DOWN_MASK), "post-flag")
        im.put(KeyStroke.getKeyStroke(KeyEvent.VK_ENTER, java.awt.event.InputEvent.CTRL_DOWN_MASK), "post-flag")
        am.put("post-flag", object : AbstractAction() {
            override fun actionPerformed(e: java.awt.event.ActionEvent) { doOKAction() }
        })

        // 1 / 2 / 3 / 4 → pick category. Only fires when focus is NOT inside
        // the note area (otherwise users can't type digits into their note).
        FlagCategory.values().forEachIndexed { i, cat ->
            val key = KeyStroke.getKeyStroke((KeyEvent.VK_1 + i).toChar())
            im.put(key, "pick-category-$i")
            am.put("pick-category-$i", object : AbstractAction() {
                override fun actionPerformed(e: java.awt.event.ActionEvent) {
                    if (noteArea.isFocusOwner) return
                    selectedCategory = cat
                    chipPanels.values.forEach { it.updateSelection(it.category == cat) }
                }
            })
        }
    }

    /* ------ scope resolution (honest labels) ------ */

    /** A scope radio entry with a human-readable primary + secondary label. */
    private data class ScopeDescriptor(
        val scope: Scope,
        val primary: String,
        val secondary: String?,
    )

    private fun describeScope(scope: Scope): ScopeDescriptor? {
        if (scope == Scope.NOTE_ONLY) return ScopeDescriptor(scope, "Note only", "no code link")
        val ed = editor ?: return null
        val c = caret ?: return null
        val file = psiFile() ?: return null
        return when (scope) {
            Scope.SELECTION -> {
                // Only show this option when there's an actual selection.
                val anchor = PsiAnchorFactory.forSelection(ed, c, project) ?: return null
                val range = if (anchor.lineStart == anchor.lineEnd)
                    "line ${anchor.lineStart}"
                else
                    "lines ${anchor.lineStart}–${anchor.lineEnd}"
                ScopeDescriptor(scope, "Selected code", "$range · ${file.name}")
            }
            Scope.FUNCTION -> {
                val anchor = PsiAnchorFactory.forEnclosingMethod(ed, c, project) ?: return null
                val name = anchor.psiPath?.substringAfterLast('.') ?: "(function)"
                ScopeDescriptor(scope, name, "function · line ${anchor.lineStart}")
            }
            Scope.CLASS_ -> {
                val anchor = PsiAnchorFactory.forEnclosingClass(ed, c, project) ?: return null
                val name = anchor.psiPath?.substringAfterLast('.') ?: "(class)"
                ScopeDescriptor(scope, name, "class")
            }
            Scope.LINE -> {
                val anchor = PsiAnchorFactory.forLine(ed, c, project) ?: return null
                ScopeDescriptor(scope, "Line ${anchor.lineStart}", file.name)
            }
            Scope.FILE -> ScopeDescriptor(scope, "Whole file", file.name)
            Scope.NOTE_ONLY -> null // handled above
        }
    }

    private fun psiFile(): PsiFile? {
        val ed = editor ?: return null
        return PsiDocumentManager.getInstance(project).getPsiFile(ed.document)
    }

    /** Read the current line from the editor for a context preview. */
    private fun readContextLine(): String? {
        val ed = editor ?: return null
        val c = caret ?: return null
        val line = c.logicalPosition.line
        if (line >= ed.document.lineCount) return null
        val start = ed.document.getLineStartOffset(line)
        val end = ed.document.getLineEndOffset(line)
        val text = ed.document.getText(com.intellij.openapi.util.TextRange(start, end)).trim()
        if (text.isBlank()) return null
        val lineNum = line + 1
        val truncated = if (text.length > 80) text.take(77) + "…" else text
        return "L$lineNum  $truncated"
    }

    /** Pick the most specific sensible scope as default. */
    private fun pickDefaultScope(): Scope {
        if (editor == null) return Scope.NOTE_ONLY
        // An explicit selection is the strongest signal of intent.
        if (describeScope(Scope.SELECTION) != null) return Scope.SELECTION
        if (describeScope(Scope.FUNCTION) != null) return Scope.FUNCTION
        if (describeScope(Scope.CLASS_) != null) return Scope.CLASS_
        return Scope.LINE
    }

    /* ------ submit ------ */

    private fun anchorFor(scope: Scope): PsiAnchor? = when (scope) {
        Scope.NOTE_ONLY -> PsiAnchorFactory.noCode()
        Scope.SELECTION -> editor?.let { PsiAnchorFactory.forSelection(it, caret!!, project) }
        Scope.LINE -> editor?.let { PsiAnchorFactory.forLine(it, caret!!, project) }
        Scope.FUNCTION -> editor?.let { PsiAnchorFactory.forEnclosingMethod(it, caret!!, project) }
        Scope.CLASS_ -> editor?.let { PsiAnchorFactory.forEnclosingClass(it, caret!!, project) }
        Scope.FILE -> editor?.let { PsiAnchorFactory.forFile(it, project) }
    }

    override fun doOKAction() {
        val anchor = anchorFor(selectedScope)
        if (anchor == null) {
            setErrorText("Could not compute a location for that scope.")
            return
        }
        val note = noteArea.text.trim().ifBlank { null }
        super.doOKAction()
        FlagCreator.create(project, anchor, selectedCategory, note)
    }

    /* ------ chip ------ */

    /**
     * A pill-shaped toggle. The category's accent color fills the chip when
     * selected and is a subtle bottom-line when not; this keeps the color as
     * the sole identity marker without making unselected chips feel flat.
     */
    private class CategoryChip(
        val category: FlagCategory,
        selected: Boolean,
        private val onClick: () -> Unit,
    ) : JToggleButton(VocabularyState.getInstance().labelFor(category), RetroIcons.forCategory(category)) {

        private val accent: Color = RetroIcons.colorFor(category)

        init {
            isSelected = selected
            isFocusPainted = false
            isContentAreaFilled = true
            margin = Insets(6, 14, 6, 14)
            horizontalAlignment = SwingConstants.CENTER
            applyStyle()
            addActionListener {
                if (!isSelected) isSelected = true  // toggle-off prevention
                onClick()
            }
        }

        fun updateSelection(s: Boolean) {
            isSelected = s
            applyStyle()
        }

        private fun applyStyle() {
            border = if (isSelected) {
                BorderFactory.createCompoundBorder(
                    BorderFactory.createLineBorder(accent, 2),
                    JBUI.Borders.empty(4, 8),
                )
            } else {
                BorderFactory.createCompoundBorder(
                    BorderFactory.createMatteBorder(0, 0, 2, 0, accent),
                    JBUI.Borders.empty(4, 8),
                )
            }
            font = if (isSelected) JBFont.regular().asBold() else JBFont.regular()
        }
    }

}
