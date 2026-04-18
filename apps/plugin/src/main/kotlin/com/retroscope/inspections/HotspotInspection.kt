package com.retroscope.inspections

import com.intellij.codeInspection.AbstractBaseJavaLocalInspectionTool
import com.intellij.codeInspection.ProblemHighlightType
import com.intellij.codeInspection.ProblemsHolder
import com.intellij.psi.JavaElementVisitor
import com.intellij.psi.PsiClass
import com.intellij.psi.PsiElementVisitor
import com.intellij.psi.PsiMethod
import com.retroscope.model.Flag
import com.retroscope.model.FlagCategory
import com.retroscope.settings.RetroSettings
import com.retroscope.state.FlagStore

/**
 * Warns when editing a method / class that has accumulated ≥ 3 Attention flags.
 * Fires in Java (Kotlin sister class below).
 */
class HotspotInspection : AbstractBaseJavaLocalInspectionTool() {

    override fun buildVisitor(holder: ProblemsHolder, isOnTheFly: Boolean): PsiElementVisitor {
        if (!RetroSettings.getInstance().enableHotspotInspection) return PsiElementVisitor.EMPTY_VISITOR
        val project = holder.project
        val store = FlagStore.getInstance(project)

        return object : JavaElementVisitor() {
            override fun visitMethod(method: PsiMethod) {
                val id = method.nameIdentifier ?: return
                val qname = "${method.containingClass?.qualifiedName ?: method.containingFile.name}.${method.name}"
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

            override fun visitClass(aClass: PsiClass) {
                val id = aClass.nameIdentifier ?: return
                val qname = aClass.qualifiedName ?: aClass.name ?: return
                val flags = store.snapshot().filter { it.psi_path == qname }
                val attention = flags.count { it.category == FlagCategory.ATTENTION }
                if (attention >= 3) {
                    holder.registerProblem(
                        id,
                        "Chronic hotspot class: $attention attention flags. " +
                            "Investigate responsibility boundaries.",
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
