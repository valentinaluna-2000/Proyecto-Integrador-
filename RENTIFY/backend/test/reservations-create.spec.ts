// ACTIVIDAD DE TESTING
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { ReservationsService } from '../src/reservations/reservations.service';
import { Rol, ReservaEstado, validateStay, quote } from '../src/common/domain';
import {
  assertAvailable,
  lockProperty,
  expireProperty,
} from '../src/availability/availability.service';
import { Propiedad, Reserva } from '../src/persistence/entities';

// Se mockean solo validateStay y quote; los enums (Rol, ReservaEstado...) quedan reales
jest.mock('../src/common/domain', () => ({
  ...jest.requireActual('../src/common/domain'),
  validateStay: jest.fn(),
  quote: jest.fn(),
}));
jest.mock('../src/availability/availability.service');

describe('ReservationsService.create', () => {
  // Repositorio falso de propiedades
  const propiedadRepo = { findOneBy: jest.fn() };

  // Transacción falsa: save devuelve lo mismo que recibe
  const tx = {
    getRepository: jest.fn((entity) => (entity === Propiedad ? propiedadRepo : {})),
    save: jest.fn(async (_entity, data) => ({ id: 1, ...data })),
  };

  // DataSource falso: transaction ejecuta el callback con la tx falsa
  const db = {
    transaction: jest.fn((cb) => cb(tx)),
  };

  const cliente = { id: 5, role: Rol.CLIENTE } as any;
  const admin = { id: 9, role: Rol.ADMINISTRADOR } as any;
  const data = {
    propiedad_id: 3,
    fecha_desde: '2026-12-01',
    fecha_hasta: '2026-12-03',
    cantidad_huespedes: 2,
  } as any;
  const propiedad = {
    id: 3,
    capacidad: 4,
    limite_meses_reserva: 6,
    precio_noche: '10000.00',
    porcentaje_sena: '30',
    tipo_cobro: 'POR_NOCHE',
  };

  let service: ReservationsService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ReservationsService(db as any);
  });

  // R-01: un administrador no puede reservar
  it('lanza ForbiddenException si quien reserva es administrador', async () => {
    await expect(service.create(admin, data)).rejects.toThrow(ForbiddenException);
    expect(db.transaction).not.toHaveBeenCalled();
  });

  // R-02: propiedad inexistente o inactiva
  it('lanza BadRequestException si la propiedad no está activa', async () => {
    propiedadRepo.findOneBy.mockResolvedValue(null);

    await expect(service.create(cliente, data)).rejects.toThrow(BadRequestException);
    expect(propiedadRepo.findOneBy).toHaveBeenCalledWith({ id: 3, estado: 'ACTIVA' });
    expect(tx.save).not.toHaveBeenCalled();
  });

  // R-03: la validación de la estadía rechaza -> se propaga y no se guarda nada
  it('propaga el error de validateStay y no guarda', async () => {
    propiedadRepo.findOneBy.mockResolvedValue(propiedad);
    (validateStay as jest.Mock).mockImplementationOnce(() => {
      throw new BadRequestException('Fecha en el pasado');
    });

    await expect(service.create(cliente, data)).rejects.toThrow(BadRequestException);
    expect(assertAvailable).not.toHaveBeenCalled();
    expect(tx.save).not.toHaveBeenCalled();
  });

  // R-04: fechas ocupadas -> ConflictException y no se guarda nada
  it('propaga el conflicto si la propiedad no está disponible', async () => {
    propiedadRepo.findOneBy.mockResolvedValue(propiedad);
    (assertAvailable as jest.Mock).mockRejectedValueOnce(
      new ConflictException('No disponible'),
    );

    await expect(service.create(cliente, data)).rejects.toThrow(ConflictException);
    expect(tx.save).not.toHaveBeenCalled();
  });

  // R-05: reserva exitosa (+ interacción con validateStay y quote)
  it('crea una reserva TEMPORAL con importes y vencimiento de 90 minutos', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-11-21T15:00:00Z'));
    propiedadRepo.findOneBy.mockResolvedValue(propiedad);
    (quote as jest.Mock).mockReturnValue({
      cantidad_noches: 2,
      importe_total: '20000.00',
      importe_sena: '6000.00',
    });

    const result = await service.create(cliente, data);

    // Interacción: el servicio llamó a las reglas del dominio con los datos correctos
    expect(validateStay).toHaveBeenCalledWith(propiedad, '2026-12-01', '2026-12-03', 2);
    expect(quote).toHaveBeenCalledWith('2026-12-01', '2026-12-03', '10000.00', '30', 'POR_NOCHE', 2);
    expect(lockProperty).toHaveBeenCalledWith(tx, 3);
    expect(expireProperty).toHaveBeenCalledWith(tx, 3);
    expect(assertAvailable).toHaveBeenCalledWith(tx, 3, '2026-12-01', '2026-12-03');
    expect(tx.save).toHaveBeenCalledWith(Reserva, expect.any(Object));
    expect(result).toMatchObject({
      cliente_id: 5,
      estado: ReservaEstado.TEMPORAL,
      importe_total: '20000.00',
      importe_sena: '6000.00',
      fecha_vencimiento_temporal: new Date('2026-11-21T16:30:00Z'),
    });
    jest.useRealTimers();
  });
});
