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
import com.retroscope.flags.FlagCreationDialog
import com.retroscope.model.Flag
import com.retroscope.model.FlagCategory
import com.retroscope.model.Team
import com.retroscope.net.BackendClient
import com.retroscope.net.WsClient
import com.retroscope.settings.RetroSettings
import com.retroscope.state.FlagStore
import com.retroscope.state.SprintState
import com.retroscope.state.VocabularyState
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
    private val vocab = VocabularyState.getInstance()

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
            val accent = RetroIcons.colorFor(cat)
            JToggleButton(RetroIcons.forCategory(cat)).apply {
                isSelected = true
                text = RetroIcons.shortLabel(cat)
                toolTipText = RetroIcons.displayName(cat)
                isFocusPainted = false
                border = BorderFactory.createCompoundBorder(
                    BorderFactory.createMatteBorder(0, 2, 0, 0, accent),
                    JBUI.Borders.empty(2, 6),
                )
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

    /* ---------- team-selection card state ---------- */
    private val teamContent = JPanel(BorderLayout())
    private val teamCombo = javax.swing.JComboBox<TeamItem>()
    private var teamsLoaded: List<Team> = emptyList()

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
    private val vocabListener: () -> Unit = {
        ApplicationManager.getApplication().invokeLater { refreshCategoryChipLabels() }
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
        vocab.addListener(vocabListener)

        onAuthChanged()
    }

    /* ---------- state transitions ---------- */

    private fun onAuthChanged() {
        when {
            !auth.isAuthenticated -> cards.show(cardHost, CARD_SIGNIN)
            settings.teamId.isBlank() -> {
                // Admin work (creating/inviting) happens on the web dashboard.
                // The plugin just lets the developer pick which of their teams
                // to view in the IDE — never asks for a raw UUID.
                renderUserBadge()
                cards.show(cardHost, CARD_TEAM)
                loadTeamsAndDecide()
            }
            else -> {
                renderUserBadge()
                cards.show(cardHost, CARD_MAIN)
                ws.connect()
                sprintState.refreshAsync()
                vocab.refreshAsync()
                rebuildTree()
            }
        }
        // CardLayout doesn't always force an immediate repaint after show() —
        // Swing batches layout work. Force it so the switch is visible right
        // away when the auth listener fires.
        cardHost.revalidate()
        cardHost.repaint()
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
        root.add(buildSignedInHeader(showSettings = false, showRefresh = false), BorderLayout.NORTH)
        root.add(teamContent, BorderLayout.CENTER)
        return root
    }

    /** Off-EDT: fetch the user's teams, then route to the right sub-state. */
    private fun loadTeamsAndDecide() {
        showTeamLoading()
        ApplicationManager.getApplication().executeOnPooledThread {
            val result = runCatching { BackendClient.getInstance().listTeams() }
            ApplicationManager.getApplication().invokeLater {
                result.onFailure { err ->
                    showTeamError(err.message ?: "Could not load your teams.")
                }.onSuccess { resp ->
                    teamsLoaded = resp.teams
                    when {
                        teamsLoaded.isEmpty() -> showTeamEmpty()
                        teamsLoaded.size == 1 -> {
                            // Auto-select the only team and move on.
                            settings.teamId = teamsLoaded[0].id
                            onAuthChanged()
                        }
                        else -> showTeamPicker(teamsLoaded)
                    }
                }
            }
        }
    }

    private fun showTeamLoading() {
        val card = centeredCard {
            add(JBLabel(AllIcons.Process.Step_1).apply { alignmentX = Component.CENTER_ALIGNMENT })
            add(Box.createVerticalStrut(12))
            add(JBLabel("Finding your teams…").apply {
                font = JBFont.h2().asBold()
                alignmentX = Component.CENTER_ALIGNMENT
                horizontalAlignment = SwingConstants.CENTER
            })
        }
        swapTeamContent(card)
    }

    private fun showTeamEmpty() {
        val card = centeredCard {
            add(JBLabel(AllIcons.General.Information).apply { alignmentX = Component.CENTER_ALIGNMENT })
            add(Box.createVerticalStrut(10))
            add(JBLabel("You're not on any team yet").apply {
                font = JBFont.h2().asBold()
                alignmentX = Component.CENTER_ALIGNMENT
                horizontalAlignment = SwingConstants.CENTER
            })
            add(Box.createVerticalStrut(6))
            add(JBLabel(
                "<html><div style='text-align:center;'>Ask your team admin to invite you from the<br/>" +
                    "web dashboard, then come back and refresh.</div></html>"
            ).apply {
                foreground = JBColor.GRAY
                alignmentX = Component.CENTER_ALIGNMENT
                horizontalAlignment = SwingConstants.CENTER
            })
            add(Box.createVerticalStrut(16))
            val row = JPanel(FlowLayout(FlowLayout.CENTER, 8, 0)).apply {
                alignmentX = Component.CENTER_ALIGNMENT
                isOpaque = false
            }
            row.add(JButton("Open dashboard", AllIcons.General.Web).apply {
                addActionListener {
                    com.intellij.ide.BrowserUtil.browse(
                        settings.backendUrl.replace(":3001", ":5173"),
                    )
                }
            })
            row.add(JButton("Refresh", AllIcons.Actions.Refresh).apply {
                addActionListener { loadTeamsAndDecide() }
            })
            add(row)
        }
        swapTeamContent(card)
    }

    private fun showTeamPicker(teams: List<Team>) {
        teamCombo.removeAllItems()
        teams.forEach { teamCombo.addItem(TeamItem(it)) }
        teamCombo.maximumSize = Dimension(Int.MAX_VALUE, teamCombo.preferredSize.height)

        val card = centeredCard {
            add(JBLabel(AllIcons.Nodes.Plugin).apply { alignmentX = Component.CENTER_ALIGNMENT })
            add(Box.createVerticalStrut(10))
            add(JBLabel("Pick a team").apply {
                font = JBFont.h2().asBold()
                alignmentX = Component.CENTER_ALIGNMENT
                horizontalAlignment = SwingConstants.CENTER
            })
            add(Box.createVerticalStrut(4))
            add(JBLabel("You're a member of ${teams.size} teams.").apply {
                foreground = JBColor.GRAY
                alignmentX = Component.CENTER_ALIGNMENT
                horizontalAlignment = SwingConstants.CENTER
            })
            add(Box.createVerticalStrut(16))
            add(teamCombo.apply { alignmentX = Component.CENTER_ALIGNMENT })
            add(Box.createVerticalStrut(14))
            add(JButton("Use this team").apply {
                alignmentX = Component.CENTER_ALIGNMENT
                addActionListener {
                    val sel = teamCombo.selectedItem as? TeamItem ?: return@addActionListener
                    settings.teamId = sel.team.id
                    onAuthChanged()
                }
            })
        }
        swapTeamContent(card)
    }

    private fun showTeamError(message: String) {
        val card = centeredCard {
            add(JBLabel(AllIcons.General.Error).apply { alignmentX = Component.CENTER_ALIGNMENT })
            add(Box.createVerticalStrut(10))
            add(JBLabel("Couldn't load teams").apply {
                font = JBFont.h2().asBold()
                alignmentX = Component.CENTER_ALIGNMENT
                horizontalAlignment = SwingConstants.CENTER
            })
            add(Box.createVerticalStrut(6))
            add(JBLabel("<html><div style='text-align:center;color:#808080;'>$message</div></html>")
                .apply {
                    alignmentX = Component.CENTER_ALIGNMENT
                    horizontalAlignment = SwingConstants.CENTER
                })
            add(Box.createVerticalStrut(14))
            add(JButton("Retry", AllIcons.Actions.Refresh).apply {
                alignmentX = Component.CENTER_ALIGNMENT
                addActionListener { loadTeamsAndDecide() }
            })
        }
        swapTeamContent(card)
    }

    private fun centeredCard(contents: JPanel.() -> Unit): JComponent {
        val card = JPanel().apply {
            layout = BoxLayout(this, BoxLayout.Y_AXIS)
            border = BorderFactory.createCompoundBorder(
                JBUI.Borders.customLine(JBColor.border(), 1),
                JBUI.Borders.empty(22, 28),
            )
            contents()
        }
        val holder = JPanel(GridBagLayout())
        val gbc = GridBagConstraints().apply {
            gridx = 0; gridy = 0
            weightx = 1.0; weighty = 1.0
            fill = GridBagConstraints.NONE
            anchor = GridBagConstraints.CENTER
        }
        holder.add(card, gbc)
        return holder
    }

    private fun swapTeamContent(content: JComponent) {
        teamContent.removeAll()
        teamContent.add(content, BorderLayout.CENTER)
        teamContent.revalidate()
        teamContent.repaint()
    }

    /** Combo-box render wrapper — shows "${name}  (${id-short})". */
    private data class TeamItem(val team: Team) {
        override fun toString(): String {
            val short = team.id.take(8)
            return "${team.name}   ·   $short"
        }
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
            // "+ New flag" — opens the creation dialog without an editor, so
            // Scope is forced to "Note only". Lets users log observations that
            // aren't tied to a specific line of code (meetings, general
            // process notes, discussion topics).
            val newFlag = JButton("+ New flag", AllIcons.General.Add).apply {
                toolTipText = "Create a flag that isn't tied to a specific line of code"
                margin = Insets(2, 8, 2, 8)
                addActionListener {
                    FlagCreationDialog(project, editor = null, caret = null).show()
                }
            }
            right.add(newFlag)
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

    private fun refreshCategoryChipLabels() {
        for ((cat, btn) in categoryToggles) {
            btn.text = RetroIcons.shortLabel(cat)
            btn.toolTipText = RetroIcons.displayName(cat)
        }
    }

    override fun dispose() {
        auth.removeListener(authListener)
        flagStore.removeListener(flagListener)
        vocab.removeListener(vocabListener)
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
