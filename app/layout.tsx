import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const archivo = localFont({
  src: "./fonts/archivo.woff2",
  variable: "--font-archivo",
  weight: "100 900",
  display: "swap",
});

const description =
  "Lee notas clínicas de cuidado intensivo y saca los parámetros del ventilador, los gases, los signos y el diagnóstico.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
  title: "MedAI",
  description,
  applicationName: "MedAI",
  authors: [{ name: "Nicolás Herrera" }],
  openGraph: { title: "MedAI", description, siteName: "MedAI", type: "website", locale: "es_CO" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={archivo.variable}>
      <body>{children}</body>
    </html>
  );
}
