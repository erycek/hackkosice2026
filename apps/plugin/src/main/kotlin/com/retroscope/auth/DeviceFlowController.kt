package com.retroscope.auth

import com.intellij.ide.BrowserUtil
import com.intellij.notification.NotificationGroupManager
import com.intellij.notification.NotificationType
import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.progress.ProgressIndicator
import com.intellij.openapi.progress.Task
import com.intellij.openapi.project.Project
import com.retroscope.RetroScopePlugin
import com.retroscope.model.DeviceFlowStartResponse
import com.retroscope.net.BackendClient
import com.retroscope.net.WsClient
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Drives a Google OAuth2 Device Flow sign-in against the RetroScope backend.
 *
 * Responsibilities:
 *  1. POST /auth/device/start → get user_code + verification_uri.
 *  2. Open the system browser at verification_uri.
 *  3. Show a modal dialog displaying the user_code for copy-paste.
 *  4. Poll /auth/device/poll until approved/denied/expired.
 *  5. On approval: persist the session via AuthService and start the WS client.
 */
class DeviceFlowController(private val project: Project?) {

    interface Callbacks {
        fun onStarted(info: DeviceFlowStartResponse) {}
        fun onPolling(elapsedSeconds: Int) {}
        fun onApproved() {}
        fun onError(message: String) {}
        fun onCancelled() {}
    }

    private val cancelled = AtomicBoolean(false)

    fun cancel() {
        cancelled.set(true)
    }

    /**
     * Run the device flow in a background task.
     * The [callbacks] fire on the EDT where appropriate.
     */
    fun run(callbacks: Callbacks) {
        val title = "RetroScope — Signing in"
        val task = object : Task.Backgroundable(project, title, /* canBeCancelled = */ true) {
            override fun run(indicator: ProgressIndicator) {
                indicator.isIndeterminate = true
                indicator.text = "Requesting device code…"

                val client = BackendClient.getInstance()
                val start: DeviceFlowStartResponse = try {
                    client.startDeviceFlow()
                } catch (t: Throwable) {
                    fireError(callbacks, "Could not start device flow: ${t.message}")
                    return
                }

                // Open browser + notify UI to show the code. Prefer the
                // "_complete" URL so the user_code is pre-filled — combined
                // with the web side's auto-approve effect, this means the
                // signed-in user doesn't have to type or paste anything.
                val browseUri = start.verification_uri_complete ?: start.verification_uri
                ApplicationManager.getApplication().invokeLater {
                    try {
                        BrowserUtil.browse(browseUri)
                    } catch (t: Throwable) {
                        RetroScopePlugin.LOG.warn("BrowserUtil.browse failed", t)
                    }
                    callbacks.onStarted(start)
                }

                // Poll loop
                val intervalMs = (start.interval.coerceAtLeast(1)) * 1000L
                val deadlineMs = System.currentTimeMillis() + start.expires_in * 1000L
                var elapsed = 0
                var consecutive404s = 0

                while (!cancelled.get() && !indicator.isCanceled) {
                    if (System.currentTimeMillis() > deadlineMs) {
                        fireError(callbacks, "Sign-in code expired, please try again.")
                        return
                    }
                    try {
                        Thread.sleep(intervalMs)
                    } catch (_: InterruptedException) {
                        Thread.currentThread().interrupt()
                        return
                    }
                    elapsed += (intervalMs / 1000L).toInt()
                    ApplicationManager.getApplication().invokeLater { callbacks.onPolling(elapsed) }
                    indicator.text = "Waiting for approval… (${elapsed}s)"

                    val poll = try {
                        consecutive404s = 0
                        client.pollDeviceFlow(start.device_code)
                    } catch (t: BackendClient.BackendException) {
                        // A 404 means the backend has no record of this code.
                        // If it keeps saying so for a few cycles, nothing we
                        // can do will change that — bail out with a clear
                        // message instead of polling forever.
                        if (t.status == 404) {
                            consecutive404s++
                            RetroScopePlugin.LOG.info(
                                "Poll 404 ($consecutive404s): unknown device_code — backend may have been restarted",
                            )
                            if (consecutive404s >= 3) {
                                fireError(
                                    callbacks,
                                    "Sign-in session is no longer valid. " +
                                        "Please click Sign in again.",
                                )
                                return
                            }
                            continue
                        }
                        RetroScopePlugin.LOG.info("Poll error (will retry): ${t.message}")
                        continue
                    } catch (t: Throwable) {
                        RetroScopePlugin.LOG.info("Poll error (will retry): ${t.message}")
                        continue
                    }

                    when (poll.status) {
                        "approved" -> {
                            val sInfo = poll.session
                            val user = poll.user
                            if (sInfo == null || user == null) {
                                fireError(
                                    callbacks,
                                    "Backend approved sign-in but returned an unexpected shape.",
                                )
                                return
                            }
                            // Compose the plugin-internal Session (which nests
                            // user) from the backend's flat response.
                            val session = com.retroscope.model.Session(
                                jwt = sInfo.jwt,
                                expires_at = sInfo.expires_at,
                                user = user,
                            )
                            // Clear the status-bar indicator text before we
                            // return — otherwise "Waiting for approval… (Ns)"
                            // lingers for a moment while the Task finishes.
                            indicator.text = "Signed in"
                            indicator.text2 = ""
                            AuthService.getInstance().saveSession(session)
                            WsClient.getInstance().connect()
                            notifyInfo("Signed in to RetroScope as ${user.email}.")
                            ApplicationManager.getApplication().invokeLater { callbacks.onApproved() }
                            return
                        }
                        "denied" -> {
                            fireError(callbacks, "Sign-in was denied.")
                            return
                        }
                        "expired" -> {
                            fireError(callbacks, "Sign-in code expired, please try again.")
                            return
                        }
                        /* "pending" or anything else → keep polling */
                    }
                }

                if (cancelled.get() || indicator.isCanceled) {
                    ApplicationManager.getApplication().invokeLater { callbacks.onCancelled() }
                }
            }
        }
        task.queue()
    }

    private fun fireError(callbacks: Callbacks, message: String) {
        RetroScopePlugin.LOG.warn("DeviceFlow: $message")
        notifyError(message)
        ApplicationManager.getApplication().invokeLater { callbacks.onError(message) }
    }

    private fun notifyError(message: String) {
        NotificationGroupManager.getInstance()
            .getNotificationGroup(RetroScopePlugin.NOTIFICATION_GROUP)
            .createNotification("RetroScope", message, NotificationType.ERROR)
            .notify(project)
    }

    private fun notifyInfo(message: String) {
        NotificationGroupManager.getInstance()
            .getNotificationGroup(RetroScopePlugin.NOTIFICATION_GROUP)
            .createNotification("RetroScope", message, NotificationType.INFORMATION)
            .notify(project)
    }
}
