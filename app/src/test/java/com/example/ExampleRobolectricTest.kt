package com.example

import android.content.Context
import android.net.Uri
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.test.core.app.ApplicationProvider
import com.example.ads.AdPlacement
import com.example.ads.DisabledAdController
import com.example.webview.LocalAssetHandler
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
    fun localAssetHandlerServesOfflineAssetsAndBlocksExternalOrTraversal() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        val handler = LocalAssetHandler(context)

        val indexResp = handler.handleRequest(Uri.parse(LocalAssetHandler.ENTRY_URL))
        assertNotNull(indexResp)
        assertEquals("text/html", indexResp?.mimeType)

        val jsResp = handler.handleRequest(Uri.parse("https://appassets.neonlegends.local/js/main.js"))
        assertNotNull(jsResp)
        assertEquals("application/javascript", jsResp?.mimeType)

        val threeResp = handler.handleRequest(Uri.parse("https://appassets.neonlegends.local/vendor/three.module.min.js"))
        assertNotNull(threeResp)
        assertEquals("application/javascript", threeResp?.mimeType)

        // Security checks: block external URLs and directory traversal
        assertFalse(handler.isTrustedUri(Uri.parse("https://example.com/index.html")))
        assertNull(handler.handleRequest(Uri.parse("https://example.com/index.html")))
        assertNull(handler.handleRequest(Uri.parse("https://appassets.neonlegends.local/../../AndroidManifest.xml")))
    }

    @Test
    fun futureAdArchitectureStaysDisabledSafely() {
        val adController = DisabledAdController()
        assertFalse(adController.config.isEnabled)
        assertFalse(adController.isPlacementReady(AdPlacement.MENU_BANNER))
        assertFalse(adController.isPlacementReady(AdPlacement.POST_RACE_INTERSTITIAL))
        assertFalse(adController.isPlacementReady(AdPlacement.BONUS_REWARDED))
    }

    @Test
    fun mainActivityDisplaysWebViewAndSplashOverlay() {
        composeTestRule.waitForIdle()
        composeTestRule.onNodeWithTag("game_webview").assertIsDisplayed()
        composeTestRule.onNodeWithTag("native_splash_overlay").assertIsDisplayed()
    }
}
