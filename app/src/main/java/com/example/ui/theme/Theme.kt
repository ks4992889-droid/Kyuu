package com.example.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable

private val NeonLegendsColorScheme = darkColorScheme(
    primary = NeonCyan,
    onPrimary = NeonDarkBackground,
    secondary = NeonPurple,
    onSecondary = NeonWhite,
    tertiary = NeonSilver,
    background = NeonDarkBackground,
    onBackground = NeonWhite,
    surface = NeonSurface,
    onSurface = NeonWhite,
    surfaceVariant = NeonSurfaceElevated,
    onSurfaceVariant = NeonSilver,
    error = NeonErrorRed,
    onError = NeonWhite
)

@Composable
fun NeonLegendsTheme(
    content: @Composable () -> Unit
) {
    MaterialTheme(
        colorScheme = NeonLegendsColorScheme,
        typography = Typography,
        content = content
    )
}
