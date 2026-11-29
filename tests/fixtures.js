// @ts-check
import { test as base, expect } from '@playwright/test';
import { EventHubApi } from '../api/EventHubApi';
import { HomePage } from '../pages/HomePage';
import { EventPage } from '../pages/EventPage';
import { LoginPage } from '../pages/LoginPage';
import { MyBookingsPage } from '../pages/MyBookingsPage';
import { RegisterPage } from '../pages/RegisterPage';

/**
 * @typedef {Object} Account
 * @property {string} email
 * @property {string} password
 * @property {string} token
 * @property {{ id: number, email: string }} user
 */

/**
 * Shape returned by POST /events. The API serializes `price` as a string (e.g. "150").
 * @typedef {Object} SeededEvent
 * @property {number} id
 * @property {string} title
 * @property {string} price
 * @property {number} totalSeats
 * @property {number} availableSeats
 */

/**
 * Shape returned by POST /bookings. `totalPrice` is a string (e.g. "300").
 * @typedef {Object} SeededBooking
 * @property {number} id
 * @property {number} eventId
 * @property {string} bookingRef
 * @property {string} customerEmail
 * @property {number} quantity
 * @property {string} totalPrice
 * @property {string} status
 */

/**
 * @typedef {Object} TestFixtures
 * @property {HomePage} homePage
 * @property {EventPage} eventPage
 * @property {LoginPage} loginPage
 * @property {MyBookingsPage} myBookingsPage
 * @property {RegisterPage} registerPage
 * @property {boolean} authenticated
 * @property {EventHubApi} api
 * @property {SeededEvent} event
 * @property {SeededBooking} booking
 */

/**
 * @typedef {Object} WorkerFixtures
 * @property {string} apiURL
 * @property {Account} account
 */

/**
 * @typedef {import('@playwright/test').PlaywrightTestArgs & import('@playwright/test').PlaywrightTestOptions} BuiltInTestArgs
 * @typedef {import('@playwright/test').PlaywrightWorkerArgs & import('@playwright/test').PlaywrightWorkerOptions} BuiltInWorkerArgs
 * @typedef {import('@playwright/test').Fixtures<TestFixtures, WorkerFixtures, BuiltInTestArgs, BuiltInWorkerArgs>} FixtureDefs
 */

// Plain JS can't pass the fixture types to base.extend() as generics, and TypeScript 6 infers them wrongly from
// the object, so the object is typed explicitly. Specs then know `homePage`, `account`, `booking`…
/** @type {FixtureDefs} */
const fixtures = {
  // Value lives in playwright.config.js `use.apiURL`, next to baseURL.
  apiURL: [undefined, { option: true, scope: 'worker' }],

  account: [async ({ playwright, apiURL }, use, workerInfo) => {
    const email = `qa-w${workerInfo.workerIndex}-${Date.now()}@test.com`;
    const password = 'Worker123!';
    const request = await playwright.request.newContext({ baseURL: `${apiURL}/` });
    let registered;
    try {
      registered = await EventHubApi.register(request, email, password);
    } finally {
      await request.dispose();
    }
    await use({ email, password, ...registered });
  }, { scope: 'worker' }],

  authenticated: [false, { option: true }],

  // Depends on `account`, so every worker registers a user even when it never logs in (cheap, accepted).
  storageState: async ({ storageState, authenticated, account, baseURL }, use) => {
    if (!authenticated) {
      await use(storageState);
      return;
    }
    await use({
      cookies: [],
      origins: [{ origin: new URL(baseURL).origin, localStorage: [{ name: 'eventhub_token', value: account.token }] }],
    });
  },

  api: async ({ playwright, apiURL, account }, use) => {
    const request = await playwright.request.newContext({
      baseURL: `${apiURL}/`,
      extraHTTPHeaders: { Authorization: `Bearer ${account.token}` },
    });
    try {
      await use(new EventHubApi(request));
    } finally {
      await request.dispose();
    }
  },

  event: async ({ api }, use, testInfo) => {
    const event = await api.createEvent({
      title: `QA Event w${testInfo.workerIndex}-${testInfo.testId}-${Date.now()}`,
      description: 'Seeded by the automation suite; deleted in teardown.',
      category: 'Conference',
      venue: 'QA Convention Center',
      city: 'Lima',
      eventDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      price: 150,
      totalSeats: 10,
    });
    await use(event);
    await api.deleteEvent(event.id);
  },

  booking: async ({ api, account, event }, use) => {
    const booking = await api.createBooking({
      eventId: event.id,
      customerName: 'QA Demo',
      customerEmail: account.email,
      customerPhone: '3192810292',
      quantity: 2,
    });
    await use(booking);
    // A test may cancel the booking itself (e.g. the cancel flow), so "already gone" is fine here.
    await api.cancelBooking(booking.id, { ignoreMissing: true });
  },

  homePage: async ({ page }, use) => use(new HomePage(page)),
  eventPage: async ({ page }, use) => use(new EventPage(page)),
  loginPage: async ({ page }, use) => use(new LoginPage(page)),
  myBookingsPage: async ({ page }, use) => use(new MyBookingsPage(page)),
  registerPage: async ({ page }, use) => use(new RegisterPage(page)),
};

export const test = base.extend(fixtures);

export { expect };
