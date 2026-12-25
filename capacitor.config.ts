import type { CapacitorConfig } from "@capacitor/cli";

/**
 * Capacitor wraps the static game in `www/` into a real iOS app.
 * Run `npm run ios:sync` after changing the game, then `npm run ios:open`.
 */
const config: CapacitorConfig = {
  appId: "com.josehernandez007.nextdoor",
  appName: "Next Door",
  webDir: "www",
  backgroundColor: "#0b0d16",
  ios: {
    contentInset: "never",
    backgroundColor: "#0b0d16",
    scrollEnabled: false,
    allowsLinkPreview: false,
  },
};

export default config;
