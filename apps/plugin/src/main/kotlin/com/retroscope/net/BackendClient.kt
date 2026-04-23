package com.retroscope.net

import com.intellij.openapi.application.ApplicationManager
import com.retroscope.RetroScopePlugin
import com.retroscope.auth.AuthService
import com.retroscope.model.ActionItemListResponse
import com.retroscope.model.CurrentSprintResponse
import com.retroscope.model.DailyReport
import com.retroscope.model.DailyReportCreateRequest
import com.retroscope.model.DailyReportResponse
import com.retroscope.model.DeviceFlowPollResponse
import com.retroscope.model.DeviceFlowStartResponse
import com.retroscope.model.Flag
import com.retroscope.model.FlagCreateRequest
import com.retroscope.model.FlagListResponse
import com.retroscope.model.FlagResponse
import com.retroscope.model.SessionUser
import com.retroscope.model.TeamListResponse
import com.retroscope.model.VocabularyResponse
import com.retroscope.settings.RetroSettings
import kotlinx.serialization.json.Json
import java.net.URI
import java.net.URLEncoder
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.nio.charset.StandardCharsets
import java.time.Duration

/**
 * HTTP wrapper around the RetroScope backend. Uses Java 11 [HttpClient] — no extra deps.
 * JSON via kotlinx-serialization.
 */
class BackendClient {

    private val http: HttpClient = HttpClient.newBuilder()
        .connectTimeout(Duration.ofSeconds(10))
        .version(HttpClient.Version.HTTP_1_1)
        .build()

    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    fun startDeviceFlow(): DeviceFlowStartResponse {
        // Backend accepts no body; sending one with Content-Type: application/json
        // can produce Fastify FST_ERR_CTP_INVALID_CONTENT_LENGTH when Java's
        // HttpClient negotiates in ways Fastify doesn't like.
        val req = HttpRequest.newBuilder()
            .uri(URI.create("${backendUrl()}/auth/device/start"))
            .timeout(Duration.ofSeconds(15))
            .POST(HttpRequest.BodyPublishers.noBody())
            .build()
        val body = send(req)
        return json.decodeFromString(DeviceFlowStartResponse.serializer(), body)
    }

    fun pollDeviceFlow(deviceCode: String): DeviceFlowPollResponse {
        val encoded = URLEncoder.encode(deviceCode, StandardCharsets.UTF_8)
        val req = HttpRequest.newBuilder()
            .uri(URI.create("${backendUrl()}/auth/device/poll?device_code=$encoded"))
            .timeout(Duration.ofSeconds(15))
            .GET()
            .build()
        val body = send(req)
        return json.decodeFromString(DeviceFlowPollResponse.serializer(), body)
    }

    fun me(): SessionUser {
        val req = authedGet("/auth/me")
        val body = send(req)
        return json.decodeFromString(SessionUser.serializer(), body)
    }

    /** List teams the signed-in user is a member of. */
    fun listTeams(): TeamListResponse {
        val req = authedGet("/teams")
        val body = send(req)
        return json.decodeFromString(TeamListResponse.serializer(), body)
    }

    /** Team's current vocabulary (label + category mapping). */
    fun getVocabulary(teamId: String): VocabularyResponse {
        val encoded = URLEncoder.encode(teamId, StandardCharsets.UTF_8)
        val req = authedGet("/teams/$encoded/vocabulary")
        val body = send(req)
        return json.decodeFromString(VocabularyResponse.serializer(), body)
    }

    fun listFlagsForCurrentSprint(teamId: String): FlagListResponse {
        val encoded = URLEncoder.encode(teamId, StandardCharsets.UTF_8)
        val req = authedGet("/flags?team_id=$encoded&sprint=current")
        val body = send(req)
        return json.decodeFromString(FlagListResponse.serializer(), body)
    }

    fun createFlag(request: FlagCreateRequest): Flag {
        val bodyJson = json.encodeToString(FlagCreateRequest.serializer(), request)
        val req = authedPost("/flags", bodyJson)
        val body = send(req)
        // Backend envelope is `{ flag: {...} }`, not a bare Flag object.
        return json.decodeFromString(FlagResponse.serializer(), body).flag
    }

    /** List action items for the team (all sprints, open + in_progress only). */
    fun listActionItems(teamId: String): ActionItemListResponse {
        val encoded = URLEncoder.encode(teamId, StandardCharsets.UTF_8)
        val req = authedGet("/action-items?team_id=$encoded")
        val body = send(req)
        return json.decodeFromString(ActionItemListResponse.serializer(), body)
    }

    fun currentSprint(teamId: String): CurrentSprintResponse {
        val encoded = URLEncoder.encode(teamId, StandardCharsets.UTF_8)
        val req = authedGet("/sprints/current?team_id=$encoded")
        val body = send(req)
        return json.decodeFromString(CurrentSprintResponse.serializer(), body)
    }

    /** Submit a developer's daily standup report for the team/sprint. */
    fun submitDailyReport(request: DailyReportCreateRequest): DailyReport {
        val bodyJson = json.encodeToString(DailyReportCreateRequest.serializer(), request)
        val req = authedPost("/daily-reports", bodyJson)
        val body = send(req)
        return json.decodeFromString(DailyReportResponse.serializer(), body).daily_report
    }

    /** Fast health probe — used by "Test connection" in settings. */
    fun healthCheck(): Boolean {
        return try {
            val req = HttpRequest.newBuilder()
                .uri(URI.create("${backendUrl()}/health"))
                .timeout(Duration.ofSeconds(5))
                .GET()
                .build()
            val resp = http.send(req, HttpResponse.BodyHandlers.discarding())
            resp.statusCode() in 200..299
        } catch (t: Throwable) {
            RetroScopePlugin.LOG.info("healthCheck failed: ${t.message}")
            false
        }
    }

    /* --- internals --- */

    private fun backendUrl(): String = RetroSettings.getInstance().backendUrl.trimEnd('/')

    private fun authedGet(path: String): HttpRequest {
        val b = HttpRequest.newBuilder()
            .uri(URI.create("${backendUrl()}$path"))
            .timeout(Duration.ofSeconds(15))
            .GET()
        attachAuth(b)
        return b.build()
    }

    private fun authedPost(path: String, body: String): HttpRequest {
        val b = HttpRequest.newBuilder()
            .uri(URI.create("${backendUrl()}$path"))
            .timeout(Duration.ofSeconds(15))
            .header("Content-Type", "application/json")
            .POST(HttpRequest.BodyPublishers.ofString(body))
        attachAuth(b)
        return b.build()
    }

    private fun attachAuth(b: HttpRequest.Builder) {
        val jwt = AuthService.getInstance().currentSession?.jwt ?: return
        b.header("Authorization", "Bearer $jwt")
    }

    private fun send(req: HttpRequest): String {
        val resp = http.send(req, HttpResponse.BodyHandlers.ofString())
        if (resp.statusCode() !in 200..299) {
            val msg = "HTTP ${resp.statusCode()} for ${req.method()} ${req.uri()}: ${resp.body()}"
            RetroScopePlugin.LOG.warn(msg)
            throw BackendException(resp.statusCode(), msg)
        }
        return resp.body()
    }

    class BackendException(val status: Int, message: String) : RuntimeException(message)

    companion object {
        @JvmStatic
        fun getInstance(): BackendClient =
            ApplicationManager.getApplication().getService(BackendClient::class.java)
    }
}
