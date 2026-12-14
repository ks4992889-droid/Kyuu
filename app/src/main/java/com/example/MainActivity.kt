package com.example

import android.annotation.SuppressLint
import android.graphics.Color as AndroidColor
import android.os.Bundle
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.ConsoleMessage
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.lifecycle.lifecycleScope
import com.example.ads.AdController
import com.example.ads.AdManager
import com.example.ui.theme.NeonCyan
import com.example.ui.theme.NeonDarkBackground
import com.example.ui.theme.NeonErrorRed
import com.example.ui.theme.NeonLegendsTheme
import com.example.ui.theme.NeonPurple
import com.example.ui.theme.NeonSilver
import com.example.ui.theme.NeonSurface
import com.example.ui.theme.NeonWhite
import com.example.webview.LocalAssetHandler
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {

    private var webView: WebView? = null
    private lateinit var assetHandler: LocalAssetHandler
    private val adManager: AdManager = AdManager()
    private val adController: AdController = adManager

    private var isGameReady by mutableStateOf(false)
    private var loadProgress by mutableFloatStateOf(0.15f)
    private var errorMessage by mutableStateOf<String?>(null)
    private var watchdogJob: Job? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        configureImmersiveMode()
        assetHandler = LocalAssetHandler(applicationContext)
        cleanStaleWebViewSeeds()
        adManager.initialize(this)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                handleHardwareBackPress()
            }
        })

        startWatchdog()

        setContent {
            NeonLegendsTheme {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(NeonDarkBackground)
                ) {
                    GameWebViewHost(
                        modifier = Modifier.fillMaxSize()
                    )

                    AnimatedVisibility(
                        visible = !isGameReady && errorMessage == null,
                        enter = fadeIn(),
                        exit = fadeOut()
                    ) {
                        NativeSplashOverlay(progress = loadProgress)
                    }

                    val activeError = errorMessage
                    if (activeError != null) {
                        NativeErrorOverlay(
                            message = activeError,
                            onRetry = { retryGameLaunch() }
                        )
                    }
                }
            }
        }
    }

    private fun configureImmersiveMode() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.hide(WindowInsetsCompat.Type.systemBars())
        controller.systemBarsBehavior =
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) {
            configureImmersiveMode()
        }
    }

    override fun onPause() {
        super.onPause()
        webView?.evaluateJavascript(
            "window.NeonApp && typeof window.NeonApp.onAppPause === 'function' && window.NeonApp.onAppPause();",
            null
        )
        webView?.onPause()
    }

    override fun onResume() {
        super.onResume()
        configureImmersiveMode()
        webView?.onResume()
        webView?.evaluateJavascript(
            "window.NeonApp && typeof window.NeonApp.onAppResume === 'function' && window.NeonApp.onAppResume();",
            null
        )
    }

    override fun onDestroy() {
        watchdogJob?.cancel()
        adManager.destroy()
        webView?.apply {
            stopLoading()
            removeJavascriptInterface("NeonBridge")
            destroy()
        }
        webView = null
        super.onDestroy()
    }

    private fun cleanStaleWebViewSeeds() {
        runCatching {
            val webViewDir = java.io.File(applicationContext.dataDir, "app_webview")
            if (webViewDir.isDirectory) {
                listOf("variations_seed", "variations_seed_new", "variations_seed_stamp")
                    .map { java.io.File(webViewDir, it) }
                    .filter { it.isFile && it.length() == 0L }
                    .forEach { it.delete() }
            }
        }
    }

    private fun startWatchdog() {
        watchdogJob?.cancel()
        watchdogJob = lifecycleScope.launch {
            delay(15_000L)
            if (!isGameReady && errorMessage == null) {
                errorMessage = "3D engine initialization timed out. Please retry."
            }
        }
    }

    private fun retryGameLaunch() {
        errorMessage = null
        isGameReady = false
        loadProgress = 0.1f
        startWatchdog()
        webView?.loadUrl(LocalAssetHandler.ENTRY_URL)
    }

    private fun handleHardwareBackPress() {
        val currentWebView = webView
        if (currentWebView == null || errorMessage != null) {
            finish()
            return
        }
        currentWebView.evaluateJavascript(
            "(function(){ return (window.NeonApp && typeof window.NeonApp.handleBack === 'function') ? window.NeonApp.handleBack() : 'EXIT'; })()"
        ) { raw ->
            val cleaned = raw?.trim('"', ' ') ?: "EXIT"
            if (cleaned == "EXIT") {
                finish()
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Composable
    private fun GameWebViewHost(modifier: Modifier = Modifier) {
        AndroidView(
            modifier = modifier.testTag("game_webview"),
            factory = { ctx ->
                WebView(ctx).apply {
                    layoutParams = ViewGroup.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT
                    )
                    setBackgroundColor(AndroidColor.parseColor("#06080D"))
                    isHorizontalScrollBarEnabled = false
                    isVerticalScrollBarEnabled = false
                    overScrollMode = WebView.OVER_SCROLL_NEVER

                    settings.apply {
                        javaScriptEnabled = true
                        domStorageEnabled = true
                        mediaPlaybackRequiresUserGesture = false
                        allowFileAccess = false
                        allowContentAccess = false
                        @Suppress("DEPRECATION")
                        allowFileAccessFromFileURLs = false
                        @Suppress("DEPRECATION")
                        allowUniversalAccessFromFileURLs = false
                        setSupportZoom(false)
                        builtInZoomControls = false
                        displayZoomControls = false
                        useWideViewPort = true
                        loadWithOverviewMode = true
                        cacheMode = WebSettings.LOAD_NO_CACHE
                    }

                    addJavascriptInterface(NeonNativeBridge(), "NeonBridge")

                    webChromeClient = object : WebChromeClient() {
                        override fun onProgressChanged(view: WebView?, newProgress: Int) {
                            if (!isGameReady) {
                                loadProgress = (newProgress / 100f).coerceIn(0.1f, 0.95f)
                            }
                        }

                        override fun onConsoleMessage(consoleMessage: ConsoleMessage?): Boolean {
                            if (consoleMessage?.messageLevel() == ConsoleMessage.MessageLevel.ERROR) {
                                val msg = consoleMessage.message()
                                if (msg.contains("WebGL", ignoreCase = true) && !isGameReady) {
                                    errorMessage = "Graphics error: $msg"
                                }
                            }
                            return super.onConsoleMessage(consoleMessage)
                        }
                    }

                    webViewClient = object : WebViewClient() {
                        override fun shouldInterceptRequest(
                            view: WebView?,
                            request: WebResourceRequest?
                        ): WebResourceResponse? {
                            return assetHandler.handleRequest(request?.url)
                        }

                        override fun shouldOverrideUrlLoading(
                            view: WebView?,
                            request: WebResourceRequest?
                        ): Boolean {
                            // Strictly confine WebView navigation to local game assets.
                            return !assetHandler.isTrustedUri(request?.url)
                        }

                        override fun onReceivedError(
                            view: WebView?,
                            request: WebResourceRequest?,
                            error: WebResourceError?
                        ) {
                            if (request?.isForMainFrame == true) {
                                errorMessage = "Failed to load local game engine (${error?.description ?: "unknown error"})."
                            }
                        }

                        override fun onRenderProcessGone(
                            view: WebView?,
                            detail: RenderProcessGoneDetail?
                        ): Boolean {
                            errorMessage = "3D rendering process stopped unexpectedly. Tap Retry to recover."
                            isGameReady = false
                            return true
                        }
                    }

                    webView = this
                    loadUrl(LocalAssetHandler.ENTRY_URL)
                }
            }
        )
    }

    private inner class NeonNativeBridge {
        @JavascriptInterface
        fun notifyGameReady() {
            runOnUiThread {
                watchdogJob?.cancel()
                loadProgress = 1f
                isGameReady = true
                errorMessage = null
            }
        }

        @JavascriptInterface
        fun notifyRenderError(message: String) {
            runOnUiThread {
                watchdogJob?.cancel()
                errorMessage = message.ifBlank { "Unable to initialize 3D WebGL renderer." }
                isGameReady = false
            }
        }

        @JavascriptInterface
        fun reportLoadProgress(progress: Float) {
            runOnUiThread {
                if (!isGameReady) {
                    loadProgress = progress.coerceIn(0.1f, 1f)
                }
            }
        }

        @JavascriptInterface
        fun setKeepScreenOn(enabled: Boolean) {
            runOnUiThread {
                if (enabled) {
                    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                } else {
                    window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                }
            }
        }

        @JavascriptInterface
        fun exitApp() {
            runOnUiThread {
                finish()
            }
        }

        @JavascriptInterface
        fun isAdSupported(): Boolean {
            return adController.config.isEnabled
        }
    }
}

@Composable
private fun NativeSplashOverlay(progress: Float) {
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.radialGradient(
                    colors = listOf(
                        NeonSurface,
                        NeonDarkBackground
                    )
                )
            )
            .testTag("native_splash_overlay"),
        contentAlignment = Alignment.Center
    ) {
        Column(
            modifier = Modifier
                .widthIn(max = 460.dp)
                .padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center
        ) {
            Image(
                painter = painterResource(id = R.drawable.ic_launcher_neon_legends_1797149729391),
                contentDescription = stringResource(id = R.string.app_name),
                modifier = Modifier
                    .size(92.dp)
                    .clip(RoundedCornerShape(20.dp))
                    .border(1.5.dp, NeonCyan.copy(alpha = 0.7f), RoundedCornerShape(20.dp)),
                contentScale = ContentScale.Crop
            )
            Spacer(modifier = Modifier.height(16.dp))
            Text(
                text = stringResource(id = R.string.app_name),
                style = MaterialTheme.typography.headlineMedium,
                fontWeight = FontWeight.Black,
                letterSpacing = 4.sp,
                color = NeonWhite
            )
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = stringResource(id = R.string.tagline),
                style = MaterialTheme.typography.labelMedium,
                letterSpacing = 2.sp,
                color = NeonCyan
            )
            Spacer(modifier = Modifier.height(20.dp))
            LinearProgressIndicator(
                progress = { progress },
                modifier = Modifier
                    .fillMaxWidth()
                    .height(6.dp)
                    .clip(RoundedCornerShape(3.dp)),
                color = NeonCyan,
                trackColor = NeonSurface
            )
            Spacer(modifier = Modifier.height(8.dp))
            Text(
                text = stringResource(id = R.string.loading_title),
                style = MaterialTheme.typography.labelSmall,
                color = NeonSilver,
                letterSpacing = 1.5.sp
            )
        }
    }
}

@Composable
private fun NativeErrorOverlay(
    message: String,
    onRetry: () -> Unit
) {
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(NeonDarkBackground.copy(alpha = 0.96f))
            .padding(24.dp)
            .testTag("native_error_overlay"),
        contentAlignment = Alignment.Center
    ) {
        Column(
            modifier = Modifier
                .widthIn(max = 460.dp)
                .clip(RoundedCornerShape(16.dp))
                .background(NeonSurface)
                .border(1.dp, NeonErrorRed.copy(alpha = 0.6f), RoundedCornerShape(16.dp))
                .padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text(
                text = stringResource(id = R.string.error_load_title),
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
                letterSpacing = 1.5.sp,
                color = NeonErrorRed
            )
            Spacer(modifier = Modifier.height(12.dp))
            Text(
                text = message,
                style = MaterialTheme.typography.bodyMedium,
                color = NeonSilver,
                textAlign = TextAlign.Center
            )
            Spacer(modifier = Modifier.height(20.dp))
            Button(
                onClick = onRetry,
                modifier = Modifier
                    .height(48.dp)
                    .testTag("retry_launch_button"),
                colors = ButtonDefaults.buttonColors(
                    containerColor = NeonCyan,
                    contentColor = NeonDarkBackground
                ),
                shape = RoundedCornerShape(10.dp)
            ) {
                Text(
                    text = stringResource(id = R.string.error_load_retry),
                    fontWeight = FontWeight.ExtraBold,
                    letterSpacing = 1.2.sp
                )
            }
        }
    }
}
