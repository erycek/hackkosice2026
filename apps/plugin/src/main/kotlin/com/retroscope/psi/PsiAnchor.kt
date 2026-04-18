package com.retroscope.psi

import com.intellij.openapi.editor.Caret
import com.intellij.openapi.editor.Editor
import com.intellij.openapi.project.Project
import com.intellij.openapi.vcs.ProjectLevelVcsManager
import com.intellij.openapi.vfs.VirtualFile
import com.intellij.psi.PsiClass
import com.intellij.psi.PsiDocumentManager
import com.intellij.psi.PsiElement
import com.intellij.psi.PsiFile
import com.intellij.psi.PsiMethod
import com.intellij.psi.util.PsiTreeUtil
import com.retroscope.RetroScopePlugin
import org.jetbrains.kotlin.psi.KtClassOrObject
import org.jetbrains.kotlin.psi.KtFunction
import org.jetbrains.kotlin.psi.KtNamedFunction
import org.jetbrains.kotlin.psi.psiUtil.containingClassOrObject

/**
 * A stable reference to a code element — survives reformatting (doesn't pin to
 * lines alone) and can be resolved back to a PSI element later when a flag is
 * viewed.
 *
 * psiPath format: `ClassOrFileName.methodName(paramType1, paramType2)` for Java/Kotlin.
 * For unsupported languages or non-structural selections, psiPath is null and
 * [lineStart]..[lineEnd] is the identifier.
 */
data class PsiAnchor(
    val filePath: String,   // relative to VCS root when possible, else project-relative
    val psiPath: String?,
    val lineStart: Int,     // 1-based
    val lineEnd: Int,       // 1-based, inclusive
    val gitBlobSha: String? = null,
)

object PsiAnchorFactory {

    fun fromEditor(editor: Editor, caret: Caret, project: Project): PsiAnchor? {
        val psiFile = PsiDocumentManager.getInstance(project).getPsiFile(editor.document)
            ?: return null
        val offset = caret.offset
        val element = psiFile.findElementAt(offset) ?: return fromFile(psiFile, editor, caret)
        return fromElement(element, psiFile, editor, caret)
    }

    /** Scope = just the caret line. Useful for "highlight this line" flags. */
    fun forLine(editor: Editor, caret: Caret, project: Project): PsiAnchor? {
        val psiFile = PsiDocumentManager.getInstance(project).getPsiFile(editor.document)
            ?: return null
        val vf = psiFile.virtualFile ?: return null
        val filePath = vcsRelativePath(project, vf) ?: vf.path
        val line = editor.document.getLineNumber(caret.offset) + 1
        return PsiAnchor(
            filePath = filePath,
            psiPath = null,
            lineStart = line,
            lineEnd = line,
            gitBlobSha = safeBlobSha(project, vf),
        )
    }

    /** Scope = the enclosing method / function (Java or Kotlin). */
    fun forEnclosingMethod(editor: Editor, caret: Caret, project: Project): PsiAnchor? {
        val psiFile = PsiDocumentManager.getInstance(project).getPsiFile(editor.document)
            ?: return null
        val el = psiFile.findElementAt(caret.offset) ?: return null
        val method = PsiTreeUtil.getParentOfType(el, PsiMethod::class.java, false)
            ?: PsiTreeUtil.getParentOfType(el, KtNamedFunction::class.java, false)
            ?: PsiTreeUtil.getParentOfType(el, KtFunction::class.java, false)
            ?: return null
        return fromElement(method, psiFile, editor, caret)
    }

    /** Scope = the enclosing class / object. */
    fun forEnclosingClass(editor: Editor, caret: Caret, project: Project): PsiAnchor? {
        val psiFile = PsiDocumentManager.getInstance(project).getPsiFile(editor.document)
            ?: return null
        val el = psiFile.findElementAt(caret.offset) ?: return null
        val cls = PsiTreeUtil.getParentOfType(el, PsiClass::class.java, false)
            ?: PsiTreeUtil.getParentOfType(el, KtClassOrObject::class.java, false)
            ?: return null
        return fromElement(cls, psiFile, editor, caret)
    }

    /** Scope = whole file; psiPath is null, no line range. */
    fun forFile(editor: Editor, project: Project): PsiAnchor? {
        val psiFile = PsiDocumentManager.getInstance(project).getPsiFile(editor.document)
            ?: return null
        val vf = psiFile.virtualFile ?: return null
        val filePath = vcsRelativePath(project, vf) ?: vf.path
        return PsiAnchor(
            filePath = filePath,
            psiPath = null,
            lineStart = 1,
            lineEnd = 1,
            gitBlobSha = safeBlobSha(project, vf),
        )
    }

    /** Scope = the caret's current text selection. Requires a non-empty selection. */
    fun forSelection(editor: Editor, caret: Caret, project: Project): PsiAnchor? {
        if (!caret.hasSelection()) return null
        val psiFile = PsiDocumentManager.getInstance(project).getPsiFile(editor.document)
            ?: return null
        val vf = psiFile.virtualFile ?: return null
        val filePath = vcsRelativePath(project, vf) ?: vf.path
        val doc = editor.document
        val start = doc.getLineNumber(caret.selectionStart) + 1
        val end = doc.getLineNumber(caret.selectionEnd) + 1
        return PsiAnchor(
            filePath = filePath,
            psiPath = null,
            lineStart = start,
            lineEnd = end,
            gitBlobSha = safeBlobSha(project, vf),
        )
    }

    /** Scope = no code at all. file_path is empty — sentinel for "note only". */
    fun noCode(): PsiAnchor = PsiAnchor(
        filePath = "",
        psiPath = null,
        lineStart = 1,
        lineEnd = 1,
        gitBlobSha = null,
    )

    fun fromElement(
        element: PsiElement,
        psiFile: PsiFile? = element.containingFile,
        editor: Editor? = null,
        caret: Caret? = null,
    ): PsiAnchor {
        val file: PsiFile = psiFile ?: element.containingFile
        val virtualFile: VirtualFile? = file.virtualFile
        val project = element.project

        val structural: PsiElement? = findStructuralParent(element)
        val psiPath = structural?.let { pathFor(it, file) }

        val doc = file.viewProvider.document
        val (lineStart, lineEnd) = when {
            structural != null && doc != null -> {
                val range = structural.textRange
                doc.getLineNumber(range.startOffset) + 1 to doc.getLineNumber(range.endOffset) + 1
            }
            editor != null && caret != null -> {
                val start = caret.selectionStart
                val end = caret.selectionEnd
                editor.document.getLineNumber(start) + 1 to editor.document.getLineNumber(end) + 1
            }
            else -> 1 to 1
        }

        val filePath = virtualFile?.let { vcsRelativePath(project, it) ?: it.path } ?: "<unknown>"
        val gitBlobSha = virtualFile?.let { safeBlobSha(project, it) }

        return PsiAnchor(
            filePath = filePath,
            psiPath = psiPath,
            lineStart = lineStart,
            lineEnd = lineEnd,
            gitBlobSha = gitBlobSha,
        )
    }

    private fun fromFile(psiFile: PsiFile, editor: Editor, caret: Caret): PsiAnchor {
        val vf = psiFile.virtualFile
        val filePath = vf?.let { vcsRelativePath(psiFile.project, it) ?: it.path } ?: "<unknown>"
        val start = caret.selectionStart
        val end = caret.selectionEnd
        val ls = editor.document.getLineNumber(start) + 1
        val le = editor.document.getLineNumber(end) + 1
        return PsiAnchor(filePath, psiPath = null, lineStart = ls, lineEnd = le)
    }

    /** Walk up to the nearest PsiMethod / PsiClass / KtFunction / KtClassOrObject. */
    fun findStructuralParent(element: PsiElement): PsiElement? {
        PsiTreeUtil.getParentOfType(element, PsiMethod::class.java, false)?.let { return it }
        PsiTreeUtil.getParentOfType(element, KtNamedFunction::class.java, false)?.let { return it }
        PsiTreeUtil.getParentOfType(element, KtFunction::class.java, false)?.let { return it }
        PsiTreeUtil.getParentOfType(element, PsiClass::class.java, false)?.let { return it }
        PsiTreeUtil.getParentOfType(element, KtClassOrObject::class.java, false)?.let { return it }
        return null
    }

    private fun pathFor(element: PsiElement, containingFile: PsiFile): String {
        return when (element) {
            is PsiMethod -> {
                val cls = element.containingClass?.qualifiedName ?: containingFile.name
                val params = element.parameterList.parameters.joinToString(",") {
                    it.type.presentableText
                }
                "$cls.${element.name}($params)"
            }
            is KtNamedFunction -> {
                val parent = element.containingClassOrObject?.fqName?.asString() ?: containingFile.name
                val params = element.valueParameters.joinToString(",") {
                    it.typeReference?.text ?: "?"
                }
                "$parent.${element.name}($params)"
            }
            is PsiClass -> element.qualifiedName ?: element.name ?: containingFile.name
            is KtClassOrObject -> element.fqName?.asString() ?: element.name ?: containingFile.name
            else -> containingFile.name
        }
    }

    private fun vcsRelativePath(project: Project, file: VirtualFile): String? {
        return try {
            val root = ProjectLevelVcsManager.getInstance(project).getVcsRootFor(file) ?: return null
            val rootPath = root.path
            val filePath = file.path
            if (filePath.startsWith(rootPath)) filePath.removePrefix(rootPath).trimStart('/') else null
        } catch (t: Throwable) {
            RetroScopePlugin.LOG.debug("vcsRelativePath failed: ${t.message}")
            null
        }
    }

    /** Best-effort git blob SHA. Returns null if Git4Idea is unavailable or the file isn't tracked. */
    private fun safeBlobSha(project: Project, file: VirtualFile): String? {
        // Git4Idea's concrete API for per-file blob hash is not stable across versions;
        // we opt for a null return here and let the backend resolve anchors by path.
        // The scaffold remains in place for later refinement.
        @Suppress("UNUSED_VARIABLE") val _p = project
        @Suppress("UNUSED_VARIABLE") val _f = file
        return null
    }
}
