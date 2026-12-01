import { MigrationInterface, QueryRunner } from 'typeorm';

export class ReservationChargeType1784000000000 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE reservas ADD COLUMN tipo_cobro_aplicado text,
      ADD CONSTRAINT reserva_tipo_cobro_valido
      CHECK (tipo_cobro_aplicado IN ('POR_NOCHE', 'POR_PERSONA'))`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query('ALTER TABLE reservas DROP CONSTRAINT reserva_tipo_cobro_valido, DROP COLUMN tipo_cobro_aplicado');
  }
}
