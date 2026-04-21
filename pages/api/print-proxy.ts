import type { NextApiRequest, NextApiResponse } from 'next';

export default async function handler(req:NextApiRequest, res:NextApiResponse) {
  const base = process.env.PRINT_API_URL;
  const token = process.env.PRINT_API_TOKEN;
  if (!base || !token) return res.status(500).json({ ok:false, error:'Print API not configured' });

  const action = (req.query.action as string) || 'health';
  const url = action === 'health' ? `${base}/api/health`
            : action === 'catalog' ? `${base}/api/catalog`
            : action === 'print' ? `${base}/api/print`
            : action === 'print-topic' ? `${base}/api/print-topic`
            : `${base}/healthz`;

  const timeout = parseInt(process.env.PRINT_PROXY_TIMEOUT_MS || '15000', 10);
  const controller = new AbortController();
  const t = setTimeout(()=>controller.abort(), timeout);

  try {
    const forwardedBody = req.body || {};
    const blackWhite = Boolean(
      forwardedBody?.black_white ||
      forwardedBody?.grayscale ||
      forwardedBody?.monochrome ||
      forwardedBody?.print_in_black_and_white ||
      forwardedBody?.meta?.black_white ||
      forwardedBody?.meta?.grayscale ||
      forwardedBody?.meta?.print_in_black_and_white ||
      forwardedBody?.print_options?.black_white ||
      forwardedBody?.print_options?.grayscale ||
      forwardedBody?.print_options?.monochrome ||
      forwardedBody?.print_options?.color_mode === 'monochrome'
    );
    const colorMode = blackWhite ? 'monochrome' : (forwardedBody?.color_mode || forwardedBody?.print_options?.color_mode || 'color');

    const init:any = { method: req.method, headers: { 'X-PRINT-TOKEN': token } , signal: controller.signal };
    if (req.method === 'POST') {
      init.headers['Content-Type'] = 'application/json';
      init.headers['X-Print-Black-White'] = blackWhite ? 'true' : 'false';
      init.headers['X-Print-Color-Mode'] = colorMode;
      init.body = JSON.stringify({
        ...forwardedBody,
        black_white: blackWhite,
        grayscale: blackWhite,
        monochrome: blackWhite,
        color_mode: colorMode,
        print_in_black_and_white: blackWhite,
        meta: {
          ...(forwardedBody?.meta || {}),
          black_white: blackWhite,
          grayscale: blackWhite,
          color_mode: colorMode,
          print_in_black_and_white: blackWhite,
        },
        print_options: {
          ...(forwardedBody?.print_options || {}),
          black_white: blackWhite,
          grayscale: blackWhite,
          monochrome: blackWhite,
          color_mode: colorMode,
        },
      });
    }
    const r = await fetch(url, init);
    clearTimeout(t);
    const ct = r.headers.get('content-type') || '';
    if (ct.includes('application/json')) {
      const j = await r.json();
      return res.status(r.status).json(j);
    } else {
      const raw = await r.text();
      return res.status(r.status).json({ raw });
    }
  } catch (e:any) {
    clearTimeout(t);
    return res.status(502).json({ ok:false, error: e?.message || 'Bad gateway' });
  }
}
