import localFont from "next/font/local";

// Self-hosted (assets/fonts/web, latin subset from Google Fonts, SIL Open Font License).
// Loading them from Google at build time made a Vercel build fail when Google's response
// was unreadable, and kept every visitor's browser talking to Google. Bricolage and
// Schibsted are variable fonts: one file covers every weight in the range.
const display = localFont({
  src: "../assets/fonts/web/bricolage-grotesque-normal-600-800.woff2",
  weight: "600 800",
  style: "normal",
  variable: "--font-bricolage",
  display: "swap",
});
const body = localFont({
  src: "../assets/fonts/web/schibsted-grotesk-normal-400-700.woff2",
  weight: "400 700",
  style: "normal",
  variable: "--font-schibsted",
  display: "swap",
});
const mono = localFont({
  src: "../assets/fonts/web/fragment-mono-normal-400.woff2",
  weight: "400",
  style: "normal",
  variable: "--font-fragment",
  display: "swap",
});

/** Goes on <html>; globals.css points --font-display, --font-body and --font-mono at these. */
export const fontVariables = `${display.variable} ${body.variable} ${mono.variable}`;
