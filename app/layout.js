import "./globals.css";

export const metadata = {
  title: "IG AI Suite — 24/7 Creator Automation",
  description:
    "Official Instagram Graph API + Gemini 2.5 Flash AI Automation & Growth Dashboard",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
