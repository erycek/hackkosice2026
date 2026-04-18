package com.retroscope

import com.intellij.openapi.diagnostic.Logger

/**
 * Marker class + logger utility for the RetroScope plugin.
 * No runtime responsibilities — plugin lifecycle is driven by services and extensions.
 */
object RetroScopePlugin {
    const val PLUGIN_ID = "com.retroscope.plugin"
    const val NOTIFICATION_GROUP = "RetroScope"

    val LOG: Logger = Logger.getInstance("#com.retroscope")
}
