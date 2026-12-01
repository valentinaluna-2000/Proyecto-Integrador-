import { Injectable, Logger } from '@nestjs/common';
import { WeatherProvider } from '../../common/ports';
import { env } from '../../common/config';
import { DateTime } from 'luxon';
@Injectable()
export class OpenMeteoWeatherProvider extends WeatherProvider {
  private cache = new Map<string, { until: number; data: unknown }>();
  private readonly logger = new Logger(OpenMeteoWeatherProvider.name);
  async forecast(lat: string, lon: string, from: string, to: string) {
    const start = DateTime.fromISO(from),
      end = DateTime.fromISO(to).minus({ days: 1 }),
      today = DateTime.now().startOf('day');
    if (start < today || end > today.plus({ days: 15 }))
      return {
        disponible: false,
        message: 'El pronóstico meteorológico todavía no está disponible para estas fechas.',
      };
    const key = [lat, lon, from, to].join(':');
    const cached = this.cache.get(key);
    if (cached && cached.until > Date.now()) return cached.data;
    let endpoint = 'no disponible';
    let httpStatus: number | undefined;
    let statusText: string | undefined;
    let responseReceived = false;
    const timeoutMs = 4000;
    const safeCoordinate = (value: string) => /^-?\d{1,3}(\.\d+)?$/.test(value) ? value : 'inválida';
    const context = {
      latitude: safeCoordinate(lat), longitude: safeCoordinate(lon),
      start_date: /^\d{4}-\d{2}-\d{2}$/.test(from) ? from : 'inválida',
      end_date: end.toISODate(), timeout_ms: timeoutMs,
    };
    try {
      const url = new URL('/v1/forecast', env('OPEN_METEO_BASE_URL', 'https://api.open-meteo.com'));
      endpoint = `${url.origin}${url.pathname}`;
      url.search = new URLSearchParams({
        latitude: lat,
        longitude: lon,
        start_date: from,
        end_date: end.toISODate()!,
        daily:
          'temperature_2m_min,temperature_2m_max,precipitation_sum,weather_code,wind_speed_10m_max',
        timezone: 'America/Argentina/Cordoba',
      }).toString();
      const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
      responseReceived = true;
      httpStatus = response.status;
      statusText = /^[a-zA-Z ]{0,60}$/.test(response.statusText || '') ? response.statusText : undefined;
      if (!response.ok) throw new Error('Respuesta HTTP no exitosa');
      const body = await response.json();
      const data = { disponible: true, daily: body.daily };
      if (this.cache.size > 200) this.cache.clear();
      this.cache.set(key, { until: Date.now() + 15 * 60000, data });
      this.logger.log(`Open-Meteo éxito ${JSON.stringify({ latitude: context.latitude, longitude: context.longitude, start_date: context.start_date, end_date: context.end_date, status: httpStatus })}`);
      return data;
    } catch (error: unknown) {
      const name = error instanceof Error && /^[a-zA-Z]{1,40}$/.test(error.name) ? error.name : 'Error';
      const safeMessages = ['fetch failed', 'timeout', 'The operation was aborted due to timeout', 'This operation was aborted', 'Invalid URL', 'Respuesta HTTP no exitosa'];
      const errorMessage = error instanceof Error && safeMessages.includes(error.message) ? error.message : 'Detalle omitido por seguridad';
      const cause = error instanceof Error ? (error as Error & { cause?: { code?: unknown } }).cause : undefined;
      const code = typeof cause?.code === 'string' && /^E[A-Z0-9_]{1,30}$/.test(cause.code) ? cause.code : undefined;
      this.logger.warn(`Open-Meteo error ${JSON.stringify({ endpoint, ...context, error_name: name, error_message: errorMessage, error_code: code, http_status: httpStatus, status_text: statusText, response_received: responseReceived, http_not_ok: responseReceived && httpStatus !== undefined && (httpStatus < 200 || httpStatus >= 300), timeout: name === 'TimeoutError' || name === 'AbortError' || errorMessage === 'timeout' })}`);
      return {
        disponible: false,
        message: 'El servicio meteorológico no está disponible temporalmente.',
      };
    }
  }
}
