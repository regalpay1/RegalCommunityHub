import "./globals.css";

export const viewport = { width: "device-width", initialScale: 1, maximumScale: 1, userScalable: false };

export const metadata = {
  title: "RegalCommunity Hub",
  description: "Community records, payments and communication in one place.",
  applicationName: "RegalCommunity Hub",
  appleWebApp: { capable: true, title: "RegalCommunity Hub", statusBarStyle: "default" },
};

export default function RootLayout({ children }) {
  return <html lang="en-NG"><body>{children}</body></html>;
}
