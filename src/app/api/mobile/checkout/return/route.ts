export function GET() {
  return new Response(
    '<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>SpaciMore payment</title></head><body><main><h1>Return to SpaciMore</h1><p>Return to the app and check your payment status. You can close this page.</p></main></body></html>',
    {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Content-Security-Policy": "default-src 'none'; base-uri 'none'; frame-ancestors 'none'",
      },
    },
  );
}
