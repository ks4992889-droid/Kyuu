package com.example

import android.app.Activity
import com.example.ads.AdConfig
import com.example.ads.AdFeatureFlags
import com.example.ads.AdLoadState
import com.example.ads.AdManager
import com.example.ads.AdPlacement
import com.example.ads.BannerAdHandler
import com.example.ads.ConsentManager
import com.example.ads.ConsentStatus
import com.example.ads.InterstitialAdConfig
import com.example.ads.InterstitialAdHandler
import com.example.ads.RewardedAdConfig
import com.example.ads.RewardedAdHandler
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ExampleUnitTest {

    @Test
    fun masterAdsToggleDefaultsToFalse() {
        assertFalse(AdFeatureFlags.ADS_ENABLED)
        assertFalse(AdConfig().isEnabled)
    }

    @Test
    fun adManagerBlocksAdsWhenConsentDeniedOrUnavailableWithoutBlockingGameplay() {
        var fakeTimeMs = 1_000_000L
        var interstitialShownCount = 0
        var rewardedShownCount = 0

        val consentDenied = object : ConsentManager {
            override val status: ConsentStatus = ConsentStatus.DENIED
            override fun canRequestAds(): Boolean = false
            override fun isPrivacyOptionsRequired(): Boolean = true
            override fun requestConsentUpdateIfNeeded(
                activity: Activity,
                onComplete: (Boolean) -> Unit
            ) = onComplete(false)

            override fun showPrivacyOptionsForm(activity: Activity, onDismissed: () -> Unit) =
                onDismissed()
        }

        val fakeInterstitial = object : InterstitialAdHandler {
            override val state: AdLoadState = AdLoadState.Ready
            override fun preload(placementId: String) = Unit
            override fun isReady(): Boolean = true
            override fun showIfAvailable(onDismissed: () -> Unit) {
                interstitialShownCount++
                onDismissed()
            }
            override fun destroy() = Unit
        }

        val fakeRewarded = object : RewardedAdHandler {
            override val state: AdLoadState = AdLoadState.Ready
            override fun preload(placementId: String) = Unit
            override fun isReady(): Boolean = true
            override fun showIfAvailable(
                onRewardGranted: (Int) -> Unit,
                onClosed: () -> Unit
            ) {
                rewardedShownCount++
                onRewardGranted(500)
                onClosed()
            }
            override fun destroy() = Unit
        }

        val blockedManager = AdManager(
            config = AdConfig(isEnabled = true),
            consentManager = consentDenied,
            interstitialHandler = fakeInterstitial,
            rewardedHandler = fakeRewarded,
            networkChecker = { true },
            clockMs = { fakeTimeMs }
        )

        var dismissed = false
        blockedManager.showInterstitialIfEligible { dismissed = true }
        assertTrue(dismissed)
        assertEquals(0, interstitialShownCount)

        var rewardCoins = 0
        var closed = false
        blockedManager.showRewarded(
            onVerifiedReward = { rewardCoins = it },
            onClosed = { closed = true }
        )
        assertTrue(closed)
        assertEquals(0, rewardCoins)
        assertEquals(0, rewardedShownCount)

        // Now verify cooldown + ready behavior when consent is obtained
        val consentGranted = object : ConsentManager {
            override val status: ConsentStatus = ConsentStatus.OBTAINED
            override fun canRequestAds(): Boolean = true
            override fun isPrivacyOptionsRequired(): Boolean = false
            override fun requestConsentUpdateIfNeeded(
                activity: Activity,
                onComplete: (Boolean) -> Unit
            ) = onComplete(true)

            override fun showPrivacyOptionsForm(activity: Activity, onDismissed: () -> Unit) =
                onDismissed()
        }

        val activeManager = AdManager(
            config = AdConfig(
                isEnabled = true,
                interstitial = InterstitialAdConfig(cooldownMs = 60_000L),
                rewarded = RewardedAdConfig(bonusCoins = 500)
            ),
            consentManager = consentGranted,
            bannerHandler = object : BannerAdHandler {
                override val state: AdLoadState = AdLoadState.Ready
                override fun loadBanner(placementId: String) = Unit
                override fun showBanner() = Unit
                override fun hideBanner() = Unit
                override fun destroy() = Unit
            },
            interstitialHandler = fakeInterstitial,
            rewardedHandler = fakeRewarded,
            networkChecker = { true },
            clockMs = { fakeTimeMs }
        )

        assertTrue(activeManager.isPlacementReady(AdPlacement.MENU_BANNER))
        assertTrue(activeManager.isPlacementReady(AdPlacement.POST_RACE_INTERSTITIAL))
        assertTrue(activeManager.isPlacementReady(AdPlacement.BONUS_REWARDED))

        activeManager.showInterstitialIfEligible {}
        assertEquals(1, interstitialShownCount)

        // Within cooldown: skipped without blocking callback
        fakeTimeMs += 10_000L
        var cooldownDismissed = false
        activeManager.showInterstitialIfEligible { cooldownDismissed = true }
        assertTrue(cooldownDismissed)
        assertEquals(1, interstitialShownCount)

        // After cooldown expires: allowed again
        fakeTimeMs += 60_000L
        activeManager.showInterstitialIfEligible {}
        assertEquals(2, interstitialShownCount)

        activeManager.showRewarded(
            onVerifiedReward = { rewardCoins = it },
            onClosed = { closed = true }
        )
        assertEquals(500, rewardCoins)
        assertEquals(1, rewardedShownCount)
    }
}
