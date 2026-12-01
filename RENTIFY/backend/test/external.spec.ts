import { OpenMeteoWeatherProvider } from '../src/integrations/weather/open-meteo.provider';
import { DateTime } from 'luxon';
import { Logger } from '@nestjs/common';
describe('Clima tolerante a fallas', () => {
  const from = DateTime.now().plus({ days: 1 }).toISODate()!,
    to = DateTime.now().plus({ days: 3 }).toISODate()!;
  afterEach(() => jest.restoreAllMocks());
  test('registra fallo HTTP sin exponer datos técnicos al usuario', async () => {
    const log = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    jest.spyOn(global, 'fetch').mockResolvedValue({ ok: false, status: 503, statusText: 'Service Unavailable' } as Response);
    const result = await new OpenMeteoWeatherProvider().forecast('-31', '-64', from, to);
    expect(result).toEqual({ disponible: false, message: 'El servicio meteorológico no está disponible temporalmente.' });
    const message = String(log.mock.calls[0][0]);
    expect(message).toContain('"http_status":503');
    expect(message).toContain('"status_text":"Service Unavailable"');
    expect(message).toContain('"http_not_ok":true');
    expect(message).toContain('"timeout_ms":4000');
    expect(message).toContain('"latitude":"-31"');
    expect(message).toContain('"longitude":"-64"');
  });
  test('identifica timeout y omite mensajes con información sensible', async () => {
    const log = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    const error = new Error('token=secreto URL https://example.com/?secret=valor'); error.name = 'TimeoutError';
    jest.spyOn(global, 'fetch').mockRejectedValue(error);
    await new OpenMeteoWeatherProvider().forecast('-31', '-64', from, to);
    const message = String(log.mock.calls[0][0]);
    expect(message).toContain('"timeout":true');
    expect(message).toContain('Detalle omitido por seguridad');
    expect(message).not.toContain('secreto');
  });
  test('registra éxito con coordenadas y fechas', async () => {
    const log = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    jest.spyOn(global, 'fetch').mockResolvedValue({ ok: true, status: 200, json: async () => ({ daily: {} }) } as Response);
    await new OpenMeteoWeatherProvider().forecast('-31', '-64', from, to);
    const message = String(log.mock.calls[0][0]);
    expect(message).toContain('"status":200');
    expect(message).toContain(`"start_date":"${from}"`);
    expect(message).toContain(`"end_date":"${DateTime.fromISO(to).minus({ days: 1 }).toISODate()}"`);
  });
  test('falla externa no bloquea reserva y entrega mensaje', async () => {
    jest.spyOn(global, 'fetch').mockRejectedValue(new Error('timeout'));
    const result: any = await new OpenMeteoWeatherProvider().forecast('-31', '-64', from, to);
    expect(result.disponible).toBe(false);
    expect(result.message).toContain('temporalmente');
  });
  test('fuera de rango no consulta proveedor', async () => {
    const fetch = jest.spyOn(global, 'fetch');
    const result: any = await new OpenMeteoWeatherProvider().forecast(
      '-31',
      '-64',
      '2099-01-01',
      '2099-01-03',
    );
    expect(result.disponible).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });
  test('cache reduce consultas repetidas', async () => {
    const fetch = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue({ ok: true, json: async () => ({ daily: { time: [from] } }) } as Response);
    const provider = new OpenMeteoWeatherProvider();
    await provider.forecast('-31', '-64', from, to);
    await provider.forecast('-31', '-64', from, to);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
