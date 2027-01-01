import { expect, test, type Page } from '@playwright/test';

const PIN = '123456';
const DESCRIPTION = `Browser test ${Date.now()}`;

// The API allows 5 logins per minute and address, so this flow signs in only four times.
async function signIn(page: Page, email: string) {
  await page.goto('/login');
  await page.getByPlaceholder('nombre@empresa.com').fill(email);
  await page.getByPlaceholder('••••••').fill(PIN);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
}

const signOut = (page: Page) => page.getByRole('button', { name: 'Cerrar Sesión' }).click();

async function createRequest(page: Page, type: 'expense' | 'vacation', fill: () => Promise<void>) {
  await page.getByRole('button', { name: 'Nueva Solicitud' }).click();
  await page.getByLabel('Tipo').selectOption(type);
  await fill();
  await page.getByRole('button', { name: 'Crear Solicitud' }).click();
  await expect(page.getByRole('button', { name: 'Crear Solicitud' })).toBeHidden();
}

async function openNewestInInbox(page: Page) {
  await page.getByRole('link', { name: 'Por aprobar' }).click();
  await page.getByRole('button', { name: /Camila Colaboradora/ }).first().click();
  await expect(page.getByText(DESCRIPTION)).toBeVisible();
}

async function sign(page: Page, pin: string) {
  await page.getByPlaceholder('••••••').fill(pin);
  await page.getByRole('button', { name: 'Firmar y Aprobar' }).click();
}

test('an expense travels from the employee to full approval', async ({ page }) => {
  await test.step('the employee asks for a vacation and an expense', async () => {
    await signIn(page, 'colaborador@empresa.com');
    await createRequest(page, 'vacation', async () => {
      await page.getByLabel('Desde').fill('2027-01-04');
      await page.getByLabel('Hasta').fill('2027-01-12');
    });
    await page.getByRole('link', { name: 'Mis Solicitudes' }).click();
    await page.locator('button[aria-expanded]').first().click();
    await expect(page.getByText('7 días hábiles')).toBeVisible();

    await page.getByRole('link', { name: 'Dashboard' }).click();
    await createRequest(page, 'expense', async () => {
      await page.getByLabel('Monto').fill('80000');
      await page.getByLabel('Descripción').fill(DESCRIPTION);
    });
    await signOut(page);
  });

  await test.step('jefatura mistypes the PIN, stays signed in and approves', async () => {
    await signIn(page, 'jefatura@empresa.com');
    await openNewestInInbox(page);
    await page.getByRole('button', { name: 'Firmar', exact: true }).click();
    await sign(page, '000000');
    await expect(page.getByText('PIN incorrecto')).toBeVisible();
    await sign(page, PIN);
    await expect(page.getByText(DESCRIPTION)).toBeHidden();
    await signOut(page);
  });

  await test.step('gerencia approves the second step', async () => {
    await signIn(page, 'gerencia@empresa.com');
    await openNewestInInbox(page);
    await page.getByRole('button', { name: 'Firmar', exact: true }).click();
    await sign(page, PIN);
    await expect(page.getByText(DESCRIPTION)).toBeHidden();
    await signOut(page);
  });

  await test.step('the employee sees it approved', async () => {
    await signIn(page, 'colaborador@empresa.com');
    await page.getByRole('link', { name: 'Mis Solicitudes' }).click();
    const newest = page.locator('button[aria-expanded]').first();
    await expect(newest).toContainText('Aprobada');
    await newest.click();
    await expect(page.getByText(DESCRIPTION)).toBeVisible();
  });
});
