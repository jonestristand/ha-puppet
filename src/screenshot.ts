import puppeteer, { Browser as PuppeteerBrowser, Page } from 'puppeteer';
import sharp from 'sharp';
import { chromiumExecutable, debug } from '@/env.ts';
import { CannotOpenPageError } from '@/error.ts';
import { NavigateResult, RequestParams, ScreenshotResult } from '@/types.ts';

const HEADER_HEIGHT = 56;

// These are JSON stringified values
const hassLocalStorageDefaults = {
  dockedSidebar: `"always_hidden"`,
  selectedTheme: `{"dark": false}`,
};

// From https://www.bannerbear.com/blog/ways-to-speed-up-puppeteer-screenshots/
const puppeteerArgs = [
  '--autoplay-policy=user-gesture-required',
  '--disable-background-networking',
  '--disable-background-timer-throttling',
  '--disable-backgrounding-occluded-windows',
  '--disable-breakpad',
  '--disable-client-side-phishing-detection',
  '--disable-component-update',
  '--disable-default-apps',
  '--disable-dev-shm-usage',
  '--disable-domain-reliability',
  '--disable-extensions',
  '--disable-features=AudioServiceOutOfProcess',
  '--disable-hang-monitor',
  '--disable-ipc-flooding-protection',
  '--disable-notifications',
  '--disable-offer-store-unmasked-wallet-cards',
  '--disable-popup-blocking',
  '--disable-print-preview',
  '--disable-prompt-on-repost',
  '--disable-renderer-backgrounding',
  '--disable-setuid-sandbox',
  '--disable-speech-api',
  '--disable-sync',
  '--hide-scrollbars',
  '--ignore-gpu-blacklist',
  '--metrics-recording-only',
  '--mute-audio',
  '--no-default-browser-check',
  '--no-first-run',
  '--no-pings',
  '--no-sandbox',
  '--no-zygote',
  '--password-store=basic',
  '--use-gl=swiftshader',
  '--use-mock-keychain',
];

interface HassLocalStorage {
  [key: string]: string;
}

export class Browser {
  private hassUrl: string;
  private hassToken: string;
  private browser: PuppeteerBrowser | undefined;
  private page: Page | undefined;
  private busy: boolean;
  private lastRequestedPath: string | undefined;
  private lastRequestedLang: string | undefined;
  private lastRequestedTheme: string | undefined;
  private lastRequestedDarkMode: boolean | undefined;

  constructor(homeAssistantUrl: string, token: string) {
    this.hassUrl = homeAssistantUrl;
    this.hassToken = token;
    this.browser = undefined;
    this.page = undefined;
    this.busy = false;
    this.lastRequestedPath = undefined;
    this.lastRequestedLang = undefined;
    this.lastRequestedTheme = undefined;
    this.lastRequestedDarkMode = undefined;
  }

  isBusy(): boolean {
    return this.busy;
  }

  async cleanup(): Promise<void> {
    const { browser, page } = this;

    if (!this.browser && !this.page) {
      return;
    }

    this.page = undefined;
    this.browser = undefined;
    this.lastRequestedPath = undefined;
    this.lastRequestedLang = undefined;
    this.lastRequestedTheme = undefined;
    this.lastRequestedDarkMode = undefined;

    try {
      if (page) {
        await page.close();
      }
    } catch (err) {
      console.error('Error closing page during cleanup:', err);
    }

    try {
      if (browser) {
        await browser.close();
      }
    } catch (err) {
      console.error('Error closing browser during cleanup:', err);
    }

    console.log('Closed browser');
  }

  private async getPage(): Promise<Page> {
    if (this.page) {
      return this.page;
    }

    console.log('Starting browser');
    // We don't catch these errors on purpose, as we're
    // not able to recover once the app fails to start.
    const browser = await puppeteer.launch({
      headless: 'shell',
      executablePath: chromiumExecutable,
      args: puppeteerArgs,
    });

    // Add browser-level event handlers to detect unexpected closure
    browser.on('disconnected', () => {
      console.error('BROWSER DISCONNECTED - browser closed unexpectedly');
      this.browser = undefined;
      this.page = undefined;
    });

    const page = await browser.newPage();

    // Add page close handler
    page.on('close', () => {
      console.error('PAGE CLOSED - page closed unexpectedly');
    });

    // Route all log messages from browser to our add-on log
    // https://pptr.dev/api/puppeteer.pageevents
    page
      .on('framenavigated', (frame) =>
        // Why are we seeing so many frame navigated ??
        console.log('Frame navigated', frame.url()))
      .on('console', (message) =>
        console.log(
          `CONSOLE ${message.type().substr(0, 3).toUpperCase()} ${message.text()}`,
        ))
      .on('error', (err) => console.error('ERROR', err))
      .on('pageerror', (error) => console.log('PAGE ERROR', (error as Error).message))
      .on('requestfailed', (request) =>
        console.log(
          `REQUEST-FAILED ${request.failure()?.errorText} ${request.url()}`,
        ));
    if (debug) {
      page.on('response', (response) =>
        console.log(
          `RESPONSE ${response.status()} ${response.url()} (cache: ${response.fromCache()})`,
        ));
    }

    this.browser = browser;
    this.page = page;
    return this.page;
  }

  async navigatePage({
    pagePath,
    viewport,
    extraWait,
    zoom,
    lang,
    theme,
    dark,
  }: RequestParams): Promise<NavigateResult> {
    let start = new Date();
    if (this.busy) {
      throw new Error('Browser is busy');
    }
    start = new Date();
    this.busy = true;
    const headerHeight = Math.round(HEADER_HEIGHT * zoom);

    try {
      const page = await this.getPage();

      // We add 56px to the height to account for the header
      // We'll cut that off from the screenshot
      const adjustedViewport = {
        width: viewport.width,
        height: viewport.height + headerHeight,
      };

      const curViewport = page.viewport();

      if (
        !curViewport ||
        curViewport.width !== adjustedViewport.width ||
        curViewport.height !== adjustedViewport.height
      ) {
        await page.setViewport(adjustedViewport);
      }

      let defaultWait = 750;
      let openedNewPage = false;

      // If we're still on about:blank, navigate to HA UI
      if (this.lastRequestedPath === undefined) {
        openedNewPage = true;

        // Ensure we have tokens when we open the UI
        const clientId = new URL('/', this.hassUrl).toString(); // http://homeassistant.local:8123/
        const hassUrl = clientId.substring(0, clientId.length - 1); // http://homeassistant.local:8123
        const browserLocalStorage: HassLocalStorage = {
          ...hassLocalStorageDefaults,
          hassTokens: JSON.stringify({
            access_token: this.hassToken,
            token_type: 'Bearer',
            expires_in: 1800,
            hassUrl,
            clientId,
            expires: 9999999999999,
            refresh_token: '',
          }),
        };
        const evaluateIdentifier = await page.evaluateOnNewDocument(
          (hassLocalStorage: HassLocalStorage) => {
            for (const [key, value] of Object.entries(hassLocalStorage)) {
              localStorage.setItem(key, value);
            }
          },
          browserLocalStorage,
        );

        // Open the HA UI
        const pageUrl = new URL(pagePath, this.hassUrl).toString();
        const response = await page.goto(pageUrl);
        if (!response?.ok()) {
          throw new CannotOpenPageError(response?.status() || 0, pageUrl);
        }
        await page.removeScriptToEvaluateOnNewDocument(evaluateIdentifier.identifier);
      } else if (this.lastRequestedPath !== pagePath) {
        // Check if we're still on about:blank (can happen after cleanup)
        const currentUrl = page.url();
        if (currentUrl === 'about:blank') {
          // Reset and trigger full navigation on next call
          this.lastRequestedPath = undefined;
          throw new Error('Page was reset, please retry');
        }

        // mimick HA frontend navigation (no full reload)
        await page.evaluate((pagePath: string) => {
          const state = history.state as unknown;
          history.replaceState(
            (state && typeof state === 'object' && 'root' in state) ? { root: true } : null,
            '',
            pagePath,
          );
          const event = new Event('location-changed');
          Object.assign(event, { detail: { replace: true } });
          globalThis.dispatchEvent(event);
        }, pagePath);
      } else {
        // We are already on the correct page
        defaultWait = 0;
      }

      this.lastRequestedPath = pagePath;

      // Dismiss any dashboard update available toasts
      if (
        !openedNewPage &&
        (await page.evaluate((zoomLevel: number) => {
          // Set zoom level
          document.body.style.zoom = String(zoomLevel);

          const haEl = document.querySelector('home-assistant');
          if (!haEl?.shadowRoot) return false;
          const notifyEl = haEl.shadowRoot.querySelector('notification-manager');
          if (!notifyEl?.shadowRoot) return false;
          const actionEl = notifyEl.shadowRoot.querySelector('ha-toast *[slot=action]');
          if (!actionEl) return false;
          (actionEl as HTMLElement).click();
          return true;
        }, zoom))
      ) {
        // If we dismissed a toast, let's wait a bit longer
        defaultWait += 1000;
      } else {
        // Set zoom level
        await page.evaluate((zoomLevel: number) => {
          document.body.style.zoom = String(zoomLevel);
        }, zoom);
      }

      // Wait for the page to be loaded.
      try {
        await page.waitForFunction(
          () => {
            const haEl = document.querySelector('home-assistant');
            if (!haEl?.shadowRoot) return false;
            const mainEl = haEl.shadowRoot.querySelector('home-assistant-main');
            if (!mainEl?.shadowRoot) return false;
            const panelResolver = mainEl.shadowRoot.querySelector('partial-panel-resolver');
            if (!panelResolver) return false;
            if ('_loading' in panelResolver && panelResolver._loading) {
              return false;
            }

            const panel = panelResolver.children[0];
            if (!panel) return false;

            return !('_loading' in panel) || !panel._loading;
          },
          {
            timeout: 10000,
            polling: 100,
          },
        );
      } catch (_err) {
        console.log('Timeout waiting for HA to finish loading');
      }

      // Update language
      // Should really be done via localStorage.selectedLanguage
      // but that doesn't seem to work
      if (lang !== this.lastRequestedLang) {
        await page.evaluate((newLang: string) => {
          const haEl = document.querySelector('home-assistant');
          if (haEl && '_selectLanguage' in haEl && typeof haEl._selectLanguage === 'function') {
            haEl._selectLanguage(newLang, false);
          }
        }, lang || 'en');
        this.lastRequestedLang = lang;
        defaultWait += 1000;
      }

      // Update theme and dark mode
      if (theme !== this.lastRequestedTheme || dark !== this.lastRequestedDarkMode) {
        await page.evaluate(
          ({ theme, dark }: { theme: string; dark: boolean }) => {
            document.querySelector('home-assistant')?.dispatchEvent(
              new CustomEvent('settheme', {
                detail: { theme, dark },
              }),
            );
          },
          { theme: theme || '', dark },
        );
        this.lastRequestedTheme = theme;
        this.lastRequestedDarkMode = dark;
        defaultWait += 500;
      }

      // wait for the work to be done.
      // Not sure yet how to decide that?
      const finalWait = extraWait !== undefined ? extraWait : defaultWait;
      if (finalWait) {
        await new Promise((resolve) => setTimeout(resolve, finalWait));
      }

      const end = Date.now();
      return { time: end - start.getTime() };
    } finally {
      this.busy = false;
    }
  }

  async screenshotPage({
    viewport,
    einkColors,
    invert,
    zoom,
    format,
    rotate,
  }: RequestParams): Promise<ScreenshotResult> {
    let start = new Date();
    if (this.busy) {
      throw new Error('Browser is busy');
    }
    start = new Date();
    this.busy = true;
    const headerHeight = Math.round(HEADER_HEIGHT * zoom);

    try {
      const page = await this.getPage();

      // If eink processing is requested, we need PNG input for sharp.
      // Otherwise, use the requested format.
      const screenshotType = einkColors ? 'png' : format;

      let image = await page.screenshot({
        type: screenshotType as 'png' | 'jpeg' | 'webp',
        clip: {
          x: 0,
          y: headerHeight,
          width: viewport.width,
          height: viewport.height - headerHeight,
        },
      });

      let sharpInstance = sharp(image);

      if (rotate) {
        sharpInstance = sharpInstance.rotate(rotate);
      }

      // Manually handle color conversion for 2 colors
      if (einkColors === 2) {
        sharpInstance = sharpInstance.threshold(220, {
          greyscale: true,
        });
        if (invert) {
          sharpInstance = sharpInstance.negate({
            alpha: false,
          });
        }
      }

      // If eink processing was requested, output PNG with specified colors
      if (einkColors) {
        if (einkColors === 2) {
          sharpInstance = sharpInstance.toColourspace('b-w');
        }
        if (format === 'jpeg') {
          sharpInstance = sharpInstance.jpeg();
          image = await sharpInstance.toBuffer();
        } else if (format === 'webp') {
          sharpInstance = sharpInstance.webp();
          image = await sharpInstance.toBuffer();
        } else {
          sharpInstance = sharpInstance.png({
            colours: einkColors,
          });
          image = await sharpInstance.toBuffer();
        }
      } // Otherwise, output in the requested format
      else if (format === 'jpeg') {
        sharpInstance = sharpInstance.jpeg();
        image = await sharpInstance.toBuffer();
      } else if (format === 'webp') {
        sharpInstance = sharpInstance.webp();
        image = await sharpInstance.toBuffer();
      } else {
        sharpInstance = sharpInstance.png();
        image = await sharpInstance.toBuffer();
      }

      const end = Date.now();
      return {
        image: image,
        time: end - start.getTime(),
      };
    } catch (err) {
      // trigger a full page navigation on next request
      this.lastRequestedPath = undefined;
      throw err;
    } finally {
      this.busy = false;
    }
  }
}
