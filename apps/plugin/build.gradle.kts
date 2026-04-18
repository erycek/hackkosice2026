import org.jetbrains.intellij.platform.gradle.TestFrameworkType

plugins {
    id("org.jetbrains.kotlin.jvm")
    id("org.jetbrains.kotlin.plugin.serialization")
    id("org.jetbrains.intellij.platform")
}

group = providers.gradleProperty("pluginGroup").get()
version = providers.gradleProperty("pluginVersion").get()

kotlin {
    jvmToolchain(21)
}

// Repositories are declared at the settings level (settings.gradle.kts
// -> dependencyResolutionManagement). Do not redeclare here.

dependencies {
    // Kotlin 2.1.x + kotlinx-serialization 1.7.x are mutually compatible.
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.7.3")

    // JUnit 4 — matches the IntelliJ Platform test framework (which is JUnit 4
    // based). Pure-Kotlin unit tests can use it without needing the IDE sandbox.
    testImplementation("junit:junit:4.13.2")

    intellijPlatform {
        intellijIdeaCommunity(providers.gradleProperty("platformVersion").get())
        bundledPlugins("com.intellij.java", "Git4Idea", "org.jetbrains.kotlin")
        testFramework(TestFrameworkType.Platform)
    }
}

intellijPlatform {
    pluginConfiguration {
        // Single source of truth for the IDE version range.
        // patchPluginXml reads these values automatically.
        ideaVersion {
            sinceBuild = "242"
            untilBuild = "243.*"
        }
    }
}

tasks {
    // IntelliJ Platform tests are JUnit 4 based — don't switch to JUnit Platform.

    // IntelliJ sandboxes inherit Gradle's default heap which is too tight for a
    // full IDE; exit code 137 (SIGKILL, OOM) is the symptom. Give the sandbox
    // a real heap so it doesn't get killed mid-startup.
    runIde {
        jvmArgs("-Xmx2g", "-Xms512m")
    }
}
