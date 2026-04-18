package com.retroscope.ui

import com.intellij.openapi.util.IconLoader
import com.retroscope.model.FlagCategory
import javax.swing.Icon

/**
 * Centralized icon registry. Icons live under `src/main/resources/icons/`
 * and are loaded via [IconLoader] so the platform handles retina scaling
 * and dark/light adaptation automatically.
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

    fun displayName(c: FlagCategory): String = when (c) {
        FlagCategory.ATTENTION  -> "Attention (Friction / Scared / Concern)"
        FlagCategory.LEARNING   -> "Learning (Learned / Insight)"
        FlagCategory.POSITIVE   -> "Positive (Win / Proud)"
        FlagCategory.DISCUSSION -> "Discussion (Question / Discuss)"
    }

    fun shortLabel(c: FlagCategory): String = when (c) {
        FlagCategory.ATTENTION  -> "Friction"
        FlagCategory.LEARNING   -> "Learned"
        FlagCategory.POSITIVE   -> "Win"
        FlagCategory.DISCUSSION -> "Discuss"
    }
}
