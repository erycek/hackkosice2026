package com.retroscope.ui

import com.intellij.openapi.util.IconLoader
import com.retroscope.model.FlagCategory
import com.retroscope.state.VocabularyState
import java.awt.Color
import javax.swing.Icon

/**
 * Centralized icon + label registry.
 *
 * Icons live under `src/main/resources/icons/` and are loaded via
 * [IconLoader] so the platform handles retina scaling and dark/light
 * adaptation automatically.
 *
 * Labels ([shortLabel]) are *vocabulary-aware*: they read the current team's
 * vocabulary from [VocabularyState] and fall back to the canonical hardcoded
 * label if nothing is loaded. This is what makes "Friction" renameable to
 * "Painful" per team without touching plugin code.
 */
object RetroIcons {
    val Attention: Icon = IconLoader.getIcon("/icons/attention.svg", RetroIcons::class.java)
    val Learning: Icon  = IconLoader.getIcon("/icons/learning.svg", RetroIcons::class.java)
    val Positive: Icon  = IconLoader.getIcon("/icons/positive.svg", RetroIcons::class.java)
    val Discussion: Icon = IconLoader.getIcon("/icons/discussion.svg", RetroIcons::class.java)

    fun forCategory(c: FlagCategory): Icon = when (c) {
        FlagCategory.ATTENTION  -> Attention
        FlagCategory.LEARNING   -> Learning
        FlagCategory.POSITIVE   -> Positive
        FlagCategory.DISCUSSION -> Discussion
    }

    /** Accent color for a category — used in chip borders / backgrounds. */
    fun colorFor(c: FlagCategory): Color = when (c) {
        FlagCategory.ATTENTION  -> Color(0xE06C75)  // warm red
        FlagCategory.LEARNING   -> Color(0x61AFEF)  // blue
        FlagCategory.POSITIVE   -> Color(0x98C379)  // green
        FlagCategory.DISCUSSION -> Color(0xC678DD)  // purple
    }

    fun displayName(c: FlagCategory): String = when (c) {
        FlagCategory.ATTENTION  -> "Attention (Friction / Scared / Concern)"
        FlagCategory.LEARNING   -> "Learning (Learned / Insight)"
        FlagCategory.POSITIVE   -> "Positive (Win / Proud)"
        FlagCategory.DISCUSSION -> "Discussion (Question / Discuss)"
    }

    /** Vocab-aware short label — "Friction" unless the team renamed it. */
    fun shortLabel(c: FlagCategory): String = VocabularyState.getInstance().labelFor(c)

    /** Hardcoded fallback — ignores the vocab. Useful for tooltips. */
    fun canonicalLabel(c: FlagCategory): String = when (c) {
        FlagCategory.ATTENTION  -> "Friction"
        FlagCategory.LEARNING   -> "Learned"
        FlagCategory.POSITIVE   -> "Win"
        FlagCategory.DISCUSSION -> "Discuss"
    }
}
