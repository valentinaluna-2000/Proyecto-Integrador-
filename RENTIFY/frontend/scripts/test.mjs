import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const calendar = require('../out-tsc/app/app/calendar-domain.js');
const { synchronizeAuthSession } = require('../out-tsc/app/app/auth-session.js');
const ts = require('typescript');

function errorApiHarness(status, currentUrl = '/propiedades', body = { message: 'Error de prueba' }) {
  class Router {}
  const navigations = [];
  const router = { url: currentUrl, navigateByUrl: async (url) => { navigations.push(url); router.url = url; return true; } };
  const mocks = {
    '@angular/core': { Injectable: () => () => {}, inject: (token) => token === Router ? router : undefined, signal: () => () => null },
    '@angular/router': { Router },
    '@supabase/supabase-js': { createClient: () => ({}) },
    './auth-session': { synchronizeAuthSession: () => {} },
  };
  const source = readFileSync(new URL('../src/app/core.ts', import.meta.url), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, experimentalDecorators: true, useDefineForClassFields: false } }).outputText;
  const exports = {};
  const fetch = status === 'network' ? async () => { throw new Error('red'); } : async () => ({ ok: status < 400, status, json: async () => body });
  vm.runInNewContext(code, { exports, require: (name) => { if (!mocks[name]) throw new Error(`Import inesperado: ${name}`); return mocks[name]; }, fetch, FormData, AbortSignal, URLSearchParams, setTimeout });
  return { api: new exports.Api(), navigations };
}

test('solo HTTP 500 navega a error 500 y conserva el error', async () => {
  const h = errorApiHarness(500);
  await assert.rejects(h.api.request('/ejemplo'), /Error de prueba/);
  assert.deepEqual(h.navigations, ['/error/500']);
});
for (const status of [400, 401, 403, 404, 409, 429, 503, 'network']) {
  test(`error ${status} conserva su comportamiento y no navega a 500`, async () => {
    const h = errorApiHarness(status);
    await assert.rejects(h.api.request('/ejemplo'), status === 'network' ? /No pudimos conectar/ : /Error de prueba/);
    assert.equal(h.navigations.length, 0);
  });
}
test('HTTP 500 en la página de error no provoca navegación repetida', async () => {
  const h = errorApiHarness(500, '/error/500?origen=detalle');
  await assert.rejects(h.api.request('/ejemplo'));
  assert.equal(h.navigations.length, 0);
});
test('respuesta de clima disponible false no navega a error', async () => {
  const h = errorApiHarness(200, '/', { disponible: false, message: 'No disponible' });
  const result = await h.api.request('/properties/1/weather');
  assert.equal(result.disponible, false);
  assert.equal(h.navigations.length, 0);
});
test('rutas de error conservan 404, 500 y vínculo de regreso al inicio', () => {
  const routes = readFileSync(new URL('../src/app/routes.ts', import.meta.url), 'utf8');
  const page = readFileSync(new URL('../src/app/error-page.ts', import.meta.url), 'utf8');
  assert.match(routes, /path: 'error\/500', data: \{ code: 500 \}/);
  assert.match(routes, /path: '\*\*', data: \{ code: 404 \}/);
  assert.ok(routes.indexOf("path: 'error/500'") < routes.indexOf("path: '**'"));
  assert.match(page, /routerLink="\/"/);
  assert.match(page, /No pudimos encontrar esta página/);
  assert.match(page, /Tuvimos un problema interno/);
});

function mapsHarness() {
  const scripts = [], maps = [], markers = [];
  const window = {};
  class Map {
    constructor(element, options) { this.handlers = {}; maps.push({ element, options, map: this }); }
    addListener(event, callback) { this.handlers[event] = callback; return { remove: () => { delete this.handlers[event]; } }; }
    setCenter(position) { this.center = position; }
  }
  class AdvancedMarkerElement {
    constructor(options) { this.map = options.map; this.position = options.position; this.handlers = {}; markers.push({ marker: this, options }); }
    addEventListener(event, callback) { this.handlers[event] = callback; }
    removeEventListener(event) { delete this.handlers[event]; }
  }
  window.google = { maps: { importLibrary: async (name) => name === 'maps' ? { Map } : { AdvancedMarkerElement } } };
  const document = { createElement: () => ({ remove() { this.removed = true; } }), head: { appendChild: (script) => scripts.push(script) } };
  const source = readFileSync(new URL('../src/app/google-maps.ts', import.meta.url), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, window, document, setTimeout: () => 1, clearTimeout: () => {}, URL, encodeURIComponent });
  return { exports, scripts, maps, markers, window };
}

test('Maps valida coordenadas finitas y rangos', () => {
  const { coordinates } = mapsHarness().exports;
  for (const [lat, lng] of [[null, '1'], ['', '1'], [' ', '1'], ['NaN', '1'], ['91', '1'], ['1', '-181']]) assert.equal(coordinates(lat, lng), null);
  const result = coordinates('-31.42', '-64.18');
  assert.equal(result.lat, -31.42); assert.equal(result.lng, -64.18);
});
test('Maps carga un script compartido y crea un mapa con un marcador por vista', async () => {
  const h = mapsHarness();
  const first = h.exports.createPropertyMap({}, { lat: -31.42, lng: -64.18 }, 'demo-test');
  const second = h.exports.createPropertyMap({}, { lat: -34.6, lng: -58.4 }, 'demo-test');
  assert.equal(h.scripts.length, 1);
  assert.match(h.scripts[0].src, /maps\.googleapis\.com\/maps\/api\/js/);
  h.window.rentifyMapsReady();
  const [firstMarker] = await Promise.all([first, second]);
  assert.equal(h.maps.length, 2); assert.equal(h.markers.length, 2);
  assert.equal(h.maps[0].options.center.lat, -31.42);
  assert.equal(h.maps[0].options.center.lng, -64.18);
  assert.equal(h.maps[0].options.mapId, 'DEMO_MAP_ID');
  assert.equal(h.maps[0].options.zoom, 14);
  assert.equal(h.markers[0].options.position.lat, -31.42);
  firstMarker.map = null;
  assert.equal(h.markers[0].marker.map, null);
});
test('Maps rechaza claves ausentes y fallo de carga sin duplicar scripts', async () => {
  const h = mapsHarness();
  await assert.rejects(h.exports.loadGoogleMaps(''));
  await assert.rejects(h.exports.loadGoogleMaps('YOUR_GOOGLE_MAPS_DEMO_KEY'));
  assert.equal(h.scripts.length, 0);
  const pending = h.exports.loadGoogleMaps('demo-test');
  h.scripts[0].onerror();
  await assert.rejects(pending);
  assert.equal(h.scripts[0].removed, true);
});
test('Maps notifica fallos de autenticación y permite desuscribirse', async () => {
  const h = mapsHarness(); let failures = 0;
  const unsubscribe = h.exports.onMapFailure(() => failures++);
  const pending = h.exports.loadGoogleMaps('demo-test');
  h.window.gm_authFailure();
  assert.equal(failures, 1);
  unsubscribe(); h.window.gm_authFailure();
  assert.equal(failures, 1);
  h.window.rentifyMapsReady(); await pending;
});
test('selector mueve un único marcador y notifica clic, arrastre y limpieza', async () => {
  const h = mapsHarness(); const selected = [];
  const pending = h.exports.createLocationSelector({}, { lat: -31, lng: -64 }, 'demo-test', (position) => selected.push(position));
  h.window.rentifyMapsReady(); const selector = await pending;
  assert.equal(h.markers.length, 1);
  assert.equal(h.markers[0].options.gmpDraggable, true);
  h.maps[0].map.handlers.click({ latLng: { lat: () => -34, lng: () => -58 } });
  assert.equal(selected[0].lat, -34); assert.equal(h.markers[0].marker.position.lng, -58);
  h.markers[0].marker.position = { lat: -35, lng: -59 };
  h.markers[0].marker.handlers['gmp-dragend']();
  assert.equal(selected[1].lat, -35); assert.equal(selected[1].lng, -59);
  selector.setPosition({ lat: 0, lng: 0 }); assert.equal(h.maps[0].map.center.lat, 0);
  selector.destroy(); assert.equal(h.markers[0].marker.map, null);
  assert.equal(h.maps[0].map.handlers.click, undefined);
  assert.equal(h.markers[0].marker.handlers['gmp-dragend'], undefined);
});

function locationEditorHarness(id = 0, failMap = false) {
  const tokens = { Api: class Api {}, Auth: class Auth {}, ActivatedRoute: class ActivatedRoute {}, Router: class Router {} };
  class NgZone { run(callback) { return callback(); } }
  const calls = [], positions = []; let selected, destroyed = 0, initial;
  const selector = { setPosition: (position) => positions.push(position), destroy: () => { destroyed++; } };
  const api = { request: async (path, method, body) => {
    calls.push({ path, method, body });
    if (path.endsWith('/blocked-periods')) return [];
    return { latitud: '-34.123', longitud: '-58.456', imagenes: [], tipo_cobro: 'POR_PERSONA' };
  } };
  const route = { snapshot: { paramMap: { get: () => String(id) } } };
  const services = new Map([[tokens.Api, api], [tokens.Auth, { mapsJavascriptKey: 'demo-test' }], [tokens.ActivatedRoute, route], [tokens.Router, { navigate: async () => true }], [NgZone, new NgZone()]]);
  const templates = new Map(), geo = mapsHarness().exports;
  const mocks = {
    '@angular/core': { Component: (metadata) => (target) => { templates.set(target.name, metadata.template); }, Directive: () => () => {}, HostListener: () => () => {}, ViewChild: () => () => {}, NgZone, inject: (token) => services.get(token) },
    '@angular/forms': { FormsModule: class {} },
    '@angular/router': { ...tokens, RouterLink: class {} },
    './core': { ...tokens, message: (error) => error.message, money: () => '', dateLabel: () => '' },
    './shared': { StatusComponent: class {} },
    './simple-date-picker': { SimpleDatePickerComponent: class {} },
    './time-picker': { TimePickerComponent: class {} },
    './google-maps': { numericCoordinates: geo.numericCoordinates, onMapFailure: () => () => {}, createLocationSelector: async (_element, position, _key, callback) => { initial = position; selected = callback; if (failMap) throw new Error('fallo'); return selector; } },
  };
  const source = readFileSync(new URL('../src/app/admin.ts', import.meta.url), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, experimentalDecorators: true, useDefineForClassFields: false } }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, require: (name) => { if (!mocks[name]) throw new Error(`Import inesperado: ${name}`); return mocks[name]; }, URL, Date });
  return { component: new exports.PropertyEditorComponent(), calls, positions, template: templates.get('PropertyEditorComponent'), select: (point) => selected(point), getInitial: () => initial, getDestroyed: () => destroyed };
}
function timePickerHarness() {
  class ElementRef { constructor(nativeElement) { this.nativeElement = nativeElement; } }
  const host = { contains: () => true, getBoundingClientRect: () => ({ left: 0 }) };
  const mocks = {
    '@angular/core': {
      booleanAttribute: (value) => value !== null && value !== undefined && value !== false && value !== 'false',
      Component: () => (target) => target,
      ElementRef,
      forwardRef: (factory) => factory(),
      HostBinding: () => () => {},
      HostListener: () => () => {},
      inject: () => new ElementRef(host),
      Input: () => () => {},
      ViewChild: () => () => {},
    },
    '@angular/forms': { NG_VALIDATORS: Symbol(), NG_VALUE_ACCESSOR: Symbol() },
  };
  const source = readFileSync(new URL('../src/app/time-picker.ts', import.meta.url), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, experimentalDecorators: true, useDefineForClassFields: false } }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, require: (name) => { if (!mocks[name]) throw new Error(`Import inesperado: ${name}`); return mocks[name]; } });
  return new exports.TimePickerComponent();
}
test('selector horario mantiene formato HH:mm al elegir hora, minutos y período', () => {
  const picker = timePickerHarness(); let emitted;
  picker.registerOnChange((value) => { emitted = value; });
  picker.writeValue('15:10'); picker.open = true;
  picker.selectPart('hour', '04'); assert.equal(picker.value, '16:10');
  picker.selectPart('minute', '45'); assert.equal(picker.value, '16:45');
  picker.selectPart('period', 'AM'); assert.equal(picker.value, '04:45');
  assert.equal(emitted, '04:45'); assert.equal(picker.open, false);
});
test('selector horario conserva required y hora mínima del control', () => {
  const picker = timePickerHarness(); picker.required = true; picker.min = '10:00';
  assert.equal(picker.validate({ value: '' }).required, true);
  const minError = picker.validate({ value: '09:59' });
  assert.equal(minError.min.min, '10:00'); assert.equal(minError.min.actual, '09:59');
  assert.equal(picker.validate({ value: '10:00' }), null);
});
test('alta no guarda Córdoba por defecto, permite inputs manuales y tolera fallo Maps', async () => {
  const h = locationEditorHarness(0, true);
  assert.match(h.template, /min="-90" max="90"/); assert.match(h.template, /min="-180" max="180"/);
  await h.component.initializeLocationMap({});
  assert.equal(h.component.mapUnavailable, true);
  assert.equal(h.component.data.latitud, null); assert.equal(h.component.data.longitud, null);
  await h.component.save(); assert.equal(h.calls.length, 0);
  h.component.data.latitud = -31; h.component.data.longitud = -64;
  await h.component.save(); assert.equal(h.calls[0].method, 'POST');
});
test('edición centra coordenadas guardadas y sincroniza selección e inputs válidos', async () => {
  const h = locationEditorHarness(42);
  await h.component.ngOnInit();
  assert.equal(h.component.mapVisible, true);
  await h.component.initializeLocationMap({});
  assert.equal(h.getInitial().lat, -34.123); assert.equal(h.getInitial().lng, -58.456);
  h.select({ lat: -33, lng: -60 });
  assert.equal(h.component.data.latitud, -33); assert.equal(h.component.data.longitud, -60);
  h.component.data.latitud = -32; h.component.coordinatesChanged();
  assert.equal(h.positions.at(-1).lat, -32);
  const count = h.positions.length;
  h.component.data.longitud = 181; h.component.coordinatesChanged(); assert.equal(h.positions.length, count);
  h.component.ngOnDestroy(); assert.equal(h.getDestroyed(), 1);
});

test('formulario crea por noche y carga y envía modalidad guardada al editar', async () => {
  const create = locationEditorHarness();
  assert.equal(create.component.data.tipo_cobro, 'POR_NOCHE');
  assert.match(create.template, /value="POR_NOCHE"/);
  assert.match(create.template, /value="POR_PERSONA"/);
  create.component.data.latitud = -31; create.component.data.longitud = -64;
  await create.component.save();
  assert.equal(create.calls[0].body.tipo_cobro, 'POR_NOCHE');
  const edit = locationEditorHarness(42);
  await edit.component.ngOnInit();
  assert.equal(edit.component.data.tipo_cobro, 'POR_PERSONA');
  await edit.component.save();
  assert.equal(edit.calls.find((call) => call.method === 'PATCH').body.tipo_cobro, 'POR_PERSONA');
});
test('alta y edición presentan descripción obligatoria con límites de 20 a 1000', () => {
  for (const id of [0, 42]) {
    const { template } = locationEditorHarness(id);
    assert.match(template, /Descripción \(obligatoria\)<textarea/);
    assert.match(template, /name="descripcion"[\s\S]*?required[\s\S]*?minlength="20"[\s\S]*?maxlength="1000"/);
    assert.match(template, /Entre 20 y 1000 caracteres/);
  }
});

function mapDetailHarness(createMap = async () => ({ map: {} })) {
  const tokens = { Api: class Api {}, Auth: class Auth {}, ActivatedRoute: class ActivatedRoute {}, Router: class Router {} };
  const auth = { mapsJavascriptKey: 'demo-test' };
  let routeCallback, unsubscribed = false;
  const route = { snapshot: { queryParamMap: { get: () => null } }, paramMap: { subscribe: (callback) => { routeCallback = callback; return { unsubscribe: () => { unsubscribed = true; } }; } } };
  const api = { request: async (path) => ({ id: Number(path.split('/').at(-1)), latitud: '-31', longitud: '-64' }) };
  const services = new Map([[tokens.Api, api], [tokens.Auth, auth], [tokens.ActivatedRoute, route], [tokens.Router, {}]]);
  const templates = new Map();
  const geo = mapsHarness().exports;
  const mocks = {
    '@angular/core': { Component: (metadata) => (target) => { templates.set(target.name, metadata.template); }, ViewChild: () => () => {}, HostListener: () => () => {}, inject: (token) => services.get(token) },
    '@angular/forms': { FormsModule: class FormsModule {} },
    '@angular/router': { ...tokens, RouterLink: class RouterLink {} },
    'decimal.js': require('decimal.js'),
    './core': { ...tokens, message: (error) => error.message, money: () => '' },
    './shared': { PropertyCardComponent: class {}, StatusComponent: class {} },
    './calendar': { AvailabilityCalendarComponent: class {} },
    './simple-date-picker': { SimpleDatePickerComponent: class {} },
    './google-maps': { coordinates: geo.coordinates, createPropertyMap: createMap, onMapFailure: () => () => {} },
  };
  const source = readFileSync(new URL('../src/app/catalog.ts', import.meta.url), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, experimentalDecorators: true, esModuleInterop: true, useDefineForClassFields: false } }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, require: (name) => { if (!mocks[name]) throw new Error(`Import inesperado: ${name}`); return mocks[name]; }, URLSearchParams, Date });
  return { component: new exports.DetailComponent(), auth, template: templates.get('DetailComponent'), navigate: (id) => routeCallback({ get: () => id }), isUnsubscribed: () => unsubscribed };
}
test('vista previa respeta modalidad, huéspedes y fechas', () => {
  const h = mapDetailHarness();
  h.component.property = { precio_noche: '15000', porcentaje_sena: '30', capacidad: 5, tipo_cobro: 'POR_NOCHE' };
  h.component.from = '2027-01-01'; h.component.to = '2027-01-05';
  h.component.guests = 1;
  assert.equal(h.component.total, '60000.00');
  h.component.guests = 3;
  assert.equal(h.component.total, '60000.00');
  h.component.property.tipo_cobro = 'POR_PERSONA';
  assert.equal(h.component.total, '180000.00');
  assert.equal(h.component.deposit, '54000.00');
  assert.equal(h.component.validQuote, true);
  h.component.guests = null;
  assert.equal(h.component.validQuote, false);
  h.component.guests = 6;
  assert.equal(h.component.validQuote, false);
  h.component.guests = 3; h.component.to = '2026-12-31';
  assert.equal(h.component.validQuote, false);
  h.component.to = '2027-02-30';
  assert.equal(h.component.validQuote, false);
  assert.match(h.template, /\/ persona \/ noche/);
  assert.match(h.template, /\/ noche/);
  const card = readFileSync(new URL('../src/app/shared.ts', import.meta.url), 'utf8');
  assert.match(card, /tipo_cobro === 'POR_PERSONA'/);
  assert.match(card, /\/ persona \/ noche/);
});
test('detalle usa fallback si faltan key o coordenadas y ante fallo de Maps', async () => {
  const h = mapDetailHarness(async () => { throw new Error('error'); });
  assert.match(h.template, /mapStatus !== 'unavailable'/);
  assert.match(h.template, /El mapa no está disponible/);
  h.component.property = { latitud: '', longitud: '-64' };
  await h.component.initializeMap({}); assert.equal(h.component.mapStatus, 'unavailable');
  h.component.property = { latitud: '-31', longitud: '-64' }; h.auth.mapsJavascriptKey = '';
  await h.component.initializeMap({}); assert.equal(h.component.mapStatus, 'unavailable');
  h.auth.mapsJavascriptKey = 'demo-test';
  await h.component.initializeMap({}); assert.equal(h.component.mapStatus, 'unavailable');
});
test('detalle desprende marcador anterior y descarta inicializaciones tras destruirse', async () => {
  const markers = []; let pendingResolve;
  const h = mapDetailHarness(async () => {
    const marker = { map: {} }; markers.push(marker);
    if (markers.length === 2) await new Promise((resolve) => { pendingResolve = resolve; });
    return marker;
  });
  h.component.property = { latitud: '-31', longitud: '-64' };
  await h.component.initializeMap({}); assert.equal(h.component.mapStatus, 'ready');
  const pending = h.component.initializeMap({});
  assert.equal(markers[0].map, null);
  h.component.ngOnDestroy(); pendingResolve(); await pending;
  assert.equal(markers[1].map, null);
});
test('detalle permite navegar aunque Google Maps falle al desprender un marcador', async () => {
  const h = mapDetailHarness(async () => ({
    get map() { return {}; },
    set map(value) { if (value === null) throw new TypeError("Cannot read properties of undefined (reading 'getRootNode')"); },
  }));
  h.component.ngOnInit();
  h.component.property = { latitud: '-31', longitud: '-64' };
  await h.component.initializeMap({});
  assert.equal(h.component.mapStatus, 'ready');
  assert.doesNotThrow(() => h.component.ngOnDestroy());
  assert.equal(h.isUnsubscribed(), true);
});
test('cambiar de propiedad recarga el detalle y desprende el marcador anterior', async () => {
  const markers = [];
  const h = mapDetailHarness(async () => { const marker = { map: {} }; markers.push(marker); return marker; });
  h.component.ngOnInit(); h.navigate('1');
  await new Promise((resolve) => setImmediate(resolve));
  await h.component.initializeMap({});
  h.navigate('2');
  assert.equal(markers[0].map, null);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(h.component.property.id, 2);
  await h.component.initializeMap({});
  assert.equal(markers.length, 2);
  h.component.ngOnDestroy(); assert.equal(markers[1].map, null); assert.equal(h.isUnsubscribed(), true);
});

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
function cancellationReservation(hoursFromNow) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Argentina/Cordoba', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(Date.now() + hoursFromNow * 3600000)).map((part) => [part.type, part.value]));
  return { estado: 'CONFIRMADA', fecha_desde: `${parts.year}-${parts.month}-${parts.day}`,
    propiedad: { hora_checkin: `${parts.hour}:${parts.minute}:${parts.second}` } };
}
test('cancelación tardía exige advertencia y confirmación explícita', async () => {
  const h = reservationHarness(); h.component.r = cancellationReservation(24); h.component.reason = 'Cambio de planes';
  await h.component.cancel();
  assert.equal(h.component.lateConfirmation, true);
  assert.equal(h.calls.length, 0);
  assert.match(h.template, /Cancelar igualmente/);
  assert.match(h.template, /no será devuelta/);
  h.component.lateConfirmation = false;
  assert.equal(h.calls.length, 0);
  await h.component.cancel(); await h.component.cancel(true);
  const call = h.calls.find(([path]) => path.endsWith('/cancel'));
  assert.equal(call[1], 'POST'); assert.equal(call[2].acepta_perdida_sena, true);
});
test('cancelación con más de 72 horas no exige advertencia; estadía iniciada se rechaza', async () => {
  const normal = reservationHarness(); normal.component.r = cancellationReservation(96);
  await normal.component.cancel();
  assert.equal(normal.component.lateConfirmation, false);
  assert.equal(normal.calls.filter(([path]) => path.endsWith('/cancel')).length, 1);
  const started = reservationHarness(); started.component.r = cancellationReservation(-1);
  await started.component.cancel();
  assert.match(started.component.error, /iniciada/); assert.equal(started.calls.length, 0);
});
test('detalle administrativo muestra la modalidad guardada y contempla historial desconocido', () => {
  const h = reservationHarness();
  assert.match(h.template, /@if \(admin\)/);
  assert.match(h.template, /r\.tipo_cobro_aplicado === 'POR_NOCHE' \? 'Por noche'/);
  assert.match(h.template, /r\.tipo_cobro_aplicado === 'POR_PERSONA' \? 'Por persona y noche' : 'No registrada'/);
  assert.doesNotMatch(h.template, /r\.propiedad\.tipo_cobro/);
});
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

test('la navegación inicial espera las rutas y los errores ofrecen recuperación', () => {
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../src/app/app.ts', import.meta.url), 'utf8');
  const errorPage = readFileSync(new URL('../src/app/error-page.ts', import.meta.url), 'utf8');
  assert.match(main, /withEnabledBlockingInitialNavigation\(\)/);
  assert.match(main, /withPreloading\(PreloadAllModules\)/);
  assert.match(main, /withNavigationErrorHandler/);
  assert.match(app, /navigationPending/);
  assert.match(app, /aria-busy/);
  assert.match(errorPage, /Reintentar/);
  assert.match(errorPage, /startsWith\('\/\/'\)/);
});
test('la reserva invitada conserva su intención para volver a la propiedad tras iniciar sesión', () => {
  const catalog = readFileSync(new URL('../src/app/catalog.ts', import.meta.url), 'utf8');
  const authCore = readFileSync(new URL('../src/app/core.ts', import.meta.url), 'utf8');
  assert.match(catalog, /localStorage\.setItem\('rentify-intent'/);
  assert.match(catalog, /routerLink="\/auth\/registro"/);
  assert.match(authCore, /localStorage\.getItem\('rentify-intent'\)/);
  assert.match(authCore, /navigate\(\['\/propiedades', data\.propiedad_id\]/);
});

test('registro y login usan un parámetro de ruta explícito limitado a ambos modos', () => {
  const routes = readFileSync(new URL('../src/app/routes.ts', import.meta.url), 'utf8');
  const authPage = readFileSync(new URL('../src/app/auth-pages.ts', import.meta.url), 'utf8');
  assert.match(routes, /path: 'auth\/:mode'/);
  assert.match(routes, /canMatch: \[authEntryModeGuard\]/);
  assert.match(routes, /\['login', 'registro'\]\.includes\(segments\[1\]\.path\)/);
  assert.match(authPage, /this\.route\.snapshot\.paramMap\.get\('mode'\)/);
  assert.match(authPage, /mode === 'login' \? 'registro' : 'login'/);
});
