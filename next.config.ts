import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Permissions-Policy",
            value: "camera=(), geolocation=(self), microphone=()",
          },
        ],
      },
      // L'écran d'essai de Zeli est le seul endroit qui a besoin du micro.
      //
      // Il doit venir APRÈS la règle générale : Next applique toutes les
      // règles qui correspondent, et c'est la dernière qui l'emporte pour un
      // même en-tête. Place avant, l'exception était écrasée — vérifié en
      // lançant le serveur et en lisant l'en-tête, pas en le supposant : sans cette exception, le
      // greffon vocal échoue à l'étape « microphone-preflight » avec
      // « getUserMedia undefined », et l'écran affiche une erreur de
      // connexion qui n'a rien à voir avec la vraie cause. Constaté le
      // 7 décembre 2026 — l'en-tête interdisait le micro partout.
      //
      // `(self)` n'autorise que notre propre origine : un script tiers
      // injecté dans la page n'y a toujours pas accès, et le navigateur
      // demande de toute façon l'accord de la personne.
      {
        source: "/app/sophie/essai",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Permissions-Policy",
            value: "camera=(), geolocation=(self), microphone=(self)",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
