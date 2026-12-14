package com.example.ads

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.pm.PackageManager
import android.provider.Settings
import androidx.core.content.ContextCompat

/**
 * Centralized native ad coordinator for NEON LEGENDS 3D.
 *
 * Keeps all ad logic decoupled from Three.js / WebView gameplay loops and strictly honors
 * [AdConfig.isEnabled] (defaulting to [AdFeatureFlags.ADS_ENABLED] == `false`).
 *
 * When [AdConfig.isEnabled] is `false`:
 * - [initialize] is a strict no-op (no Mobile Ads SDK init, no UMP network calls).
 * - All placement queries return `false`.
 * - Interstitial / Rewarded callbacks immediately continue gameplay without delays or fake ads.
 *
 * FUTURE GOOGLE ADMOB SDK INTEGRATION POINT:
 * 1. Set [AdFeatureFlags.ADS_ENABLED] = `true` (or inject via build config) only after store setup.
 * 2. Uncomment Google Mobile Ads + UMP dependencies in `app/build.gradle.kts` & `gradle/libs.versions.toml`.
 * 3. Uncomment `APPLICATION_ID` meta-data and `INTERNET` / `ACCESS_NETWORK_STATE` permissions in `AndroidManifest.xml`.
 * 4. Replace `DisabledConsentManager` with a real `UmpConsentManager`.
 * 5. Inside [initialize], after [ConsentManager.requestConsentUpdateIfNeeded] confirms `canRequestAds()`,
 *    call `MobileAds.initialize(activity) {}` on a background thread and swap in real
 *    `AdMobBannerAdHandler`, `AdMobInterstitialAdHandler`, and `AdMobRewardedAdHandler`.
 */
class AdManager(
    override val config: AdConfig = AdConfig(isEnabled = AdFeatureFlags.ADS_ENABLED),
    val consentManager: ConsentManager = DisabledConsentManager(),
    private val bannerHandler: BannerAdHandler = NoOpBannerAdHandler(),
    private val interstitialHandler: InterstitialAdHandler = NoOpInterstitialAdHandler(),
    private val rewardedHandler: RewardedAdHandler = NoOpRewardedAdHandler(),
    private val networkChecker: (Context) -> Boolean = ::defaultIsNetworkAvailable,
    private val clockMs: () -> Long = { System.currentTimeMillis() }
) : AdController {

    private var initialized: Boolean = false
    private var lastInterstitialShownAtMs: Long = 0L

    override val consentState: AdConsentState
        get() = when (consentManager.status) {
            ConsentStatus.DISABLED -> AdConsentState.UNKNOWN
            ConsentStatus.NOT_REQUIRED -> AdConsentState.NOT_REQUIRED
            ConsentStatus.REQUIRED -> AdConsentState.UNKNOWN
            ConsentStatus.OBTAINED -> AdConsentState.OBTAINED
            ConsentStatus.DENIED, ConsentStatus.ERROR -> AdConsentState.DENIED
        }

    fun isEnabled(): Boolean = config.isEnabled

    fun isInitialized(): Boolean = initialized

    fun bannerState(): AdLoadState = if (config.isEnabled) bannerHandler.state else AdLoadState.Disabled

    fun interstitialState(): AdLoadState =
        if (config.isEnabled) interstitialHandler.state else AdLoadState.Disabled

    fun rewardedState(): AdLoadState =
        if (config.isEnabled) rewardedHandler.state else AdLoadState.Disabled

    /**
     * Initializes UMP consent and Mobile Ads SDK ONLY when [AdConfig.isEnabled] is `true`.
     * Safe offline: skips initialization cleanly when offline or disabled.
     */
    fun initialize(activity: Activity, onReady: (adsActive: Boolean) -> Unit = {}) {
        if (!config.isEnabled) {
            initialized = false
            onReady(false)
            return
        }

        if (!networkChecker(activity.applicationContext)) {
            onReady(false)
            return
        }

        consentManager.requestConsentUpdateIfNeeded(activity) { canRequestAds ->
            if (!canRequestAds || !config.isEnabled) {
                onReady(false)
                return@requestConsentUpdateIfNeeded
            }
            // TODO(ADMOB-ACTIVATION): Call MobileAds.initialize(activity.applicationContext) {} here.
            initialized = true
            bannerHandler.loadBanner(config.banner.placementId)
            interstitialHandler.preload(config.interstitial.placementId)
            rewardedHandler.preload(config.rewarded.placementId)
            onReady(true)
        }
    }

    override fun isPlacementReady(placement: AdPlacement): Boolean {
        if (!config.isEnabled || !consentManager.canRequestAds()) return false
        return when (placement) {
            AdPlacement.MENU_BANNER -> bannerHandler.state is AdLoadState.Ready
            AdPlacement.POST_RACE_INTERSTITIAL -> interstitialHandler.isReady()
            AdPlacement.BONUS_REWARDED -> rewardedHandler.isReady()
        }
    }

    fun onMenuOrGarageVisible() {
        if (!config.isEnabled || !consentManager.canRequestAds()) {
            bannerHandler.hideBanner()
            return
        }
        bannerHandler.showBanner()
    }

    fun onActiveRacingStarted() {
        // Never show banners during active racing gameplay.
        bannerHandler.hideBanner()
    }

    override fun showInterstitialIfEligible(onDismissed: () -> Unit) {
        if (!config.isEnabled || !consentManager.canRequestAds()) {
            onDismissed()
            return
        }
        val now = clockMs()
        val elapsedSinceLast = now - lastInterstitialShownAtMs
        if (lastInterstitialShownAtMs > 0L && elapsedSinceLast < config.interstitial.cooldownMs) {
            onDismissed()
            return
        }
        if (!interstitialHandler.isReady()) {
            interstitialHandler.preload(config.interstitial.placementId)
            onDismissed()
            return
        }
        lastInterstitialShownAtMs = now
        interstitialHandler.showIfAvailable {
            interstitialHandler.preload(config.interstitial.placementId)
            onDismissed()
        }
    }

    override fun showRewarded(
        onVerifiedReward: (rewardCoins: Int) -> Unit,
        onClosed: () -> Unit
    ) {
        if (!config.isEnabled || !consentManager.canRequestAds() || !rewardedHandler.isReady()) {
            onClosed()
            return
        }
        rewardedHandler.showIfAvailable(
            onRewardGranted = { coins ->
                val resolvedCoins = if (coins > 0) coins else config.rewarded.bonusCoins
                onVerifiedReward(resolvedCoins)
            },
            onClosed = {
                rewardedHandler.preload(config.rewarded.placementId)
                onClosed()
            }
        )
    }

    fun destroy() {
        bannerHandler.destroy()
        interstitialHandler.destroy()
        rewardedHandler.destroy()
        initialized = false
    }

    companion object {
        private fun defaultIsNetworkAvailable(context: Context): Boolean {
            if (!AdFeatureFlags.ADS_ENABLED) return false
            if (ContextCompat.checkSelfPermission(
                    context,
                    Manifest.permission.ACCESS_NETWORK_STATE
                ) != PackageManager.PERMISSION_GRANTED
            ) {
                return false
            }
            val airplaneModeOn = runCatching {
                Settings.Global.getInt(
                    context.contentResolver,
                    Settings.Global.AIRPLANE_MODE_ON,
                    0
                ) != 0
            }.getOrDefault(false)
            // TODO(ADMOB-ACTIVATION): After adding ACCESS_NETWORK_STATE in AndroidManifest.xml,
            // query ConnectivityManager.activeNetwork / NetworkCapabilities here.
            return !airplaneModeOn
        }
    }
}
