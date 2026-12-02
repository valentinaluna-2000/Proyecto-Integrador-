// TESTING
import { BadRequestException } from '@nestjs/common';
import { DateTime } from 'luxon';
import { validateStay, quote, ZONE } from '../src/common/domain';

describe('validateStay', () => {
  // Fecha actual fija para todos los casos
  const now = DateTime.fromISO('2026-11-21T12:00:00', { zone: ZONE });
  // Propiedad con capacidad para 4 huéspedes y reservas hasta 6 meses antes
  const propiedad = { capacidad: 4, limite_meses_reserva: 6 };

  // V-01: límite válido, ingreso exactamente hoy
  it('no lanza error si el ingreso es hoy', () => {
    expect(() =>
      validateStay(propiedad, '2026-11-21', '2026-11-23', 2, now),
    ).not.toThrow();
  });

  // V-02: límite inválido, ingreso ayer
  it('lanza error si el ingreso es en el pasado', () => {
    expect(() =>
      validateStay(propiedad, '2026-11-20', '2026-11-23', 2, now),
    ).toThrow(BadRequestException);
  });

  // V-03: límite válido, egreso justo a los 6 meses
  it('no lanza error si el egreso cae justo en el límite de anticipación', () => {
    expect(() =>
      validateStay(propiedad, '2027-05-18', '2027-05-21', 2, now),
    ).not.toThrow();
  });

  // V-04: límite inválido, egreso un día después del límite
  it('lanza error si el egreso supera el límite de anticipación', () => {
    expect(() =>
      validateStay(propiedad, '2027-05-19', '2027-05-22', 2, now),
    ).toThrow(BadRequestException);
  });

  // V-05: límite válido, huéspedes igual a la capacidad
  it('no lanza error si los huéspedes igualan la capacidad', () => {
    expect(() =>
      validateStay(propiedad, '2026-12-01', '2026-12-03', 4, now),
    ).not.toThrow();
  });

  // V-06: límite inválido, un huésped más que la capacidad
  it('lanza error si los huéspedes superan la capacidad', () => {
    expect(() =>
      validateStay(propiedad, '2026-12-01', '2026-12-03', 5, now),
    ).toThrow(BadRequestException);
  });

  // V-07: límite inválido, cero huéspedes
  it('lanza error si no hay huéspedes', () => {
    expect(() =>
      validateStay(propiedad, '2026-12-01', '2026-12-03', 0, now),
    ).toThrow(BadRequestException);
  });
});

describe('quote', () => {
  // Q-01: caso normal, 3 noches con 30 % de seña
  it('calcula total y seña de 3 noches', () => {
    expect(quote('2026-12-01', '2026-12-04', '10000.00', '30')).toEqual({
      cantidad_noches: 3,
      importe_total: '30000.00',
      importe_sena: '9000.00',
    });
  });

  // Q-02: límite mínimo, 1 noche con centavos
  it('calcula una sola noche con centavos', () => {
    expect(quote('2026-12-01', '2026-12-02', '15000.50', '20')).toEqual({
      cantidad_noches: 1,
      importe_total: '15000.50',
      importe_sena: '3000.10',
    });
  });

  // Q-03: la seña se redondea a 2 decimales
  it('redondea la seña a dos decimales', () => {
    const result = quote('2026-12-01', '2026-12-03', '3333.33', '33.33');
    expect(result.importe_total).toBe('6666.66');
    expect(result.importe_sena).toBe('2222.00');
  });

  // Q-04: egreso igual al ingreso (0 noches) es inválido
  it('lanza error si el egreso es igual al ingreso', () => {
    expect(() => quote('2026-12-01', '2026-12-01', '10000.00', '30')).toThrow(
      BadRequestException,
    );
  });
});
