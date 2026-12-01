import { DataSource } from 'typeorm';
import { Actor, Rol } from '../src/common/domain';
import { PaginationDto } from '../src/common/dtos';
import { ReservationsService } from '../src/reservations/reservations.service';
import { DateTime } from 'luxon';
import { PropertyChargeType1783000000000 } from '../src/persistence/migrations/1783000000000-PropertyChargeType';
import { ReservationChargeType1784000000000 } from '../src/persistence/migrations/1784000000000-ReservationChargeType';
import { Reserva } from '../src/persistence/entities';

test('migración mantiene reservas y asigna por noche a propiedades existentes', async () => {
  const query = jest.fn();
  await new PropertyChargeType1783000000000().up({ query } as any);
  const sql = query.mock.calls[0][0] as string;
  expect(sql).toContain("DEFAULT 'POR_NOCHE'");
  expect(sql).toContain("CHECK (tipo_cobro IN ('POR_NOCHE', 'POR_PERSONA'))");
  expect(sql).not.toMatch(/UPDATE\s+reservas/i);
});

test('migración deja desconocida la modalidad histórica y no altera importes', async () => {
  const query = jest.fn();
  await new ReservationChargeType1784000000000().up({ query } as any);
  const sql = query.mock.calls[0][0] as string;
  expect(sql).toContain("CHECK (tipo_cobro_aplicado IN ('POR_NOCHE', 'POR_PERSONA'))");
  expect(sql).not.toMatch(/DEFAULT|UPDATE|importe_total|importe_sena/i);
});

test.each([
  ['POR_NOCHE', '60000.00', '18000.00'],
  ['POR_PERSONA', '180000.00', '54000.00'],
])('conserva la modalidad %s y los importes tras cambiar la propiedad', async (tipo, total, sena) => {
  const property = { id: 4, estado: 'ACTIVA', capacidad: 5, limite_meses_reserva: 12,
    precio_noche: '15000', porcentaje_sena: '30', tipo_cobro: tipo };
  const tx = {
    query: jest.fn().mockResolvedValue([{ occupied: false }]),
    getRepository: jest.fn().mockReturnValue({ findOneBy: jest.fn().mockResolvedValue(property) }),
    save: jest.fn((_entity, data) => Promise.resolve(data)),
  };
  const service = new ReservationsService({ transaction: (fn: any) => fn(tx) } as any);
  const start = DateTime.now().setZone('America/Argentina/Cordoba').plus({ days: 3 }).startOf('day');
  const result = await service.create({ id: 7, role: Rol.CLIENTE } as Actor, {
    propiedad_id: 4, cantidad_huespedes: 3, fecha_desde: start.toISODate()!,
    fecha_hasta: start.plus({ days: 4 }).toISODate()!,
  });
  expect(result).toMatchObject({ tipo_cobro_aplicado: tipo, importe_total: total, importe_sena: sena });
  expect(tx.save).toHaveBeenCalledTimes(1);
  property.tipo_cobro = tipo === 'POR_NOCHE' ? 'POR_PERSONA' : 'POR_NOCHE';
  const manager = { getRepository: (entity: unknown) => entity === Reserva
    ? { findOneBy: jest.fn().mockResolvedValue({ ...result, id: 1 }) }
    : { findOneByOrFail: jest.fn().mockResolvedValue(property) } };
  const db = { manager, getRepository: () => ({ findBy: jest.fn().mockResolvedValue([]), findOneBy: jest.fn().mockResolvedValue(null) }) };
  const detail = await new ReservationsService(db as any).detail(1, { id: 7, role: Rol.CLIENTE } as Actor);
  expect(detail).toMatchObject({ tipo_cobro_aplicado: tipo, importe_total: total, importe_sena: sena });
  expect(detail.propiedad.tipo_cobro).not.toBe(tipo);
});

describe('Paginación del listado de reservas', () => {
  const pagination = { page: 2, limit: 10 } as PaginationDto;

  test('limita las reservas del cliente y devuelve el total', async () => {
    const query = jest
      .fn()
      .mockResolvedValueOnce([{ id: 11 }])
      .mockResolvedValueOnce([{ total: 24 }]);
    const service = new ReservationsService({ query } as unknown as DataSource);
    const client = { id: 7, role: Rol.CLIENTE } as Actor;

    await expect(service.list(client, pagination)).resolves.toEqual({
      items: [{ id: 11 }],
      total: 24,
      page: 2,
      limit: 10,
    });
    expect(query.mock.calls[0][0]).toContain('r.cliente_id=$1');
    expect(query.mock.calls[0][1]).toEqual([7, 10, 10]);
    expect(query.mock.calls[1][1]).toEqual([7]);
  });

  test('limita las reservas a las propiedades del administrador', async () => {
    const query = jest.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([{ total: 0 }]);
    const service = new ReservationsService({ query } as unknown as DataSource);
    const admin = { id: 3, propietario_id: 9, role: Rol.ADMINISTRADOR } as Actor;

    await expect(service.list(admin, pagination)).resolves.toMatchObject({
      items: [],
      total: 0,
      page: 2,
      limit: 10,
    });
    expect(query.mock.calls[0][0]).toContain('p.propietario_id=$1');
    expect(query.mock.calls[0][1]).toEqual([9, 10, 10]);
    expect(query.mock.calls[1][1]).toEqual([9]);
  });
});
