import { ElectronApplication, expect, Page } from "@playwright/test";

const CAPTURE_TIMEOUT_MS = 10_000;

export async function startExternalLinkCapture(
  electronApp: ElectronApplication,
  rendererPage: Page,
) {
  await electronApp.evaluate(({ shell }) => {
    type OpenExternal = (url: string, options?: Record<string, unknown>) => Promise<void>;
    type MainProcessGlobal = typeof globalThis & {
      __swapFeedbackOpenExternalUrls?: string[];
      __swapFeedbackOriginalOpenExternal?: OpenExternal;
    };

    const mainProcessGlobal = globalThis as MainProcessGlobal;

    if (!mainProcessGlobal.__swapFeedbackOriginalOpenExternal) {
      mainProcessGlobal.__swapFeedbackOriginalOpenExternal = shell.openExternal.bind(shell);
      shell.openExternal = async (url: string) => {
        mainProcessGlobal.__swapFeedbackOpenExternalUrls ??= [];
        mainProcessGlobal.__swapFeedbackOpenExternalUrls.push(url);
      };
    }

    mainProcessGlobal.__swapFeedbackOpenExternalUrls = [];
  });

  await rendererPage.evaluate(() => {
    type OpenExternal = (url: string, options?: Record<string, unknown>) => Promise<void>;
    type RendererWindow = Window &
      typeof globalThis & {
        __swapFeedbackOpenExternalUrls?: string[];
        __swapFeedbackOriginalOpenExternal?: OpenExternal;
      };

    const rendererWindow = window as RendererWindow;
    const electronModule = require("electron") as {
      shell: {
        openExternal: OpenExternal;
      };
    };

    if (!rendererWindow.__swapFeedbackOriginalOpenExternal) {
      rendererWindow.__swapFeedbackOriginalOpenExternal =
        electronModule.shell.openExternal.bind(electronModule.shell);
      electronModule.shell.openExternal = async (url: string) => {
        rendererWindow.__swapFeedbackOpenExternalUrls ??= [];
        rendererWindow.__swapFeedbackOpenExternalUrls.push(url);
      };
    }

    rendererWindow.__swapFeedbackOpenExternalUrls = [];
  });
}

export async function expectExternalLinkToOpen(
  electronApp: ElectronApplication,
  rendererPage: Page,
  expectedUrl: string,
) {
  await expect
    .poll(async () => {
      const [mainProcessUrls, rendererUrls] = await Promise.all([
        electronApp.evaluate(() => {
          type MainProcessGlobal = typeof globalThis & {
            __swapFeedbackOpenExternalUrls?: string[];
          };

          const mainProcessGlobal = globalThis as MainProcessGlobal;
          return mainProcessGlobal.__swapFeedbackOpenExternalUrls ?? [];
        }),
        rendererPage.evaluate(() => {
          type RendererWindow = Window &
            typeof globalThis & {
              __swapFeedbackOpenExternalUrls?: string[];
            };

          const rendererWindow = window as RendererWindow;
          return rendererWindow.__swapFeedbackOpenExternalUrls ?? [];
        }),
      ]);

      return [...mainProcessUrls, ...rendererUrls];
    }, { timeout: CAPTURE_TIMEOUT_MS })
    .toContain(expectedUrl);
}

export async function stopExternalLinkCapture(
  electronApp: ElectronApplication,
  rendererPage: Page,
) {
  await electronApp.evaluate(({ shell }) => {
    type OpenExternal = (url: string, options?: Record<string, unknown>) => Promise<void>;
    type MainProcessGlobal = typeof globalThis & {
      __swapFeedbackOpenExternalUrls?: string[];
      __swapFeedbackOriginalOpenExternal?: OpenExternal;
    };

    const mainProcessGlobal = globalThis as MainProcessGlobal;

    if (mainProcessGlobal.__swapFeedbackOriginalOpenExternal) {
      shell.openExternal = mainProcessGlobal.__swapFeedbackOriginalOpenExternal;
      delete mainProcessGlobal.__swapFeedbackOriginalOpenExternal;
    }

    delete mainProcessGlobal.__swapFeedbackOpenExternalUrls;
  });

  await rendererPage.evaluate(() => {
    type OpenExternal = (url: string, options?: Record<string, unknown>) => Promise<void>;
    type RendererWindow = Window &
      typeof globalThis & {
        __swapFeedbackOpenExternalUrls?: string[];
        __swapFeedbackOriginalOpenExternal?: OpenExternal;
      };

    const rendererWindow = window as RendererWindow;
    const electronModule = require("electron") as {
      shell: {
        openExternal: OpenExternal;
      };
    };

    if (rendererWindow.__swapFeedbackOriginalOpenExternal) {
      electronModule.shell.openExternal = rendererWindow.__swapFeedbackOriginalOpenExternal;
      delete rendererWindow.__swapFeedbackOriginalOpenExternal;
    }

    delete rendererWindow.__swapFeedbackOpenExternalUrls;
  });
}
