package com.retroscope.ui.toolwindow

import com.intellij.icons.AllIcons
import com.intellij.openapi.Disposable
import com.intellij.openapi.actionSystem.ActionManager
import com.intellij.openapi.actionSystem.ActionPlaces
import com.intellij.openapi.actionSystem.ActionToolbar
import com.intellij.openapi.actionSystem.ActionUpdateThread
import com.intellij.openapi.actionSystem.AnActionEvent
import com.intellij.openapi.actionSystem.DefaultActionGroup
import com.intellij.openapi.actionSystem.ToggleAction
import com.intellij.openapi.actionSystem.impl.SimpleDataContext
import com.intellij.openapi.util.Key
import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.fileEditor.OpenFileDescriptor
import com.intellij.openapi.project.Project
import com.intellij.openapi.vfs.LocalFileSystem
import com.intellij.openapi.fileEditor.FileDocumentManager
import com.intellij.ui.JBColor
import com.intellij.ui.components.JBLabel
import com.intellij.ui.components.JBScrollPane
import com.intellij.util.ui.JBFont
import com.intellij.util.ui.JBUI
import com.retroscope.auth.AuthService
import com.retroscope.RetroScopePlugin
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
import javax.swing.JTextArea
import javax.swing.SwingConstants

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

    // Sprint progress card widgets
    private val sprintNameLabel = JBLabel("No sprint").apply {
        font = JBFont.regular().asBold()
    }
    private val sprintRangeLabel = JBLabel("").apply {
        foreground = JBColor.GRAY
        font = JBFont.small()
    }
    private val sprintDaysLeftLabel = JBLabel("").apply {
        foreground = JBColor.GRAY
        font = JBFont.small()
    }
    private val progressBar = javax.swing.JProgressBar(0, 100).apply {
        isStringPainted = false
        preferredSize = Dimension(160, 6)
        maximumSize = Dimension(Int.MAX_VALUE, 6)
    }
    /**
     * Native IntelliJ filter toolbar — one [ToggleAction] per category.
     * Each action reads its selection state from [enabledCategories] and
     * shows "<label> <count>" as its button text, with the category's icon.
     * The toolbar inherits IntelliJ's theme-correct styling (hover, dark
     * mode, keyboard focus) for free — same pattern as the Git log filter,
     * Run tool window, etc.
     */

    private val categoryChips = mutableMapOf<FlagCategory, javax.swing.JToggleButton>()

    private fun buildCategoryChip(cat: FlagCategory): javax.swing.JToggleButton {
        val color = RetroIcons.colorFor(cat)
        return javax.swing.JToggleButton(RetroIcons.shortLabel(cat)).apply {
            isSelected = true
            font = JBFont.small().asBold()
            isFocusPainted = false
            border = JBUI.Borders.empty(4, 10)
            isOpaque = true
            foreground = color
            background = JBColor(0xF0F2F5, 0x2D2F33)
            addActionListener {
                if (isSelected) enabledCategories.add(cat) else enabledCategories.remove(cat)
                updateChipAppearance(this, cat)
                rebuildFlagList()
                refreshCategoryChipCounts()
            }
            categoryChips[cat] = this
        }
    }

    private fun updateChipAppearance(chip: javax.swing.JToggleButton, cat: FlagCategory) {
        val color = RetroIcons.colorFor(cat)
        val count = flagStore.snapshot().count { it.category == cat }
        chip.text = "${RetroIcons.shortLabel(cat)}  $count"
        if (chip.isSelected) {
            chip.foreground = color
            chip.background = JBColor(
                java.awt.Color(color.red, color.green, color.blue, 25),
                java.awt.Color(color.red, color.green, color.blue, 40),
            )
        } else {
            chip.foreground = JBColor.GRAY
            chip.background = JBColor(0xF0F2F5, 0x2D2F33)
        }
    }

    // Vertical stack of flag cards (replaces the old tree view).
    private val flagListPanel = JPanel().apply {
        layout = BoxLayout(this, BoxLayout.Y_AXIS)
        border = JBUI.Borders.empty(8, 10)
    }
    private val flagListScroll = JBScrollPane(flagListPanel).apply {
        border = JBUI.Borders.customLine(JBColor.border(), 1, 0, 0, 0)
        verticalScrollBar.unitIncrement = 16
    }
    private val centerCard = JPanel(BorderLayout())
    private val emptyState = buildEmptyState()

    /* ---------- action items ---------- */
    private var actionItems: List<com.retroscope.model.ActionItem> = emptyList()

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
        ApplicationManager.getApplication().invokeLater {
            rebuildFlagList()
            refreshCategoryChipCounts()
        }
    }
    private val sprintListener: () -> Unit = {
        ApplicationManager.getApplication().invokeLater { refreshSprintCard() }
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
                // Fetch flags + action items from backend, then rebuild UI
                ApplicationManager.getApplication().executeOnPooledThread {
                    try {
                        val flagResp = BackendClient.getInstance()
                            .listFlagsForCurrentSprint(settings.teamId)
                        val aiResp = BackendClient.getInstance()
                            .listActionItems(settings.teamId)
                        val currentSprintId = sprintState.sprint?.id
                        ApplicationManager.getApplication().invokeLater {
                            flagStore.replaceAll(flagResp.flags)
                            // Show only action items from previous sprints (not current)
                            actionItems = aiResp.action_items.filter {
                                (it.state == "open" || it.state == "in_progress") &&
                                    it.sprint_id != currentSprintId
                            }
                            rebuildFlagList()
                            refreshSprintCard()
                            refreshCategoryChipCounts()
                        }
                    } catch (t: Throwable) {
                        RetroScopePlugin.LOG.warn("Data fetch failed: ${t.message}")
                        // If 401/403 the session is stale — force re-login
                        val isAuthError = t.message?.contains("401") == true ||
                            t.message?.contains("403") == true
                        ApplicationManager.getApplication().invokeLater {
                            if (isAuthError) {
                                auth.signOut()
                                settings.teamId = ""
                            } else {
                                rebuildFlagList()
                                refreshSprintCard()
                                refreshCategoryChipCounts()
                            }
                        }
                    }
                }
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

        // Top stack: header → sprint card → filter bar.
        val top = JPanel()
        top.layout = BoxLayout(top, BoxLayout.Y_AXIS)
        top.add(buildSignedInHeader(showSettings = false, showRefresh = false))
        top.add(buildSprintCard())
        top.add(buildFilterBar())
        root.add(top, BorderLayout.NORTH)

        centerCard.add(flagListScroll, BorderLayout.CENTER)
        root.add(centerCard, BorderLayout.CENTER)

        // Minimal footer — just WS status now that sprint info has moved up.
        val footer = JPanel(BorderLayout()).apply {
            border = JBUI.Borders.compound(
                JBUI.Borders.customLine(JBColor.border(), 1, 0, 0, 0),
                JBUI.Borders.empty(4, 10),
            )
        }
        footer.add(JPanel(FlowLayout(FlowLayout.LEFT, 6, 0)).apply {
            add(JBLabel("●").apply { foreground = JBColor.GRAY; font = JBFont.small() })
            add(wsStatus)
        }, BorderLayout.WEST)
        root.add(footer, BorderLayout.SOUTH)

        return root
    }

    private fun buildFilterBar(): JPanel {
        val filterBar = JPanel(java.awt.FlowLayout(java.awt.FlowLayout.LEFT, 6, 4)).apply {
            border = JBUI.Borders.empty(2, 6)
            alignmentX = Component.LEFT_ALIGNMENT
        }
        FlagCategory.values().forEach { cat ->
            filterBar.add(buildCategoryChip(cat))
        }
        return filterBar
    }

    /**
     * Sprint progress card: name + date range + progress bar + days left.
     * Updates live via the sprintListener whenever SprintState changes (which
     * in turn is driven by WS `sprint:updated` events — no manual refresh).
     */
    private fun buildSprintCard(): JPanel {
        val card = JPanel(BorderLayout()).apply {
            border = JBUI.Borders.compound(
                JBUI.Borders.customLine(JBColor.border(), 0, 0, 1, 0),
                JBUI.Borders.empty(10, 12),
            )
            alignmentX = Component.LEFT_ALIGNMENT
            maximumSize = Dimension(Int.MAX_VALUE, 72)
        }
        val top = JPanel(BorderLayout()).apply { isOpaque = false }
        top.add(sprintNameLabel, BorderLayout.WEST)
        top.add(sprintDaysLeftLabel, BorderLayout.EAST)
        val mid = JPanel(BorderLayout()).apply {
            isOpaque = false
            border = JBUI.Borders.emptyTop(4)
        }
        mid.add(progressBar, BorderLayout.CENTER)
        val bottom = JPanel(FlowLayout(FlowLayout.LEFT, 0, 0)).apply {
            isOpaque = false
            border = JBUI.Borders.emptyTop(4)
            add(sprintRangeLabel)
        }
        card.add(top, BorderLayout.NORTH)
        card.add(mid, BorderLayout.CENTER)
        card.add(bottom, BorderLayout.SOUTH)
        return card
    }

    private fun buildSignedInHeader(showSettings: Boolean, showRefresh: Boolean): JPanel {
        // Signature:
        //   [👤 Alice]                          [Open retro board]  [Sign out]
        // Uses BorderLayout so the left and right clusters are anchored and
        // the vertical alignment is enforced by inner FlowLayouts with a
        // fixed vertical gap of 0 — the old version used mixed alignments
        // which caused the "out of order" look.
        val header = JPanel(BorderLayout()).apply {
            border = JBUI.Borders.compound(
                JBUI.Borders.customLine(JBColor.border(), 0, 0, 1, 0),
                JBUI.Borders.empty(8, 12),
            )
            alignmentX = Component.LEFT_ALIGNMENT
            maximumSize = Dimension(Int.MAX_VALUE, 48)
        }
        val left = JPanel(FlowLayout(FlowLayout.LEFT, 6, 0)).apply { isOpaque = false }
        left.add(JBLabel(AllIcons.General.User))
        left.add(userBadge)
        header.add(left, BorderLayout.WEST)

        val right = JPanel(FlowLayout(FlowLayout.RIGHT, 8, 0)).apply { isOpaque = false }
        // Primary-style "Open retro board" button — stands out as the main
        // CTA of the tool window. Uses putClientProperty to opt into the
        // IntelliJ "default" action button visuals.
        if (showRefresh) {
            val openRetro = JButton("Open retro board", AllIcons.Actions.OpenNewTab).apply {
                toolTipText = "Open this sprint's retrospective on the web dashboard"
                putClientProperty("JButton.buttonType", "default")
                margin = Insets(4, 12, 4, 12)
                addActionListener { openRetroInBrowser() }
            }
            right.add(openRetro)
        }
        // Sign out lives in the tool window's gear/options menu (JetBrains
        // SDK convention for less-frequently-used secondary actions on a
        // tool window) — registered in RetroToolWindowFactory.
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

    /* ---------- flag list rebuild ---------- */

    /**
     * Flat list of flag cards, most recent first. Each card inlines a code
     * snippet from the flagged file so the user can see WHAT was flagged
     * without leaving the tool window. Click to jump to the editor.
     */
    private fun rebuildFlagList() {
        val all = flagStore.snapshot()
        val filtered = all.filter { it.category in enabledCategories }
            .sortedByDescending { it.created_at }

        flagListPanel.removeAll()
        centerCard.removeAll()

        val hasContent = filtered.isNotEmpty() || actionItems.isNotEmpty()
        if (!hasContent) {
            centerCard.add(emptyState, BorderLayout.CENTER)
        } else {
            // Action items
            if (actionItems.isNotEmpty()) {
                flagListPanel.add(buildSectionHeader(
                    "Action items",
                    "${actionItems.size} open"
                ))
                flagListPanel.add(Box.createVerticalStrut(4))
                actionItems.forEach { item ->
                    flagListPanel.add(buildActionItemCard(item))
                    flagListPanel.add(Box.createVerticalStrut(6))
                }
                flagListPanel.add(Box.createVerticalStrut(12))
            }

            // Flags section
            if (filtered.isNotEmpty()) {
                flagListPanel.add(buildSectionHeader(
                    "Flags",
                    "${filtered.size} this sprint"
                ))
                flagListPanel.add(Box.createVerticalStrut(4))
                filtered.forEach { flag ->
                    flagListPanel.add(buildFlagCard(flag))
                    flagListPanel.add(Box.createVerticalStrut(8))
                }
            }

            flagListPanel.add(Box.createVerticalGlue())
            centerCard.add(flagListScroll, BorderLayout.CENTER)
        }
        centerCard.revalidate()
        centerCard.repaint()
    }

    private fun buildSectionHeader(title: String, subtitle: String): JPanel {
        return JPanel(BorderLayout()).apply {
            isOpaque = false
            alignmentX = Component.LEFT_ALIGNMENT
            maximumSize = Dimension(Int.MAX_VALUE, 24)
            add(JBLabel(title).apply {
                font = JBFont.regular().asBold().deriveFont(11f)
                foreground = JBColor.GRAY
            }, BorderLayout.WEST)
            add(JBLabel(subtitle).apply {
                font = JBFont.small()
                foreground = JBColor(0x999999, 0x666666)
            }, BorderLayout.EAST)
        }
    }

    private fun buildActionItemCard(item: com.retroscope.model.ActionItem): JPanel {
        val stateColor = when (item.state) {
            "in_progress" -> java.awt.Color(0x61AFEF) // learning blue
            "completed" -> java.awt.Color(0x98C379)   // positive green
            else -> java.awt.Color(0xE06C75)          // attention red for open
        }
        return JPanel().apply {
            layout = BoxLayout(this, BoxLayout.Y_AXIS)
            alignmentX = Component.LEFT_ALIGNMENT
            border = BorderFactory.createCompoundBorder(
                BorderFactory.createMatteBorder(0, 3, 0, 0, stateColor),
                JBUI.Borders.empty(6, 10),
            )
            background = JBColor(0xF0F2F5, 0x2D2F33)
            isOpaque = true
            maximumSize = Dimension(Int.MAX_VALUE, preferredSize.height)

            // Header: title + state badge
            val header = JPanel(BorderLayout()).apply {
                isOpaque = false
                alignmentX = Component.LEFT_ALIGNMENT
            }
            header.add(JBLabel(item.title).apply {
                font = JBFont.regular().asBold()
            }, BorderLayout.CENTER)
            header.add(JBLabel(item.state.replace("_", " ")).apply {
                font = JBFont.small()
                foreground = stateColor
            }, BorderLayout.EAST)
            add(header)

            // Description
            item.description?.takeIf { it.isNotBlank() }?.let { desc ->
                add(Box.createVerticalStrut(4))
                add(JBLabel("<html><div>${escapeHtml(desc.take(120))}${if (desc.length > 120) "…" else ""}</div></html>").apply {
                    alignmentX = Component.LEFT_ALIGNMENT
                    font = JBFont.small()
                    foreground = JBColor.GRAY
                })
            }

            // External ref
            item.external_ref?.takeIf { it.isNotBlank() }?.let { ref ->
                add(Box.createVerticalStrut(2))
                add(JBLabel(ref).apply {
                    alignmentX = Component.LEFT_ALIGNMENT
                    font = JBFont.small()
                    foreground = JBColor(0x6699CC, 0x5599BB)
                })
            }
        }
    }

    /**
     * Render a single flag as a clickable card.
     *
     * Layout:
     *   header: [●] Friction · <relative time>
     *   note text (if any, italic)
     *   code snippet (if file_path & line range, monospace, read-only)
     *   meta row: file.kt:12–18 · function Foo.bar()
     *
     * Click anywhere on the card → navigate to file:line in the editor.
     */
    private fun buildFlagCard(flag: Flag): JPanel {
        val accent = RetroIcons.colorFor(flag.category)
        val card = JPanel().apply {
            layout = BoxLayout(this, BoxLayout.Y_AXIS)
            alignmentX = Component.LEFT_ALIGNMENT
            border = BorderFactory.createCompoundBorder(
                BorderFactory.createMatteBorder(0, 3, 0, 0, accent),
                JBUI.Borders.empty(8, 12),
            )
            background = JBColor(0xF5F7FA, 0x2B2D30)
            isOpaque = true
            maximumSize = Dimension(Int.MAX_VALUE, preferredSize.height)
            cursor = java.awt.Cursor.getPredefinedCursor(java.awt.Cursor.HAND_CURSOR)
        }

        // Header: category label + timestamp
        val header = JPanel(BorderLayout()).apply {
            isOpaque = false
            alignmentX = Component.LEFT_ALIGNMENT
        }
        val catLabel = JBLabel(RetroIcons.shortLabel(flag.category), RetroIcons.forCategory(flag.category), SwingConstants.LEFT).apply {
            font = JBFont.regular().asBold()
        }
        header.add(catLabel, BorderLayout.WEST)
        header.add(JBLabel(relativeTime(flag.created_at)).apply {
            font = JBFont.small()
            foreground = JBColor.GRAY
        }, BorderLayout.EAST)
        card.add(header)

        // Note text (the why)
        flag.note?.takeIf { it.isNotBlank() }?.let { note ->
            card.add(Box.createVerticalStrut(6))
            card.add(JBLabel("<html><div>${escapeHtml(note)}</div></html>").apply {
                alignmentX = Component.LEFT_ALIGNMENT
                font = JBFont.regular()
            })
        }

        // Author
        flag.author_name?.takeIf { it.isNotBlank() }?.let { name ->
            card.add(Box.createVerticalStrut(4))
            card.add(JBLabel("— $name").apply {
                alignmentX = Component.LEFT_ALIGNMENT
                font = JBFont.small()
                foreground = JBColor.GRAY
            })
        }

        // Code snippet
        val snippet = readSnippet(flag)
        if (snippet != null) {
            card.add(Box.createVerticalStrut(8))
            card.add(buildSnippetArea(snippet))
        }

        // Meta row: file path + psi/scope
        val metaText = buildMetaText(flag)
        if (metaText != null) {
            card.add(Box.createVerticalStrut(6))
            card.add(JBLabel(metaText).apply {
                alignmentX = Component.LEFT_ALIGNMENT
                foreground = JBColor.GRAY
                font = JBFont.small()
            })
        }

        // Click-to-inspect: opens a modal with the full snippet + metadata.
        // From there the user can click "Open in editor" to jump. This
        // two-step (inspect → jump) is the pattern users asked for — they
        // want to SEE what was flagged before context-switching.
        val click = object : MouseAdapter() {
            override fun mouseClicked(e: MouseEvent) {
                com.retroscope.ui.dialogs.FlagDetailDialog(project, flag).show()
            }
        }
        card.addMouseListener(click)
        attachClick(card, click)

        return card
    }

    private fun attachClick(c: Component, listener: MouseAdapter) {
        c.addMouseListener(listener)
        if (c is java.awt.Container) {
            for (child in c.components) attachClick(child, listener)
        }
    }

    /** Read [line_start..line_end] from the flagged file, or null if unavailable. */
    private fun readSnippet(flag: Flag): String? {
        val path = flag.file_path
        if (path.isNullOrBlank()) return null
        val lineStart = flag.line_start ?: return null
        val lineEnd = flag.line_end ?: lineStart
        val basePath = project.basePath ?: return null
        val full = if (path.startsWith("/")) path else "$basePath/$path"
        val vf = LocalFileSystem.getInstance().refreshAndFindFileByPath(full) ?: return null
        val doc = FileDocumentManager.getInstance().getDocument(vf) ?: return null
        val startIdx = (lineStart - 1).coerceAtLeast(0)
        val endIdx = (lineEnd - 1).coerceIn(startIdx, (doc.lineCount - 1).coerceAtLeast(0))
        if (endIdx < startIdx || doc.lineCount == 0) return null
        val startOffset = doc.getLineStartOffset(startIdx)
        val endOffset = doc.getLineEndOffset(endIdx)
        val raw = doc.text.substring(startOffset, endOffset)
        // Cap snippet to prevent monster cards for huge functions / files.
        val maxChars = 600
        return if (raw.length > maxChars) raw.substring(0, maxChars) + "\n…" else raw
    }

    private fun buildSnippetArea(snippet: String): JComponent {
        // Per-line truncation: long lines get "…" rather than forcing a
        // horizontal scroll. Code preview in a narrow tool window is a
        // compromise regardless; truncation keeps the card width stable and
        // avoids infinite-scroll rightward that users hated.
        val maxLineChars = 80
        val truncated = snippet.lines().joinToString("\n") { line ->
            if (line.length > maxLineChars) line.substring(0, maxLineChars - 1) + "…" else line
        }
        val area = JTextArea(truncated).apply {
            isEditable = false
            font = java.awt.Font(java.awt.Font.MONOSPACED, java.awt.Font.PLAIN, 12)
            background = JBColor(0xECEFF4, 0x1E1F22)
            foreground = JBColor.foreground()
            border = JBUI.Borders.empty(6, 8)
            // Enable wrap as a safety net for edge cases where a line
            // somehow exceeds maxLineChars after our truncation. Wrap at
            // character boundary (not word) because code has no word-like
            // wrap points; wrapping on words produces misleading indentation.
            lineWrap = true
            wrapStyleWord = false
            tabSize = 2
        }
        val scroll = JBScrollPane(
            area,
            JBScrollPane.VERTICAL_SCROLLBAR_NEVER,
            JBScrollPane.HORIZONTAL_SCROLLBAR_NEVER,  // never — wrap/truncate instead
        ).apply {
            alignmentX = Component.LEFT_ALIGNMENT
            border = JBUI.Borders.customLine(JBColor.border(), 1)
            val lineCount = truncated.count { it == '\n' } + 1
            val h = (lineCount.coerceIn(1, 12) * 16) + 14
            preferredSize = Dimension(Int.MAX_VALUE, h)
            maximumSize = Dimension(Int.MAX_VALUE, h)
        }
        return scroll
    }

    private fun buildMetaText(flag: Flag): String? {
        val parts = mutableListOf<String>()
        val path = flag.file_path
        if (!path.isNullOrBlank()) {
            val shortPath = path.split("/").takeLast(2).joinToString("/")
            val lineSuffix = when {
                flag.line_start != null && flag.line_end != null && flag.line_end != flag.line_start ->
                    ":${flag.line_start}–${flag.line_end}"
                flag.line_start != null -> ":${flag.line_start}"
                else -> ""
            }
            parts += "$shortPath$lineSuffix"
        }
        val psi = flag.psi_path
        if (!psi.isNullOrBlank()) parts += psi
        if (parts.isEmpty()) return null
        return parts.joinToString("  ·  ")
    }

    private fun navigateToFlag(flag: Flag) {
        val path = flag.file_path?.takeIf { it.isNotBlank() } ?: return
        val basePath = project.basePath ?: return
        val full = if (path.startsWith("/")) path else "$basePath/$path"
        val vf = LocalFileSystem.getInstance().refreshAndFindFileByPath(full) ?: return
        val line = (flag.line_start ?: 1) - 1
        OpenFileDescriptor(project, vf, line.coerceAtLeast(0), 0).navigate(true)
    }

    private fun relativeTime(iso: String): String {
        val then = runCatching { java.time.OffsetDateTime.parse(iso) }.getOrNull() ?: return ""
        val now = java.time.OffsetDateTime.now()
        val secs = java.time.Duration.between(then, now).seconds
        return when {
            secs < 60 -> "just now"
            secs < 3600 -> "${secs / 60}m ago"
            secs < 86_400 -> "${secs / 3600}h ago"
            else -> "${secs / 86_400}d ago"
        }
    }

    private fun escapeHtml(s: String): String =
        s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")

    private fun triggerSignInAction() {
        val action = ActionManager.getInstance().getAction("RetroScope.SignIn") ?: return
        val dataContext = SimpleDataContext.getProjectContext(project)
        val event = AnActionEvent.createFromAnAction(
            action, null, ActionPlaces.TOOLWINDOW_CONTENT, dataContext,
        )
        action.actionPerformed(event)
    }

    /**
     * Open the current sprint's retrospective board in the browser.
     * If there's no active sprint, open the dashboard — the sprint will be
     * auto-created on first load (see `/sprints/current` route).
     */
    private fun openRetroInBrowser() {
        val webBase = settings.backendUrl.replace(":3001", ":5173")
        val sprintId = sprintState.sprint?.id
        val url = if (sprintId != null) "$webBase/app/retro/$sprintId" else "$webBase/app"
        com.intellij.ide.BrowserUtil.browse(url)
    }

    private fun refreshCategoryChipLabels() {
        refreshCategoryChipCounts()
    }

    private fun refreshCategoryChipCounts() {
        categoryChips.forEach { (cat, chip) -> updateChipAppearance(chip, cat) }
    }

    /**
     * Refresh the sprint card (name / dates / progress / days left).
     *
     * Progress = elapsed / total by *time* (not by work completed) — which is
     * the honest reading of "how far into the sprint we are", and the only
     * signal we actually have from the sprint row (starts_at + ends_at).
     */
    private fun refreshSprintCard() {
        val sprint = sprintState.sprint
        if (sprint == null) {
            sprintNameLabel.text = "No active sprint"
            sprintRangeLabel.text = ""
            sprintDaysLeftLabel.text = ""
            progressBar.value = 0
            return
        }
        sprintNameLabel.text = sprint.name
        val starts = runCatching { java.time.OffsetDateTime.parse(sprint.starts_at) }.getOrNull()
        val ends = runCatching { java.time.OffsetDateTime.parse(sprint.ends_at) }.getOrNull()
        if (starts == null || ends == null) {
            sprintRangeLabel.text = "${sprint.starts_at} – ${sprint.ends_at}"
            sprintDaysLeftLabel.text = ""
            progressBar.value = 0
            return
        }
        val fmt = java.time.format.DateTimeFormatter.ofPattern("MMM d")
        sprintRangeLabel.text = "${starts.format(fmt)} – ${ends.format(fmt)}"

        val now = java.time.OffsetDateTime.now()
        val total = java.time.Duration.between(starts, ends).toMinutes().coerceAtLeast(1)
        val elapsed = java.time.Duration.between(starts, now).toMinutes().coerceIn(0, total)
        val pct = ((elapsed.toDouble() / total) * 100).toInt().coerceIn(0, 100)
        progressBar.value = pct

        val daysLeft = java.time.Duration.between(now, ends).toDays()
        sprintDaysLeftLabel.text = when {
            now.isBefore(starts) -> "starts soon"
            now.isAfter(ends) -> "ended"
            daysLeft <= 0 -> "last day"
            daysLeft == 1L -> "1 day left"
            else -> "$daysLeft days left"
        }
    }

    override fun dispose() {
        auth.removeListener(authListener)
        flagStore.removeListener(flagListener)
        vocab.removeListener(vocabListener)
    }

    companion object {
        private const val CARD_SIGNIN = "signin"
        private const val CARD_TEAM = "team"
        private const val CARD_MAIN = "main"

    }
}
