import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      // A fila do WhatsApp virou parte do módulo "Comunicação & IA" (Fase 10).
      // Redirect permanente para não quebrar links/bookmarks antigos.
      { source: '/whatsapp', destination: '/comunicacao', permanent: true },
    ];
  },
};

export default nextConfig;
