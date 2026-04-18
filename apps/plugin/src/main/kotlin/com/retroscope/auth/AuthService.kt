package com.retroscope.auth

import com.intellij.credentialStore.CredentialAttributes
import com.intellij.credentialStore.Credentials
import com.intellij.credentialStore.generateServiceName
import com.intellij.ide.passwordSafe.PasswordSafe
import com.intellij.openapi.application.ApplicationManager
import com.retroscope.RetroScopePlugin
import com.retroscope.model.Session
import com.retroscope.model.SessionUser
import com.retroscope.settings.RetroSettings
import java.util.concurrent.CopyOnWriteArrayList

/**
 * Application-wide holder of the current RetroScope session.
 *
 *  - JWT lives in [PasswordSafe] (IntelliJ's credential store).
 *  - User metadata (email, name, avatar) is mirrored into [RetroSettings] so that
 *    the UI can render a signed-in header even before PasswordSafe is unlocked.
 *  - Listeners (typically UI panels) are notified whenever the session changes.
 */
class AuthService {

    @Volatile
    private var current: Session? = null

    private val listeners = CopyOnWriteArrayList<() -> Unit>()

    init {
        loadFromPasswordSafe()
    }

    val currentSession: Session?
        get() = current

    val currentUser: SessionUser?
        get() = current?.user

    val isAuthenticated: Boolean
        get() = current != null

    fun addListener(listener: () -> Unit) {
        listeners.add(listener)
    }

    fun removeListener(listener: () -> Unit) {
        listeners.remove(listener)
    }

    fun saveSession(session: Session) {
        current = session
        storeJwt(session.jwt)

        val settings = RetroSettings.getInstance()
        settings.userId = session.user.id
        settings.userEmail = session.user.email
        settings.userName = session.user.name ?: ""
        settings.userAvatarUrl = session.user.avatar_url ?: ""

        fireChanged()
    }

    fun signOut() {
        current = null
        storeJwt(null)

        val settings = RetroSettings.getInstance()
        settings.userId = ""
        settings.userEmail = ""
        settings.userName = ""
        settings.userAvatarUrl = ""

        fireChanged()
    }

    private fun loadFromPasswordSafe() {
        val jwt = PasswordSafe.instance.getPassword(credentialAttributes()) ?: return
        val settings = RetroSettings.getInstance()
        if (settings.userId.isEmpty() || settings.userEmail.isEmpty()) {
            // Metadata missing — we have a stale JWT; treat as not signed in.
            storeJwt(null)
            return
        }
        current = Session(
            jwt = jwt,
            // We don't persist expires_at — the backend will reject expired tokens and
            // the UI prompts a re-sign-in. Use sentinel so DTO is valid.
            expires_at = "",
            user = SessionUser(
                id = settings.userId,
                email = settings.userEmail,
                name = settings.userName.takeIf { it.isNotEmpty() },
                avatar_url = settings.userAvatarUrl.takeIf { it.isNotEmpty() },
            ),
        )
    }

    private fun storeJwt(jwt: String?) {
        val attrs = credentialAttributes()
        if (jwt == null) {
            PasswordSafe.instance.set(attrs, null)
        } else {
            PasswordSafe.instance.set(attrs, Credentials("retroscope", jwt))
        }
    }

    private fun credentialAttributes(): CredentialAttributes =
        CredentialAttributes(generateServiceName("RetroScope", KEY))

    private fun fireChanged() {
        for (l in listeners) {
            try {
                l.invoke()
            } catch (t: Throwable) {
                RetroScopePlugin.LOG.warn("AuthService listener threw", t)
            }
        }
    }

    companion object {
        private const val KEY = "retroscope.session.jwt"

        @JvmStatic
        fun getInstance(): AuthService =
            ApplicationManager.getApplication().getService(AuthService::class.java)
    }
}
