# Privacy Policy — NEON LEGENDS 3D

**Application:** NEON LEGENDS 3D  
**Package ID:** `com.neonlegends.racing`  
**Effective Date:** `[EFFECTIVE_DATE — e.g., YYYY-MM-DD]`  
**Last Updated:** `[LAST_UPDATED_DATE — e.g., YYYY-MM-DD]`

> **Notice to Publisher / Developer (Before Public Store Publication):**  
> Replace all bracketed placeholders (`[...]`) in this document with your real developer/publisher details before publishing on Google Play or enabling future advertising features.

---

## 1. Developer & Contact Information

- **Developer / Publisher Name:** `[DEVELOPER_NAME_OR_COMPANY]`
- **Support / Privacy Email:** `[DEVELOPER_CONTACT_EMAIL]`
- **Website / Support URL:** `[DEVELOPER_WEBSITE_OR_SUPPORT_URL]`
- **Mailing Address (if required in your jurisdiction):** `[MAILING_ADDRESS_IF_APPLICABLE]`

If you have questions about this Privacy Policy or how data is handled in **NEON LEGENDS 3D**, please contact the developer using the contact details above.

---

## 2. Overview of the Current App Version

In its current release (`com.neonlegends.racing`), **NEON LEGENDS 3D** operates as an **offline single-player Android racing game**.

- **No user accounts or sign-in** are required or offered.
- **No `INTERNET` permission** or sensitive runtime permissions (such as location, camera, microphone, contacts, or external media storage) are declared in `AndroidManifest.xml`.
- **No advertising SDK, analytics SDK, or crash-reporting SDK** is initialized or active in this release (`ADS_ENABLED = false`).
- All bundled 3D scenes, textures, audio, and game code are loaded strictly from local application assets (`assets/game/`) inside an isolated WebView origin (`https://appassets.neonlegends.local/`).

Even without active remote servers or ad SDKs, the app stores local gameplay state on your device and interacts with standard Android system components. Section 3 accurately describes what data is stored or processed today.

---

## 3. Information Stored & Processed in the Current Release

### A. Locally Stored Gameplay & Settings Data
To preserve your progress between sessions, **NEON LEGENDS 3D** stores save data locally on your device using WebView local storage (`window.localStorage` under key `neon_legends_save_v1`). This local save data includes:
- Virtual in-game credits, driver XP, and driver level
- Unlocked vehicles, performance upgrades, and visual customizations (paint color, finish, rims, spoiler, decals)
- Career mission completion status and star ratings
- Personal best lap times, drift scores, stunt scores, and lifetime gameplay counters
- Daily supply drop claim date (`YYYY-MM-DD` derived from your device clock)
- User preferences (graphics quality preset, music/engine/SFX volume, steering sensitivity, time-of-day and weather selection)

This data remains on your device and is **not transmitted to the developer**.

### B. WebView Local Runtime Storage
The Android system WebView component maintains standard internal application storage and DOM storage caches inside the app's private data directory so the game engine can run offline.  
In `AndroidManifest.xml`, `android.webkit.WebView.MetricsOptOut` is set to `true` to opt out of WebView diagnostic metrics collection where supported by the Android System WebView.

### C. Android System Backup & Device Transfer
`AndroidManifest.xml` currently includes `android:allowBackup="true"` with default Android backup configuration (`backup_rules.xml` and `data_extraction_rules.xml`). Depending on your Android device settings, the Android operating system's **Auto Backup** or device-to-device migration service may back up app-private data (such as your local save progress) to your personal Google Drive backup or transfer it when you set up a new device. This OS-level backup is controlled by your Android system settings and Google account, not by the developer.

### D. Information Not Collected by This App Today
In the current offline release, **NEON LEGENDS 3D** does **not** collect, transmit, or receive:
- Personal identifiers (name, email address, phone number, account IDs)
- Advertising IDs (AAID) or ad interaction telemetry
- Precise or approximate GPS location
- Photos, camera, microphone audio, or contacts
- Payment card or in-app purchase records (there are no real-money purchases in this build)

---

## 4. How Local Information Is Used

Locally stored save data and preferences are used solely on your device to:
- Load your unlocked cars, upgrades, customizations, and career progress
- Remember your audio, graphics, steering, and race environment preferences
- Prevent duplicate reward claims for completed runs or same-day supply drops

---

## 5. Data Sharing & Third-Party Services

- **Current Release:** Because the current build declares no `INTERNET` permission and has advertising/analytics disabled, the app does not share your gameplay data with advertisers, data brokers, or developer servers.
- **Android Platform Services:** Standard Android OS services (such as Google Play distribution/updates, Android System WebView rendering, and Android Auto Backup if enabled on your device) operate under Google's platform terms and Google Privacy Policy.
- **Build Configuration Note:** Although the Android build configuration includes the Google Services Gradle plugin placeholder for future tooling compatibility, no Firebase Analytics, Firestore, Auth, or AdMob SDKs are compiled or active in this release.

---

## 6. Data Storage, Retention & Security

- Gameplay save data is stored locally in your device's private app sandbox for as long as the app remains installed or until you reset or clear it.
- WebView navigation is restricted to bundled local assets (`https://appassets.neonlegends.local/`); external web URLs are blocked from loading inside the game WebView.
- Please note that because local save data resides on your device (and may be included in Android OS backups if enabled on your device), anyone with unlocked physical access to your device or device backup may be able to view or reset local game progress.

---

## 7. Children's Privacy

**NEON LEGENDS 3D** does not knowingly collect personal information from children or any users in its current offline release.

> **Developer Action Required Before Future Ad Activation:**  
> Before enabling Google AdMob in a future update, review your target age audience in Google Play Console and configure Google Mobile Ads child-directed / age-appropriate tagging (`tagForChildDirectedTreatment`, `tagForUnderAgeOfConsent`, and `maxAdContentRating`) to comply with COPPA, GDPR-K, and Google Play Families policies if applicable.

---

## 8. Your Rights & Data Control

You have full control over local data stored by **NEON LEGENDS 3D**:
- **Reset In-Game Data:** Open **Settings -> Local Save Data -> RESET PROGRESS** inside the app to overwrite your local progress and preferences with defaults.
- **Delete All App Data:** Use **Android Settings -> Apps -> NEON LEGENDS -> Storage -> Clear Storage / Clear Data**, or uninstall the app.
- **Manage OS Backups:** You can disable or manage Android Auto Backup in your device's system backup settings.
- **Privacy Inquiries:** Contact `[DEVELOPER_CONTACT_EMAIL]` for any questions regarding this policy. Depending on your jurisdiction (such as EEA/UK GDPR or California CCPA/CPRA), additional statutory rights may apply once online services or advertising are introduced in a future update.

---

## 9. Future Google AdMob Advertising (Currently Inactive)

**Important:** Google AdMob advertising is **completely disabled (`ADS_ENABLED = false`)** in this release. No advertising SDK is initialized, no consent popups are triggered, and **no ad-related data collection or ad requests occur in this version of the app**.

The architecture contains modular preparation stubs (`com.example.ads`) so advertising can be integrated cleanly in a future update. **The practices in this section will apply ONLY if and after the developer explicitly enables AdMob in a future release.**

### What May Change Once AdMob Is Activated in the Future
If Google AdMob (Google Mobile Ads SDK) and Google's **User Messaging Platform (UMP)** consent SDK are activated in a future version:
1. **Permissions & Network Access:** The app will require the `INTERNET` and `ACCESS_NETWORK_STATE` permissions (and `com.google.android.gms.permission.AD_ID` if personalized ads are used under Android/Play rules).
2. **Data Processed by Google Mobile Ads SDK:** Google and its advertising partners may automatically collect and process device and app signals to serve, measure, and prevent fraud on banner, interstitial, or rewarded ads, such as:
   - Google Advertising ID (AAID) or app set ID (subject to user consent and device opt-out settings)
   - IP address (used for fraud prevention and approximate/coarse geographic location)
   - Device characteristics (OS version, device model, screen size, language) and app version
   - Ad interaction, impression, and SDK diagnostic/performance telemetry
3. **Consent Management (UMP):** Prior to requesting ads where required by law (such as the EEA, UK, and Switzerland, or applicable US state privacy laws), the app will present a Google UMP consent dialog allowing users to accept, customize, or manage personalized vs. non-personalized ad choices and withdraw consent later via privacy options.
4. **Google's Privacy Documentation:** When activated, third-party ad processing by Google will be governed by [Google's Privacy Policy](https://policies.google.com/privacy) and Google's [How Google uses information from sites or apps that use our services](https://policies.google.com/technologies/partner-sites).

### Mandatory Checklist Before Enabling AdMob in a Future Release
Before flipping `ADS_ENABLED` to `true` or shipping an ad-supported update, the developer **MUST**:
- [ ] Replace all `[...]` placeholders in `PRIVACY_POLICY.md`, `privacy-policy.html`, and the bundled `app/src/main/assets/game/privacy-policy.html`, and host the live Privacy Policy URL publicly.
- [ ] Update the `Effective Date` and `Last Updated` dates and remove the "currently inactive" notice in Section 9.
- [ ] Configure real AdMob App ID (`AndroidManifest.xml`), production Banner/Interstitial/Rewarded Ad Unit IDs (`AdConfig`), and UMP Consent Form in the AdMob console.
- [ ] Update the **Google Play Console Data Safety** form and **Advertising ID declaration** to accurately reflect Google Mobile Ads / UMP data collection.
- [ ] Verify child-directed / Families Policy compliance and test EEA/UK UMP consent & revocation flows.

---

## 10. Changes to This Privacy Policy

We may update this Privacy Policy from time to time—for example, when adding new features or before activating Google AdMob advertising. Any updates will be reflected by changing the **Last Updated** date above and updating the Privacy Policy included in the app and on `[DEVELOPER_WEBSITE_OR_SUPPORT_URL]`.
