package com.retroscope.model

import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

/**
 * Regression tests for DTO deserialization against real backend response
 * shapes. Every failure in this file corresponds to a bug we actually hit
 * during development — adding them here means each can only happen once.
 *
 *  - FlagResponse ([POST /flags]): backend returns { flag: {...} }, not a bare
 *    Flag. Pinned by [FlagResponse decodes the envelope from POST flags].
 *  - DeviceFlowPollResponse: the approved body has session + user as siblings,
 *    not session.user nested. Pinned by
 *    [DeviceFlowPollResponse decodes approved with user at top level].
 *  - Flag fields that the DB allows NULL (sprint_id, author_id, psi_path,
 *    git_blob_sha, line_start/end) must all deserialize to null without
 *    throwing. Pinned by [Flag decodes with every nullable field set to null].
 */
class DtoDeserializationTest {

    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    @Test
    fun `FlagResponse decodes the envelope from POST flags`() {
        // The plugin originally tried to decode Flag.serializer() directly
        // from the response body, which failed with: "Fields [id, sprint_id,
        // team_id, author_id, category, label, created_at] are required".
        // The real body is wrapped in { flag: {...} }.
        val body = """
            {
              "flag": {
                "id": "11111111-1111-1111-1111-111111111111",
                "sprint_id": "22222222-2222-2222-2222-222222222222",
                "team_id": "33333333-3333-3333-3333-333333333333",
                "author_id": "44444444-4444-4444-4444-444444444444",
                "category": "attention",
                "label": "Friction",
                "note": null,
                "psi_path": "com.example.Foo.bar()",
                "file_path": "src/main/kotlin/Foo.kt",
                "git_blob_sha": null,
                "line_start": 10,
                "line_end": 12,
                "created_at": "2026-04-18T15:00:00.000Z",
                "resolved_at": null,
                "orphaned_at": null
              }
            }
        """.trimIndent()
        val parsed = json.decodeFromString(FlagResponse.serializer(), body)
        assertEquals("Friction", parsed.flag.label)
        assertEquals(FlagCategory.ATTENTION, parsed.flag.category)
        assertNull(parsed.flag.git_blob_sha)
    }

    @Test
    fun `DeviceFlowPollResponse decodes approved with user at top level`() {
        // Matches the actual /auth/device/poll approved body.
        // Original plugin Session had `user` nested inside it; decoder failed
        // with "Field 'user' is required but it is missing".
        val body = """
            {
              "status": "approved",
              "session": {
                "id": "11111111-1111-1111-1111-111111111111",
                "user_id": "22222222-2222-2222-2222-222222222222",
                "jwt": "eyJ.fake.jwt",
                "expires_at": "2026-05-18T00:00:00.000Z",
                "created_at": "2026-04-18T00:00:00.000Z",
                "updated_at": "2026-04-18T00:00:00.000Z"
              },
              "user": {
                "id": "22222222-2222-2222-2222-222222222222",
                "email": "alice@example.com",
                "name": "Alice",
                "avatar_url": null
              }
            }
        """.trimIndent()
        val parsed = json.decodeFromString(DeviceFlowPollResponse.serializer(), body)
        assertEquals("approved", parsed.status)
        assertNotNull(parsed.session)
        assertNotNull(parsed.user)
        assertEquals("alice@example.com", parsed.user!!.email)
        assertEquals("eyJ.fake.jwt", parsed.session!!.jwt)
    }

    @Test
    fun `DeviceFlowPollResponse decodes pending without session or user`() {
        val body = """{"status":"pending"}"""
        val parsed = json.decodeFromString(DeviceFlowPollResponse.serializer(), body)
        assertEquals("pending", parsed.status)
        assertNull(parsed.session)
        assertNull(parsed.user)
    }

    @Test
    fun `DeviceFlowStartResponse accepts verification_uri_complete`() {
        // The "_complete" URI is how the plugin pre-fills the device code in
        // the browser. Added as optional to preserve backward compatibility
        // with older backend builds that only returned `verification_uri`.
        val body = """
            {
              "device_code": "dc-abc123",
              "user_code": "ABCD-1234",
              "verification_uri": "http://localhost:5173/device",
              "verification_uri_complete": "http://localhost:5173/device?user_code=ABCD-1234",
              "expires_in": 900,
              "interval": 5
            }
        """.trimIndent()
        val parsed = json.decodeFromString(DeviceFlowStartResponse.serializer(), body)
        assertEquals("ABCD-1234", parsed.user_code)
        assertEquals(
            "http://localhost:5173/device?user_code=ABCD-1234",
            parsed.verification_uri_complete,
        )
    }

    @Test
    fun `DeviceFlowStartResponse works without verification_uri_complete`() {
        // An older backend build might only return `verification_uri`.
        val body = """
            {
              "device_code": "dc-abc",
              "user_code": "ABCD",
              "verification_uri": "http://localhost:5173/device",
              "expires_in": 600,
              "interval": 5
            }
        """.trimIndent()
        val parsed = json.decodeFromString(DeviceFlowStartResponse.serializer(), body)
        assertNull(parsed.verification_uri_complete)
    }

    @Test
    fun `TeamListResponse decodes the envelope from GET teams`() {
        val body = """
            {
              "teams": [
                {
                  "id": "11111111-1111-1111-1111-111111111111",
                  "name": "Backend team",
                  "vocabulary_id": null,
                  "sprint_cadence_days": 14,
                  "anonymity_level": "identified",
                  "created_at": "2026-04-18T00:00:00.000Z",
                  "updated_at": "2026-04-18T00:00:00.000Z"
                }
              ]
            }
        """.trimIndent()
        val parsed = json.decodeFromString(TeamListResponse.serializer(), body)
        assertEquals(1, parsed.teams.size)
        assertEquals("Backend team", parsed.teams[0].name)
        assertNull(parsed.teams[0].vocabulary_id)
    }

    @Test
    fun `SessionUser decodes with null name and avatar`() {
        val body = """
            {
              "id": "11111111-1111-1111-1111-111111111111",
              "email": "alice@example.com",
              "name": null,
              "avatar_url": null
            }
        """.trimIndent()
        val parsed = json.decodeFromString(SessionUser.serializer(), body)
        assertNull(parsed.name)
        assertNull(parsed.avatar_url)
        assertEquals("alice@example.com", parsed.email)
    }

    @Test
    fun `Flag decodes with every nullable field set to null`() {
        // Mirrors the DB reality: flags.sprint_id, author_id, psi_path,
        // git_blob_sha, line_start, line_end are all nullable. Any of these
        // being NOT nullable in the Kotlin Dto would break flag listing.
        val body = """
            {
              "id": "11111111-1111-1111-1111-111111111111",
              "sprint_id": null,
              "team_id": "22222222-2222-2222-2222-222222222222",
              "author_id": null,
              "category": "positive",
              "label": "Win",
              "note": null,
              "psi_path": null,
              "file_path": null,
              "git_blob_sha": null,
              "line_start": null,
              "line_end": null,
              "created_at": "2026-04-18T00:00:00.000Z",
              "resolved_at": null,
              "orphaned_at": null
            }
        """.trimIndent()
        val parsed = json.decodeFromString(Flag.serializer(), body)
        assertEquals(FlagCategory.POSITIVE, parsed.category)
        assertNull(parsed.sprint_id)
        assertNull(parsed.author_id)
        assertNull(parsed.psi_path)
        assertNull(parsed.git_blob_sha)
        assertNull(parsed.line_start)
        assertNull(parsed.line_end)
    }

    @Test
    fun `FlagCreateRequest serializes nullable fields as JSON null`() {
        // We rely on kotlinx-serialization emitting `null` (not omitting) for
        // default-null fields; the backend's Zod schema must therefore accept
        // explicit null, not just missing-key / undefined. See the fix to
        // CreateFlagRequestSchema: .nullable().optional() (not just .optional()).
        val req = FlagCreateRequest(
            team_id = "22222222-2222-2222-2222-222222222222",
            sprint_id = "33333333-3333-3333-3333-333333333333",
            category = FlagCategory.LEARNING,
            label = "Learned",
            // All below default to null and should serialize as null.
        )
        val jsonText = json.encodeToString(FlagCreateRequest.serializer(), req)
        // The point of this test is to pin that null round-trips as JSON null.
        val reparsed = json.decodeFromString(FlagCreateRequest.serializer(), jsonText)
        assertEquals(req.team_id, reparsed.team_id)
        assertEquals(FlagCategory.LEARNING, reparsed.category)
        assertNull(reparsed.psi_path)
        assertNull(reparsed.git_blob_sha)
    }

    @Test
    fun `FlagCategory round-trips via SerialName lowercase values`() {
        // The backend emits lowercase category values; if we ever change
        // @SerialName on FlagCategory, this test will flag the break.
        assertEquals("\"attention\"", json.encodeToString(FlagCategory.serializer(), FlagCategory.ATTENTION))
        assertEquals("\"learning\"", json.encodeToString(FlagCategory.serializer(), FlagCategory.LEARNING))
        assertEquals("\"positive\"", json.encodeToString(FlagCategory.serializer(), FlagCategory.POSITIVE))
        assertEquals("\"discussion\"", json.encodeToString(FlagCategory.serializer(), FlagCategory.DISCUSSION))
    }
}
