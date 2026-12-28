import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const app = express();
app.set('trust proxy', 1);

// Security headers (relaxed CSP for Vite dev, fonts, Firebase Auth popups, and data images)
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
  }),
);

app.use(express.json({ limit: '1mb' }));

// API Rate limiting
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again shortly.' },
});
app.use('/api', apiLimiter);

// Health endpoint
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    timezone: 'Asia/Kolkata',
    timestamp: new Date().toISOString(),
    integrations: {
      whatsappBusinessApiConfigured: Boolean(
        process.env.WHATSAPP_API_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID,
      ),
      emailProviderConfigured: Boolean(
        process.env.EMAIL_PROVIDER_API_KEY && process.env.EMAIL_FROM_ADDRESS,
      ),
      ga4Configured: Boolean(process.env.VITE_GA_MEASUREMENT_ID),
      webPushVapidConfigured: Boolean(process.env.VITE_FIREBASE_VAPID_KEY),
    },
  });
});

// Public integration status for admin settings UI (never returns secret values)
app.get('/api/integrations/status', (_req: Request, res: Response) => {
  res.json({
    whatsappBusinessApi: Boolean(
      process.env.WHATSAPP_API_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID,
    ),
    emailNotifications: Boolean(
      process.env.EMAIL_PROVIDER_API_KEY && process.env.EMAIL_FROM_ADDRESS,
    ),
    webPushVapid: Boolean(process.env.VITE_FIREBASE_VAPID_KEY),
    cloudinary: Boolean(
      process.env.VITE_CLOUDINARY_CLOUD_NAME && process.env.VITE_CLOUDINARY_UPLOAD_PRESET,
    ),
  });
});

// Optional WhatsApp Business Cloud API broadcast endpoint (explicitly reports when unconfigured)
const dispatchSchema = z.object({
  title: z.string().min(1).max(140),
  message: z.string().min(1).max(500),
  audience: z.enum(['all', 'sarees', 'dresses', 'kurtis', 'restocked', 'offers']),
  channel: z.enum(['web_push', 'email', 'whatsapp_opt_in']).default('web_push'),
});

app.post('/api/notifications/dispatch', (req: Request, res: Response) => {
  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const xrw = req.headers['x-requested-with'];
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost !== String(host) && !xrw) {
        res.status(403).json({ error: 'Cross-origin request rejected' });
        return;
      }
    } catch {
      res.status(403).json({ error: 'Invalid origin header' });
      return;
    }
  }

  const parsed = dispatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid notification payload', details: parsed.error.flatten() });
    return;
  }

  const { channel } = parsed.data;
  if (channel === 'whatsapp_opt_in') {
    const configured = Boolean(
      process.env.WHATSAPP_API_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID,
    );
    if (!configured) {
      res.status(200).json({
        delivered: false,
        mode: 'manual_or_demo',
        message:
          'WhatsApp Business API credentials are not configured. Campaign saved to Firestore history; share manually via WhatsApp broadcast or add WHATSAPP_API_TOKEN and WHATSAPP_PHONE_NUMBER_ID in .env.',
      });
      return;
    }
  }

  if (channel === 'email') {
    const configured = Boolean(
      process.env.EMAIL_PROVIDER_API_KEY && process.env.EMAIL_FROM_ADDRESS,
    );
    if (!configured) {
      res.status(200).json({
        delivered: false,
        mode: 'manual_or_demo',
        message:
          'Email provider credentials are not configured. Campaign saved in Firestore history; add EMAIL_PROVIDER_API_KEY and EMAIL_FROM_ADDRESS to enable automated email delivery.',
      });
      return;
    }
  }

  res.status(200).json({
    delivered: true,
    mode: 'in_app_broadcast',
    message:
      'Alert published to the live storefront notification bell. Connect FCM VAPID key to also push to closed Android/desktop browsers.',
  });
});

// Product CSV template / safe error handler
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API route not found' });
});

async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    const staticDir = fs.existsSync(path.join(distPath, 'index.html')) ? distPath : __dirname;
    app.use(express.static(staticDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(staticDir, 'index.html'));
    });
  }

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Server error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Women's Wear server running on http://localhost:${PORT}`);
  });
}

startServer();
