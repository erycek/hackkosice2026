package com.retroscope.markers

import com.intellij.codeInsight.hints.declarative.InlayHintsCollector
import com.intellij.codeInsight.hints.declarative.InlayHintsProvider
import com.intellij.codeInsight.hints.declarative.InlayTreeSink
import com.intellij.codeInsight.hints.declarative.InlineInlayPosition
import com.intellij.codeInsight.hints.declarative.SharedBypassCollector
import com.intellij.openapi.editor.Editor
import com.intellij.psi.PsiElement
import com.intellij.psi.PsiMethod
import com.retroscope.model.Flag
import com.retroscope.model.FlagCategory
import com.retroscope.settings.RetroSettings
import com.retroscope.state.FlagStore
import org.jetbrains.kotlin.psi.KtNamedFunction
import org.jetbrains.kotlin.psi.psiUtil.containingClassOrObject

/**
 * Declarative inlay hints provider.
 * For every method / named function with flags, render an inline hint after the
 * signature like: "· 2 friction · 1 question".
 *
 * Registered in plugin.xml via <codeInsight.declarativeInlayProvider language="..."/>
 */
class FlagInlayHintsProvider : InlayHintsProvider {

    override fun createCollector(file: com.intellij.psi.PsiFile, editor: Editor): InlayHintsCollector {
        return FlagInlayHintsCollector(file.project)
    }
}

private class FlagInlayHintsCollector(
    private val project: com.intellij.openapi.project.Project,
) : SharedBypassCollector {

    override fun collectFromElement(element: PsiElement, sink: InlayTreeSink) {
        if (!RetroSettings.getInstance().showInlayHints) return

        val (structuralName, rangeStart) = when (element) {
            is PsiMethod -> {
                val id = element.nameIdentifier ?: return
                val name = "${element.containingClass?.qualifiedName ?: element.containingFile.name}.${element.name}"
                val params = element.parameterList
                name to params.textRange.endOffset
            }
            is KtNamedFunction -> {
                val id = element.nameIdentifier ?: return
                val cls = element.containingClassOrObject?.fqName?.asString() ?: element.containingFile.name
                val name = "$cls.${element.name}"
                val end = element.valueParameterList?.textRange?.endOffset ?: id.textRange.endOffset
                name to end
            }
            else -> return
        }

        val flags = FlagStore.getInstance(project).snapshot()
            .filter { matches(it, structuralName) }
        if (flags.isEmpty()) return

        val summary = summarize(flags)
        sink.addPresentation(
            InlineInlayPosition(rangeStart, relatedToPrevious = true),
            hasBackground = true,
        ) {
            text("  $summary")
        }
    }

    private fun matches(flag: Flag, anchor: String): Boolean {
        val psi = flag.psi_path ?: return false
        return psi == anchor || psi.startsWith("$anchor(")
    }

    private fun summarize(flags: List<Flag>): String {
        val byCat = flags.groupingBy { it.category }.eachCount()
        return FlagCategory.values().mapNotNull { cat ->
            byCat[cat]?.let { n ->
                val label = when (cat) {
                    FlagCategory.ATTENTION  -> if (n == 1) "friction" else "friction"
                    FlagCategory.LEARNING   -> "learned"
                    FlagCategory.POSITIVE   -> "wins"
                    FlagCategory.DISCUSSION -> "questions"
                }
                "$n $label"
            }
        }.joinToString(" · ", prefix = "· ")
    }
}
