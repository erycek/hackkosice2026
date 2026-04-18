package com.retroscope.intentions

import com.intellij.codeInsight.intention.IntentionAction
import com.intellij.openapi.editor.Editor
import com.intellij.openapi.project.Project
import com.intellij.psi.PsiFile
import com.retroscope.auth.AuthService
import com.retroscope.flags.FlagCreationDialog

/**
 * Alt+Enter on any code element → "Flag with RetroScope…"
 *
 * Opens the rich creation dialog (category + scope + note). The dialog figures
 * out which anchor to compute from the editor/caret based on the selected
 * scope — this action just hands the editor context over.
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
        if (editor == null) return
        val caret = editor.caretModel.primaryCaret
        FlagCreationDialog(project, editor, caret).show()
    }
}
