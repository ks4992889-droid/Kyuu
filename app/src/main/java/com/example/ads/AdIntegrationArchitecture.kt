package com.example.ads

/**
 * Native-only architecture placeholder for future Google AdMob integration.
 *
 * Rules enforced:
 * 1. Remains completely disabled (`isEnabled = false`) until official Google Mobile Ads SDK,
 *    UMP privacy consent, app ID manifest metadata, and test-device verification are complete.
 * 2. Never injects ads or Mobile Ads SDK into WebView JavaScript.
 * 3. Never displays fake advertisements or interrupts active racing gameplay.
 */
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

data class AdConfig(
    val isEnabled: Boolean = false,
    // Official Google AdMob test unit IDs for future development use only.
    val testBannerUnitId: String = "ca-app-pub-3940256099942544/6300978111",
    val testInterstitialUnitId: String = "ca-app-pub-3940256099942544/1033173712",
    val testRewardedUnitId: String = "ca-app-pub-3940256099942544/5224354917",
    val interstitialCooldownMs: Long = 180_000L
)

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
