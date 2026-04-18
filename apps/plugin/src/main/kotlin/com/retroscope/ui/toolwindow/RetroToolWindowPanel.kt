package com.retroscope.ui.toolwindow

import com.intellij.openapi.Disposable
import com.intellij.openapi.actionSystem.ActionManager
import com.intellij.openapi.actionSystem.ActionPlaces
import com.intellij.openapi.actionSystem.AnActionEvent
import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.fileEditor.OpenFileDescriptor
import com.intellij.openapi.project.Project
import com.intellij.openapi.vfs.LocalFileSystem
import com.intellij.ui.components.JBLabel
import com.intellij.ui.components.JBScrollPane
import com.intellij.ui.components.JBTextField
import com.intellij.ui.treeStructure.Tree
import com.intellij.util.ui.JBUI
import com.retroscope.auth.AuthService
import com.retroscope.model.Flag
import com.retroscope.model.FlagCategory
import com.retroscope.net.WsClient
import com.retroscope.state.FlagStore
import com.retroscope.state.SprintState
import com.retroscope.ui.RetroIcons
import java.awt.BorderLayout
import java.awt.Component
import java.awt.FlowLayout
import java.awt.event.MouseAdapter
import java.awt.event.MouseEvent
import javax.swing.BorderFactory
import javax.swing.Box
import javax.swing.BoxLayout
import javax.swing.JButton
import javax.swing.JComponent
import javax.swing.JPanel
import javax.swing.JToggleButton
import javax.swing.JTree
import javax.swing.event.DocumentEvent
import javax.swing.event.DocumentListener
import javax.swing.tree.DefaultMutableTreeNode
import javax.swing.tree.DefaultTreeCellRenderer
import javax.swing.tree.DefaultTreeModel
import javax.swing.tree.TreePath

/**
 * Full-featured tool window panel:
 *  - Header with sign-in / user label.
 *  - Filter bar: text search + 4 category chips.
 *  - Tree grouped by file → flag, with category icons.
 *  - Footer: WS status + current sprint name.
 */
class RetroToolWindowPanel(private val project: Project) : JPanel(BorderLayout()), Disposable {

    /* ------ state ------ */

    private val auth = AuthService.getInstance()
    private val ws = WsClient.getInstance()
    private val flagStore = FlagStore.getInstance(project)
    private val sprintState = SprintState.getInstance(project)

    /* ------ filter state ------ */
    private var textQuery: String = ""
    private val enabledCategories = FlagCategory.values().toMutableSet()

    /* ------ UI ------ */
    private val header = JPanel(FlowLayout(FlowLayout.LEFT, 8, 6))
    private val filterBar = JPanel(FlowLayout(FlowLayout.LEFT, 6, 4))
    private val searchField = JBTextField().apply {
        emptyText.text = "Filter flags…"
    }
    private val categoryToggles: Map<FlagCategory, JToggleButton> = FlagCategory.values().associateWith { cat ->
        JToggleButton(RetroIcons.shortLabel(cat), RetroIcons.forCategory(cat), true).apply {
            toolTipText = RetroIcons.displayName(cat)
            addActionListener {
                if (isSelected) enabledCategories.add(cat) else enabledCategories.remove(cat)
                rebuildTree()
            }
        }
    }
    private val rootNode = DefaultMutableTreeNode("Flags")
    private val treeModel = DefaultTreeModel(rootNode)
    private val tree = Tree(treeModel).apply {
        isRootVisible = false
        showsRootHandles = true
        cellRenderer = RetroTreeRenderer()
    }
    private val status = JBLabel("Disconnected")
    private val sprintLabel = JBLabel("No sprint")
    private val emptyState = JBLabel("Flags you or teammates raise in code will appear here.").apply {
        border = BorderFactory.createEmptyBorder(48, 16, 16, 16)
        foreground = java.awt.Color.GRAY
    }

    /* ------ listeners (stored so we can detach) ------ */
    private val authListener: () -> Unit = { ApplicationManager.getApplication().invokeLater { rebuildHeader() } }
    private val wsStateListener: (WsClient.State) -> Unit = { s ->
        ApplicationManager.getApplication().invokeLater {
            status.text = when (s) {
                WsClient.State.CONNECTED -> "Connected"
                WsClient.State.CONNECTING -> "Connecting…"
                WsClient.State.DISCONNECTED -> "Disconnected"
            }
        }
    }
    private val flagListener: () -> Unit = { ApplicationManager.getApplication().invokeLater { rebuildTree() } }
    private val sprintListener: () -> Unit = {
        ApplicationManager.getApplication().invokeLater {
            sprintLabel.text = sprintState.sprint?.name?.let { "Sprint: $it" } ?: "No sprint"
        }
    }

    init {
        border = JBUI.Borders.empty(8)

        searchField.document.addDocumentListener(object : DocumentListener {
            override fun insertUpdate(e: DocumentEvent) = refresh()
            override fun removeUpdate(e: DocumentEvent) = refresh()
            override fun changedUpdate(e: DocumentEvent) = refresh()
            private fun refresh() {
                textQuery = searchField.text.trim()
                rebuildTree()
            }
        })

        filterBar.add(searchField)
        filterBar.add(Box.createHorizontalStrut(12))
        categoryToggles.values.forEach { filterBar.add(it) }

        val top = JPanel(BorderLayout()).apply {
            add(header, BorderLayout.NORTH)
            add(filterBar, BorderLayout.SOUTH)
        }
        add(top, BorderLayout.NORTH)

        val centerCard = JPanel(BorderLayout())
        centerCard.add(JBScrollPane(tree), BorderLayout.CENTER)
        add(centerCard, BorderLayout.CENTER)

        val footer = JPanel(FlowLayout(FlowLayout.LEFT, 8, 4)).apply {
            add(JBLabel("WS:"))
            add(status)
            add(Box.createHorizontalStrut(16))
            add(sprintLabel)
        }
        add(footer, BorderLayout.SOUTH)

        tree.addMouseListener(object : MouseAdapter() {
            override fun mouseClicked(e: MouseEvent) {
                if (e.clickCount == 2) navigateToSelected()
            }
        })

        rebuildHeader()
        rebuildTree()

        auth.addListener(authListener)
        ws.addStateListener(wsStateListener)
        flagStore.addListener(flagListener)
        sprintState.addListener(sprintListener)

        if (auth.isAuthenticated) {
            ws.connect()
            sprintState.refreshAsync()
        }
    }

    /* ------ render ------ */

    private fun rebuildHeader() {
        header.removeAll()
        header.layout = BoxLayout(header, BoxLayout.X_AXIS)

        val user = auth.currentUser
        if (user == null) {
            header.add(JButton("Sign in to RetroScope").apply {
                addActionListener { triggerSignInAction() }
            })
        } else {
            header.add(JBLabel("Signed in as ${user.name ?: user.email}"))
            header.add(Box.createHorizontalStrut(12))
            header.add(JButton("Sign out").apply {
                isBorderPainted = false
                isContentAreaFilled = false
                isFocusPainted = false
                addActionListener {
                    auth.signOut()
                    ws.disconnect()
                }
            })
        }
        header.add(Box.createHorizontalGlue())
        header.add(JButton("Refresh").apply {
            addActionListener { sprintState.refreshAsync(); rebuildTree() }
        })
        header.revalidate()
        header.repaint()
    }

    private fun rebuildTree() {
        rootNode.removeAllChildren()
        val all = flagStore.snapshot()
        val q = textQuery.lowercase()
        val filtered = all.filter { f ->
            f.category in enabledCategories &&
                (q.isEmpty() || matchesQuery(f, q))
        }

        val byFile = filtered.groupBy { it.file_path ?: "(no file)" }
        byFile.toSortedMap().forEach { (file, flags) ->
            val fileNode = DefaultMutableTreeNode(FileNode(file, flags.size))
            flags.sortedBy { it.line_start ?: 0 }.forEach { f ->
                fileNode.add(DefaultMutableTreeNode(FlagNode(f)))
            }
            rootNode.add(fileNode)
        }

        treeModel.reload()
        for (i in 0 until tree.rowCount) tree.expandRow(i)

        val card = tree.parent?.parent as? JComponent ?: return
        if (filtered.isEmpty()) {
            card.removeAll(); card.add(emptyState, BorderLayout.CENTER)
        } else {
            card.removeAll(); card.add(JBScrollPane(tree), BorderLayout.CENTER)
        }
        card.revalidate(); card.repaint()
    }

    private fun matchesQuery(f: Flag, q: String): Boolean {
        return f.label.lowercase().contains(q) ||
            (f.note?.lowercase()?.contains(q) == true) ||
            (f.file_path?.lowercase()?.contains(q) == true) ||
            (f.psi_path?.lowercase()?.contains(q) == true)
    }

    private fun navigateToSelected() {
        val node = tree.selectionPath?.lastPathComponent as? DefaultMutableTreeNode ?: return
        val obj = node.userObject
        val flag = (obj as? FlagNode)?.flag ?: return
        val path = flag.file_path ?: return
        val basePath = project.basePath ?: return
        val full = if (path.startsWith("/")) path else "$basePath/$path"
        val vf = LocalFileSystem.getInstance().refreshAndFindFileByPath(full) ?: return
        val line = (flag.line_start ?: 1) - 1
        OpenFileDescriptor(project, vf, line.coerceAtLeast(0), 0).navigate(true)
    }

    private fun triggerSignInAction() {
        val action = ActionManager.getInstance().getAction("RetroScope.SignIn") ?: return
        val dataContext = com.intellij.openapi.actionSystem.impl.SimpleDataContext.getProjectContext(project)
        val event = AnActionEvent.createFromAnAction(
            action, null, ActionPlaces.TOOLWINDOW_CONTENT, dataContext
        )
        action.actionPerformed(event)
    }

    override fun dispose() {
        auth.removeListener(authListener)
        flagStore.removeListener(flagListener)
    }

    /* ------ data carriers ------ */

    private data class FileNode(val path: String, val count: Int) {
        override fun toString(): String = "$path  ($count)"
    }

    private data class FlagNode(val flag: Flag) {
        override fun toString(): String {
            val line = flag.line_start?.let { ":${it}" } ?: ""
            val note = flag.note?.takeIf { it.isNotBlank() }?.let { " — $it" } ?: ""
            return "${flag.label}$line$note"
        }
    }

    /* ------ renderer ------ */

    private class RetroTreeRenderer : DefaultTreeCellRenderer() {
        override fun getTreeCellRendererComponent(
            tree: JTree?,
            value: Any?,
            sel: Boolean,
            expanded: Boolean,
            leaf: Boolean,
            row: Int,
            hasFocus: Boolean,
        ): Component {
            super.getTreeCellRendererComponent(tree, value, sel, expanded, leaf, row, hasFocus)
            val obj = (value as? DefaultMutableTreeNode)?.userObject
            if (obj is FlagNode) {
                icon = RetroIcons.forCategory(obj.flag.category)
            }
            return this
        }
    }
}
