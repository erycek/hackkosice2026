package com.retroscope.settings

import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.components.PersistentStateComponent
import com.intellij.openapi.components.State
import com.intellij.openapi.components.Storage
import com.intellij.util.xmlb.XmlSerializerUtil

@State(
    name = "RetroSettings",
    storages = [Storage("retroscope.xml")],
)
class RetroSettings : PersistentStateComponent<RetroSettings> {

    /* Backend / team */
    var backendUrl: String = "http://localhost:3001"
    var teamId: String = ""

    /* User metadata cached from last sign-in (the JWT itself lives in PasswordSafe). */
    var userId: String = ""
    var userEmail: String = ""
    var userName: String = ""
    var userAvatarUrl: String = ""

    /* Vocabulary */
    var vocabularyMode: String = "work-reflection"  // work-reflection | feeling-based | minimal | custom

    /* Editor integration toggles */
    var showInlayHints: Boolean = true
    var showGutterIcons: Boolean = true
    var enableHotspotInspection: Boolean = true

    /* Trigger prompts */
    var enableBuildPrompts: Boolean = true
    var enableCommitPrompts: Boolean = true

    override fun getState(): RetroSettings = this

    override fun loadState(state: RetroSettings) {
        XmlSerializerUtil.copyBean(state, this)
    }

    companion object {
        @JvmStatic
        fun getInstance(): RetroSettings =
            ApplicationManager.getApplication().getService(RetroSettings::class.java)
    }
}
