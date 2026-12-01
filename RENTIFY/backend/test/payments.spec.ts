import { createHmac } from 'crypto';
import { MercadoPagoPaymentGateway } from '../src/integrations/mercadopago/mercadopago.gateway';
import { PaymentsService } from '../src/payments/payments.service';
import { Reserva, Pago, Propiedad } from '../src/persistence/entities';
import { Rol, quote, TipoCobro } from '../src/common/domain';
const reservation = {
  id: 1,
  propiedad_id: 4,
  importe_sena: '300.00',
  estado: 'TEMPORAL',
  fecha_vencimiento_temporal: new Date(Date.now() + 60000),
};
function setup(status = 'approved', existing?: unknown) {
  const tx = {
    query: jest.fn(),
    getRepository: (entity: any) => ({
      findOneByOrFail: jest.fn().mockResolvedValue(reservation),
      findOneBy: jest.fn().mockResolvedValue(entity === Pago ? existing : reservation),
    }),
    save: jest.fn(),
    update: jest.fn(),
  };
  const db = {
    getRepository: () => ({ findOneBy: jest.fn().mockResolvedValue(reservation) }),
    manager: { getRepository: (entity: unknown) => entity === Propiedad
      ? { findOneByOrFail: jest.fn().mockResolvedValue({ id: 4 }) }
      : { findOneBy: jest.fn().mockResolvedValue({ ...reservation, cliente_id: 7 }) } },
    transaction: jest.fn((fn) => fn(tx)),
  };
  const gateway = {
    verifySignature: jest.fn(),
    searchPayments: jest.fn().mockResolvedValue([{ id: '123', external_reference: '1', status, transaction_amount: 300, currency_id: 'ARS', live_mode: false }]),
    payment: jest
      .fn()
      .mockResolvedValue({
        id: '123',
        external_reference: '1',
        status,
        transaction_amount: 300,
        currency_id: 'ARS',
        live_mode: false,
      }),
  };
  return { tx, db, gateway, service: new PaymentsService(db as any, gateway as any) };
}
describe('Mercado Pago TEST', () => {
  const actor = { id: 7, role: Rol.CLIENTE } as any;
  test('checkout usa la seña almacenada de una reserva por persona', async () => {
    const amounts = quote('2027-01-01', '2027-01-05', '15000', '30', TipoCobro.POR_PERSONA, 3);
    const s = setup();
    const stored = { ...reservation, ...amounts, cliente_id: 7 };
    s.db.manager.getRepository = (entity: unknown) => entity === Propiedad
      ? { findOneByOrFail: jest.fn().mockResolvedValue({ id: 4, nombre: 'Casa' }) } as any
      : { findOneBy: jest.fn().mockResolvedValue(stored) } as any;
    const checkout = jest.fn().mockResolvedValue('https://checkout.invalid');
    const service = new PaymentsService(s.db as any, { ...s.gateway, checkout } as any);
    await service.checkout(1, actor);
    expect(amounts).toEqual({ cantidad_noches: 4, importe_total: '180000.00', importe_sena: '54000.00' });
    expect(checkout).toHaveBeenCalledWith(1, '54000.00', 'Casa');
    expect(stored.importe_total).toBe('180000.00');
  });
  test('checkout de reserva histórica conserva su seña aunque cambie la modalidad', async () => {
    const s = setup();
    s.db.manager.getRepository = (entity: unknown) => entity === Propiedad
      ? { findOneByOrFail: jest.fn().mockResolvedValue({ id: 4, nombre: 'Casa', tipo_cobro: 'POR_PERSONA', precio_noche: '999999' }) } as any
      : { findOneBy: jest.fn().mockResolvedValue({ ...reservation, cliente_id: 7 }) } as any;
    const checkout = jest.fn().mockResolvedValue('https://checkout.invalid');
    await new PaymentsService(s.db as any, { ...s.gateway, checkout } as any).checkout(1, actor);
    expect(checkout).toHaveBeenCalledWith(1, '300.00', 'Casa');
  });
  test('procesa live_mode true consultado con cuenta de prueba verificada', async () => {
    const originalToken = process.env.MERCADOPAGO_ACCESS_TOKEN;
    process.env.MERCADOPAGO_ACCESS_TOKEN = 'APP_USR-unit-test';
    const fetch = jest.spyOn(global, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify({ tags: ['test_user'] })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: '123', external_reference: '1', status: 'approved', transaction_amount: 300, currency_id: 'ARS', live_mode: true })));
    try {
      const s = setup();
      const service = new PaymentsService(s.db as any, new MercadoPagoPaymentGateway());
      await expect(service.sync(1, actor, '123')).resolves.toEqual({ found: true });
      expect(s.tx.update).toHaveBeenCalledWith(Reserva, 1, { estado: 'CONFIRMADA' });
      expect(fetch).toHaveBeenCalledTimes(2);
    } finally {
      fetch.mockRestore();
      if (originalToken === undefined) delete process.env.MERCADOPAGO_ACCESS_TOKEN;
      else process.env.MERCADOPAGO_ACCESS_TOKEN = originalToken;
    }
  });
  test('consulta directamente y confirma un pago válido', async () => {
    const s = setup();
    await expect(s.service.sync(1, actor, '123')).resolves.toEqual({ found: true });
    expect(s.gateway.payment).toHaveBeenCalledWith('123');
    expect(s.gateway.searchPayments).not.toHaveBeenCalled();
    expect(s.tx.update).toHaveBeenCalledWith(Reserva, 1, { estado: 'CONFIRMADA' });
  });
  test.each([
    { external_reference: '2' }, { transaction_amount: 1 }, { currency_id: 'USD' }, { id: '124' },
  ])('rechaza datos incompatibles del pago directo: %j', async (patch) => {
    const s = setup();
    s.gateway.payment.mockResolvedValue({ id: '123', external_reference: '1', status: 'approved', transaction_amount: 300, currency_id: 'ARS', live_mode: false, ...patch });
    await expect(s.service.sync(1, actor, '123')).rejects.toThrow();
    expect(s.tx.update).not.toHaveBeenCalled();
  });
  test('acepta un pago TEST válido con live_mode true', async () => {
    const s = setup();
    s.gateway.payment.mockResolvedValue({ id: '123', external_reference: '1', status: 'approved', transaction_amount: 300, currency_id: 'ARS', live_mode: true });
    await expect(s.service.sync(1, actor, '123')).resolves.toEqual({ found: true });
    expect(s.tx.update).toHaveBeenCalledWith(Reserva, 1, { estado: 'CONFIRMADA' });
    s.gateway.searchPayments.mockResolvedValue([{ id: '123', external_reference: '1', status: 'approved', transaction_amount: 300, currency_id: 'ARS', live_mode: true }]);
    await expect(s.service.sync(1, actor)).resolves.toEqual({ found: true });
  });
  test('rechaza ID inválido y reservas ajenas antes de consultar el pago', async () => {
    const s = setup();
    await expect(s.service.sync(1, actor, 'no-valido')).rejects.toThrow();
    await expect(s.service.sync(1, { ...actor, id: 8 }, '123')).rejects.toThrow();
    expect(s.gateway.payment).not.toHaveBeenCalled();
  });
  test('pago directo ya aprobado es idempotente', async () => {
    const s = setup('approved', { estado: 'APROBADO' });
    await s.service.sync(1, actor, '123');
    expect(s.tx.save).not.toHaveBeenCalled();
  });
  test.each(['rejected', 'pending'])('prioriza aprobado sobre intento posterior %s', async (status) => {
    const s = setup();
    const base = { external_reference: '1', transaction_amount: 300, currency_id: 'ARS', live_mode: false };
    s.gateway.searchPayments.mockResolvedValue([{ ...base, id: '124', status }, { ...base, id: '123', status: 'approved' }]);
    await s.service.sync(1, actor);
    expect(s.tx.save).toHaveBeenCalledWith(Pago, expect.objectContaining({ id_transaccion_externa: '123' }));
    expect(s.tx.update).toHaveBeenCalled();
  });
  test('elige el aprobado válido más reciente e ignora montos incorrectos', async () => {
    const s = setup();
    const base = { external_reference: '1', transaction_amount: 300, currency_id: 'ARS', live_mode: false, status: 'approved' };
    s.gateway.searchPayments.mockResolvedValue([{ ...base, id: '125', transaction_amount: 1 }, { ...base, id: '124' }, { ...base, id: '123' }]);
    await s.service.sync(1, actor);
    expect(s.tx.save).toHaveBeenCalledWith(Pago, expect.objectContaining({ id_transaccion_externa: '124' }));
  });
  test('sincroniza un pago aprobado y reutiliza el procesamiento', async () => {
    const s = setup();
    await expect(s.service.sync(1, actor)).resolves.toEqual({ found: true });
    expect(s.gateway.searchPayments).toHaveBeenCalledWith(1);
    expect(s.tx.update).toHaveBeenCalledWith(Reserva, 1, { estado: 'CONFIRMADA' });
  });
  test('sin pago no confirma', async () => {
    const s = setup(); s.gateway.searchPayments.mockResolvedValue([]);
    await expect(s.service.sync(1, actor)).resolves.toEqual({ found: false });
    expect(s.tx.update).not.toHaveBeenCalled();
  });
  test.each(['pending', 'rejected'])('sincronizar %s no confirma', async (status) => {
    const s = setup(status);
    await s.service.sync(1, actor);
    expect(s.tx.update).not.toHaveBeenCalled();
  });
  test('rechaza monto incorrecto, moneda y referencias distintas', async () => {
    for (const patch of [{ transaction_amount: 1 }, { currency_id: 'USD' }, { external_reference: '2' }]) {
      const s = setup();
      s.gateway.searchPayments.mockResolvedValue([{ id: '123', external_reference: '1', status: 'approved', transaction_amount: 300, currency_id: 'ARS', live_mode: false, ...patch }]);
      await expect(s.service.sync(1, actor)).resolves.toEqual({ found: false });
      expect(s.tx.update).not.toHaveBeenCalled();
    }
  });
  test('no duplica pagos ya aprobados', async () => {
    const s = setup('approved', { estado: 'APROBADO' });
    await s.service.sync(1, actor);
    expect(s.tx.save).not.toHaveBeenCalled();
  });
  test('impide consultar pagos de reservas ajenas', async () => {
    const s = setup();
    await expect(s.service.sync(1, { ...actor, id: 8 })).rejects.toThrow();
    expect(s.gateway.searchPayments).not.toHaveBeenCalled();
  });
  test('firma HMAC válida y firma inválida', () => {
    process.env.MERCADOPAGO_WEBHOOK_SECRET = 'test-secret';
    const ts = String(Math.floor(Date.now() / 1000));
    const sig = createHmac('sha256', 'test-secret')
      .update(`id:123;request-id:request;ts:${ts};`)
      .digest('hex');
    const gateway = new MercadoPagoPaymentGateway();
    expect(() => gateway.verifySignature('123', `ts=${ts},v1=${sig}`, 'request')).not.toThrow();
    expect(() => gateway.verifySignature('124', `ts=${ts},v1=${sig}`, 'request')).toThrow();
    expect(() => gateway.verifySignature('123', 'garbage', 'request')).toThrow();
  });
  test('pago aprobado confirma reserva dentro de transacción', async () => {
    const s = setup();
    await s.service.webhook('123', 'sig', 'request');
    expect(s.tx.save).toHaveBeenCalledWith(Pago, expect.objectContaining({ estado: 'APROBADO' }));
    expect(s.tx.update).toHaveBeenCalledWith(Reserva, 1, { estado: 'CONFIRMADA' });
  });
  test('rechazado guarda pago y no confirma', async () => {
    const s = setup('rejected');
    await s.service.webhook('123', 'sig', 'request');
    expect(s.tx.save).toHaveBeenCalledWith(Pago, expect.objectContaining({ estado: 'RECHAZADO' }));
    expect(s.tx.update).not.toHaveBeenCalled();
  });
  test('pendiente no confirma', async () => {
    const s = setup('pending');
    await s.service.webhook('123', 'sig', 'request');
    expect(s.tx.update).not.toHaveBeenCalled();
  });
  test('webhook duplicado no inserta otro pago aprobado', async () => {
    const s = setup('approved', { estado: 'APROBADO' });
    await s.service.webhook('123', 'sig', 'request');
    expect(s.tx.save).not.toHaveBeenCalled();
  });
  test('no confía en monto ni moneda', async () => {
    const s = setup();
    s.gateway.payment.mockResolvedValueOnce({
      id: '123',
      external_reference: '1',
      status: 'approved',
      transaction_amount: 1,
      currency_id: 'ARS',
      live_mode: false,
    });
    await expect(s.service.webhook('123', 'sig', 'req')).rejects.toThrow('monto');
    s.gateway.payment.mockResolvedValueOnce({
      id: '123',
      external_reference: '1',
      status: 'approved',
      transaction_amount: 300,
      currency_id: 'USD',
      live_mode: true,
    });
    await expect(s.service.webhook('123', 'sig', 'req')).rejects.toThrow('moneda');
  });
  test('pago tardío nunca reabre una reserva', async () => {
    const s = setup();
    s.tx.getRepository = () => ({
      findOneByOrFail: jest.fn().mockResolvedValue({ ...reservation, estado: 'VENCIDA' }),
      findOneBy: jest.fn().mockResolvedValue(null),
    });
    await s.service.webhook('123', 'sig', 'req');
    expect(s.tx.save).toHaveBeenCalled();
    expect(s.tx.update).not.toHaveBeenCalled();
  });
});
