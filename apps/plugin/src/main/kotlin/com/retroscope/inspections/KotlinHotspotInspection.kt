package com.retroscope.inspections

import com.intellij.codeInspection.LocalInspectionTool
import com.intellij.codeInspection.ProblemHighlightType
import com.intellij.codeInspection.ProblemsHolder
import com.intellij.psi.PsiElementVisitor
import com.retroscope.model.Flag
import com.retroscope.model.FlagCategory
import com.retroscope.settings.RetroSettings
import com.retroscope.state.FlagStore
import org.jetbrains.kotlin.psi.KtClassOrObject
import org.jetbrains.kotlin.psi.KtNamedFunction
import org.jetbrains.kotlin.psi.KtVisitorVoid
import org.jetbrains.kotlin.psi.psiUtil.containingClassOrObject

class KotlinHotspotInspection : LocalInspectionTool() {

    override fun buildVisitor(holder: ProblemsHolder, isOnTheFly: Boolean): PsiElementVisitor {
        if (!RetroSettings.getInstance().enableHotspotInspection) return PsiElementVisitor.EMPTY_VISITOR
        val store = FlagStore.getInstance(holder.project)

        return object : KtVisitorVoid() {
            override fun visitNamedFunction(function: KtNamedFunction) {
                val id = function.nameIdentifier ?: return
                val cls = function.containingClassOrObject?.fqName?.asString() ?: function.containingFile.name
                val qname = "$cls.${function.name}"
                val flags = store.snapshot().filter { matches(it, qname) }
                val attention = flags.count { it.category == FlagCategory.ATTENTION }
                if (attention >= 3) {
                    holder.registerProblem(
                        id,
                        "Chronic hotspot: flagged $attention times by teammates. " +
                            "Consider pairing, extra review, or a queued refactor.",
                        ProblemHighlightType.WEAK_WARNING,
                    )
                }
            }

            override fun visitClassOrObject(classOrObject: KtClassOrObject) {
                val id = classOrObject.nameIdentifier ?: return
                val qname = classOrObject.fqName?.asString() ?: classOrObject.name ?: return
                val flags = store.snapshot().filter { it.psi_path == qname }
                val attention = flags.count { it.category == FlagCategory.ATTENTION }
                if (attention >= 3) {
                    holder.registerProblem(
                        id,
                        "Chronic hotspot class: $attention attention flags.",
                        ProblemHighlightType.WEAK_WARNING,
                    )
                }
            }
        }
    }

    private fun matches(flag: Flag, anchor: String): Boolean {
        val psi = flag.psi_path ?: return false
        return psi == anchor || psi.startsWith("$anchor(")
    }
}
