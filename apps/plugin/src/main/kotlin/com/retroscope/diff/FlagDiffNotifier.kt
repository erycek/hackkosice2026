package com.retroscope.diff

import com.intellij.openapi.util.Key

/**
 * Placeholder for F10 diff view integration.
 * The KEY_ENABLED user-data key is reserved for a future diff overlay that
 * decorates the gutter with flag icons during code review.
 */
object FlagDiffNotifier {
    val KEY_ENABLED: Key<Boolean> = Key.create("retroscope.diff.enabled")
}
