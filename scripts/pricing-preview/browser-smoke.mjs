import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";

const origin = "http://localhost:3091";
const profile = await mkdtemp("/private/tmp/kt-pricing-browser-");
const chrome = spawn(
  process.env.CHROME_BIN ??
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--disable-background-networking",
    "--remote-debugging-port=0",
    "--user-data-dir=" + profile,
    "about:blank",
  ],
  { stdio: "ignore" },
);

async function until(check, label) {
  for (let tries = 0; tries < 90; tries++) {
    const result = await check();
    if (result) return result;
    await wait(125);
  }
  throw new Error(label);
}

let ws;
try {
  const port = (
    await until(
      () => readFile(profile + "/DevToolsActivePort", "utf8").catch(() => null),
      "Chrome DevTools failed to start",
    )
  ).split("\n")[0];
  const pages = await (
    await fetch(`http://127.0.0.1:${port}/json/list`)
  ).json();
  ws = new WebSocket(
    pages.find(({ type }) => type === "page").webSocketDebuggerUrl,
  );
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  let id = 0;
  const pending = new Map();
  const prompts = [];
  ws.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === "Page.javascriptDialogOpening") {
      prompts.push(message.params.type);
      void cdp("Page.handleJavaScriptDialog", { accept: true });
    }
    if (!message.id || !pending.has(message.id)) return;
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(JSON.stringify(message.error)));
    else resolve(message.result);
  };
  const cdp = (method, params = {}) =>
    new Promise((resolve, reject) => {
      pending.set(++id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (expression) => {
    const result = await cdp("Runtime.evaluate", {
      expression,
      returnByValue: true,
    });
    if (result.exceptionDetails)
      throw new Error(result.exceptionDetails.exception.description);
    return result.result.value;
  };
  const open = async (path, width) => {
    await cdp("Emulation.setDeviceMetricsOverride", {
      width,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await cdp("Page.navigate", { url: origin + path });
    await until(
      () =>
        evaluate(
          `location.pathname === ${JSON.stringify(path)} && document.readyState === 'complete' && !!document.body`,
        ),
      "Page did not finish loading: " + path,
    );
  };
  const visibleButton = (name) =>
    `[...document.querySelectorAll('button')].find((el) => el.textContent.trim() === ${JSON.stringify(name)} && el.getClientRects().length)`;
  const clickButton = (name) =>
    until(
      () =>
        evaluate(
          `(() => { const el = ${visibleButton(name)}; if (!el || el.disabled) return false; el.click(); return true; })()`,
        ),
      "Missing button " + name,
    );
  const bodyHas = (text) =>
    until(
      () =>
        evaluate(`document.body.innerText.includes(${JSON.stringify(text)})`),
      "Text not found: " + text,
    );
  const openBooking = async () => {
    await until(
      () =>
        evaluate(
          `(() => { const el = [...document.querySelectorAll('button[id^="book-trip-open-dialog-id"]')].find(el => el.getClientRects().length); if (!el) return false; el.click(); return true; })()`,
        ),
      "Booking action missing",
    );
    await until(
      () => evaluate(`!!document.querySelector('[role=dialog]')`),
      "Booking dialog did not open",
    );
  };
  const dialogFits = async () => {
    assert.ok(
      await evaluate(
        `(() => { const el = document.querySelector('[role=dialog]'); const rect = el.getBoundingClientRect(); return rect.left >= -1 && rect.right <= innerWidth + 1 && el.scrollWidth <= el.clientWidth + 2; })()`,
      ),
      "Dialog overflowed viewport",
    );
  };
  const input = (selector, value, index = 0) =>
    evaluate(`(() => {
    const el = document.querySelectorAll(${JSON.stringify(selector)})[${index}];
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, ${JSON.stringify(String(value))});
    el.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);

  await cdp("Runtime.enable");
  await cdp("Page.enable");
  await cdp("Emulation.setFocusEmulationEnabled", { enabled: true });
  await open("/ru/trips/pricing-v2-yacht", 390);
  await openBooking();
  await input("[role=dialog] input[type=number]", 2);
  const checkboxNames = "[role=dialog] fieldset input[type=checkbox]";
  await until(
    () =>
      evaluate(
        `document.querySelectorAll(${JSON.stringify(checkboxNames)}).length === 4`,
      ),
    "Guest add-ons did not appear",
  );
  await evaluate(
    `document.querySelectorAll(${JSON.stringify(checkboxNames)})[0].click(); document.querySelectorAll(${JSON.stringify(checkboxNames)})[3].click()`,
  );
  await bodyHas("90,00");
  await dialogFits();
  await input("[role=dialog] input[type=number]", 3);
  await bodyHas("120,00");
  assert.deepEqual(
    await evaluate(
      `[...document.querySelectorAll(${JSON.stringify(checkboxNames)})].map(el => el.checked)`,
    ),
    [true, false, false, true, false, false],
  );
  await evaluate(
    `document.querySelector('[role=dialog] input[type=number]').focus()`,
  );
  await input("[role=dialog] input[type=number]", 1);
  await cdp("Input.dispatchKeyEvent", {
    type: "rawKeyDown",
    key: "Enter",
    code: "Enter",
    windowsVirtualKeyCode: 13,
  });
  await cdp("Input.dispatchKeyEvent", {
    type: "keyUp",
    key: "Enter",
    code: "Enter",
    windowsVirtualKeyCode: 13,
  });
  await bodyHas("40,00");
  await bodyHas("Удалено дополнительных услуг: 1");
  console.log(
    "390px RU Yacht: $90, assignments survive growth and only the removed traveler loses an add-on",
  );

  await open("/ru/trips/pricing-v2-group", 390);
  assert.ok(
    await evaluate(`[...document.querySelectorAll('button[id^="book-trip-open-dialog-id"]')]
    .find(el=>el.getClientRects().length).closest('.rounded-2xl').innerText.includes('6 часа')`),
  );
  assert.ok(
    await evaluate(`!![...document.querySelectorAll('button[id^="book-trip-open-dialog-id"]')]
    .find(el=>el.getClientRects().length).closest('.rounded-2xl').querySelector('.lucide-star')`),
  );
  await openBooking();
  const quantity = (label) =>
    `[...document.querySelectorAll('[role=dialog] label')].find(el => el.textContent.trim() === ${JSON.stringify("Количество · " + label)})?.querySelector('input')`;
  const setField = (expression, value) =>
    evaluate(`(() => {
    const el = ${expression};
    el.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, ${JSON.stringify(String(value))});
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.blur();
  })()`);
  await setField(quantity("Младенец без места"), 1);
  await until(
    () =>
      evaluate(
        `[...document.querySelectorAll('[role=dialog] fieldset')].some(el=>el.innerText.includes('Младенец без места'))`,
      ),
    "Infant age field missing",
  );
  await setField(
    `[...document.querySelectorAll('[role=dialog] fieldset label')].find(el=>el.textContent.includes('Младенец без места')).querySelector('input')`,
    0,
  );
  assert.ok(
    await evaluate(
      `document.querySelector('[role=dialog] button[id^="book-trip-inside"]').disabled`,
    ),
  );
  await bodyHas("сопровождающего участника с местом");
  await setField(quantity("Взрослый"), 1);
  await until(
    () =>
      evaluate(
        `[...document.querySelectorAll('[role=dialog] fieldset')].some(el=>el.innerText.includes('Взрослый'))`,
      ),
    "Adult age field missing",
  );
  await setField(
    `[...document.querySelectorAll('[role=dialog] fieldset label')].find(el=>el.textContent.includes('Взрослый')).querySelector('input')`,
    25,
  );
  await bodyHas("70,00");
  assert.ok(
    await evaluate(
      `!document.querySelector('[role=dialog] button[id^="book-trip-inside"]').disabled`,
    ),
  );
  console.log(
    "390px RU group: duration and rating visible, infant-only rejected and accompanied infant bookable",
  );

  await open("/de/trips/pricing-v2-cairo", 1440);
  await openBooking();
  await input("[role=dialog] input[type=number]", 2);
  await bodyHas("186,00");
  await dialogFits();
  await bodyHas("Zimmernummer / besondere Wünsche");
  await open("/de/trips/pricing-v2-package", 1440);
  await openBooking();
  await bodyHas("Inklusive · 2 Teilnehmer");
  console.log(
    "1440px DE: Cairo EUR checkout, localized dialog and package labels",
  );

  await open("/en/trips/pricing-v2-vehicles", 390);
  await openBooking();
  await input("[role=dialog] input[type=number]", 2);
  await until(
    () =>
      evaluate(
        `document.querySelectorAll('[role=dialog] input[type=number]').length === 3`,
      ),
    "Vehicle traveler input missing",
  );
  await input("[role=dialog] input[type=number]", 4, 1);
  await bodyHas("€46.00");
  await dialogFits();
  console.log(
    "390px EN Quad bikes: two vehicles for four people, €46, no dialog overflow",
  );

  for (const [locale, filters, range, symbol] of [
    ["en", "Show More Filters", "Price range (EUR)", "€"],
    ["de", "Weitere Filter anzeigen", "Preisspanne (EUR)", "€"],
    ["ru", "Показать больше фильтров", "Диапазон цен (USD)", "$"],
  ]) {
    await open("/" + locale + "/trips", 1440);
    await clickButton(filters);
    await bodyHas(range);
    const budgetText = await evaluate(
      `document.querySelector('[role=slider]').parentElement.parentElement.parentElement.innerText`,
    );
    assert.ok(budgetText.includes(symbol));
  }
  console.log(
    "RU/USD and EN/DE/EUR search budget labels use the matching market currency",
  );

  await open("/ru", 1440);
  await bodyHas("Индивидуальный Каир");
  assert.ok(
    await evaluate(
      `[...document.querySelectorAll('a[href="/ru/trips/pricing-v2-cairo"]')].some(el => el.innerText.includes('От 100'))`,
    ),
  );
  console.log(
    "1440px RU homepage: featured Private Cairo card uses the starred ticket",
  );

  await open("/en/dashboard/trips/edit/1", 1440);
  await bodyHas("Pricing & Tickets");
  await clickButton("Dynamic Tickets V2");
  await bodyHas("Customer price preview");
  const editorPrice = "#pricing article input[type=number]";
  await input(editorPrice, "");
  assert.equal(
    await evaluate(
      `document.querySelector(${JSON.stringify(editorPrice)}).value`,
    ),
    "",
  );
  await input(editorPrice, 71);
  await bodyHas("Unsaved pricing edits");
  await clickButton("Save Trip");
  await bodyHas("Save or discard your pricing edits before using Save Trip.");
  await evaluate(
    `document.querySelector('a[href="/en/dashboard/trips"]').click()`,
  );
  await until(
    () => evaluate("location.pathname === '/en/dashboard/trips'"),
    "Back navigation did not complete",
  );
  assert.ok(prompts.includes("confirm"));
  await open("/en/dashboard/trips/edit/1", 1440);
  await clickButton("Dynamic Tickets V2");
  await bodyHas("Unsaved pricing edits recovered in this tab.");
  assert.equal(
    await evaluate(
      `document.querySelector(${JSON.stringify(editorPrice)}).value`,
    ),
    "71",
  );
  await clickButton("Discard pricing edits");
  await evaluate(
    `document.querySelector('button[aria-label="Duplicate Взрослый"]').click()`,
  );
  await bodyHas("Взрослый (copy)");
  await evaluate(
    `document.querySelector('button[aria-label="Move Взрослый (copy) down"]').click()`,
  );
  assert.ok(
    await evaluate(
      `[...document.querySelectorAll('#pricing article h4')].map(el=>el.textContent.trim()).slice(0,3).join('|') === 'Взрослый|Ребёнок|Взрослый (copy)'`,
    ),
  );
  await evaluate(
    `document.querySelector('button[aria-label="Delete Взрослый (copy)"]').click()`,
  );
  await clickButton("Add ticket");
  await bodyHas("New ticket");
  await evaluate(
    `document.querySelector('button[aria-label="Delete New ticket"]').click()`,
  );
  await clickButton("English / German — EUR");
  await bodyHas("Ticket name (DE)");
  await clickButton("Save Draft");
  await bodyHas("Draft saved");
  await clickButton("Save & Activate");
  await bodyHas("Dynamic Tickets V2 active");
  assert.ok(
    !(await evaluate(
      "document.body.innerText.includes('Russian Price (USD)')",
    )),
  );
  await clickButton("Restore Legacy Pricing");
  await bodyHas("Legacy Pricing restored");
  await bodyHas("Russian Price (USD)");
  console.log(
    "1440px Dashboard: natural price editing, blocked Save Trip, navigation confirmation and recovery, draft/activate/restore",
  );

  await open("/en/dashboard/trips/edit/1", 390);
  await bodyHas("Pricing & Tickets");
  await clickButton("Dynamic Tickets V2");
  await bodyHas("Customer price preview");
  assert.ok(
    await evaluate(
      `(() => {const rect = document.querySelector('#pricing').getBoundingClientRect(); return rect.left >= 0 && rect.right <= innerWidth + 1; })()`,
    ),
  );
  await evaluate("document.querySelector('#pricing').scrollIntoView()");
  assert.ok(
    await evaluate(
      `document.getElementById('sidebar-toggle').getBoundingClientRect().bottom <= 56`,
    ),
  );
  console.log(
    "390px Dashboard: editor fits, sidebar toggle stays in its top toolbar",
  );
} finally {
  ws?.close();
  chrome.kill();
}
