package com.example.ads

import android.app.Activity

/**
 * Consent status abstraction aligned with Google's User Messaging Platform (UMP) SDK.
 */
enum class ConsentStatus {
    DISABLED,
    NOT_REQUIRED,
    REQUIRED,
    OBTAINED,
    DENIED,
    ERROR
}

/**
 * Consent management boundary for Google User Messaging Platform (UMP).
 *
 * FUTURE ADMOB + UMP INTEGRATION GUIDE:
 * 1. Add `com.google.android.ump:user-messaging-platform` in `gradle/libs.versions.toml` and `app/build.gradle.kts`.
 * 2. Configure GDPR / EEA / UK / US state privacy messages in your AdMob console -> Privacy & messaging.
 * 3. Create a concrete `UmpConsentManager(context)` implementing [ConsentManager]:
 *    - Call `UserMessagingPlatform.getConsentInformation(activity)`
 *    - Invoke `consentInformation.requestConsentInfoUpdate(activity, params, ...)`
 *    - Inside success listener, invoke `UserMessagingPlatform.loadAndShowConsentFormIfRequired(activity) { ... }`
 *    - Expose `canRequestAds = consentInformation.canRequestAds()`
 *    - Wire `showPrivacyOptionsForm(activity)` to a Settings button whenever
 *      `consentInformation.privacyOptionsRequirementStatus == PrivacyOptionsRequirementStatus.REQUIRED`.
 * 4. Update `PRIVACY_POLICY.md`, `privacy-policy.html`, and Google Play Data Safety before shipping.
 */
interface ConsentManager {
    val status: ConsentStatus
    fun canRequestAds(): Boolean
    fun isPrivacyOptionsRequired(): Boolean
    fun requestConsentUpdateIfNeeded(activity: Activity, onComplete: (canRequestAds: Boolean) -> Unit)
    fun showPrivacyOptionsForm(activity: Activity, onDismissed: () -> Unit)
}

/**
 * Default offline no-op consent manager used whenever [AdFeatureFlags.ADS_ENABLED] is `false`.
 * Never makes network calls, never displays popups, and never blocks app startup.
 */
class DisabledConsentManager : ConsentManager {
    override val status: ConsentStatus = ConsentStatus.DISABLED

    override fun canRequestAds(): Boolean = false

    override fun isPrivacyOptionsRequired(): Boolean = false

    override fun requestConsentUpdateIfNeeded(
        activity: Activity,
        onComplete: (canRequestAds: Boolean) -> Unit
    ) {
        onComplete(false)
    }

    override fun showPrivacyOptionsForm(activity: Activity, onDismissed: () -> Unit) {
        onDismissed()
    }
}
