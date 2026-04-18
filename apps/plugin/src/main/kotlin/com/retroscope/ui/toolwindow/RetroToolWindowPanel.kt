package com.retroscope.ui.toolwindow

import com.intellij.icons.AllIcons
import com.intellij.openapi.Disposable
import com.intellij.openapi.actionSystem.ActionManager
import com.intellij.openapi.actionSystem.ActionPlaces
import com.intellij.openapi.actionSystem.AnActionEvent
import com.intellij.openapi.actionSystem.impl.SimpleDataContext
import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.fileEditor.OpenFileDescriptor
import com.intellij.openapi.project.Project
import com.intellij.openapi.vfs.LocalFileSystem
import com.intellij.ui.JBColor
import com.intellij.ui.components.JBLabel
import com.intellij.ui.components.JBScrollPane
import com.intellij.ui.components.JBTextField
import com.intellij.ui.treeStructure.Tree
import com.intellij.util.ui.JBFont
import com.intellij.util.ui.JBUI
import com.retroscope.auth.AuthService
import com.retroscope.model.Flag
import com.retroscope.model.FlagCategory
import com.retroscope.net.WsClient
import com.retroscope.settings.RetroSettings
import com.retroscope.state.FlagStore
import com.retroscope.state.SprintState
import com.retroscope.ui.RetroIcons
import java.awt.BorderLayout
import java.awt.CardLayout
import java.awt.Component
import java.awt.Dimension
import java.awt.FlowLayout
import java.awt.GridBagConstraints
import java.awt.GridBagLayout
import java.awt.Insets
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
import javax.swing.SwingConstants
import javax.swing.event.DocumentEvent
import javax.swing.event.DocumentListener
import javax.swing.tree.DefaultMutableTreeNode
import javax.swing.tree.DefaultTreeCellRenderer
import javax.swing.tree.DefaultTreeModel

/**
 * Tool window panel with three states managed by a CardLayout:
 *  - "signin"  — user not signed in; shows welcome card + single CTA.
 *  - "team"    — signed in but no team configured; shows team-id input.
 *  - "main"    — fully set up; shows filter bar, flag tree, footer.
 *
 * UX principle: gate the full UI behind a clean sign-in step. Don't show
 * dozens of buttons, search fields, and filters to someone who hasn't
 * authenticated yet.
 */
class RetroToolWindowPanel(private val project: Project) : JPanel(BorderLayout()), Disposable {

    /* ---------- services ---------- */
    private val auth = AuthService.getInstance()
    private val ws = WsClient.getInstance()
    private val flagStore = FlagStore.getInstance(project)
    private val sprintState = SprintState.getInstance(project)
    private val settings = RetroSettings.getInstance()

    /* ---------- filter state ---------- */
    private var textQuery: String = ""
    private val enabledCategories = FlagCategory.values().toMutableSet()

    /* ---------- card layout ---------- */
    private val cards = CardLayout()
    private val cardHost = JPanel(cards)

    /* ---------- shared widgets used by multiple cards ----------
     * IMPORTANT: any widget referenced from buildSignedInHeader() /
     * buildTeamPanel() / buildMainPanel() MUST be declared BEFORE the
     * panel that uses it. Kotlin property initialization is top-to-bottom.
     */
    private val userBadge = JBLabel()
    private val wsStatus = JBLabel("Disconnected").apply {
        foreground = JBColor.GRAY
        font = JBFont.small()
    }
    private val sprintLabel = JBLabel("No sprint").apply {
        foreground = JBColor.GRAY
        font = JBFont.small()
    }
    private val searchField = JBTextField().apply {
        emptyText.text = "Search flags…"
    }
    private val categoryToggles: Map<FlagCategory, JToggleButton> =
        FlagCategory.values().associateWith { cat ->
            JToggleButton(RetroIcons.forCategory(cat)).apply {
                isSelected = true
                text = RetroIcons.shortLabel(cat)
                toolTipText = RetroIcons.displayName(cat)
                margin = Insets(2, 6, 2, 6)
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
        border = JBUI.Borders.empty(2, 4)
    }
    private val treeScroll = JBScrollPane(tree).apply {
        border = JBUI.Borders.customLine(JBColor.border(), 1, 0, 0, 0)
    }
    private val centerCard = JPanel(BorderLayout())
    private val emptyState = buildEmptyState()
    private val teamIdField = JBTextField().apply {
        columns = 24
        toolTipText = "Paste the team ID from the web dashboard"
    }

    /* ---------- cards (built AFTER all widgets above) ---------- */
    private val signInPanel = buildSignInPanel()
    private val teamPanel = buildTeamPanel()
    private val mainPanel = buildMainPanel()

    /* ---------- listeners ---------- */
    private val authListener: () -> Unit = {
        ApplicationManager.getApplication().invokeLater { onAuthChanged() }
    }
    private val wsStateListener: (WsClient.State) -> Unit = { s ->
        ApplicationManager.getApplication().invokeLater {
            wsStatus.text = when (s) {
                WsClient.State.CONNECTED -> "Connected"
                WsClient.State.CONNECTING -> "Connecting…"
                WsClient.State.DISCONNECTED -> "Disconnected"
            }
            wsStatus.foreground = when (s) {
                WsClient.State.CONNECTED -> JBColor(0x2E7D32, 0x7FCB7F)
                WsClient.State.CONNECTING -> JBColor.GRAY
                WsClient.State.DISCONNECTED -> JBColor(0xC62828, 0xE06666)
            }
        }
    }
    private val flagListener: () -> Unit = {
        ApplicationManager.getApplication().invokeLater { rebuildTree() }
    }
    private val sprintListener: () -> Unit = {
        ApplicationManager.getApplication().invokeLater {
            sprintLabel.text = sprintState.sprint?.name?.let { "Sprint: $it" } ?: "No active sprint"
        }
    }

    init {
        border = JBUI.Borders.empty()
        cardHost.add(signInPanel, CARD_SIGNIN)
        cardHost.add(teamPanel, CARD_TEAM)
        cardHost.add(mainPanel, CARD_MAIN)
        add(cardHost, BorderLayout.CENTER)

        tree.addMouseListener(object : MouseAdapter() {
            override fun mouseClicked(e: MouseEvent) {
                if (e.clickCount == 2) navigateToSelected()
            }
        })

        searchField.document.addDocumentListener(object : DocumentListener {
            override fun insertUpdate(e: DocumentEvent) = refresh()
            override fun removeUpdate(e: DocumentEvent) = refresh()
            override fun changedUpdate(e: DocumentEvent) = refresh()
            private fun refresh() {
                textQuery = searchField.text.trim()
                rebuildTree()
            }
        })

        auth.addListener(authListener)
        ws.addStateListener(wsStateListener)
        flagStore.addListener(flagListener)
        sprintState.addListener(sprintListener)

        onAuthChanged()
    }

    /* ---------- state transitions ---------- */

    private fun onAuthChanged() {
        when {
            !auth.isAuthenticated -> cards.show(cardHost, CARD_SIGNIN)
            settings.teamId.isBlank() -> {
                teamIdField.text = settings.teamId
                cards.show(cardHost, CARD_TEAM)
            }
            else -> {
                renderUserBadge()
                cards.show(cardHost, CARD_MAIN)
                ws.connect()
                sprintState.refreshAsync()
                rebuildTree()
            }
        }
    }

    private fun renderUserBadge() {
        val user = auth.currentUser
        userBadge.text = if (user == null) "" else "Signed in as ${user.name ?: user.email}"
    }

    /* ---------- card builders ---------- */

    private fun buildSignInPanel(): JPanel {
        val root = JPanel(GridBagLayout())
        root.border = JBUI.Borders.empty(24, 32)

        val card = JPanel()
        card.layout = BoxLayout(card, BoxLayout.Y_AXIS)
        card.border = BorderFactory.createCompoundBorder(
            JBUI.Borders.customLine(JBColor.border(), 1),
            JBUI.Borders.empty(28, 24),
        )
        card.background = JBColor.background()

        val icon = JBLabel(AllIcons.General.User).apply {
            alignmentX = Component.CENTER_ALIGNMENT
        }
        val title = JBLabel("Welcome to RetroScope").apply {
            font = JBFont.h1().asBold()
            alignmentX = Component.CENTER_ALIGNMENT
            horizontalAlignment = SwingConstants.CENTER
        }
        val subtitle = JBLabel(
            "<html><div style='text-align:center;'>Flag friction, wins, and questions in<br/>" +
                "your code. See them live during the retro.</div></html>"
        ).apply {
            foreground = JBColor.GRAY
            alignmentX = Component.CENTER_ALIGNMENT
            horizontalAlignment = SwingConstants.CENTER
        }
        val signInBtn = JButton("Sign in with Google").apply {
            alignmentX = Component.CENTER_ALIGNMENT
            preferredSize = Dimension(220, 32)
            maximumSize = Dimension(260, 36)
            addActionListener { triggerSignInAction() }
        }
        val tip = JBLabel("You'll be taken to your browser for Google OAuth.").apply {
            foreground = JBColor.GRAY
            font = JBFont.small()
            alignmentX = Component.CENTER_ALIGNMENT
            horizontalAlignment = SwingConstants.CENTER
        }

        card.add(icon)
        card.add(Box.createVerticalStrut(12))
        card.add(title)
        card.add(Box.createVerticalStrut(6))
        card.add(subtitle)
        card.add(Box.createVerticalStrut(18))
        card.add(signInBtn)
        card.add(Box.createVerticalStrut(10))
        card.add(tip)

        val gbc = GridBagConstraints().apply {
            gridx = 0; gridy = 0
            weightx = 1.0; weighty = 1.0
            fill = GridBagConstraints.NONE
            anchor = GridBagConstraints.CENTER
        }
        root.add(card, gbc)
        return root
    }

    private fun buildTeamPanel(): JPanel {
        val root = JPanel(BorderLayout())
        root.border = JBUI.Borders.empty()

        val top = buildSignedInHeader(showSettings = false, showRefresh = false)
        root.add(top, BorderLayout.NORTH)

        val center = JPanel(GridBagLayout())
        val card = JPanel().apply {
            layout = BoxLayout(this, BoxLayout.Y_AXIS)
            border = BorderFactory.createCompoundBorder(
                JBUI.Borders.customLine(JBColor.border(), 1),
                JBUI.Borders.empty(20, 22),
            )
        }

        val title = JBLabel("Connect your team").apply {
            font = JBFont.h2().asBold()
            alignmentX = Component.LEFT_ALIGNMENT
        }
        val hint = JBLabel(
            "<html>Paste your team ID from the web dashboard, or<br/>" +
                "create a team at <a href=''>localhost:5173</a> first.</html>"
        ).apply {
            foreground = JBColor.GRAY
            alignmentX = Component.LEFT_ALIGNMENT
            cursor = java.awt.Cursor.getPredefinedCursor(java.awt.Cursor.HAND_CURSOR)
            addMouseListener(object : MouseAdapter() {
                override fun mouseClicked(e: MouseEvent) {
                    com.intellij.ide.BrowserUtil.browse(
                        settings.backendUrl.replace(":3001", ":5173"),
                    )
                }
            })
        }

        val inputRow = JPanel(FlowLayout(FlowLayout.LEFT, 6, 0)).apply {
            alignmentX = Component.LEFT_ALIGNMENT
            border = JBUI.Borders.empty()
        }
        teamIdField.maximumSize = Dimension(Int.MAX_VALUE, teamIdField.preferredSize.height)
        val saveBtn = JButton("Save").apply {
            addActionListener {
                val id = teamIdField.text.trim()
                if (id.isNotEmpty()) {
                    settings.teamId = id
                    onAuthChanged()
                }
            }
        }
        inputRow.add(JBLabel("Team ID:"))
        inputRow.add(teamIdField)
        inputRow.add(saveBtn)

        val openDashboardBtn = JButton("Open dashboard").apply {
            alignmentX = Component.LEFT_ALIGNMENT
            addActionListener {
                com.intellij.ide.BrowserUtil.browse(
                    settings.backendUrl.replace(":3001", ":5173"),
                )
            }
        }

        card.add(title)
        card.add(Box.createVerticalStrut(6))
        card.add(hint)
        card.add(Box.createVerticalStrut(14))
        card.add(inputRow)
        card.add(Box.createVerticalStrut(12))
        card.add(openDashboardBtn)

        val gbc = GridBagConstraints().apply {
            gridx = 0; gridy = 0
            weightx = 1.0; weighty = 1.0
            fill = GridBagConstraints.NONE
            anchor = GridBagConstraints.CENTER
        }
        center.add(card, gbc)
        root.add(center, BorderLayout.CENTER)
        return root
    }

    private fun buildMainPanel(): JPanel {
        val root = JPanel(BorderLayout())

        val header = buildSignedInHeader(showSettings = true, showRefresh = true)

        val filterBar = JPanel(BorderLayout()).apply {
            border = JBUI.Borders.empty(6, 8, 6, 8)
        }
        filterBar.add(searchField, BorderLayout.CENTER)
        val toggleBox = JPanel(FlowLayout(FlowLayout.LEFT, 4, 0)).apply {
            border = JBUI.Borders.emptyLeft(8)
        }
        categoryToggles.values.forEach { toggleBox.add(it) }
        filterBar.add(toggleBox, BorderLayout.EAST)

        val top = JPanel(BorderLayout())
        top.add(header, BorderLayout.NORTH)
        top.add(filterBar, BorderLayout.SOUTH)
        root.add(top, BorderLayout.NORTH)

        centerCard.add(treeScroll, BorderLayout.CENTER)
        root.add(centerCard, BorderLayout.CENTER)

        val footer = JPanel(BorderLayout()).apply {
            border = JBUI.Borders.compound(
                JBUI.Borders.customLine(JBColor.border(), 1, 0, 0, 0),
                JBUI.Borders.empty(5, 10),
            )
        }
        val left = JPanel(FlowLayout(FlowLayout.LEFT, 6, 0)).apply {
            add(JBLabel("●").apply { foreground = JBColor.GRAY; font = JBFont.small() })
            add(wsStatus)
        }
        val right = JPanel(FlowLayout(FlowLayout.RIGHT, 6, 0))
        right.add(sprintLabel)
        footer.add(left, BorderLayout.WEST)
        footer.add(right, BorderLayout.EAST)
        root.add(footer, BorderLayout.SOUTH)

        return root
    }

    private fun buildSignedInHeader(showSettings: Boolean, showRefresh: Boolean): JPanel {
        val header = JPanel(BorderLayout()).apply {
            border = JBUI.Borders.compound(
                JBUI.Borders.customLine(JBColor.border(), 0, 0, 1, 0),
                JBUI.Borders.empty(6, 10),
            )
        }
        val left = JPanel(FlowLayout(FlowLayout.LEFT, 6, 0))
        left.add(JBLabel(AllIcons.General.User))
        left.add(userBadge)
        header.add(left, BorderLayout.WEST)

        val right = JPanel(FlowLayout(FlowLayout.RIGHT, 4, 0))
        if (showRefresh) {
            val refresh = JButton(AllIcons.Actions.Refresh).apply {
                toolTipText = "Refresh sprint + flags"
                preferredSize = Dimension(26, 26)
                margin = Insets(0, 0, 0, 0)
                isBorderPainted = false
                isContentAreaFilled = false
                isFocusPainted = false
                addActionListener {
                    sprintState.refreshAsync()
                    rebuildTree()
                }
            }
            right.add(refresh)
        }
        if (showSettings) {
            val settingsBtn = JButton(AllIcons.General.Settings).apply {
                toolTipText = "RetroScope settings"
                preferredSize = Dimension(26, 26)
                margin = Insets(0, 0, 0, 0)
                isBorderPainted = false
                isContentAreaFilled = false
                isFocusPainted = false
                addActionListener {
                    com.intellij.openapi.options.ShowSettingsUtil.getInstance()
                        .showSettingsDialog(project, "RetroScope")
                }
            }
            right.add(settingsBtn)
        }
        val signOut = JButton("Sign out").apply {
            isBorderPainted = false
            isContentAreaFilled = false
            isFocusPainted = false
            font = JBFont.small()
            addActionListener {
                auth.signOut()
                ws.disconnect()
            }
        }
        right.add(signOut)
        header.add(right, BorderLayout.EAST)

        return header
    }

    private fun buildEmptyState(): JPanel {
        val p = JPanel(GridBagLayout())
        val card = JPanel().apply {
            layout = BoxLayout(this, BoxLayout.Y_AXIS)
        }
        val icon = JBLabel(AllIcons.General.Information).apply {
            alignmentX = Component.CENTER_ALIGNMENT
        }
        val title = JBLabel("No flags yet").apply {
            font = JBFont.h2().asBold()
            alignmentX = Component.CENTER_ALIGNMENT
            horizontalAlignment = SwingConstants.CENTER
        }
        val desc = JBLabel(
            "<html><div style='text-align:center;'>Press <b>Alt+Enter</b> on any line and pick<br/>" +
                "<i>Flag with RetroScope…</i> to capture a moment.</div></html>"
        ).apply {
            foreground = JBColor.GRAY
            alignmentX = Component.CENTER_ALIGNMENT
            horizontalAlignment = SwingConstants.CENTER
        }
        card.add(icon)
        card.add(Box.createVerticalStrut(10))
        card.add(title)
        card.add(Box.createVerticalStrut(6))
        card.add(desc)
        p.add(card)
        return p
    }

    /* ---------- tree rebuild ---------- */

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

        centerCard.removeAll()
        if (filtered.isEmpty()) {
            centerCard.add(emptyState, BorderLayout.CENTER)
        } else {
            centerCard.add(treeScroll, BorderLayout.CENTER)
        }
        centerCard.revalidate()
        centerCard.repaint()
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
        val dataContext = SimpleDataContext.getProjectContext(project)
        val event = AnActionEvent.createFromAnAction(
            action, null, ActionPlaces.TOOLWINDOW_CONTENT, dataContext,
        )
        action.actionPerformed(event)
    }

    override fun dispose() {
        auth.removeListener(authListener)
        flagStore.removeListener(flagListener)
    }

    /* ---------- data carriers ---------- */

    private data class FileNode(val path: String, val count: Int) {
        override fun toString(): String = "$path  ($count)"
    }

    private data class FlagNode(val flag: Flag) {
        override fun toString(): String {
            val line = flag.line_start?.let { ":$it" } ?: ""
            val note = flag.note?.takeIf { it.isNotBlank() }?.let { " — $it" } ?: ""
            return "${flag.label}$line$note"
        }
    }

    /* ---------- renderer ---------- */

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
            when (obj) {
                is FlagNode -> icon = RetroIcons.forCategory(obj.flag.category)
                is FileNode -> icon = AllIcons.FileTypes.Any_type
            }
            return this
        }
    }

    companion object {
        private const val CARD_SIGNIN = "signin"
        private const val CARD_TEAM = "team"
        private const val CARD_MAIN = "main"
    }
}
