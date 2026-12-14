package com.example

import android.content.Context
import android.net.Uri
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.test.core.app.ApplicationProvider
import com.example.ads.AdConsentState
import com.example.ads.AdFeatureFlags
import com.example.ads.AdLoadState
import com.example.ads.AdManager
import com.example.ads.AdPlacement
import com.example.ads.ConsentStatus
import com.example.ads.DisabledAdController
import com.example.ads.DisabledConsentManager
import com.example.webview.LocalAssetHandler
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class ExampleRobolectricTest {

    @get:Rule
    val composeTestRule = createAndroidComposeRule<MainActivity>()

    @Test
    fun appBrandingAndPackageConfigAreConsistent() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        assertEquals("NEON LEGENDS", context.getString(R.string.app_name))
        assertEquals("com.neonlegends.racing", context.packageName)
    }

    @Test
    fun localAssetHandlerServesOfflineAssetsAndPrivacyPolicy() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        val handler = LocalAssetHandler(context)

        val indexResp = handler.handleRequest(Uri.parse(LocalAssetHandler.ENTRY_URL))
        assertNotNull(indexResp)
        assertEquals("text/html", indexResp?.mimeType)

        val privacyResp = handler.handleRequest(
            Uri.parse("https://appassets.neonlegends.local/privacy-policy.html")
        )
        assertNotNull(privacyResp)
        assertEquals("text/html", privacyResp?.mimeType)
        val privacyHtml = privacyResp?.data?.bufferedReader()?.use { it.readText() }.orEmpty()
        assertTrue(privacyHtml.contains("com.neonlegends.racing"))
        assertTrue(privacyHtml.contains("ADS_ENABLED = false"))

        // Verify root privacy-policy.html stays in sync with the bundled WebView asset when present
        val rootPolicy = listOf(File("privacy-policy.html"), File("../privacy-policy.html"))
            .firstOrNull { it.isFile }
        if (rootPolicy != null) {
            assertEquals(rootPolicy.readText(), privacyHtml)
        }

        val jsResp = handler.handleRequest(Uri.parse("https://appassets.neonlegends.local/js/main.js"))
        assertNotNull(jsResp)
        assertEquals("application/javascript", jsResp?.mimeType)
        val mainJs = jsResp?.data?.bufferedReader()?.use { it.readText() }.orEmpty()
        assertTrue(mainJs.contains("btn-view-privacy"))
        assertTrue(mainJs.contains("openPrivacyPolicyModal"))

        val threeResp = handler.handleRequest(Uri.parse("https://appassets.neonlegends.local/vendor/three.module.min.js"))
        assertNotNull(threeResp)
        assertEquals("application/javascript", threeResp?.mimeType)

        // Security checks: block external URLs and directory traversal
        assertFalse(handler.isTrustedUri(Uri.parse("https://example.com/index.html")))
        assertNull(handler.handleRequest(Uri.parse("https://example.com/index.html")))
        assertNull(handler.handleRequest(Uri.parse("https://appassets.neonlegends.local/../../AndroidManifest.xml")))
    }

    @Test
    fun futureAdAndConsentArchitectureStaysDisabledSafely() {
        assertFalse(AdFeatureFlags.ADS_ENABLED)

        val consentManager = DisabledConsentManager()
        assertEquals(ConsentStatus.DISABLED, consentManager.status)
        assertFalse(consentManager.canRequestAds())
        assertFalse(consentManager.isPrivacyOptionsRequired())

        val adManager = AdManager(consentManager = consentManager)
        assertFalse(adManager.isEnabled())
        assertFalse(adManager.isInitialized())
        assertEquals(AdConsentState.UNKNOWN, adManager.consentState)
        assertEquals(AdLoadState.Disabled, adManager.bannerState())
        assertEquals(AdLoadState.Disabled, adManager.interstitialState())
        assertEquals(AdLoadState.Disabled, adManager.rewardedState())
        assertFalse(adManager.isPlacementReady(AdPlacement.MENU_BANNER))
        assertFalse(adManager.isPlacementReady(AdPlacement.POST_RACE_INTERSTITIAL))
        assertFalse(adManager.isPlacementReady(AdPlacement.BONUS_REWARDED))

        var interstitialDismissed = false
        adManager.showInterstitialIfEligible { interstitialDismissed = true }
        assertTrue(interstitialDismissed)

        var rewardedGranted = false
        var rewardedClosed = false
        adManager.showRewarded(
            onVerifiedReward = { rewardedGranted = true },
            onClosed = { rewardedClosed = true }
        )
        assertFalse(rewardedGranted)
        assertTrue(rewardedClosed)

        val adController = DisabledAdController()
        assertFalse(adController.config.isEnabled)
    }

    @Test
    fun mainActivityDisplaysWebViewAndSplashOverlay() {
        composeTestRule.waitForIdle()
        composeTestRule.onNodeWithTag("game_webview").assertIsDisplayed()
        composeTestRule.onNodeWithTag("native_splash_overlay").assertIsDisplayed()
    }
}
