import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load local .env / .env.local if present (without overwriting existing process.env)
for (const envFile of ['.env.local', '.env']) {
  const fullPath = path.resolve(__dirname, envFile);
  if (fs.existsSync(fullPath) && typeof process.loadEnvFile === 'function') {
    try {
      process.loadEnvFile(fullPath);
    } catch {
      // Ignore malformed optional local env file
    }
  }
}

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const PAYSTACK_REF_REGEX = /^[A-Za-z0-9._-]{4,120}$/;

interface VerifyBody {
  reference?: unknown;
  expectedAmountKobo?: unknown;
  email?: unknown;
  studentId?: unknown;
  grade?: unknown;
  paymentType?: unknown;
}

interface PaystackApiVerifyResponse {
  status?: boolean;
  message?: string;
  data?: {
    status?: string;
    reference?: string;
    amount?: number;
    currency?: string;
    channel?: string;
    paid_at?: string;
    gateway_response?: string;
    customer?: {
      email?: string;
    };
  };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, paystackVerifyReady: Boolean(process.env.PAYSTACK_SECRET_KEY?.trim()) });
  });

  app.post('/api/paystack/verify', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as VerifyBody;
      const reference = typeof body.reference === 'string' ? body.reference.trim() : '';
      const expectedAmountKobo = Number(body.expectedAmountKobo);

      if (!reference || !PAYSTACK_REF_REGEX.test(reference)) {
        res.status(400).json({
          verified: false,
          error: 'Invalid or missing Paystack transaction reference.'
        });
        return;
      }

      if (!Number.isFinite(expectedAmountKobo) || expectedAmountKobo <= 0) {
        res.status(400).json({
          verified: false,
          error: 'Invalid expected amount in kobo.'
        });
        return;
      }

      const secretKey = (process.env.PAYSTACK_SECRET_KEY || '').trim();
      if (!secretKey || /^sk_(test|live)_x+$/i.test(secretKey)) {
        res.status(503).json({
          verified: false,
          configured: false,
          error:
            'Paystack server secret key (PAYSTACK_SECRET_KEY) is not configured on the server yet. Please configure PAYSTACK_SECRET_KEY or submit a bank transfer receipt for proprietor verification.'
        });
        return;
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000);

      let paystackRes: globalThis.Response;
      try {
        paystackRes = await fetch(
          `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
          {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${secretKey}`,
              Accept: 'application/json'
            },
            signal: controller.signal
          }
        );
      } finally {
        clearTimeout(timeoutId);
      }

      const payload = (await paystackRes.json().catch(() => null)) as PaystackApiVerifyResponse | null;

      if (!paystackRes.ok || !payload || payload.status !== true || !payload.data) {
        res.status(400).json({
          verified: false,
          reference,
          error: payload?.message || 'Unable to verify transaction with Paystack.'
        });
        return;
      }

      const tx = payload.data;
      const txStatus = (tx.status || '').toLowerCase();
      const paidAmountKobo = Number(tx.amount || 0);
      const txCurrency = (tx.currency || 'NGN').toUpperCase();

      if (txStatus !== 'success') {
        res.status(402).json({
          verified: false,
          reference: tx.reference || reference,
          status: txStatus || 'failed',
          error: `Paystack transaction status is "${txStatus || 'unknown'}", not "success".`
        });
        return;
      }

      if (txCurrency !== 'NGN') {
        res.status(400).json({
          verified: false,
          reference: tx.reference || reference,
          error: `Unexpected transaction currency "${txCurrency}". Expected NGN.`
        });
        return;
      }

      if (!Number.isFinite(paidAmountKobo) || paidAmountKobo < Math.round(expectedAmountKobo)) {
        res.status(402).json({
          verified: false,
          reference: tx.reference || reference,
          amount: paidAmountKobo,
          error: `Paid amount (${paidAmountKobo} kobo) is less than required fee (${Math.round(expectedAmountKobo)} kobo).`
        });
        return;
      }

      res.status(200).json({
        verified: true,
        reference: tx.reference || reference,
        status: 'success',
        amount: paidAmountKobo,
        currency: txCurrency,
        channel: tx.channel || 'paystack',
        paidAt: tx.paid_at || new Date().toISOString(),
        gatewayResponse: tx.gateway_response || 'Successful',
        customerEmail: tx.customer?.email
      });
    } catch (err) {
      const message = err instanceof Error && err.name === 'AbortError'
        ? 'Paystack verification request timed out. Please try again.'
        : 'Server error verifying Paystack transaction.';
      res.status(502).json({
        verified: false,
        error: message
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Server listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
