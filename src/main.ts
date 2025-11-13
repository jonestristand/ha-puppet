import { Hono } from 'jsr:@hono/hono@^4.6';
import { Browser } from '@/screenshot.ts';
import { hassToken, hassUrl, keepBrowserOpen, port, serverUrl } from '@/env.ts';
import { ImageFormat, RequestParams } from '@/types.ts';

// Maximum number of next requests to keep in memory
const MAX_NEXT_REQUESTS = 100;
const BROWSER_TIMEOUT = 30_000; // Timeout for browser inactivity in milliseconds

// Content type mapping
const CONTENT_TYPE_MAP: Record<ImageFormat, string> = {
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  png: 'image/png',
};

// Initialize browser and shared state
const browser = new Browser(hassUrl, hassToken ?? '');
let requestCount = 0;
const nextRequests: number[] = [];
let navigationTime = 0;
let lastAccess = new Date();
let browserCleanupTimer: number | undefined;

// Browser cleanup function
const runBrowserCleanupCheck = async (): Promise<void> => {
  const idleTime = Date.now() - lastAccess.getTime();

  if (idleTime < BROWSER_TIMEOUT) {
    const remainingTime = BROWSER_TIMEOUT - idleTime;
    browserCleanupTimer = setTimeout(
      runBrowserCleanupCheck,
      remainingTime + 100,
    );
    return;
  }

  // Check if browser is busy before cleaning up
  if (browser.isBusy()) {
    console.log('Browser is busy, delaying cleanup');
    browserCleanupTimer = setTimeout(runBrowserCleanupCheck, 1000);
    return;
  }

  await browser.cleanup();
};

const markBrowserAccessed = (): void => {
  clearTimeout(browserCleanupTimer);
  lastAccess = new Date();
  if (!keepBrowserOpen) {
    browserCleanupTimer = setTimeout(
      runBrowserCleanupCheck,
      BROWSER_TIMEOUT + 100,
    );
  }
};

// Prepare next request (for pre-warming)
const prepareNextRequest = async (
  requestId: number,
  requestParams: RequestParams,
): Promise<void> => {
  const nextRequestId = `${requestId}-next`;
  console.log(nextRequestId, 'Preparing next request');
  try {
    const navigateResult = await browser.navigatePage({
      ...requestParams,
      extraWait: 0,
    });
    console.debug(nextRequestId, `Navigated in ${navigateResult.time} ms`);
  } catch (err) {
    console.error(nextRequestId, 'Error preparing next request', err);
  } finally {
    markBrowserAccessed();
  }
};

// Initialize Hono app
const app = new Hono();

// Request logging middleware
app.use('*', async (c, next) => {
  console.log(`${c.req.method} ${c.req.url}`);
  await next();
});

// Favicon route
app.get('/favicon.ico', (c) => {
  return c.notFound();
});

// Main screenshot route
app.get('*', async (c) => {
  const requestId = ++requestCount;
  const start = new Date();

  console.debug(requestId, 'Request', c.req.url);

  try {
    // Parse query parameters
    const extraWait = c.req.query('wait') ? parseInt(c.req.query('wait')!) : undefined;
    const viewportStr = c.req.query('viewport') || '';
    const viewportParams = viewportStr.split('x').map((n) => parseInt(n));

    if (
      viewportParams.length !== 2 ||
      !viewportParams.every((x) => !isNaN(x))
    ) {
      return c.text('Invalid viewport parameter', 400);
    }

    const einkColorsParam = c.req.query('eink') ? parseInt(c.req.query('eink')!) : NaN;
    const einkColors = !isNaN(einkColorsParam) && einkColorsParam >= 2
      ? einkColorsParam
      : undefined;

    const zoomParam = c.req.query('zoom') ? parseFloat(c.req.query('zoom')!) : NaN;
    const zoom = !isNaN(zoomParam) && zoomParam > 0 ? zoomParam : 1;

    const invert = c.req.query('invert') !== undefined;

    let format: ImageFormat = (c.req.query('format') as ImageFormat) || 'png';
    if (!['png', 'jpeg', 'webp'].includes(format)) {
      format = 'png';
    }

    const rotateParam = c.req.query('rotate') ? parseInt(c.req.query('rotate')!) : NaN;
    const rotate = !isNaN(rotateParam) && [90, 180, 270].includes(rotateParam)
      ? (rotateParam as 90 | 180 | 270)
      : undefined;

    const lang = c.req.query('lang');
    const theme = c.req.query('theme');
    const dark = c.req.query('dark') !== undefined;

    const requestParams: RequestParams = {
      pagePath: new URL(c.req.url).pathname,
      viewport: { width: viewportParams[0], height: viewportParams[1] },
      extraWait: isNaN(extraWait!) ? undefined : extraWait,
      einkColors,
      invert,
      zoom,
      format,
      rotate,
      lang,
      theme,
      dark,
    };

    // Extract next param and schedule if necessary
    const nextParam = c.req.query('next') ? parseInt(c.req.query('next')!) : NaN;
    const nextRefresh = !isNaN(nextParam) && nextParam >= 0 ? nextParam : undefined;

    // Navigate and screenshot
    const navigateResult = await browser.navigatePage(requestParams);
    console.debug(requestId, `Navigated in ${navigateResult.time} ms`);
    navigationTime = Math.max(navigationTime, navigateResult.time);

    const screenshotResult = await browser.screenshotPage(requestParams);
    console.debug(requestId, `Screenshot in ${screenshotResult.time} ms`);
    const image = screenshotResult.image;

    // Schedule next request if needed
    if (nextRefresh) {
      const end = new Date();
      const requestTime = end.getTime() - start.getTime();
      const nextWaitTime = nextRefresh * 1000 - requestTime - navigationTime - 1000;

      if (nextWaitTime >= 0) {
        console.debug(requestId, `Next request in ${nextWaitTime} ms`);
        nextRequests.push(
          setTimeout(
            () => prepareNextRequest(requestId, requestParams),
            nextWaitTime,
          ),
        );
        if (nextRequests.length > MAX_NEXT_REQUESTS) {
          const timeout = nextRequests.shift();
          if (timeout) clearTimeout(timeout);
        }
      }
    }

    markBrowserAccessed();

    // Send response
    return c.body(image, 200, {
      'Content-Type': CONTENT_TYPE_MAP[format],
    });
  } catch (err) {
    console.error('Error handling request:', err);
    markBrowserAccessed();
    return c.json(
      {
        error: 'Internal server error',
        message: err instanceof Error ? err.message : 'Unknown error',
      },
      500,
    );
  }
});

// Start server
Deno.serve({ port }, app.fetch);

const now = new Date();
console.log(
  `[${now.toLocaleTimeString()}] Visit server at ${serverUrl}/lovelace/0?viewport=1000x1000`,
);
