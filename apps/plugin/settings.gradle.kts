import org.jetbrains.intellij.platform.gradle.extensions.intellijPlatform

rootProject.name = "plugin"

pluginManagement {
    plugins {
        id("org.jetbrains.kotlin.jvm") version "2.1.20"
        id("org.jetbrains.kotlin.plugin.serialization") version "2.1.20"
    }
    repositories {
        gradlePluginPortal()
        mavenCentral()
    }
}

plugins {
    id("org.gradle.toolchains.foojay-resolver-convention") version "1.0.0"
    id("org.jetbrains.intellij.platform.settings") version "2.14.0"
}

@Suppress("UnstableApiUsage")
dependencyResolutionManagement {
    // PREFER_PROJECT: project-level repositories in build.gradle.kts are used.
    // (The template uses the default PREFER_PROJECT; we mirror that instead of
    // PREFER_SETTINGS because the plugin lives in a monorepo where the root
    // settings.gradle.kts owns the settings-level repo config.)
    repositoriesMode.set(RepositoriesMode.PREFER_PROJECT)
    repositories {
        mavenCentral()
        intellijPlatform {
            defaultRepositories()
        }
    }
}
