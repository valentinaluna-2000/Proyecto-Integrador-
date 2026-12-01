import { MercadoPagoPaymentGateway } from '../src/integrations/mercadopago/mercadopago.gateway';

describe('Configuración segura de Mercado Pago', () => {
  const original = { ...process.env };
  afterEach(() => {
    process.env = { ...original };
    jest.restoreAllMocks();
  });
  test('devuelve init_point para la preferencia de prueba', async () => {
    process.env.MERCADOPAGO_WEBHOOK_SECRET = 'test-secret';
    process.env.MERCADOPAGO_ACCESS_TOKEN = 'TEST-unit-test';
    process.env.FRONTEND_URL = 'https://frontend.example';
    process.env.BACKEND_URL = 'https://backend.example';
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      init_point: 'https://checkout.example/init',
      sandbox_init_point: 'https://checkout.example/sandbox',
    })));
    await expect(new MercadoPagoPaymentGateway().checkout(1, '100', 'Demo'))
      .resolves.toBe('https://checkout.example/init');
  });
  test('rechaza una preferencia sin init_point', async () => {
    process.env.MERCADOPAGO_WEBHOOK_SECRET = 'test-secret';
    process.env.MERCADOPAGO_ACCESS_TOKEN = 'TEST-unit-test';
    process.env.FRONTEND_URL = 'https://frontend.example';
    process.env.BACKEND_URL = 'https://backend.example';
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      sandbox_init_point: 'https://checkout.example/sandbox',
    })));
    await expect(new MercadoPagoPaymentGateway().checkout(1, '100', 'Demo'))
      .rejects.toThrow('No se recibió la URL de Checkout Pro.');
  });
  test('rechaza checkout y webhook si falta el secreto, sin llamadas externas', async () => {
    process.env.MERCADOPAGO_WEBHOOK_SECRET = '';
    const fetch = jest.spyOn(global, 'fetch');
    const gateway = new MercadoPagoPaymentGateway();
    await expect(gateway.checkout(1, '100', 'Demo')).rejects.toThrow('firma del webhook');
    expect(() => gateway.verifySignature('123', 'ts=1,v1=abc', 'req')).toThrow('firma del webhook');
    expect(fetch).not.toHaveBeenCalled();
  });
  test('busca por referencia y consulta el pago más reciente', async () => {
    process.env.MERCADOPAGO_ACCESS_TOKEN = 'TEST-unit-test';
    const fetch = jest.spyOn(global, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify({ results: [{ id: 123 }] })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 123, external_reference: '1' })));
    await expect(new MercadoPagoPaymentGateway().searchPayments(1)).resolves.toMatchObject([{ id: 123 }]);
    expect(fetch.mock.calls[0][0]).toBe('https://api.mercadopago.com/v1/payments/search?external_reference=1&sort=date_created&criteria=desc&limit=50&offset=0');
  });
  test('la búsqueda sin resultados devuelve null', async () => {
    process.env.MERCADOPAGO_ACCESS_TOKEN = 'TEST-unit-test';
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response(JSON.stringify({ results: [] })));
    await expect(new MercadoPagoPaymentGateway().searchPayments(1)).resolves.toEqual([]);
  });
  test('admite credencial de una cuenta de prueba verificada', async () => {
    process.env.MERCADOPAGO_ACCESS_TOKEN = 'APP_USR-unit-test';
    const fetch = jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify({ tags: ['test_user'] })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: '123', live_mode: false })));
    await expect(new MercadoPagoPaymentGateway().payment('123')).resolves.toMatchObject({
      live_mode: false,
    });
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      'https://api.mercadopago.com/users/me',
      'https://api.mercadopago.com/v1/payments/123',
    ]);
  });
  test('bloquea credenciales de una cuenta real antes de operar pagos', async () => {
    process.env.MERCADOPAGO_ACCESS_TOKEN = 'APP_USR-unit-test';
    const fetch = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ tags: ['normal'] })));
    await expect(new MercadoPagoPaymentGateway().payment('123')).rejects.toThrow(
      'credenciales TEST',
    );
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
