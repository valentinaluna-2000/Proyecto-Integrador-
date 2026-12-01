import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const calendar = require('../out-tsc/app/app/calendar-domain.js');
const { synchronizeAuthSession } = require('../out-tsc/app/app/auth-session.js');
const ts = require('typescript');

function reservationHarness(initialPayment = null, initialPaymentId = null) {
  const tokens = { Api: class Api {}, Auth: class Auth {}, ActivatedRoute: class ActivatedRoute {}, Router: class Router {} };
  let payment = initialPayment;
  let paymentId = initialPaymentId;
  const calls = [];
  let state = 'TEMPORAL';
  let syncResponse = async () => ({ found: true });
  const route = { snapshot: { paramMap: { get: () => '42' }, queryParamMap: { get: (key) => key === 'pago' ? payment : key === 'payment_id' ? paymentId : null } } };
  const router = { navigate: async (_commands, options) => { assert.equal(options.queryParams.pago, null); assert.equal(options.queryParams.payment_id, null); payment = null; paymentId = null; return true; } };
  const api = { request: async (path, method, body) => {
    calls.push(body === undefined ? [path, method] : [path, method, body]);
    if (method === 'POST') return syncResponse();
    return { estado: state, fecha_vencimiento_temporal: '2099-01-01T00:00:00Z' };
  } };
  const services = new Map([[tokens.Api, api], [tokens.Auth, { user: () => ({ role: 'CLIENTE' }) }], [tokens.ActivatedRoute, route], [tokens.Router, router]]);
  const templates = new Map();
  const mocks = {
    '@angular/core': { Component: (metadata) => (target) => { templates.set(target.name, metadata.template); }, inject: (token) => services.get(token) },
    '@angular/forms': { FormsModule: class FormsModule {} },
    '@angular/router': { ...tokens, RouterLink: class RouterLink {} },
    './core': { ...tokens, message: (error) => error.message, money: () => '', dateLabel: () => '' },
    './shared': { StatusComponent: class StatusComponent {} },
  };
  const source = readFileSync(new URL('../src/app/account.ts', import.meta.url), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, experimentalDecorators: true, useDefineForClassFields: false } }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, require: (name) => { if (!mocks[name]) throw new Error(`Import inesperado: ${name}`); return mocks[name]; }, setInterval: () => 1, clearInterval: () => {}, URL });
  const component = new exports.ReservationDetailComponent();
  return { component, calls, template: templates.get('ReservationDetailComponent'), setState: (value) => { state = value; }, setSync: (fn) => { syncResponse = fn; }, getPayment: () => payment };
}

const periods = [
  { fecha_desde: '2026-10-10', fecha_hasta: '2026-10-13', tipo: 'RESERVADA' },
  { fecha_desde: '2026-10-18', fecha_hasta: '2026-10-20', tipo: 'BLOQUEADA' },
];
test('botón de pago bloquea duplicados y muestra la reserva recargada', async () => {
  const h = reservationHarness();
  assert.match(h.template, /\(click\)="admin \? load\(\) : syncPayment\(\)" \[disabled\]="busy"/);
  assert.match(h.template, /\{\{ r\.estado \}\}/);
  await h.component.ngOnInit();
  let resolveSync;
  h.setSync(() => new Promise((resolve) => { resolveSync = resolve; }));
  const first = h.component.syncPayment();
  assert.equal(h.component.busy, true);
  await h.component.syncPayment();
  assert.equal(h.calls.filter(([path]) => path.endsWith('/payment/sync')).length, 1);
  assert.equal(h.component.r.estado, 'TEMPORAL');
  h.setState('CONFIRMADA');
  resolveSync({ found: true });
  await first;
  assert.equal(h.component.busy, false);
  assert.equal(h.component.r.estado, 'CONFIRMADA');
  assert.equal(h.calls.filter(([path]) => path === '/reservations/42').length, 2);
  assert.deepEqual(h.calls.find(([path]) => path.endsWith('/payment/sync')), ['/reservations/42/payment/sync', 'POST']);
});
test('un error de sincronización mantiene la reserva y habilita el botón', async () => {
  const h = reservationHarness();
  await h.component.ngOnInit();
  h.setSync(async () => { throw new Error('Error de prueba'); });
  await h.component.syncPayment();
  assert.equal(h.component.error, 'Error de prueba');
  assert.equal(h.component.r.estado, 'TEMPORAL');
  assert.equal(h.component.busy, false);
  assert.equal(h.calls.filter(([path]) => path.endsWith('/payment/sync')).length, 1);
});
test('retorno success sincroniza una vez, limpia el parámetro y recarga sin bucle', async () => {
  const h = reservationHarness('success');
  h.setSync(async () => { assert.equal(h.component.r.estado, 'TEMPORAL'); return { found: true }; });
  await h.component.ngOnInit();
  assert.equal(h.getPayment(), null);
  assert.equal(h.component.r.estado, 'TEMPORAL');
  assert.equal(h.calls.filter(([path]) => path.endsWith('/payment/sync')).length, 1);
  assert.equal(h.calls.filter(([path]) => path === '/reservations/42').length, 2);
  h.component.tick();
  await h.component.load();
  await h.component.ngOnInit();
  assert.equal(h.calls.filter(([path]) => path.endsWith('/payment/sync')).length, 1);
});
test('retorno con payment_id consulta una sola vez y lo envía al backend', async () => {
  const h = reservationHarness(null, '192607091758');
  h.setSync(async () => { assert.equal(h.component.r.estado, 'TEMPORAL'); return { found: true }; });
  await h.component.ngOnInit();
  const calls = h.calls.filter(([path]) => path.endsWith('/payment/sync'));
  assert.equal(calls.length, 1);
  assert.equal(calls[0][1], 'POST');
  assert.equal(calls[0][2].paymentId, '192607091758');
  assert.equal(h.calls.filter(([path]) => path === '/reservations/42').length, 2);
  await h.component.ngOnInit();
  assert.equal(h.calls.filter(([path]) => path.endsWith('/payment/sync')).length, 1);
  assert.equal(h.component.r.estado, 'TEMPORAL');
});
test('payment_id inválido no dispara sincronización', async () => {
  const h = reservationHarness(null, '123x');
  await h.component.ngOnInit();
  assert.equal(h.calls.filter(([path]) => path.endsWith('/payment/sync')).length, 0);
});
for (const parameter of [null, 'pending', 'failure']) {
  test(`navegación ${parameter ?? 'normal'} no sincroniza automáticamente`, async () => {
    const h = reservationHarness(parameter);
    await h.component.ngOnInit();
    assert.equal(h.calls.filter(([path]) => path.endsWith('/payment/sync')).length, 0);
    assert.equal(h.calls.filter(([path]) => path === '/reservations/42').length, 1);
    assert.equal(h.component.r.estado, 'TEMPORAL');
  });
}
test('el calendario deshabilita pasado, reservas, bloqueos y permite límites [desde,hasta)', () => {
  assert.equal(calendar.isStartSelectable('2026-09-29', '2026-09-30', 3, periods), false);
  assert.equal(calendar.isStartSelectable('2026-10-10', '2026-09-30', 3, periods), false);
  assert.equal(calendar.isStartSelectable('2026-10-18', '2026-09-30', 3, periods), false);
  assert.equal(calendar.isStartSelectable('2026-10-13', '2026-09-30', 3, periods), true);
  assert.equal(calendar.isEndSelectable('2026-10-08', '2026-10-10', '2026-09-30', 3, periods), true);
  assert.equal(calendar.isEndSelectable('2026-10-08', '2026-10-11', '2026-09-30', 3, periods), false);
  assert.equal(calendar.isEndSelectable('2026-10-16', '2026-10-18', '2026-09-30', 3, periods), true);
  const backendPeriods = [{ fecha_desde: '2026-10-10', fecha_hasta: '2026-10-13', tipo: 'RESERVADA' }];
  assert.equal(calendar.isStartSelectable('2026-10-14', '2026-09-30', 3, backendPeriods), true);
});
test('el ingreso al final de un mes conserva egresos válidos al navegar al mes siguiente', () => {
  const today = '2026-09-29';
  const blocked = [{ fecha_desde: '2026-10-05', fecha_hasta: '2026-10-07', tipo: 'BLOQUEADA' }];
  const start = calendar.selectCalendarDay({ from: '', to: '' }, '2026-09-30', today, 3, blocked);
  assert.deepEqual(start, { from: '2026-09-30', to: '' });
  assert.equal(calendar.canNavigateMonth('2026-09', 1, today, 3), true);
  assert.equal(calendar.isEndSelectable(start.from, '2026-10-01', today, 3, blocked), true);
  assert.deepEqual(
    calendar.selectCalendarDay(start, '2026-10-01', today, 3, blocked),
    { from: '2026-09-30', to: '2026-10-01' },
  );
});
test('el rango que cruza un bloqueo se rechaza y el checkout al comienzo del bloqueo es válido', () => {
  const periods = [{ fecha_desde: '2026-10-05', fecha_hasta: '2026-10-07', tipo: 'BLOQUEADA' }];
  assert.equal(calendar.isEndSelectable('2026-09-30', '2026-10-05', '2026-09-29', 3, periods), true);
  assert.equal(calendar.isEndSelectable('2026-09-30', '2026-10-06', '2026-09-29', 3, periods), false);
  assert.deepEqual(
    calendar.selectCalendarDay({ from: '2026-09-30', to: '' }, '2026-10-06', '2026-09-29', 3, periods),
    { from: '2026-09-30', to: '' },
  );
});
test('la selección natural permite reemplazar el ingreso sin recargar disponibilidad', () => {
  const today = '2026-10-01';
  const blocked = [{ fecha_desde: '2026-10-08', fecha_hasta: '2026-10-09', tipo: 'BLOQUEADA' }];
  const empty = { from: '', to: '' };
  const start = calendar.selectCalendarDay(empty, '2026-10-10', today, 3, blocked);
  assert.deepEqual(start, { from: '2026-10-10', to: '' });
  const completed = calendar.selectCalendarDay(start, '2026-10-14', today, 3, blocked);
  assert.deepEqual(completed, { from: '2026-10-10', to: '2026-10-14' });
  assert.deepEqual(
    calendar.selectCalendarDay(start, '2026-10-07', today, 3, blocked),
    { from: '2026-10-07', to: '' },
  );
  assert.deepEqual(
    calendar.selectCalendarDay(start, '2026-10-08', today, 3, blocked),
    start,
  );
  assert.deepEqual(
    calendar.selectCalendarDay(completed, '2026-10-20', today, 3, blocked),
    { from: '2026-10-20', to: '' },
  );
  assert.deepEqual(
    calendar.selectCalendarDay({ from: '2026-11-10', to: '' }, '2026-10-20', today, 3, blocked),
    { from: '2026-10-20', to: '' },
  );
  assert.deepEqual(calendar.selectCalendarDay(start, '2026-10-10', today, 3, blocked), empty);
  assert.deepEqual(calendar.selectCalendarDay(empty, '2026-09-30', today, 3, blocked), empty);
});
test('la navegación respeta el primer mes útil y el límite de reserva', () => {
  assert.equal(calendar.canNavigateMonth('2026-09', -1, '2026-09-29', 2), false);
  assert.equal(calendar.canNavigateMonth('2026-10', 1, '2026-09-29', 2), true);
  assert.equal(calendar.canNavigateMonth('2026-11', 1, '2026-09-29', 2), false);
});
test('la sincronización posterior a cambio de contraseña conserva token renovado y perfil', async () => {
  let refreshed = 0;
  const client = {
    auth: {
      refreshSession: async () => ({ data: { session: { access_token: 'nuevo-token' } }, error: null }),
      getSession: async () => ({ data: { session: { access_token: 'nuevo-token' } } }),
    },
  };
  const profile = await synchronizeAuthSession(client, async (token) => {
    refreshed++;
    assert.equal(token, 'nuevo-token');
    return { id: 1, role: 'CLIENTE' };
  }, true);
  assert.deepEqual(profile, { id: 1, role: 'CLIENTE' });
  assert.equal(refreshed, 1);
});
test('Inicio, catálogo y recuperación usan rutas y flujos distintos', () => {
  const routes = readFileSync(new URL('../src/app/routes.ts', import.meta.url), 'utf8');
  const authPage = readFileSync(new URL('../src/app/auth-pages.ts', import.meta.url), 'utf8');
  assert.match(routes, /path: '', loadComponent: \(\) => import\('\.\/home'\)/);
  assert.match(routes, /path: 'propiedades', loadComponent: \(\) => import\('\.\/catalog'\)/);
  assert.match(authPage, /this\.mode === 'restablecer'/);
  assert.match(authPage, /passwordUpdated: 1/);
});
