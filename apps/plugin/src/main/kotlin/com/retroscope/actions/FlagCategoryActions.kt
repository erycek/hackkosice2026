package com.retroscope.actions

import com.intellij.openapi.actionSystem.ActionUpdateThread
import com.intellij.openapi.actionSystem.AnAction
import com.intellij.openapi.actionSystem.AnActionEvent
import com.intellij.openapi.actionSystem.CommonDataKeys
import com.retroscope.auth.AuthService
import com.retroscope.flags.FlagCreationDialog
import com.retroscope.model.FlagCategory
import com.retroscope.ui.RetroIcons

/**
 * Editor right-click actions: "Flag as Friction / Learned / Win / Discuss".
 * Registered via a group in plugin.xml that adds to EditorPopupMenu.
 */
abstract class FlagCategoryActionBase(
    private val category: FlagCategory,
) : AnAction(
    RetroIcons.displayName(category),
    "Flag the code at the caret as ${RetroIcons.shortLabel(category)}",
    RetroIcons.forCategory(category),
) {
    override fun getActionUpdateThread(): ActionUpdateThread = ActionUpdateThread.BGT

    override fun update(e: AnActionEvent) {
        e.presentation.isEnabledAndVisible =
            AuthService.getInstance().isAuthenticated &&
            e.getData(CommonDataKeys.EDITOR) != null &&
            e.getData(CommonDataKeys.PROJECT) != null
    }

    override fun actionPerformed(e: AnActionEvent) {
        val editor = e.getData(CommonDataKeys.EDITOR) ?: return
        val project = e.getData(CommonDataKeys.PROJECT) ?: return
        val caret = editor.caretModel.primaryCaret
        // Open the rich dialog with the category pre-selected — the user can
        // still change scope, add a note, or switch category before confirming.
        FlagCreationDialog(project, editor, caret, category).show()
    }
}

class FlagAsAttentionAction  : FlagCategoryActionBase(FlagCategory.ATTENTION)
class FlagAsLearningAction   : FlagCategoryActionBase(FlagCategory.LEARNING)
class FlagAsPositiveAction   : FlagCategoryActionBase(FlagCategory.POSITIVE)
class FlagAsDiscussionAction : FlagCategoryActionBase(FlagCategory.DISCUSSION)
