import { CancellationsService } from '../src/cancellations/cancellations.service';
import { Reserva, Propiedad, Pago, Cancelacion } from '../src/persistence/entities';
import { Actor, Rol } from '../src/common/domain';

describe('Cancelación del cliente', () => {
  const actor = { id: 7, role: Rol.CLIENTE } as Actor;
  const property = { id: 4, propietario_id: 5, hora_checkin: '15:00:00' };
  let reservation: any;
  let tx: any;
  let service: CancellationsService;
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-08T19:00:00Z'));
    reservation = { id: 1, cliente_id: 7, propiedad_id: 4, fecha_desde: '2026-12-10', estado: 'CONFIRMADA', importe_sena: '54000.00' };
    const repo = (entity: unknown) => entity === Reserva
      ? { findOneBy: jest.fn().mockResolvedValue(reservation) }
      : entity === Propiedad
        ? { findOneByOrFail: jest.fn().mockResolvedValue(property) }
        : entity === Pago
          ? { existsBy: jest.fn().mockResolvedValue(true) }
          : { findOneBy: jest.fn().mockResolvedValue(null) };
    tx = { query: jest.fn().mockResolvedValue([]), getRepository: repo,
      save: jest.fn(async (_entity, data) => data), update: jest.fn() };
    service = new CancellationsService({ manager: tx, transaction: (fn: any) => fn(tx) } as any);
  });
  afterEach(() => jest.useRealTimers());
  test('rechaza cancelación tardía sin aceptación y no modifica la reserva', async () => {
    await expect(service.cancel(1, actor, { motivo: 'Cambio de planes' })).rejects.toThrow('Confirmá que aceptás');
    expect(tx.save).not.toHaveBeenCalled(); expect(tx.update).not.toHaveBeenCalled();
  });
  test('con aceptación registra tardía, cancela y conserva la seña y el pago', async () => {
    const result = await service.cancel(1, actor, { motivo: 'Cambio de planes', acepta_perdida_sena: true });
    expect(result).toMatchObject({ es_tardia: true, requiere_reintegro: false, cliente_id: 7 });
    expect(tx.save).toHaveBeenCalledWith(Cancelacion, expect.any(Object));
    expect(tx.update).toHaveBeenCalledWith(Reserva, 1, { estado: 'CANCELADA' });
    expect(tx.update).toHaveBeenCalledTimes(1);
    expect(reservation.importe_sena).toBe('54000.00');
  });
  test('exactamente 72 horas no exige aceptación y conserva revisión de reintegro', async () => {
    jest.setSystemTime(new Date('2026-12-07T18:00:00Z'));
    const result = await service.cancel(1, actor, { motivo: 'Cambio de planes' });
    expect(result).toMatchObject({ es_tardia: false, requiere_reintegro: true });
  });
  test('más de 72 horas conserva la cancelación normal', async () => {
    jest.setSystemTime(new Date('2026-12-07T17:59:59Z'));
    const result = await service.cancel(1, actor, { motivo: 'Cambio de planes' });
    expect(result).toMatchObject({ es_tardia: false, requiere_reintegro: true });
  });
  test('después de iniciada o finalizada rechaza y no guarda', async () => {
    for (const time of ['2026-12-10T18:00:00Z', '2026-12-12T18:00:00Z']) {
      jest.setSystemTime(new Date(time));
      await expect(service.cancel(1, actor, { motivo: 'Cambio de planes', acepta_perdida_sena: true })).rejects.toThrow('iniciada');
    }
    expect(tx.save).not.toHaveBeenCalled();
  });
  test('rechaza una reserva de otro cliente', async () => {
    await expect(service.cancel(1, { ...actor, id: 8 }, { motivo: 'Cambio de planes', acepta_perdida_sena: true })).rejects.toThrow();
    expect(tx.save).not.toHaveBeenCalled();
  });
  test('administrador conserva la restricción de 72 horas', async () => {
    await expect(service.cancel(1, { ...actor, role: Rol.ADMINISTRADOR, propietario_id: 5 }, { motivo: 'Cambio de planes' })).rejects.toThrow('72 horas');
    expect(tx.save).not.toHaveBeenCalled();
  });
});
