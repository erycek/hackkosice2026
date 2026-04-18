package com.retroscope.intentions

import com.intellij.codeInsight.intention.IntentionAction
import com.intellij.openapi.editor.Editor
import com.intellij.openapi.project.Project
import com.intellij.openapi.ui.popup.JBPopupFactory
import com.intellij.openapi.ui.popup.PopupStep
import com.intellij.openapi.ui.popup.util.BaseListPopupStep
import com.intellij.psi.PsiFile
import com.retroscope.auth.AuthService
import com.retroscope.flags.FlagCreator
import com.retroscope.model.FlagCategory
import com.retroscope.psi.PsiAnchorFactory
import com.retroscope.ui.RetroIcons

/**
 * Alt+Enter on any code element → "Flag as…" → pick a category.
 * The flag attaches to the nearest enclosing method / class via [PsiAnchorFactory].
 */
class FlagIntentionAction : IntentionAction {

    override fun getText(): String = "Flag with RetroScope…"
    override fun getFamilyName(): String = "RetroScope"
    override fun startInWriteAction(): Boolean = false

    override fun isAvailable(project: Project, editor: Editor?, psiFile: PsiFile?): Boolean {
        if (editor == null || psiFile == null) return false
        return AuthService.getInstance().isAuthenticated
    }

    override fun invoke(project: Project, editor: Editor?, psiFile: PsiFile?) {
        if (editor == null || psiFile == null) return
        val caret = editor.caretModel.primaryCaret
        val anchor = PsiAnchorFactory.fromEditor(editor, caret, project) ?: return

        val categories = FlagCategory.values().toList()
        val step = object : BaseListPopupStep<FlagCategory>("Flag as…", categories) {
            override fun getTextFor(value: FlagCategory): String = RetroIcons.displayName(value)
            override fun getIconFor(value: FlagCategory) = RetroIcons.forCategory(value)
            override fun onChosen(selectedValue: FlagCategory, finalChoice: Boolean): PopupStep<*>? {
                if (finalChoice) FlagCreator.create(project, anchor, selectedValue)
                return FINAL_CHOICE
            }
        }
        JBPopupFactory.getInstance().createListPopup(step).showInBestPositionFor(editor)
    }
}
