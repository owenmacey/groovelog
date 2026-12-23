import { Bricolage_Grotesque, Schibsted_Grotesk, Fragment_Mono } from "next/font/google";

const display = Bricolage_Grotesque({ subsets: ["latin"], weight: ["600", "700", "800"], variable: "--font-landing-display", display: "swap" });
const body = Schibsted_Grotesk({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-landing-body", display: "swap" });
const mono = Fragment_Mono({ subsets: ["latin"], weight: "400", variable: "--font-landing-mono", display: "swap" });

/** Font variables for the redesigned surfaces; pair with the `.landing` class. */
export const redesignFonts = `${display.variable} ${body.variable} ${mono.variable}`;
