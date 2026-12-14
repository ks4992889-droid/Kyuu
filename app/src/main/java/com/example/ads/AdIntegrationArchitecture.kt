package com.example.ads

/**
 * Master switch controlling all future advertising integrations across NEON LEGENDS 3D.
 *
 * IMPORTANT:
 * - Must stay `false` for this offline production release.
 * - While `false`, Google Mobile Ads SDK and UMP are NOT initialized, NO ad requests are made,
 *   NO ad UI or fake ads are displayed, and gameplay is never blocked.
 */
object AdFeatureFlags {
    const val ADS_ENABLED: Boolean = false
}

enum class AdPlacement {
    MENU_BANNER,
    POST_RACE_INTERSTITIAL,
    BONUS_REWARDED
}

enum class AdConsentState {
    NOT_REQUIRED,
    UNKNOWN,
    OBTAINED,
    DENIED
}

/**
 * Lifecycle state for any ad format managed by [AdManager].
 */
sealed class AdLoadState {
    data object Disabled : AdLoadState()
    data object Idle : AdLoadState()
    data object Loading : AdLoadState()
    data object Ready : AdLoadState()
    data class Unavailable(val reason: String) : AdLoadState()
    data class Error(val message: String) : AdLoadState()
}

data class BannerAdConfig(
    val placementId: String = "menu_banner_bottom",
    // Official Google AdMob test Banner ID. Replace only when activating production AdMob.
    val adUnitId: String = "ca-app-pub-3940256099942544/6300978111"
)

data class InterstitialAdConfig(
    val placementId: String = "post_race_interstitial",
    // Official Google AdMob test Interstitial ID. Replace only when activating production AdMob.
    val adUnitId: String = "ca-app-pub-3940256099942544/1033173712",
    val cooldownMs: Long = 180_000L
)

data class RewardedAdConfig(
    val placementId: String = "garage_or_postrace_bonus_rewarded",
    // Official Google AdMob test Rewarded ID. Replace only when activating production AdMob.
    val adUnitId: String = "ca-app-pub-3940256099942544/5224354917",
    val bonusCoins: Int = 500
)

/**
 * Centralized configuration for future Google AdMob placements.
 * Defaults strictly to [AdFeatureFlags.ADS_ENABLED] (`false`) and official Google test unit IDs.
 */
data class AdConfig(
    val isEnabled: Boolean = AdFeatureFlags.ADS_ENABLED,
    val banner: BannerAdConfig = BannerAdConfig(),
    val interstitial: InterstitialAdConfig = InterstitialAdConfig(),
    val rewarded: RewardedAdConfig = RewardedAdConfig(),
    // Legacy compatibility accessors
    val testBannerUnitId: String = banner.adUnitId,
    val testInterstitialUnitId: String = interstitial.adUnitId,
    val testRewardedUnitId: String = rewarded.adUnitId,
    val interstitialCooldownMs: Long = interstitial.cooldownMs
)

/**
 * Format-specific handler for Banner ads (menus/garage only — never during active racing).
 */
interface BannerAdHandler {
    val state: AdLoadState
    fun loadBanner(placementId: String = "menu_banner_bottom")
    fun showBanner()
    fun hideBanner()
    fun destroy()
}

/**
 * Format-specific handler for Interstitial ads (only between completed events, never mid-race).
 */
interface InterstitialAdHandler {
    val state: AdLoadState
    fun preload(placementId: String = "post_race_interstitial")
    fun isReady(): Boolean
    fun showIfAvailable(onDismissed: () -> Unit)
    fun destroy()
}

/**
 * Format-specific handler for Rewarded ads (opt-in bonus credits; failure never blocks progression).
 */
interface RewardedAdHandler {
    val state: AdLoadState
    fun preload(placementId: String = "garage_or_postrace_bonus_rewarded")
    fun isReady(): Boolean
    fun showIfAvailable(onRewardGranted: (coins: Int) -> Unit, onClosed: () -> Unit)
    fun destroy()
}

class NoOpBannerAdHandler : BannerAdHandler {
    override val state: AdLoadState = AdLoadState.Disabled
    override fun loadBanner(placementId: String) = Unit
    override fun showBanner() = Unit
    override fun hideBanner() = Unit
    override fun destroy() = Unit
}

class NoOpInterstitialAdHandler : InterstitialAdHandler {
    override val state: AdLoadState = AdLoadState.Disabled
    override fun preload(placementId: String) = Unit
    override fun isReady(): Boolean = false
    override fun showIfAvailable(onDismissed: () -> Unit) {
        onDismissed()
    }
    override fun destroy() = Unit
}

class NoOpRewardedAdHandler : RewardedAdHandler {
    override val state: AdLoadState = AdLoadState.Disabled
    override fun preload(placementId: String) = Unit
    override fun isReady(): Boolean = false
    override fun showIfAvailable(onRewardGranted: (coins: Int) -> Unit, onClosed: () -> Unit) {
        onClosed()
    }
    override fun destroy() = Unit
}

interface AdController {
    val config: AdConfig
    val consentState: AdConsentState
    fun isPlacementReady(placement: AdPlacement): Boolean
    fun showInterstitialIfEligible(onDismissed: () -> Unit)
    fun showRewarded(onVerifiedReward: (rewardCoins: Int) -> Unit, onClosed: () -> Unit)
}

class DisabledAdController(
    override val config: AdConfig = AdConfig(isEnabled = false),
    override val consentState: AdConsentState = AdConsentState.UNKNOWN
) : AdController {
    override fun isPlacementReady(placement: AdPlacement): Boolean = false

    override fun showInterstitialIfEligible(onDismissed: () -> Unit) {
        onDismissed()
    }

    override fun showRewarded(onVerifiedReward: (rewardCoins: Int) -> Unit, onClosed: () -> Unit) {
        onClosed()
    }
}
