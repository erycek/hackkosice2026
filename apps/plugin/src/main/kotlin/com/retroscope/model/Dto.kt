package com.retroscope.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement

/**
 * DTOs mirroring the shapes defined in `packages/protocol` — only those actually
 * consumed by the plugin. Keep in sync with the protocol package.
 */

@Serializable
data class SessionUser(
    val id: String,
    val email: String,
    val name: String? = null,
    val avatar_url: String? = null,
)

@Serializable
data class Session(
    val jwt: String,
    val expires_at: String,
    val user: SessionUser,
)

@Serializable
data class SessionResponse(val session: Session)

@Serializable
data class DeviceFlowStartResponse(
    val device_code: String,
    val user_code: String,
    val verification_uri: String,
    val verification_uri_complete: String? = null,
    val expires_in: Int,
    val interval: Int,
)

/** Flat session shape returned by the backend (no nested user). */
@Serializable
data class DeviceSessionInfo(
    val id: String,
    val user_id: String,
    val jwt: String,
    val expires_at: String,
    val created_at: String? = null,
    val updated_at: String? = null,
)

@Serializable
data class DeviceFlowPollResponse(
    val status: String,            // "pending" | "approved" | "denied" | "expired"
    // Backend returns session + user as SIBLINGS (not session.user nested).
    val session: DeviceSessionInfo? = null,
    val user: SessionUser? = null,
    val error: String? = null,
)

@Serializable
enum class FlagCategory {
    @SerialName("positive") POSITIVE,
    @SerialName("attention") ATTENTION,
    @SerialName("discussion") DISCUSSION,
    @SerialName("learning") LEARNING,
}

@Serializable
data class Flag(
    val id: String,
    val sprint_id: String? = null,
    val team_id: String,
    val author_id: String? = null,
    val author_name: String? = null,
    val category: FlagCategory,
    val label: String,
    val note: String? = null,
    val psi_path: String? = null,
    val file_path: String? = null,
    val git_blob_sha: String? = null,
    val line_start: Int? = null,
    val line_end: Int? = null,
    val created_at: String,
    val updated_at: String? = null,
    val resolved_at: String? = null,
    val orphaned_at: String? = null,
)

@Serializable
data class FlagListResponse(val flags: List<Flag>)

@Serializable
data class ActionItemListResponse(val action_items: List<ActionItem>)

/** Envelope returned by POST /flags and PATCH /flags/:id. */
@Serializable
data class FlagResponse(val flag: Flag)

/** Request body for POST /flags. */
@Serializable
data class FlagCreateRequest(
    val team_id: String,
    val sprint_id: String,
    val category: FlagCategory,
    val label: String,
    val note: String? = null,
    val psi_path: String? = null,
    val file_path: String? = null,
    val git_blob_sha: String? = null,
    val line_start: Int? = null,
    val line_end: Int? = null,
)

@Serializable
data class Team(
    val id: String,
    val name: String,
    val vocabulary_id: String? = null,
    val sprint_cadence_days: Int,
    val anonymity_level: String,
    val created_at: String,
    val updated_at: String,
)

@Serializable
data class TeamListResponse(val teams: List<Team>)

@Serializable
data class VocabularyConfigEntry(
    val label: String,
    val category: FlagCategory,
)

@Serializable
data class Vocabulary(
    val id: String,
    val team_id: String,
    val name: String,
    val mode: String,
    val config_json: Map<String, VocabularyConfigEntry>,
    val created_at: String,
    val updated_at: String,
)

@Serializable
data class VocabularyResponse(val vocabulary: Vocabulary? = null)

@Serializable
data class Sprint(
    val id: String,
    val team_id: String,
    val name: String,
    val starts_at: String,
    val ends_at: String,
    val state: String, // planning | active | closed
)

@Serializable
data class CurrentSprintResponse(val sprint: Sprint?)

@Serializable
data class ActionItem(
    val id: String,
    val sprint_id: String? = null,
    val team_id: String,
    val title: String,
    val description: String? = null,
    val state: String = "open", // open | in_progress | completed | abandoned
    val target_flag_ids: List<String> = emptyList(),
    val external_ref: String? = null,
    val created_at: String,
    val completed_at: String? = null,
)

@Serializable
data class DailyReport(
    val id: String,
    val team_id: String,
    val author_id: String? = null,
    val author_name: String? = null,
    val sprint_id: String? = null,
    val report_date: String,      // YYYY-MM-DD
    val completed: String,
    val planned: String? = null,
    val blockers: String? = null,
    val created_at: String,
)

@Serializable
data class DailyReportCreateRequest(
    val team_id: String,
    val sprint_id: String? = null,
    val completed: String,
    val planned: String? = null,
    val blockers: String? = null,
)

@Serializable
data class DailyReportResponse(val daily_report: DailyReport)

/* ---- WebSocket protocol ----
 * The server emits discriminated messages with an envelope {type, ts, actor_id?, payload}.
 * We decode a loose envelope here and extract the payload per type.
 */

@Serializable
data class WsSubscribe(
    val type: String = "subscribe",
    val ts: String = "",
    val payload: SubscribePayload,
) {
    @Serializable
    data class SubscribePayload(val team_id: String)
}

/**
 * Generic server message shape. The server sends one of:
 *   flag:created / flag:updated / flag:deleted (payload = Flag or {id})
 *   action-item:created / action-item:updated  (payload = ActionItem)
 *   sprint:updated, team:updated, presence:*, error
 *
 * We decode the envelope and let callers dispatch based on [type].
 */
@Serializable
data class ServerMessage(
    val type: String,
    val ts: String? = null,
    val actor_id: String? = null,
    val payload: JsonElement? = null,
)
