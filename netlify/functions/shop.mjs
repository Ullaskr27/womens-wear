// Firestore holds in-app notifications. No external delivery provider is wired up yet.
export default async function handler(request) {
  const path = new URL(request.url).pathname.replace("/.netlify/functions/shop/", "/api/");
  const json = (body, status = 200) => Response.json(body, {
    status, headers: { "Cache-Control": "no-store" }
  });
  const cloudinary = Boolean(process.env.VITE_CLOUDINARY_CLOUD_NAME &&
    process.env.VITE_CLOUDINARY_UPLOAD_PRESET);
  if (path === "/api/health" && request.method === "GET") {
    return json({ ok: true, timezone: "Asia/Kolkata", timestamp: new Date().toISOString(),
      integrations: { whatsappBusinessApiConfigured: false, emailProviderConfigured: false,
        ga4Configured: Boolean(process.env.VITE_GA_MEASUREMENT_ID), webPushVapidConfigured: false }
    });
  }
  if (path === "/api/integrations/status" && request.method === "GET") {
    return json({ whatsappBusinessApi: false, emailNotifications: false,
      webPushVapid: false, cloudinary });
  }
  if (path === "/api/notifications/dispatch" && request.method === "POST") {
    return json({ delivered: false, mode: "in_app_only",
      message: "External delivery is off. Check the storefront bell for in-app alerts." });
  }
  return json({ error: "Unknown API route or method" }, 404);
}
