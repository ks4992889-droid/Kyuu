package com.example.webview

import android.content.Context
import android.net.Uri
import android.webkit.WebResourceResponse
import java.io.IOException

/**
 * Serves bundled game assets strictly from APK `assets/game/` over a virtual local HTTPS origin.
 * Prevents external network navigation and blocks path-traversal attempts.
 */
class LocalAssetHandler(private val context: Context) {

    companion object {
        const val VIRTUAL_HOST = "appassets.neonlegends.local"
        const val ENTRY_URL = "https://$VIRTUAL_HOST/index.html"
        private const val ASSET_ROOT = "game"
    }

    fun isTrustedUri(uri: Uri?): Boolean {
        if (uri == null) return false
        return uri.scheme == "https" && uri.host == VIRTUAL_HOST
    }

    fun handleRequest(uri: Uri?): WebResourceResponse? {
        if (!isTrustedUri(uri)) return null
        val rawPath = uri?.path?.trimStart('/') ?: return null
        val normalized = if (rawPath.isEmpty()) "index.html" else rawPath

        // Reject any directory traversal or hidden path attempts
        if (normalized.contains("..") || normalized.startsWith("/")) {
            return null
        }

        val assetPath = "$ASSET_ROOT/$normalized"
        return try {
            val stream = context.assets.open(assetPath)
            val mimeType = resolveMimeType(normalized)
            val headers = mapOf(
                "Cache-Control" to "no-store",
                "Access-Control-Allow-Origin" to "https://$VIRTUAL_HOST"
            )
            WebResourceResponse(mimeType, "UTF-8", 200, "OK", headers, stream)
        } catch (_: IOException) {
            null
        }
    }

    fun resolveMimeType(path: String): String {
        val lower = path.lowercase()
        return when {
            lower.endsWith(".html") -> "text/html"
            lower.endsWith(".js") || lower.endsWith(".mjs") -> "application/javascript"
            lower.endsWith(".css") -> "text/css"
            lower.endsWith(".json") -> "application/json"
            lower.endsWith(".svg") -> "image/svg+xml"
            lower.endsWith(".png") -> "image/png"
            lower.endsWith(".jpg") || lower.endsWith(".jpeg") -> "image/jpeg"
            lower.endsWith(".webp") -> "image/webp"
            lower.endsWith(".glb") -> "model/gltf-binary"
            lower.endsWith(".gltf") -> "model/gltf+json"
            lower.endsWith(".wav") -> "audio/wav"
            lower.endsWith(".ogg") -> "audio/ogg"
            lower.endsWith(".woff2") -> "font/woff2"
            else -> "application/octet-stream"
        }
    }
}
