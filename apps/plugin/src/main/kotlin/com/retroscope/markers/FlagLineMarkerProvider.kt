package com.retroscope.markers

import com.intellij.codeInsight.daemon.LineMarkerInfo
import com.intellij.codeInsight.daemon.LineMarkerProvider
import com.intellij.openapi.editor.markup.GutterIconRenderer
import com.intellij.openapi.ui.popup.JBPopupFactory
import com.intellij.psi.PsiElement
import com.intellij.psi.PsiMethod
import com.retroscope.model.Flag
import com.retroscope.settings.RetroSettings
import com.retroscope.state.FlagStore
import com.retroscope.ui.RetroIcons
import org.jetbrains.kotlin.psi.KtClassOrObject
import org.jetbrains.kotlin.psi.KtNamedFunction
import org.jetbrains.kotlin.psi.psiUtil.containingClassOrObject
import javax.swing.Icon

/**
 * Puts a colored dot in the gutter next to functions / classes that have flags.
 * Clicking the dot opens a popup listing the flags on that element.
 *
 * Registered for both JAVA and kotlin in plugin.xml.
 */
class FlagLineMarkerProvider : LineMarkerProvider {

    override fun getLineMarkerInfo(element: PsiElement): LineMarkerInfo<*>? {
        if (!RetroSettings.getInstance().showGutterIcons) return null

        // Only decorate the *name* token (PsiIdentifier for Java, name identifier for Kotlin)
        // so the icon appears on the element's own line — matches JetBrains guidance.
        val (structural, anchor) = structuralFor(element) ?: return null

        val project = element.project
        val store = FlagStore.getInstance(project)
        val matching = store.snapshot().filter { matches(it, anchor) }
        if (matching.isEmpty()) return null

        val dominant = dominantCategory(matching)
        val icon: Icon = RetroIcons.forCategory(dominant)

        return LineMarkerInfo(
            element,
            element.textRange,
            icon,
            { "${matching.size} RetroScope flag${if (matching.size > 1) "s" else ""}" },
            { mouseEvent, _ ->
                val popup = JBPopupFactory.getInstance().createListPopup(
                    com.retroscope.markers.internal.FlagListPopupStep(project, matching, structural)
                )
                popup.show(com.intellij.ui.awt.RelativePoint(mouseEvent))
            },
            GutterIconRenderer.Alignment.LEFT,
            { "RetroScope flags" },
        )
    }

    private fun structuralFor(element: PsiElement): Pair<PsiElement, String>? {
        // We ONLY attach to name-identifier leaves to avoid line-marker duplication.
        // Java: PsiIdentifier whose parent is a PsiMethod / PsiClass we're interested in.
        // Kotlin: LeafPsiElement under KtNamedFunction's nameIdentifier.
        val parent = element.parent ?: return null
        return when {
            parent is PsiMethod && parent.nameIdentifier === element -> {
                parent to "${parent.containingClass?.qualifiedName ?: parent.containingFile.name}.${parent.name}"
            }
            parent is KtNamedFunction && parent.nameIdentifier === element -> {
                val cls = parent.containingClassOrObject?.fqName?.asString() ?: parent.containingFile.name
                parent to "$cls.${parent.name}"
            }
            parent is KtClassOrObject && parent.nameIdentifier === element -> {
                parent to (parent.fqName?.asString() ?: parent.name ?: parent.containingFile.name)
            }
            else -> null
        }
    }

    private fun matches(flag: Flag, anchor: String): Boolean {
        val psi = flag.psi_path ?: return false
        // Tolerate parameter-list differences with startsWith on the dotted path prefix.
        return psi == anchor || psi.startsWith("$anchor(")
    }

    private fun dominantCategory(flags: List<Flag>) =
        flags.groupingBy { it.category }.eachCount()
            .maxByOrNull { it.value }!!.key
}
