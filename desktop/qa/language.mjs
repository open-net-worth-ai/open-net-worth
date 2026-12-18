import assert from "node:assert/strict";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron } from "playwright";
import { SEEN_GUIDES } from "./guides.mjs";

const desktop = fileURLToPath(new URL("../", import.meta.url));
const root = await realpath(
  await mkdtemp(path.join(tmpdir(), "onw-desktop-language-")),
);
const profile = path.join(root, "desktop");
const firstBook = path.join(root, "first");
const args = [desktop, `--user-data-dir=${profile}`, "--lang=en-US"];
if (process.platform === "darwin") args.push("-AppleLanguages", "(en-US)");
const env = {
  ...process.env,
  ONW_QA_MODE: "1",
  ONW_QA_INACTIVE: "1",
  ONW_DESKTOP_PROFILE: "",
  ONW_DESKTOP_ROOT: "",
};
let app;

async function launch() {
  app = await electron.launch({ args, env, timeout: 30000 });
  const userData = await app.evaluate(({ app }) => app.getPath("userData"));
  assert.equal(await realpath(userData), profile, "Expected the test profile.");
  const page = await app.firstWindow();
  page.setDefaultTimeout(10000);
  await page.waitForURL(/^http:\/\/127\.0\.0\.1:/, { timeout: 30000 });
  await assertBook(page, firstBook);
  return page;
}

async function assertBook(page, bookFolder) {
  const settings = await page.evaluate(() => window.onwDesktop.getSettings());
  assert.equal(settings.bookFolder, bookFolder, "Expected a temporary book.");
}

async function put(page, url, body) {
  const status = await page.evaluate(
    async ({ url, body }) => {
      const response = await fetch(url, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "XMLHttpRequest",
        },
        body: JSON.stringify(body),
      });
      return response.status;
    },
    { url, body },
  );
  assert.ok(status >= 200 && status < 300, `${url}: HTTP ${status}`);
}

async function appearance(page) {
  await page.goto(new URL("/settings?sub=appearance", page.url()).href);
  await page.getByRole("combobox", { name: /^(Language|Язык)$/ }).waitFor();
}

async function chooseRussian(page) {
  await page
    .getByRole("combobox", { name: "Language", exact: true })
    .selectOption("ru");
  await page.getByRole("combobox", { name: "Язык", exact: true }).waitFor();
}

try {
  await mkdir(firstBook);
  await mkdir(profile);
  await writeFile(
    path.join(profile, "desktop-settings.json"),
    JSON.stringify({
      background: false,
      launchAtLogin: false,
      notifications: false,
      activitySetupComplete: true,
      selectedBookFolder: firstBook,
      books: {},
    }),
  );
  let page = await launch();
  await put(page, "/api/model-config", {
    provider: "openai_compatible",
    model: "desktop-language-qa",
    base_url: "http://127.0.0.1:9/v1",
  });
  await put(page, "/api/profile", {
    seen_intros: SEEN_GUIDES,
    base_currency: "USD",
  });
  await page.goto(new URL("/setup/password", page.url()).href);
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  await page.waitForURL(/\/lucius/);

  await appearance(page);
  assert.equal(await page.locator("html").getAttribute("lang"), "en");
  await chooseRussian(page);
  assert.equal(await page.locator("html").getAttribute("lang"), "ru");

  await app.close();
  page = await launch();
  await appearance(page);
  assert.equal(
    await page.locator("html").getAttribute("lang"),
    "ru",
    "The desktop interface should stay in Russian after quitting and relaunching.",
  );
  console.log("PASS desktop language survives relaunch");

  await page
    .getByRole("combobox", { name: "Язык", exact: true })
    .selectOption("system");
  await page.getByRole("combobox", { name: "Language", exact: true }).waitFor();
  await app.close();
  page = await launch();
  await appearance(page);
  assert.equal(await page.locator("html").getAttribute("lang"), "en");
  assert.equal(
    await page.getByRole("combobox", { name: "Language" }).inputValue(),
    "system",
  );
  console.log("PASS browser default survives relaunch");

  await chooseRussian(page);
  const secondBook = path.join(root, "second");
  await mkdir(secondBook);
  await app.evaluate(({ dialog, Menu }, folder) => {
    dialog.showOpenDialog = async () => ({
      canceled: false,
      filePaths: [folder],
    });
    dialog.showMessageBox = async () => ({
      response: 0,
      checkboxChecked: false,
    });
    const item = Menu.getApplicationMenu()
      .items.flatMap((menu) => menu.submenu?.items ?? [])
      .find((item) => item.label === "Open book folder…");
    if (!item) throw new Error("Missing Open book folder menu item");
    item.click();
  }, secondBook);
  await page
    .getByRole("heading", { name: "Выберите валюту приложения." })
    .waitFor();
  await assertBook(page, secondBook);
  console.log("PASS desktop language survives opening a different book");

  // A reloading window can request the language before the previous window's save resolves.
  const preference = await page.evaluate(async () => {
    const client = window.onwDesktopClient;
    const [, value] = await Promise.all([
      client.setLocalePreference("en"),
      client.getLocalePreference(),
    ]);
    return value;
  });
  assert.equal(preference, "en", "The read should wait for the pending save.");
  console.log("PASS desktop language reads wait for pending writes");
} finally {
  await app?.close();
  await rm(root, { recursive: true, force: true });
}
